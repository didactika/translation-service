"""Starts the engine: `python -m translation_engine`. With `convert` as argument it only
converts every model of the catalogue, for building an image with them inside."""

import signal
import sys
import threading

from . import capacity
from .catalogue import Catalogue, memory_of, read
from .config import EngineConfig
from .engine import TranslationEngine
from .server import serve


def main() -> None:
    """Runs the engine until it is stopped, or converts the models."""
    if sys.argv[1:] == ["convert"]:
        from pathlib import Path
        import os

        languages = tuple(code.strip().lower() for code in os.environ.get("ENGINE_LANGUAGES", "").split(",") if code.strip())
        catalogue = Catalogue.load(os.environ.get("ROUTES_FILE", ""), Path(os.environ.get("MODEL_DIR", "./models")), 1, 1, 1024,
                                   model=os.environ.get("ENGINE_MODEL", "").strip(), languages=languages)
        for model in catalogue.models.values():
            model.load()
        return
    config = EngineConfig.from_environment()
    data = read(config.routes_file, config.model, config.languages, config.use_fake)
    plan = capacity.plan(config.memory_share, config.slots, config.threads_per_slot, 0, *memory_of(data))
    catalogue = Catalogue.build(data, config.model_dir, plan.slots, plan.threads_per_slot, config.batch_tokens)
    engine = TranslationEngine(plan, catalogue, config.urgent_wait_seconds)
    ready = threading.Event()
    server = serve(engine, config, ready)
    tokens = max((getattr(model, "batch_tokens", 0) for model in catalogue.models.values()), default=0)
    print(f"[engine] {plan.describe()}, batches of up to {tokens} tokens", flush=True)

    def load() -> None:
        for model in catalogue.models.values():
            model.load()
        ready.set()
        print(f"[engine] {len(catalogue.models)} models loaded, {len(catalogue.routes)} routes", flush=True)

    threading.Thread(target=load, daemon=True).start()

    def stop(_signal: int, _frame: object) -> None:
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    print(f"[engine] listening on port {config.port}", flush=True)
    server.serve_forever()
    server.server_close()


if __name__ == "__main__":
    main()
