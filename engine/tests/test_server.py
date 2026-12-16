import json
import threading
import urllib.error
import urllib.request

import pytest

from translation_engine.capacity import work_out
from translation_engine.catalogue import Catalogue
from translation_engine.config import EngineConfig
from translation_engine.engine import TranslationEngine
from translation_engine.server import serve

TOKEN = "t" * 40


@pytest.fixture()
def engine_url(tmp_path):
    config = EngineConfig(port=0, token=TOKEN, use_fake=True)
    plan = work_out(cores=2, memory=8 * 1024**3, share=0.8, slots=1, threads=1, batch_tokens=64)
    engine = TranslationEngine(plan, Catalogue.load("", tmp_path, 1, 1, 512, use_fake=True))
    ready = threading.Event()
    ready.set()
    server = serve(engine, config, ready)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}", engine
    server.shutdown()


def call(method, url, body=None, token=TOKEN):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            text = response.read().decode()
            return response.status, json.loads(text) if response.headers.get("Content-Type", "").startswith("application/json") else text
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read().decode() or "{}")


def test_health_is_open_and_the_rest_needs_the_token(engine_url):
    base, _engine = engine_url
    assert call("GET", f"{base}/engine/v1/health", token=None)[0] == 200
    assert call("GET", f"{base}/engine/v1/routes", token=None)[0] == 401
    status, routes = call("GET", f"{base}/engine/v1/routes")
    assert status == 200 and {"source": "es", "target": "en", "model": "fake", "score": 1.0} in routes["routes"]


def test_the_capacity_names_the_model_and_its_languages(engine_url):
    base, _engine = engine_url
    status, capacity = call("GET", f"{base}/engine/v1/capacity")
    assert status == 200 and capacity["slots"] == 1
    assert capacity["thread_budget"] == {"slots": 1, "total": 1, "cores": 2}
    assert (capacity["model"], capacity["models"], capacity["languages"]) == ("fake", ["fake"], ["en", "es", "fr", "it", "pt"])


def test_texts_are_translated_one_by_one(engine_url):
    base, _engine = engine_url
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": [{"text": "Hello world"}, {"text": ""}, {"text": "Bye"}]})
    assert status == 200
    assert body["items"] == ["es:Hello es:world", "", "es:Bye"]
    assert body["route"] == {"model": "fake", "score": 1.0}


def test_segments_are_translated_as_sentences_and_shared_back_keeping_their_count(engine_url):
    base, _engine = engine_url
    segments = [{"start_ms": 0, "end_ms": 1000, "text": "Good morning everyone,"}, {"start_ms": 1100, "end_ms": 2000, "text": "welcome to the course."}]
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "fr", "kind": "segments", "items": segments})
    assert status == 200
    assert body["items"] == ["fr:Good fr:morning fr:everyone,", "fr:welcome fr:to fr:the fr:course."]


def test_a_broken_result_is_translated_again_without_repetition(engine_url):
    base, engine = engine_url
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": [{"text": "a LOOP here"}]})
    assert status == 200 and body["items"] == ["es:a es:LOOP es:here"] and body["broken"] == 0
    assert engine.counters.retranslated == 1


def test_a_pair_without_route_is_refused(engine_url):
    base, _engine = engine_url
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "eu", "kind": "texts", "items": [{"text": "Hello"}]})
    assert status == 422 and body["code"] == "pair_unsupported"


def test_a_full_engine_refuses_at_once(engine_url):
    base, engine = engine_url
    with engine.slots.take():
        status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": [{"text": "Hello"}]})
    assert status == 429 and body["code"] == "engine_full"


def test_malformed_requests_are_refused(engine_url):
    base, _engine = engine_url
    assert call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "poems", "items": [{"text": "x"}]})[0] == 400
    assert call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "segments", "items": [{"text": "x", "start_ms": 5, "end_ms": 1}]})[0] == 400
    assert call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": []})[0] == 400


def test_a_text_that_stays_broken_is_left_empty_and_its_position_returned(engine_url):
    base, _engine = engine_url
    items = [{"text": "first sentence"}, {"text": "it is STUCK here"}, {"text": "it is STUCK again"}, {"text": "it is STUCK once more"}, {"text": "last one"}]
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": items})
    assert status == 200
    assert body["items"] == ["es:first es:sentence", "", "", "", "es:last es:one"]
    assert (body["broken"], body["broken_items"]) == (3, [1, 2, 3])


def test_broken_sentences_name_every_segment_they_cover(engine_url):
    base, _engine = engine_url
    segments = [
        {"start_ms": 0, "end_ms": 3000, "text": "Good morning everyone and welcome to this new lesson of the course."},
        {"start_ms": 3100, "end_ms": 5000, "text": "Today we are going to talk"},
        {"start_ms": 5100, "end_ms": 7000, "text": "about something that is STUCK in the decoder."},
        {"start_ms": 7100, "end_ms": 10000, "text": "Thank you very much for watching and see you in the next lesson."},
    ]
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "segments", "items": segments})
    assert status == 200
    assert body["broken_items"] == [1, 2] and body["items"][1:3] == ["", ""]
    assert body["items"][0] and body["items"][3]


def test_a_call_whose_every_text_is_broken_fails(engine_url):
    base, _engine = engine_url
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": [{"text": "STUCK one"}, {"text": ""}, {"text": "STUCK two"}]})
    assert status == 422 and body["code"] == "translation_broken"


def test_a_caller_that_keeps_broken_texts_gets_what_the_model_wrote_and_their_positions(engine_url):
    base, _engine = engine_url
    items = [{"text": "first sentence"}, {"text": "it is STUCK here"}, {"text": "last one"}]
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": items, "keep_broken": True})
    assert status == 200
    assert body["items"] == ["es:first es:sentence", " ".join(["again"] * 12), "es:last es:one"]
    assert (body["broken"], body["broken_items"]) == (1, [1])


def test_a_caller_that_keeps_broken_texts_gets_them_even_when_every_one_is_broken(engine_url):
    base, _engine = engine_url
    status, body = call("POST", f"{base}/engine/v1/translate", {"source": "en", "target": "es", "kind": "texts", "items": [{"text": "STUCK one"}, {"text": ""}, {"text": "STUCK two"}], "keep_broken": True})
    assert status == 200
    assert body["items"][1] == "" and body["items"][0] and body["items"][2]
    assert body["broken_items"] == [0, 2]
