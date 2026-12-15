import threading
import time

import pytest

from translation_engine.admission import Slots
from translation_engine.errors import EngineError


def test_refuses_at_once_when_every_slot_is_busy():
    slots = Slots(1)
    with slots.take():
        with pytest.raises(EngineError) as raised:
            with slots.take():
                pass
    assert raised.value.code == "engine_full"


def test_an_urgent_request_waits_and_gets_the_next_free_slot_before_anyone_else():
    slots = Slots(1, urgent_wait_seconds=5)
    order = []
    holding = threading.Event()
    release = threading.Event()

    def worker():
        with slots.take():
            holding.set()
            release.wait(5)

    def urgent():
        with slots.take(urgent=True):
            order.append("urgent")

    first = threading.Thread(target=worker)
    first.start()
    holding.wait(5)
    waiting = threading.Thread(target=urgent)
    waiting.start()
    time.sleep(0.2)
    with pytest.raises(EngineError):
        with slots.take():
            order.append("other")
    release.set()
    first.join(5)
    waiting.join(5)
    assert order == ["urgent"]
    assert slots.free == 1


def test_an_urgent_request_gives_up_when_no_slot_frees_in_time():
    slots = Slots(1, urgent_wait_seconds=0.2)
    with slots.take():
        with pytest.raises(EngineError):
            with slots.take(urgent=True):
                pass
