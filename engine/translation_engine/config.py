"""Configuration of the engine, read once from the environment and checked at start-up."""

import os
from dataclasses import dataclass
from pathlib import Path


def _integer(name: str, default: int, minimum: int = 0) -> int:
    """An integer variable with its default and a lower bound.

    :param name: The variable.
    :param default: The value when it is not set.
    :param minimum: The smallest value accepted.
    :returns: The value.
    :raises ValueError: When it is below the minimum.
    """
    raw = os.environ.get(name, "").strip()
    value = int(raw) if raw else default
    if value < minimum:
        raise ValueError(f"{name} must be at least {minimum}")
    return value


@dataclass(frozen=True)
class EngineConfig:
    """Everything the engine reads from its environment."""

    port: int = 8091
    token: str = ""
    routes_file: str = ""
    model_dir: Path = Path("./models")
    use_fake: bool = False
    model: str = ""
    languages: tuple[str, ...] = ()
    slots: int = 0
    threads_per_slot: int = 0
    batch_tokens: int = 0
    memory_share: float = 0.8
    max_items: int = 5000
    max_item_chars: int = 20000
    urgent_wait_seconds: int = 30

    @staticmethod
    def from_environment() -> "EngineConfig":
        """Reads the configuration.

        :returns: The configuration.
        :raises ValueError: When a variable is not usable.
        """
        token = os.environ.get("ENGINE_TOKEN", "")
        token_file = os.environ.get("ENGINE_TOKEN_FILE", "")
        if token_file:
            token = Path(token_file).read_text(encoding="utf-8").strip()
        if len(token) < 32:
            raise ValueError("ENGINE_TOKEN (or ENGINE_TOKEN_FILE) must hold at least 32 characters")
        return EngineConfig(
            port=_integer("ENGINE_PORT", 8091, 1),
            token=token,
            routes_file=os.environ.get("ROUTES_FILE", ""),
            model_dir=Path(os.environ.get("MODEL_DIR", "./models")),
            use_fake=os.environ.get("ENGINE_MODEL", "").strip() == "fake",
            model=os.environ.get("ENGINE_MODEL", "").strip(),
            languages=tuple(code.strip().lower() for code in os.environ.get("ENGINE_LANGUAGES", "").split(",") if code.strip()),
            slots=_integer("ENGINE_SLOTS", 0),
            threads_per_slot=_integer("ENGINE_THREADS_PER_SLOT", 0),
            batch_tokens=_integer("ENGINE_BATCH_TOKENS", 0),
            memory_share=float(os.environ.get("ENGINE_MEMORY_SHARE", "0.8") or 0.8),
            max_items=_integer("ENGINE_MAX_ITEMS", 5000, 1),
            max_item_chars=_integer("ENGINE_MAX_ITEM_CHARS", 20000, 100),
            urgent_wait_seconds=_integer("ENGINE_URGENT_WAIT_SECONDS", 30, 0),
        )
