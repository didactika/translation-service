"""Starts the engine: `python -m translation_engine`. With `convert` as argument it only
converts every model of the catalogue, for building an image with them inside."""

import signal
import sys
import threading

from . import capacity
from .catalogue import Catalogue
from .config import EngineConfig
from .engine import TranslationEngine
from .server import serve


def main() -> None:
    """Runs the engine until it is stopped, or converts the models."""
    if sys.argv[1:] == ["convert"]:
        from pathlib import Path
        import os

        catalogue = Catalogue.load(os.environ.get("ROUTES_FILE", ""), Path(os.environ.get("MODEL_DIR", "./models")), 1, 1, 1024)
        for model in catalogue.models.values():
            model.load()
        return
    config = EngineConfig.from_environment()
    plan = capacity.plan(config.memory_share, config.slots, config.threads_per_slot, 0)
    batch_tokens = config.batch_tokens or 2048
    catalogue = Catalogue.load(config.routes_file, config.model_dir, plan.slots, plan.threads_per_slot, batch_tokens, use_fake=config.use_fake)
    engine = TranslationEngine(plan, catalogue)
    ready = threading.Event()
    server = serve(engine, config, ready)
    print(f"[engine] {plan.describe()}", flush=True)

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
