"""The catalogue of routes: which model translates each pair of languages, and how well.

It is a JSON file (`ROUTES_FILE`). Each route names its model and the score it got on a
fixed set of texts; when several models cover a pair, the best score wins. Adding a
language is adding the model that covers it and its routes. The default catalogue covers
English, Spanish, Portuguese, French and Italian with two multilingual OPUS-MT models.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from .models.base import TranslationModel
from .models.fake import FakeModel

ROMANCE_TAGS = {"es": "spa", "pt": "por", "fr": "fra", "it": "ita", "en": "eng", "de": "deu"}

DEFAULT_CATALOGUE = {
    "models": [
        {"name": "to_romance", "adapter": "opus-mt", "repository": "Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc",
         "revision": "1159ef376d48fd8d4a11b88917e7a8a1022beb6f", "tags": ROMANCE_TAGS},
        {"name": "from_romance", "adapter": "opus-mt", "repository": "Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa",
         "revision": "4bcdcc2580bef62cae46ec574655c22219f3aaf3", "tags": ROMANCE_TAGS},
    ],
    "routes": [
        {"source": source, "target": target, "model": model, "score": None}
        for (source, target), model in {
            ("es", "pt"): "to_romance", ("es", "fr"): "to_romance", ("es", "it"): "to_romance", ("es", "en"): "from_romance",
            ("pt", "es"): "to_romance", ("pt", "fr"): "to_romance", ("pt", "it"): "to_romance", ("pt", "en"): "from_romance",
            ("fr", "es"): "from_romance", ("fr", "pt"): "to_romance", ("fr", "it"): "to_romance", ("fr", "en"): "from_romance",
            ("it", "es"): "from_romance", ("it", "pt"): "from_romance", ("it", "fr"): "from_romance", ("it", "en"): "from_romance",
            ("en", "es"): "to_romance", ("en", "pt"): "to_romance", ("en", "fr"): "to_romance", ("en", "it"): "to_romance",
        }.items()
    ],
}

FAKE_CATALOGUE = {
    "models": [{"name": "fake", "adapter": "fake"}],
    "routes": [{"source": source, "target": target, "model": "fake", "score": 1.0}
               for source in ("en", "es", "fr", "pt", "it") for target in ("en", "es", "fr", "pt", "it") if source != target],
}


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
    def load(file: str, model_dir: Path, slots: int, threads: int, batch_tokens: int, use_fake: bool = False) -> "Catalogue":
        """Reads the catalogue.

        :param file: The JSON file, or empty for the built-in catalogue.
        :param model_dir: Where converted models are kept.
        :param slots: Translations that may run at once.
        :param threads: Threads per translation.
        :param batch_tokens: Tokens per batch.
        :param use_fake: Uses the model without weights; for tests.
        :returns: The catalogue.
        :raises ValueError: When an entry is not usable.
        """
        data = FAKE_CATALOGUE if use_fake else (json.loads(Path(file).read_text(encoding="utf-8")) if file else DEFAULT_CATALOGUE)
        models: dict[str, TranslationModel] = {}
        for entry in data["models"]:
            if entry["adapter"] == "fake":
                models[entry["name"]] = FakeModel(entry["name"])
            elif entry["adapter"] == "opus-mt":
                from .models.opus_mt import OpusMtModel

                models[entry["name"]] = OpusMtModel(entry["name"], entry["repository"], entry["revision"], entry.get("tags", {}), model_dir, slots, threads, batch_tokens)
            else:
                raise ValueError(f"Unknown adapter {entry['adapter']}")
        routes: dict[tuple[str, str], Route] = {}
        for entry in data["routes"]:
            route = Route(entry["source"].lower(), entry["target"].lower(), entry["model"], entry.get("score"))
            if route.model not in models:
                raise ValueError(f"The route {route.source}-{route.target} names an unknown model")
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
