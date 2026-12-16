import itertools
import types

import pytest

from translation_engine.capacity import MAX_THREADS_PER_SLOT, work_out
from translation_engine.models.batches import by_length, translate_in_turn

GIB = 1024**3


def test_the_production_container_of_8_cores_with_two_slots_uses_every_core_once():
    plan = work_out(cores=8, memory=int(3.5 * GIB), share=0.8, slots=2)
    assert (plan.slots, plan.threads_per_slot, plan.wanted_threads) == (2, 4, 0)
    assert plan.thread_budget == {"slots": 8, "total": 8, "cores": 8}
    assert plan.describe() == "8 cores, 3.5 GiB: 2 slots x 4 threads; 8 threads for 8 cores"


def test_slots_are_planned_with_four_threads_and_share_out_the_cores_left():
    assert (work_out(cores=8, memory=64 * GIB, share=0.8).slots, work_out(cores=8, memory=64 * GIB, share=0.8).threads_per_slot) == (2, 4)
    short = work_out(cores=32, memory=3 * GIB, share=0.8)
    assert (short.slots, short.threads_per_slot, short.batch_size) == (1, MAX_THREADS_PER_SLOT, 8)


def test_threads_fixed_by_hand_are_cut_to_fit_the_cores():
    plan = work_out(cores=8, memory=64 * GIB, share=0.8, slots=2, threads=8)
    assert (plan.threads_per_slot, plan.wanted_threads) == (4, 8)
    assert "ENGINE_THREADS_PER_SLOT=8 cut to fit the cores" in plan.describe()
    assert work_out(cores=8, memory=64 * GIB, share=0.8, slots=4, threads=2).threads_per_slot == 2


def test_slots_fixed_beyond_the_cores_are_told_in_the_log():
    plan = work_out(cores=2, memory=64 * GIB, share=0.8, slots=4)
    assert plan.thread_budget["total"] == 4 and "more threads than cores" in plan.describe()


@pytest.mark.parametrize(("cores", "gib", "slots"), list(itertools.product([1, 2, 4, 6, 8, 12, 16, 30], [2, 3.5, 8, 64], [0, 1, 2])))
def test_a_planned_engine_never_runs_more_threads_than_cores(cores: int, gib: float, slots: int):
    plan = work_out(cores=cores, memory=int(gib * GIB), share=0.8, slots=min(slots, cores))
    assert plan.thread_budget["total"] <= cores and plan.threads_per_slot >= 1


def test_the_texts_of_a_call_are_cut_into_batches_of_similar_length():
    tokens = [["a"] * 5, ["b"] * 1, ["c"] * 3, ["d"] * 9, ["e"] * 2]
    assert by_length(tokens, 6) == [[1, 4, 2], [0], [3]]
    assert by_length([], 6) == []


def test_a_call_hands_its_batches_over_one_at_a_time_and_gets_its_results_in_order():
    calls = []

    class Translator:
        def translate_batch(self, batch, **options):
            calls.append((len(batch), sum(len(one) for one in batch), options))
            return [types.SimpleNamespace(hypotheses=[[*options.get("target_prefix", [[]])[index], *row]]) for index, row in enumerate(batch)]

    tokens = [["x"] * length for length in (4, 1, 3, 2)]
    results = translate_in_turn(Translator(), tokens, 4, target_prefix=[["p0"], ["p1"], ["p2"], ["p3"]], beam_size=4)
    assert [result.hypotheses[0][0] for result in results] == ["p0", "p1", "p2", "p3"]
    assert [len(result.hypotheses[0]) - 1 for result in results] == [4, 1, 3, 2]
    assert all(options["max_batch_size"] == 0 and options["beam_size"] == 4 for _size, _tokens, options in calls)
    assert all(size_in_tokens <= 4 or size == 1 for size, size_in_tokens, _options in calls) and len(calls) == 3
