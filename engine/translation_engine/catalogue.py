"""The catalogue of routes: which model translates each pair of languages, and how well.

The engine knows a few models (`library.py`): `ENGINE_MODEL` picks one, and for a
many-to-many model `ENGINE_LANGUAGES` says which languages it translates between. A
routes file (`ROUTES_FILE`) replaces that choice: each route names its model and the
score it got on a fixed set of texts, and when several models cover a pair the best score
wins. Adding a language is adding the model that covers it and its routes.

    {
      "models": [{"name": "nllb", "adapter": "multilingual", "scheme": "nllb",
                  "repository": "JustFrederik/nllb-200-distilled-600M-ct2-int8",
                  "revision": "302d78f00e6fdb50a1064059df7c392b735e9d05",
                  "tokenizer": {"repository": "facebook/nllb-200-distilled-600M",
                                "revision": "f8d333a098d19b4fd9a8b18f94170487ad3f821d"}}],
      "routes": [{"source": "es", "target": "de", "model": "nllb", "score": 55.9}]
    }
"""

import json
from dataclasses import dataclass
from pathlib import Path

from .library import FAKE, built_in
from .models.fake import FakeModel
from .protocols import TranslationModel

MEBIBYTE = 1024**2
DEFAULT_BATCH_TOKENS = 2048
DEFAULT_TOKEN_MEMORY_KB = 512
ADAPTERS = ("opus-mt", "multilingual", "fake")


def read(file: str = "", model: str = "", languages: tuple[str, ...] = (), use_fake: bool = False) -> dict:
    """The models and routes this engine runs, before any model is built.

    :param file: The routes file, or empty for a built-in choice.
    :param model: The built-in model, or empty for the default.
    :param languages: The languages of a many-to-many built-in model.
    :param use_fake: Uses the model without weights; for tests.
    :returns: The catalogue as data.
    :raises ValueError: When a name or an adapter is unknown.
    """
    data = FAKE if use_fake else (json.loads(Path(file).read_text(encoding="utf-8")) if file else built_in(model, languages))
    for entry in data["models"]:
        if entry.get("adapter") not in ADAPTERS:
            raise ValueError(f"Unknown adapter {entry.get('adapter')} in the model {entry.get('name')}; the adapters are {', '.join(ADAPTERS)}")
    return data


def _batch_tokens(entry: dict) -> int:
    """The batch a model was measured with, in tokens."""
    return int(entry.get("batch_tokens", DEFAULT_BATCH_TOKENS))


def _token_bytes(entry: dict) -> int:
    """The memory one token of a batch in flight takes for a model: `token_memory_kb`, or,
    for a routes file written before it, `slot_memory_mb` spread over the batch of the model."""
    if "token_memory_kb" in entry:
        return int(entry["token_memory_kb"]) * 1024
    if "slot_memory_mb" in entry:
        return int(entry["slot_memory_mb"]) * MEBIBYTE // max(1, _batch_tokens(entry))
    return DEFAULT_TOKEN_MEMORY_KB * 1024


def memory_of(data: dict) -> tuple[int, int, int]:
    """Memory the models of a catalogue need.

    :param data: The catalogue as data.
    :returns: Bytes for the weights of every model, bytes per token of a batch in flight of
        the hungriest, and the largest batch of the models, in tokens.
    """
    models = data["models"]
    return (sum(int(entry.get("memory_mb", 768)) for entry in models) * MEBIBYTE,
            max(_token_bytes(entry) for entry in models),
            max(_batch_tokens(entry) for entry in models))


@dataclass(frozen=True)
class Route:
    """A way from one language to another."""

    source: str
    target: str
    model: str
    score: float | None


@dataclass
class Catalogue:
    """The models of the engine and the best route of each pair."""

    models: dict[str, TranslationModel]
    routes: dict[tuple[str, str], Route]

    @staticmethod
    def load(file: str, model_dir: Path, slots: int, threads: int, batch_tokens: int, use_fake: bool = False,
             model: str = "", languages: tuple[str, ...] = ()) -> "Catalogue":
        """Reads the catalogue and builds its models.

        :param file: The routes file, or empty for a built-in choice.
        :param model_dir: Where converted models are kept.
        :param slots: Translations that may run at once.
        :param threads: Threads per translation.
        :param batch_tokens: Tokens per batch, or 0 for what each model was measured with.
        :param use_fake: Uses the model without weights; for tests.
        :param model: The built-in model, or empty for the default.
        :param languages: The languages of a many-to-many built-in model.
        :returns: The catalogue.
        :raises ValueError: When an entry is not usable.
        """
        return Catalogue.build(read(file, model, languages, use_fake), model_dir, slots, threads, batch_tokens)

    @staticmethod
    def build(data: dict, model_dir: Path, slots: int, threads: int, batch_tokens: int, batch_cap: int = 0) -> "Catalogue":
        """Builds the models of a catalogue, without loading their weights.

        :param data: The catalogue as data.
        :param model_dir: Where converted models are kept.
        :param slots: Translations that may run at once.
        :param threads: Threads per translation.
        :param batch_tokens: Tokens per batch, or 0 for what each model was measured with.
        :param batch_cap: With `batch_tokens` at 0, the most tokens per batch the memory allows; 0 for no cap.
        :returns: The catalogue.
        :raises ValueError: When a route names an unknown model, or a language its model does not translate.
        """
        models: dict[str, TranslationModel] = {}
        for entry in data["models"]:
            tokens = batch_tokens or (min(_batch_tokens(entry), batch_cap) if batch_cap else _batch_tokens(entry))
            if entry["adapter"] == "fake":
                models[entry["name"]] = FakeModel(entry["name"])
            elif entry["adapter"] == "opus-mt":
                from .models.opus_mt import OpusMtModel

                models[entry["name"]] = OpusMtModel(entry["name"], entry["repository"], entry["revision"], entry.get("tags", {}), model_dir, slots, threads, tokens)
            else:
                from .models.multilingual import MultilingualModel

                models[entry["name"]] = MultilingualModel(entry["name"], entry["scheme"], entry["repository"], entry["revision"],
                                                          entry["tokenizer"]["repository"], entry["tokenizer"]["revision"],
                                                          entry.get("tags", {}), model_dir, slots, threads, tokens)
        routes: dict[tuple[str, str], Route] = {}
        for entry in data["routes"]:
            route = Route(entry["source"].lower(), entry["target"].lower(), entry["model"], entry.get("score"))
            if route.model not in models:
                raise ValueError(f"The route {route.source}-{route.target} names an unknown model")
            if hasattr(models[route.model], "tag"):
                models[route.model].tag(route.source)
                models[route.model].tag(route.target)
            current = routes.get((route.source, route.target))
            if current is None or (route.score or 0) > (current.score or 0):
                routes[(route.source, route.target)] = route
        return Catalogue(models, routes)

    def route(self, source: str, target: str) -> Route | None:
        """The best route of a pair.

        :param source: The source language.
        :param target: The target language.
        :returns: The route, or None when no model covers the pair.
        """
        return self.routes.get((source.lower(), target.lower()))

    def languages(self) -> list[str]:
        """Every language some route reads or writes.

        :returns: The languages, sorted.
        """
        return sorted({language for pair in self.routes for language in pair})
