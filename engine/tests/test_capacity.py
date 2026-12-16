import itertools
import types

import pytest

from translation_engine.capacity import BATCH_STEP, MAX_THREADS_PER_SLOT, MIN_BATCH_TOKENS, openmp_warning, work_out
from translation_engine.catalogue import memory_of, read
from translation_engine.models.batches import by_length, translate_in_turn

GIB = 1024**3
MIB = 1024**2


def test_the_production_container_of_8_cores_plans_two_slots_of_four_threads_with_whole_batches():
    weights, token, batch = memory_of(read())
    plan = work_out(cores=8, memory=3584 * MIB, share=0.8, model_bytes=weights, token_bytes=token, model_batch_tokens=batch)
    assert (plan.slots, plan.threads_per_slot, plan.wanted_threads, plan.batch_tokens) == (2, 4, 0, batch)
    assert plan.thread_budget == {"slots": 8, "total": 8, "cores": 8}
    assert plan.planned_bytes <= plan.memory_budget_bytes and not plan.over_memory
    assert plan.describe() == "8 cores, 3.5 GiB: 2 slots x 4 threads; 8 threads for 8 cores; up to 2.3 GiB"


def test_slots_and_batches_fixed_beyond_the_memory_are_told_in_the_log():
    weights, token, batch = memory_of(read())
    plan = work_out(cores=8, memory=3584 * MIB, share=0.8, slots=4, batch_tokens=2048, model_bytes=weights, token_bytes=token, model_batch_tokens=batch)
    assert (plan.slots, plan.threads_per_slot, plan.batch_tokens) == (4, 2, 2048)
    assert plan.over_memory and "lower ENGINE_SLOTS or ENGINE_BATCH_TOKENS" in plan.describe()


def test_fixed_slots_get_the_tokens_the_memory_leaves_them():
    weights, token, batch = memory_of(read())
    four = work_out(cores=8, memory=3584 * MIB, share=0.8, slots=4, model_bytes=weights, token_bytes=token, model_batch_tokens=batch)
    eight = work_out(cores=8, memory=3584 * MIB, share=0.8, slots=8, model_bytes=weights, token_bytes=token, model_batch_tokens=batch)
    assert (four.threads_per_slot, four.batch_tokens, eight.threads_per_slot, eight.batch_tokens) == (2, 1280, 1, 640)
    assert not four.over_memory and not eight.over_memory
    assert work_out(cores=8, memory=64 * GIB, share=0.8, model_bytes=weights, token_bytes=token, model_batch_tokens=batch).batch_tokens == batch


def test_slots_are_planned_with_four_threads_and_fewer_when_the_memory_is_short():
    assert (work_out(cores=8, memory=64 * GIB, share=0.8).slots, work_out(cores=8, memory=64 * GIB, share=0.8).threads_per_slot) == (2, 4)
    assert (work_out(cores=2, memory=64 * GIB, share=0.8).slots, work_out(cores=2, memory=64 * GIB, share=0.8).threads_per_slot) == (1, 2)
    short = work_out(cores=32, memory=3 * GIB, share=0.8)
    assert short.slots < 8 and short.batch_tokens >= MIN_BATCH_TOKENS and not short.over_memory
    assert short.threads_per_slot == min(MAX_THREADS_PER_SLOT, 32 // short.slots)
    tiny = work_out(cores=8, memory=2 * GIB, share=0.8)
    assert tiny.slots == 1 and tiny.batch_tokens >= BATCH_STEP


def test_threads_fixed_by_hand_are_cut_to_fit_the_cores():
    plan = work_out(cores=8, memory=64 * GIB, share=0.8, slots=2, threads=8)
    assert (plan.threads_per_slot, plan.wanted_threads) == (4, 8)
    assert "ENGINE_THREADS_PER_SLOT=8 cut to fit the cores" in plan.describe()
    assert work_out(cores=8, memory=64 * GIB, share=0.8, slots=4, threads=2).threads_per_slot == 2
    assert work_out(cores=8, memory=64 * GIB, share=0.8, threads=2).slots == 4


def test_slots_fixed_beyond_the_cores_are_told_in_the_log():
    plan = work_out(cores=2, memory=64 * GIB, share=0.8, slots=4)
    assert plan.thread_budget["total"] == 4 and "more threads than cores" in plan.describe()


@pytest.mark.parametrize(("cores", "gib", "slots"), list(itertools.product([1, 2, 4, 6, 8, 12, 16, 30], [2, 3.5, 8, 64], [0, 1, 2])))
def test_a_planned_engine_never_runs_more_threads_than_cores_nor_plans_more_than_its_memory(cores: int, gib: float, slots: int):
    weights, token, batch = memory_of(read())
    plan = work_out(cores=cores, memory=int(gib * GIB), share=0.8, slots=min(slots, cores), model_bytes=weights, token_bytes=token, model_batch_tokens=batch)
    assert plan.thread_budget["total"] <= cores and plan.threads_per_slot >= 1
    assert plan.batch_tokens % BATCH_STEP == 0 and plan.batch_tokens <= batch
    assert not plan.over_memory or plan.batch_tokens == BATCH_STEP


def test_a_container_pinned_to_fewer_processors_than_the_threads_of_the_models_is_told():
    assert openmp_warning(models=2, slots=2, threads=4, processors=30) is None
    assert openmp_warning(models=1, slots=2, threads=4, processors=8) is None
    assert openmp_warning(models=2, slots=8, threads=1, processors=8) is None
    warning = openmp_warning(models=2, slots=2, threads=4, processors=8)
    assert warning is not None and "16 threads of OpenMP for 8 visible processors" in warning and "ENGINE_SLOTS=8" in warning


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
