import json
import sys
import types
from pathlib import Path

import pytest

from translation_engine.capacity import work_out
from translation_engine.catalogue import Catalogue, memory_of, read
from translation_engine.library import MODEL_NAMES, MULTILINGUAL, OPUS_MT
from translation_engine.models import weights


def test_the_default_engine_translates_between_five_languages_with_two_opus_mt_models(tmp_path: Path):
    catalogue = Catalogue.load("", tmp_path, 1, 1, 0)
    assert sorted(catalogue.models) == ["from_romance", "to_romance"]
    assert catalogue.languages() == ["en", "es", "fr", "it", "pt"]
    assert len(catalogue.routes) == 20
    assert catalogue.route("es", "en").model == "from_romance" and catalogue.route("en", "es").model == "to_romance"
    assert catalogue.models["to_romance"].batch_tokens == 2048


@pytest.mark.parametrize("name", list(MULTILINGUAL))
def test_a_many_to_many_model_translates_between_every_pair_of_its_languages(name: str, tmp_path: Path):
    catalogue = Catalogue.load("", tmp_path, 2, 3, 0, model=name, languages=("es", "de", "EN", "es"))
    assert list(catalogue.models) == [name]
    assert catalogue.languages() == ["de", "en", "es"] and len(catalogue.routes) == 6
    model = catalogue.models[name]
    assert (model.slots, model.threads, model.batch_tokens) == (2, 3, MULTILINGUAL[name]["batch_tokens"])
    assert Catalogue.load("", tmp_path, 1, 1, 256, model=name).models[name].batch_tokens == 256
    assert Catalogue.load("", tmp_path, 1, 1, 0, model=name).languages() == ["en", "es", "fr", "it", "pt"]


def test_an_unknown_model_is_refused_with_the_names_that_exist():
    with pytest.raises(ValueError, match="nllb-200-600m"):
        read(model="babel-fish")
    with pytest.raises(ValueError, match="at least two languages"):
        read(model="m2m100-418m", languages=("es",))
    assert MODEL_NAMES == ("opus-mt", "nllb-200-600m", "nllb-200-1.3b", "m2m100-418m", "m2m100-1.2b")


def test_a_routes_file_mixes_models_and_the_best_score_wins(tmp_path: Path):
    file = tmp_path / "routes.json"
    file.write_text(json.dumps({
        "models": [*OPUS_MT["models"], MULTILINGUAL["nllb-200-600m"]],
        "routes": [
            {"source": "es", "target": "en", "model": "from_romance", "score": 60.1},
            {"source": "es", "target": "en", "model": "nllb-200-600m", "score": 58.0},
            {"source": "es", "target": "de", "model": "nllb-200-600m", "score": 50.0},
        ],
    }), encoding="utf-8")
    catalogue = Catalogue.load(str(file), tmp_path, 1, 1, 0)
    assert catalogue.route("es", "en").model == "from_romance" and catalogue.route("es", "de").model == "nllb-200-600m"
    assert catalogue.route("de", "es") is None
    file.write_text(json.dumps({"models": [{"name": "x", "adapter": "magic"}], "routes": []}), encoding="utf-8")
    with pytest.raises(ValueError, match="Unknown adapter magic"):
        read(str(file))


def test_the_memory_of_the_models_bounds_the_tokens_in_flight():
    weights_bytes, token_bytes, batch = memory_of(read(model="nllb-200-1.3b"))
    entry = MULTILINGUAL["nllb-200-1.3b"]
    assert (weights_bytes, token_bytes, batch) == (entry["memory_mb"] * 1024**2, entry["token_memory_kb"] * 1024, entry["batch_tokens"])
    plan = work_out(16, 4 * 1024**3, 0.8, model_bytes=weights_bytes, token_bytes=token_bytes, model_batch_tokens=batch)
    assert not plan.over_memory and plan.planned_bytes <= plan.memory_budget_bytes
    weights_bytes, token_bytes, batch = memory_of(read())
    assert weights_bytes == sum(model["memory_mb"] for model in OPUS_MT["models"]) * 1024**2 and batch == 2048


def test_a_routes_file_written_before_the_memory_per_token_still_bounds_the_batch():
    old = {"name": "old", "adapter": "opus-mt", "memory_mb": 400, "slot_memory_mb": 512, "batch_tokens": 1024}
    assert memory_of({"models": [old], "routes": []}) == (400 * 1024**2, 512 * 1024, 1024)


def test_the_batch_of_each_model_is_cut_to_what_the_memory_allows(tmp_path: Path):
    catalogue = Catalogue.build(read(), tmp_path, 4, 2, 0, 1024)
    assert {model.batch_tokens for model in catalogue.models.values()} == {1024}
    assert Catalogue.build(read(model="nllb-200-1.3b"), tmp_path, 4, 2, 0, 4096).models["nllb-200-1.3b"].batch_tokens == MULTILINGUAL["nllb-200-1.3b"]["batch_tokens"]
    assert Catalogue.build(read(), tmp_path, 4, 2, 768, 512).models["to_romance"].batch_tokens == 768


def test_a_many_to_many_model_is_told_both_languages(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    seen = {}

    class Tokenizer:
        src_lang = ""

        def encode(self, text):
            return [self.src_lang, *text.split(), "</s>"]

        def convert_ids_to_tokens(self, ids):
            return list(ids)

        def convert_tokens_to_ids(self, tokens):
            return list(tokens)

        def decode(self, ids, skip_special_tokens):
            return " ".join(token.upper() for token in ids if token != "</s>")

        def get_lang_token(self, code):
            return f"__{code}__"

    class Translator:
        def __init__(self, path, device, compute_type, inter_threads, intra_threads):
            seen["loaded"] = (Path(path).name, compute_type, inter_threads, intra_threads)

        def translate_batch(self, tokens, **options):
            seen["tokens"], seen["options"] = tokens, options
            return [types.SimpleNamespace(hypotheses=[[options["target_prefix"][index][0], *row[1:]]]) for index, row in enumerate(tokens)]

    runtime = types.ModuleType("ctranslate2")
    runtime.Translator = Translator
    library = types.ModuleType("transformers")
    library.AutoTokenizer = types.SimpleNamespace(from_pretrained=lambda folder: seen.setdefault("tokenizer", Path(folder).name) and Tokenizer())
    monkeypatch.setitem(sys.modules, "ctranslate2", runtime)
    monkeypatch.setitem(sys.modules, "transformers", library)
    from translation_engine.models import multilingual

    fetched = []
    monkeypatch.setattr(multilingual, "fetch", lambda repository, revision, folder, patterns=None: fetched.append((repository, patterns)) or folder)
    nllb = Catalogue.load("", tmp_path, 2, 4, 0, model="nllb-200-600m").models["nllb-200-600m"]
    translated = nllb.translate(["hola mundo", "adiós"], "es", "en", avoid_repetition=True)
    assert seen["loaded"] == ("nllb-200-600m", "int8", 2, 4) and seen["tokenizer"] == "tokenizer"
    assert fetched == [("JustFrederik/nllb-200-distilled-600M-ct2-int8", None), ("facebook/nllb-200-distilled-600M", ["*.json", "*.model", "*.txt"])]
    assert seen["tokens"] == [["spa_Latn", "adiós", "</s>"], ["spa_Latn", "hola", "mundo", "</s>"]]
    assert seen["options"]["target_prefix"] == [["eng_Latn"], ["eng_Latn"]]
    assert seen["options"]["max_batch_size"] == 0 and seen["options"]["no_repeat_ngram_size"] == 3
    assert [one.text for one in translated] == ["HOLA MUNDO", "ADIÓS"] and translated[0].reads is None
    with pytest.raises(ValueError, match="has no code for xx"):
        nllb.translate(["hola"], "es", "xx", avoid_repetition=False)
    m2m = Catalogue.load("", tmp_path, 1, 1, 0, model="m2m100-418m").models["m2m100-418m"]
    m2m.translate(["hola"], "es", "fr", avoid_repetition=False)
    assert seen["tokens"][0][0] == "es" and seen["options"]["target_prefix"] == [["__fr__"]] and seen["options"]["no_repeat_ngram_size"] == 0


def test_weights_already_at_their_revision_are_not_fetched_again(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    calls = []
    hub = types.ModuleType("huggingface_hub")
    hub.snapshot_download = lambda repository, revision, local_dir, allow_patterns: calls.append(revision) or Path(local_dir).mkdir(parents=True, exist_ok=True)
    monkeypatch.setitem(sys.modules, "huggingface_hub", hub)
    weights.fetch("example/model", "a" * 40, tmp_path / "model")
    weights.fetch("example/model", "a" * 40, tmp_path / "model")
    assert calls == ["a" * 40]


def test_a_language_the_model_does_not_translate_is_refused_before_starting(tmp_path: Path):
    with pytest.raises(ValueError, match="has no code for xx"):
        Catalogue.load("", tmp_path, 1, 1, 0, model="nllb-200-600m", languages=("es", "xx"))
    with pytest.raises(ValueError, match="does not translate xx"):
        Catalogue.load("", tmp_path, 1, 1, 0, model="m2m100-418m", languages=("es", "xx"))
    assert Catalogue.load("", tmp_path, 1, 1, 0, model="m2m100-418m", languages=("es", "zu")).route("zu", "es") is not None
