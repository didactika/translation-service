"""The HTTP interface of the engine, `engine/v1`, for the control plane only.

Every route but `/engine/v1/health` needs `Authorization: Bearer <ENGINE_TOKEN>`.

| Route | What |
|---|---|
| `GET /engine/v1/health` | 200 once the engine can translate |
| `GET /engine/v1/capacity` | Slots, free slots, threads and their total against the cores, and the models |
| `GET /engine/v1/routes` | Every pair it translates, with its model and score |
| `POST /engine/v1/translate` | `{source, target, kind: segments or texts, items}` |
| `GET /metrics` | Counters in the Prometheus format |
"""

import hmac
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .config import EngineConfig
from .engine import TranslationEngine
from .errors import EngineError
from .library import DEFAULT_MODEL

MAX_BODY = 32 * 1024 * 1024


def make_handler(engine: TranslationEngine, config: EngineConfig, ready: threading.Event) -> type[BaseHTTPRequestHandler]:
    """The request handler bound to an engine.

    :param engine: The engine.
    :param config: The configuration.
    :param ready: Set once the engine can translate.
    :returns: The handler class.
    """

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args: object) -> None:
            """Requests are not logged one by one; the counters say what happened."""

        def do_GET(self) -> None:
            """Health, capacity, routes and metrics."""
            if self.path == "/engine/v1/health":
                return self._send(200 if ready.is_set() else 503, {"status": "ok" if ready.is_set() else "loading"})
            if not self._authorised():
                return self._send(401, {"code": "unauthorized", "message": "A valid engine token is required"})
            if self.path == "/engine/v1/capacity":
                plan = engine.plan
                return self._send(200, {"device": "cpu", "cores": plan.cores, "slots": plan.slots, "slots_free": engine.slots.free,
                                        "threads_per_slot": plan.threads_per_slot, "thread_budget": plan.thread_budget,
                                        "batch_size": max((getattr(model, "batch_tokens", 0) for model in engine.catalogue.models.values()), default=0) or plan.batch_tokens,
                                        "memory_budget_bytes": plan.memory_budget_bytes,
                                        "model": "fake" if config.use_fake else (None if config.routes_file else config.model or DEFAULT_MODEL),
                                        "languages": engine.catalogue.languages(), "models": sorted(engine.catalogue.models)})
            if self.path == "/engine/v1/routes":
                return self._send(200, {"routes": [{"source": route.source, "target": route.target, "model": route.model, "score": route.score}
                                                   for route in sorted(engine.catalogue.routes.values(), key=lambda one: (one.source, one.target))],
                                        "languages": engine.catalogue.languages()})
            if self.path == "/metrics":
                counters = engine.counters
                lines = [f"translation_engine_requests_total {counters.requests}", f"translation_engine_items_total {counters.items}",
                         f"translation_engine_characters_total {counters.characters}", f"translation_engine_retranslated_total {counters.retranslated}",
                         f"translation_engine_broken_total {counters.broken}", f"translation_engine_refused_full_total {counters.refused_full}",
                         f"translation_engine_compute_seconds_total {counters.compute_seconds:.1f}", f"translation_engine_slots {engine.plan.slots}",
                         f"translation_engine_slots_free {engine.slots.free}"]
                return self._send_text("\n".join(lines) + "\n")
            self._send(404, {"code": "not_found", "message": "No such route"})

        def do_POST(self) -> None:
            """Translate."""
            if not self._authorised():
                return self._send(401, {"code": "unauthorized", "message": "A valid engine token is required"})
            if self.path != "/engine/v1/translate":
                return self._send(404, {"code": "not_found", "message": "No such route"})
            try:
                body = self._body()
                source, target, kind, items = body.get("source"), body.get("target"), body.get("kind"), body.get("items")
                if not isinstance(source, str) or not isinstance(target, str) or kind not in ("segments", "texts") or not isinstance(items, list):
                    raise EngineError(400, "invalid_request", "source, target, kind (segments or texts) and items are required")
                if not 0 < len(items) <= config.max_items or not all(_valid_item(item, kind, config.max_item_chars) for item in items):
                    raise EngineError(400, "invalid_request", f"items must be 1 to {config.max_items} valid {kind}")
                urgent = self.headers.get("X-Engine-Priority", "").strip().lower() == "urgent"
                keep_broken = body.get("keep_broken") is True
                self._send(200, engine.translate(source, target, kind, items, urgent, keep_broken))
            except EngineError as error:
                self._send(error.status, {"code": error.code, "message": error.message, "retryable": error.retryable}, {"Retry-After": "2"} if error.status == 429 else None)
            except Exception:
                self._send(500, {"code": "engine_error", "message": "The engine failed", "retryable": True})

        def _authorised(self) -> bool:
            return hmac.compare_digest(self.headers.get("Authorization", "").encode(), f"Bearer {config.token}".encode())

        def _body(self) -> dict:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                raise EngineError(400, "invalid_request", "The body is missing or too large")
            try:
                body = json.loads(self.rfile.read(length))
            except json.JSONDecodeError as error:
                raise EngineError(400, "invalid_request", "The body is not JSON") from error
            if not isinstance(body, dict):
                raise EngineError(400, "invalid_request", "The body must be an object")
            return body

        def _send(self, status: int, body: object, headers: dict | None = None) -> None:
            data = json.dumps(body).encode("utf-8")
            try:
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                for name, value in (headers or {}).items():
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def _send_text(self, text: str) -> None:
            data = text.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; version=0.0.4")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    return Handler


def _valid_item(item: object, kind: str, max_chars: int) -> bool:
    """Whether an item of a request is well formed.

    :param item: The item.
    :param kind: `segments` or `texts`.
    :param max_chars: Longest text.
    :returns: Whether it is.
    """
    if not isinstance(item, dict) or not isinstance(item.get("text"), str) or len(item["text"]) > max_chars:
        return False
    if kind == "segments":
        return isinstance(item.get("start_ms"), int) and isinstance(item.get("end_ms"), int) and 0 <= item["start_ms"] <= item["end_ms"]
    return True


def serve(engine: TranslationEngine, config: EngineConfig, ready: threading.Event) -> ThreadingHTTPServer:
    """Builds the server of an engine, not yet serving.

    :param engine: The engine.
    :param config: The configuration.
    :param ready: Set once the engine can translate.
    :returns: The server.
    """
    server = ThreadingHTTPServer(("0.0.0.0", config.port), make_handler(engine, config, ready))
    server.daemon_threads = True
    return server
