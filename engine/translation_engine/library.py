"""The models the engine knows without being given a routes file.

`ENGINE_MODEL` picks one of these by name. `opus-mt` is a pair of models with fixed
routes between English, Spanish, Portuguese, French and Italian. The others are
many-to-many models: one model translates between every pair of the languages listed in
`ENGINE_LANGUAGES`. `memory_mb` is what the process takes once the model is loaded,
`token_memory_kb` what every token of a batch in flight adds while it is translated, and
`batch_tokens` the largest batch the model is given; all three were measured in the engine
(see the study of efficiency in the documentation).

A routes file (`ROUTES_FILE`) replaces this list: it can mix models and give each route
the score it got, and the best score wins.
"""

DEFAULT_MODEL = "opus-mt"
DEFAULT_LANGUAGES = ("en", "es", "fr", "it", "pt")

ROMANCE_TAGS = {"es": "spa", "pt": "por", "fr": "fra", "it": "ita", "en": "eng", "de": "deu"}

OPUS_MT = {
    "models": [
        {"name": "to_romance", "adapter": "opus-mt", "repository": "Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc",
         "revision": "1159ef376d48fd8d4a11b88917e7a8a1022beb6f", "tags": ROMANCE_TAGS, "memory_mb": 384, "token_memory_kb": 400, "batch_tokens": 2048},
        {"name": "from_romance", "adapter": "opus-mt", "repository": "Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa",
         "revision": "4bcdcc2580bef62cae46ec574655c22219f3aaf3", "tags": ROMANCE_TAGS, "memory_mb": 384, "token_memory_kb": 400, "batch_tokens": 2048},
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


def _multilingual(name: str, scheme: str, repository: str, revision: str, tokenizer: str, tokenizer_revision: str,
                  memory_mb: int, token_memory_kb: int, batch_tokens: int) -> dict:
    return {
        "name": name, "adapter": "multilingual", "scheme": scheme, "repository": repository, "revision": revision,
        "tokenizer": {"repository": tokenizer, "revision": tokenizer_revision},
        "memory_mb": memory_mb, "token_memory_kb": token_memory_kb, "batch_tokens": batch_tokens,
    }


MULTILINGUAL = {
    "nllb-200-600m": _multilingual("nllb-200-600m", "nllb", "JustFrederik/nllb-200-distilled-600M-ct2-int8", "302d78f00e6fdb50a1064059df7c392b735e9d05",
                                   "facebook/nllb-200-distilled-600M", "f8d333a098d19b4fd9a8b18f94170487ad3f821d", 896, 1024, 1024),
    "nllb-200-1.3b": _multilingual("nllb-200-1.3b", "nllb", "OpenNMT/nllb-200-distilled-1.3B-ct2-int8", "70f572adafa4794890ce7826156a4209717855af",
                                   "facebook/nllb-200-distilled-1.3B", "7be3e24664b38ce1cac29b8aeed6911aa0cf0576", 1664, 1536, 512),
    "m2m100-418m": _multilingual("m2m100-418m", "m2m100", "jncraton/m2m100_418M-ct2-int8", "7c1b2620a4e58dacecbd8bf89cfd6da7eb9eb7b0",
                                 "facebook/m2m100_418M", "55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636", 640, 800, 1024),
    "m2m100-1.2b": _multilingual("m2m100-1.2b", "m2m100", "jncraton/m2m100_1.2B-ct2-int8", "e50078df6be13a88592b70ea42f4d74c2082e448",
                                 "facebook/m2m100_1.2B", "7b36184180524c1a1bbfa37f120a608046250b98", 1408, 1536, 512),
}

MODEL_NAMES = (DEFAULT_MODEL, *MULTILINGUAL)

FAKE = {
    "models": [{"name": "fake", "adapter": "fake", "memory_mb": 0, "token_memory_kb": 0}],
    "routes": [{"source": source, "target": target, "model": "fake", "score": 1.0}
               for source in DEFAULT_LANGUAGES for target in DEFAULT_LANGUAGES if source != target],
}


def built_in(model: str = "", languages: tuple[str, ...] = ()) -> dict:
    """The models and routes of a built-in choice.

    :param model: `opus-mt`, or the name of a many-to-many model; empty for the default.
    :param languages: The languages a many-to-many model translates between; the usual five when empty.
    :returns: The catalogue, in the shape of a routes file.
    :raises ValueError: When the name is unknown.
    """
    name = model or DEFAULT_MODEL
    if name == DEFAULT_MODEL:
        return OPUS_MT
    if name not in MULTILINGUAL:
        raise ValueError(f"ENGINE_MODEL is '{name}', which is not a model of the engine. The models are: {', '.join(MODEL_NAMES)}")
    codes = tuple(dict.fromkeys(code.lower() for code in (languages or DEFAULT_LANGUAGES)))
    if len(codes) < 2:
        raise ValueError("ENGINE_LANGUAGES must name at least two languages")
    return {
        "models": [MULTILINGUAL[name]],
        "routes": [{"source": source, "target": target, "model": name, "score": None} for source in codes for target in codes if source != target],
    }
