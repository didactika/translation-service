"""The contracts of the engine: what a translation model must offer."""

from typing import Protocol

from .text import Translation


class TranslationModel(Protocol):
    """A translation model loaded in the engine."""

    name: str

    def load(self) -> None:
        """Loads the weights once; later calls do nothing."""
        ...

    def translate(self, texts: list[str], source: str, target: str, avoid_repetition: bool) -> list[Translation]:
        """Translates texts, in order, saying where each translated word comes from when it can.

        :param texts: The texts, each at most a few hundred characters.
        :param source: Their language.
        :param target: The language to write.
        :param avoid_repetition: Forbids repeating a run of tokens; for texts that came out as a loop.
        :returns: One translation per text.
        """
        ...
