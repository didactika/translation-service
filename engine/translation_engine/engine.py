"""What the engine does: translate texts and timed segments, checking every result."""

import threading
import time
from dataclasses import dataclass, field

from .admission import Slots
from .capacity import Plan
from .catalogue import Catalogue
from .errors import EngineError
from .sentences import group
from .text import Translation, distribute, join, looks_broken, split_long

SHORT_KEEP_SOURCE_CHARS = 6
MAX_BROKEN_IN_A_ROW = 3


@dataclass
class Counters:
    """What the engine has done since it started, for `/metrics`."""

    requests: int = 0
    items: int = 0
    characters: int = 0
    retranslated: int = 0
    broken: int = 0
    refused_full: int = 0
    compute_seconds: float = 0.0
    lock: threading.Lock = field(default_factory=threading.Lock)

    def add(self, **values: float) -> None:
        """Adds to the counters.

        :param values: Counter names and amounts.
        """
        with self.lock:
            for name, amount in values.items():
                setattr(self, name, getattr(self, name) + amount)


class TranslationEngine:
    """See the module."""

    def __init__(self, plan: Plan, catalogue: Catalogue, urgent_wait_seconds: float = 0.0) -> None:
        """
        :param plan: How the machine is used.
        :param catalogue: The models and routes.
        :param urgent_wait_seconds: How long an urgent request waits for a slot.
        """
        self.plan = plan
        self.catalogue = catalogue
        self.slots = Slots(plan.slots, urgent_wait_seconds)
        self.counters = Counters()

    def translate(self, source: str, target: str, kind: str, items: list[dict], urgent: bool = False) -> dict:
        """Translates items from one language into another.

        `segments` are joined into sentences, translated and shared back among the
        segments, keeping their times; `texts` are translated one by one. A result that
        looks broken is translated once more forbidding repetition; if it still looks
        broken, a very short text keeps its source and a longer one stays empty, and three
        broken sentences in a row fail the request.

        :param source: The language of the items.
        :param target: The language to write.
        :param kind: `segments` or `texts`.
        :param items: `{text}` for texts, `{start_ms, end_ms, text}` for segments.
        :param urgent: Someone waits for it: it waits for the next free slot, ahead of the rest.
        :returns: One translated text per item, the route used and how many came out broken.
        :raises EngineError: When the pair has no route, the result is broken or the engine is full.
        """
        route = self.catalogue.route(source, target)
        if route is None:
            raise EngineError(422, "pair_unsupported", f"No route from {source} to {target}")
        model = self.catalogue.models[route.model]
        try:
            with self.slots.take(urgent):
                started = time.monotonic()
                if kind == "segments":
                    groups, cleaned = group(items)
                    sentences = [" ".join(cleaned[index] for index in indices if cleaned[index]) for indices in groups]
                    translated, broken = self._translate_checked(model, sentences, source, target)
                    texts = [""] * len(items)
                    for indices, translation in zip(groups, translated):
                        for index, piece in zip(indices, distribute(translation.text, [cleaned[index] for index in indices], translation.reads)):
                            texts[index] = piece
                else:
                    translated, broken = self._translate_checked(model, [str(item.get("text") or "") for item in items], source, target)
                    texts = [translation.text for translation in translated]
                self.counters.add(requests=1, items=len(items), characters=sum(len(str(item.get("text") or "")) for item in items), broken=broken, compute_seconds=time.monotonic() - started)
        except EngineError as error:
            if error.code == "engine_full":
                self.counters.add(refused_full=1)
            raise
        return {"items": texts, "route": {"model": route.model, "score": route.score}, "broken": broken}

    def _translate_checked(self, model, texts: list[str], source: str, target: str) -> tuple[list[Translation], int]:
        """Translates texts in one batch, cutting long ones and checking every result.

        :param model: The model of the route.
        :param texts: The texts.
        :param source: Their language.
        :param target: The language to write.
        :returns: One translation per text and how many stayed broken.
        :raises EngineError: 422 `translation_broken` when three in a row, or all, are broken.
        """
        pieces_of = {text: split_long(text) for text in dict.fromkeys(texts) if text.strip()}
        pieces = list(dict.fromkeys(piece for parts in pieces_of.values() for piece in parts))
        translated = dict(zip(pieces, model.translate(pieces, source, target, False))) if pieces else {}
        again = [piece for piece in pieces if looks_broken(piece, translated[piece].text)]
        if again:
            translated.update(zip(again, model.translate(again, source, target, True)))
            self.counters.add(retranslated=len(again))
        joined = {text: join([translated[piece] for piece in parts]) for text, parts in pieces_of.items()}
        results: list[Translation] = []
        broken = in_a_row = 0
        for text in texts:
            if not text.strip():
                results.append(Translation(""))
                continue
            translation = joined[text]
            if looks_broken(text, translation.text):
                broken += 1
                in_a_row += 1
                keep = len(text.strip()) <= SHORT_KEEP_SOURCE_CHARS and " " not in text.strip()
                translation = Translation(text if keep else "")
                if in_a_row >= MAX_BROKEN_IN_A_ROW:
                    raise EngineError(422, "translation_broken", f"{MAX_BROKEN_IN_A_ROW} translations in a row came out broken")
            else:
                in_a_row = 0
            results.append(translation)
        if texts and broken == len([text for text in texts if text.strip()]) and broken > 0:
            raise EngineError(422, "translation_broken", "Every translation came out broken")
        return results, broken
