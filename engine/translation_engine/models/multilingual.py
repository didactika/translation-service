"""Many-to-many models run by CTranslate2: NLLB-200 and M2M100.

One model translates between any two of its languages. The source language is given to
the tokenizer and the target language as the first token of the translation. The weights
come already converted to CTranslate2 from one repository and the tokenizer from the
repository of the original model, both at exact revisions.

These models do not return what they looked at while writing each word, so a translated
sentence is shared among its segments by length (see `text.py`).
"""

import threading
from pathlib import Path

from ..text import Translation
from .batches import translate_in_turn
from .weights import fetch

BEAM_SIZE = 4
MAX_DECODING_LENGTH = 256
NO_REPEAT_NGRAM_SIZE = 3

NLLB_TAGS = {
    "ar": "arb_Arab", "bg": "bul_Cyrl", "ca": "cat_Latn", "cs": "ces_Latn", "da": "dan_Latn", "de": "deu_Latn", "el": "ell_Grek",
    "en": "eng_Latn", "es": "spa_Latn", "et": "est_Latn", "eu": "eus_Latn", "fi": "fin_Latn", "fr": "fra_Latn", "gl": "glg_Latn",
    "he": "heb_Hebr", "hi": "hin_Deva", "hr": "hrv_Latn", "hu": "hun_Latn", "id": "ind_Latn", "it": "ita_Latn", "ja": "jpn_Jpan",
    "ko": "kor_Hang", "lt": "lit_Latn", "lv": "lvs_Latn", "nl": "nld_Latn", "no": "nob_Latn", "pl": "pol_Latn", "pt": "por_Latn",
    "ro": "ron_Latn", "ru": "rus_Cyrl", "sk": "slk_Latn", "sl": "slv_Latn", "sv": "swe_Latn", "th": "tha_Thai", "tr": "tur_Latn",
    "uk": "ukr_Cyrl", "vi": "vie_Latn", "zh": "zho_Hans",
}


M2M100_LANGUAGES = frozenset(
    "af am ar ast az ba be bg bn br bs ca ceb cs cy da de el en es et fa ff fi fr fy ga gd gl gu ha he hi hr ht hu hy id ig ilo is it ja jv "
    "ka kk km kn ko lb lg ln lo lt lv mg mk ml mn mr ms my ne nl no ns oc or pa pl ps pt ro ru sd si sk sl so sq sr ss su sv sw ta th tl tn "
    "tr uk ur uz vi wo xh yi yo zh zu".split()
)


class MultilingualModel:
    """See the module."""

    def __init__(self, name: str, scheme: str, repository: str, revision: str, tokenizer_repository: str, tokenizer_revision: str,
                 tags: dict[str, str], model_dir: Path, slots: int, threads: int, batch_tokens: int) -> None:
        """
        :param name: Name in the catalogue.
        :param scheme: `nllb` or `m2m100`: how the model is told the languages.
        :param repository: Hugging Face repository of the model converted to CTranslate2.
        :param revision: Exact revision.
        :param tokenizer_repository: Repository of the original model, for its tokenizer.
        :param tokenizer_revision: Exact revision of the tokenizer.
        :param tags: Language code to the code the model uses, for languages not in the built-in table.
        :param model_dir: Where the weights are kept.
        :param slots: Translations that may run at once, each with a team of `threads` of its own
            (`inter_threads` of CTranslate2); a call uses one team at a time (see `batches.py`).
        :param threads: Threads per translation (`intra_threads` of CTranslate2).
        :param batch_tokens: Tokens per batch.
        """
        if scheme not in ("nllb", "m2m100"):
            raise ValueError(f"Unknown scheme {scheme} in the model {name}; the schemes are nllb and m2m100")
        self.name = name
        self.scheme = scheme
        self.repository = repository
        self.revision = revision
        self.tokenizer_repository = tokenizer_repository
        self.tokenizer_revision = tokenizer_revision
        self.tags = {**(NLLB_TAGS if scheme == "nllb" else {}), **tags}
        self.model_dir = model_dir
        self.slots = slots
        self.threads = threads
        self.batch_tokens = batch_tokens
        self._lock = threading.Lock()
        self._tokenizing = threading.Lock()
        self._bundle = None

    def load(self) -> None:
        """Fetches the model and its tokenizer when needed and loads them."""
        with self._lock:
            if self._bundle is not None:
                return
            import ctranslate2
            from transformers import AutoTokenizer

            folder = fetch(self.repository, self.revision, self.model_dir / self.name)
            tokenizer_folder = fetch(self.tokenizer_repository, self.tokenizer_revision, self.model_dir / self.name / "tokenizer", ["*.json", "*.model", "*.txt"])
            translator = ctranslate2.Translator(str(folder), device="cpu", compute_type="int8", inter_threads=self.slots, intra_threads=self.threads)
            self._bundle = (translator, AutoTokenizer.from_pretrained(str(tokenizer_folder)))

    def tag(self, language: str) -> str:
        """The code the model uses for a language.

        :param language: The language code of the service (`es`).
        :returns: The code of the model (`spa_Latn` for NLLB, `es` for M2M100).
        :raises ValueError: When the model has no code for it.
        """
        if self.scheme == "m2m100":
            code = self.tags.get(language, language)
            if code not in M2M100_LANGUAGES:
                raise ValueError(f"The model {self.name} does not translate {language}")
            return code
        if language not in self.tags:
            raise ValueError(f"The model {self.name} has no code for {language}; add it to the `tags` of the model in a routes file")
        return self.tags[language]

    def translate(self, texts: list[str], source: str, target: str, avoid_repetition: bool) -> list[Translation]:
        """See :class:`..protocols.TranslationModel`."""
        self.load()
        translator, tokenizer = self._bundle
        with self._tokenizing:
            tokenizer.src_lang = self.tag(source)
            tokens = [tokenizer.convert_ids_to_tokens(tokenizer.encode(text)) for text in texts]
            first = self.tag(target) if self.scheme == "nllb" else tokenizer.get_lang_token(self.tag(target))
        results = translate_in_turn(translator, tokens, self.batch_tokens, target_prefix=[[first]] * len(tokens), beam_size=BEAM_SIZE,
                                    max_decoding_length=MAX_DECODING_LENGTH,
                                    no_repeat_ngram_size=NO_REPEAT_NGRAM_SIZE if avoid_repetition else 0)
        return [Translation(tokenizer.decode(tokenizer.convert_tokens_to_ids(result.hypotheses[0][1:]), skip_special_tokens=True)) for result in results]
