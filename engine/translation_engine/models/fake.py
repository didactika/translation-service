"""A model that answers without weights, for tests and for trying the service.

It writes each word with the target language in front (`es:hola`), so that a test sees
exactly which words went where. A text containing `LOOP` comes out as a broken loop
unless repetition is avoided, and one containing `STUCK` comes out broken every time.
"""

import numpy as np

from ..text import Translation


class FakeModel:
    """See the module."""

    def __init__(self, name: str = "fake") -> None:
        """
        :param name: Name in the catalogue.
        """
        self.name = name
        self.loaded = False

    def load(self) -> None:
        """Nothing to load."""
        self.loaded = True

    def translate(self, texts: list[str], source: str, target: str, avoid_repetition: bool) -> list[Translation]:
        """See :class:`TranslationModel`."""
        results = []
        for text in texts:
            words = text.split()
            if "STUCK" in text or ("LOOP" in text and not avoid_repetition):
                results.append(Translation(" ".join(["again"] * 12)))
                continue
            translated = [f"{target}:{word}" for word in words]
            results.append(Translation(" ".join(translated), np.eye(len(words), dtype=np.float32) if words else None))
        return results
