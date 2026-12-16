"""OPUS-MT models run by CTranslate2 with int8 weights.

A model is converted once from its Hugging Face repository, at an exact revision, into
`MODEL_DIR/<name>`, and loaded on first use. The converted model also returns the
attention of one decoder layer averaged over its heads, from which each translated word
is matched with the source words it comes from. Multilingual models take the target
language as a `>>xxx<<` tag in front of the text.
"""

import threading
from pathlib import Path

import numpy as np

from ..text import Translation
from .batches import translate_in_turn

WORD_START = "▁"
ALIGNMENT_LAYER = 4
BEAM_SIZE = 4
MAX_DECODING_LENGTH = 256
NO_REPEAT_NGRAM_SIZE = 3


class OpusMtModel:
    """See the module."""

    def __init__(self, name: str, repository: str, revision: str, tags: dict[str, str], model_dir: Path, slots: int, threads: int, batch_tokens: int) -> None:
        """
        :param name: Name in the catalogue.
        :param repository: Hugging Face repository.
        :param revision: Exact revision.
        :param tags: Target language code to the tag the model expects (`es` to `spa`); empty for a model of one target.
        :param model_dir: Where converted models are kept.
        :param slots: Translations that may run at once, each with a team of `threads` of its own
            (`inter_threads` of CTranslate2); a call uses one team at a time (see `batches.py`).
        :param threads: Threads per translation (`intra_threads` of CTranslate2).
        :param batch_tokens: Tokens per batch.
        """
        self.name = name
        self.repository = repository
        self.revision = revision
        self.tags = tags
        self.model_dir = model_dir
        self.slots = slots
        self.threads = threads
        self.batch_tokens = batch_tokens
        self._lock = threading.Lock()
        self._bundle = None

    def load(self) -> None:
        """Converts the model when needed and loads it."""
        with self._lock:
            if self._bundle is not None:
                return
            import ctranslate2
            from transformers import MarianTokenizer

            folder = self.model_dir / self.name
            mark = f"{self.revision} alignment-layer-{ALIGNMENT_LAYER}"
            if not (folder / "model.bin").exists() or not (folder / ".revision").exists() or (folder / ".revision").read_text().strip() != mark:
                self._convert(folder, mark)
            translator = ctranslate2.Translator(str(folder), device="cpu", compute_type="int8", inter_threads=self.slots, intra_threads=self.threads)
            self._bundle = (translator, MarianTokenizer.from_pretrained(str(folder)))

    def _convert(self, folder: Path, mark: str) -> None:
        """Downloads the model and writes it in CTranslate2 int8 format with its tokenizer.

        :param folder: Where to write it.
        :param mark: What it is made from, written next to it.
        """
        from ctranslate2.converters import TransformersConverter
        from transformers import MarianTokenizer

        class Converter(TransformersConverter):
            """Makes the model return the attention of ALIGNMENT_LAYER, averaged over its heads."""

            def _load(self):
                spec = super()._load()
                spec.decoder.alignment_layer = np.dtype("int16").type(ALIGNMENT_LAYER)
                spec.decoder.alignment_heads = np.dtype("int16").type(spec.decoder.num_heads)
                return spec

        folder.parent.mkdir(parents=True, exist_ok=True)
        Converter(self.repository, revision=self.revision).convert(str(folder), quantization="int8", force=True)
        MarianTokenizer.from_pretrained(self.repository, revision=self.revision).save_pretrained(str(folder))
        (folder / ".revision").write_text(mark)

    def translate(self, texts: list[str], source: str, target: str, avoid_repetition: bool) -> list[Translation]:
        """See :class:`TranslationModel`."""
        self.load()
        translator, tokenizer = self._bundle
        prefix = f">>{self.tags[target]}<< " if self.tags else ""
        tokens = [tokenizer.convert_ids_to_tokens(tokenizer.encode(prefix + text)) for text in texts]
        results = translate_in_turn(translator, tokens, self.batch_tokens, beam_size=BEAM_SIZE,
                                    max_decoding_length=MAX_DECODING_LENGTH,
                                    no_repeat_ngram_size=NO_REPEAT_NGRAM_SIZE if avoid_repetition else 0, return_attention=True)
        translations = []
        for text, source_tokens, result in zip(texts, tokens, results):
            target_tokens = result.hypotheses[0]
            translated = tokenizer.decode(tokenizer.convert_tokens_to_ids(target_tokens), skip_special_tokens=True)
            attention = result.attention[0] if result.attention else None
            reads = _reads(attention, source_tokens, target_tokens, text, translated, bool(prefix)) if attention else None
            translations.append(Translation(translated, reads))
        return translations


def _word_of_each(tokens: list[str]) -> list[int]:
    """The word each token belongs to: a token that starts with the space mark opens one."""
    positions, word = [], -1
    for token in tokens:
        if word < 0 or token.startswith(WORD_START):
            word += 1
        positions.append(word)
    return positions


def _reads(attention, source_tokens: list[str], target_tokens: list[str], source: str, text: str, tagged: bool):
    """The attention token by token, added up word by word, leaving out the language tag and
    the end mark of the source."""
    if not target_tokens or len(source_tokens) < 2 + int(tagged):
        return None
    grid = np.asarray(attention, dtype=np.float32)
    if grid.shape != (len(target_tokens), len(source_tokens)):
        return None
    grid = grid[:, (1 if tagged else 0):-1]
    source_words = _word_of_each(source_tokens[(1 if tagged else 0):-1])
    target_words = _word_of_each(target_tokens)
    if not source_words or source_words[-1] + 1 != len(source.split()) or target_words[-1] + 1 != len(text.split()):
        return None
    by_source = np.zeros((grid.shape[0], source_words[-1] + 1), dtype=np.float32)
    np.add.at(by_source, (slice(None), source_words), grid)
    reads = np.zeros((target_words[-1] + 1, by_source.shape[1]), dtype=np.float32)
    np.add.at(reads, target_words, by_source)
    return reads
