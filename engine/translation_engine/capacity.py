"""How much work the machine takes at once: slots, threads per slot and tokens per batch.

The figures come from the cores and the memory the container really has (its cgroup
limits, not the host's), unless the configuration fixes them. Every slot runs one batch
of the model at a time with its own team of threads: more slots than cores only make
them wait for each other, and fewer leave cores idle.

Every thread the engine starts is counted against the cores: `slots x threads_per_slot`
stays within them. Each model keeps one team of `threads_per_slot` threads per slot
(`inter_threads` and `intra_threads` of CTranslate2) and a call uses one team at a time, so
the slots bound the threads of every model together; the tokenizers run on one thread.

The memory of a translation grows with the tokens of the batch it runs: a model needs
about `token_memory_kb` for every token of a batch in flight (beam search keeps four
hypotheses of every sentence, with their caches). The tokens per batch are therefore cut
so that the weights plus `slots x batch tokens x token memory` stay within the memory
budget; a fixed number of tokens that does not fit is used, and the log says so.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

CGROUP = Path("/sys/fs/cgroup")
MEMINFO = Path("/proc/meminfo")
MODEL_MEMORY_BYTES = 1536 * 1024**2
TOKEN_MEMORY_BYTES = 512 * 1024
"""Memory per token of a batch in flight, when the models do not say."""
BASE_THREADS_PER_SLOT = 4
"""Threads a slot is planned with before the cores are shared out."""
MAX_THREADS_PER_SLOT = 8
"""Most threads a slot gets when the slots leave cores over."""
MAX_BATCH_TOKENS = 2048
"""Tokens per batch when the models do not say."""
MIN_BATCH_TOKENS = 256
"""Fewest tokens per batch the plan gives a slot before it plans one slot less: smaller
batches waste the cores."""
BATCH_STEP = 64
"""The tokens per batch are planned in steps of this many."""


@dataclass(frozen=True)
class Plan:
    """How the engine uses the machine."""

    cores: int
    memory_bytes: Optional[int]
    slots: int
    threads_per_slot: int
    batch_tokens: int
    """Most tokens per batch of every model; a model whose own batch is smaller keeps its own."""
    memory_budget_bytes: Optional[int]
    wanted_threads: int = 0
    """The threads per slot the configuration asked for when they had to be cut to fit the cores, else 0."""
    planned_bytes: int = 0
    """The memory the plan expects at its peak: the weights plus every slot with a full batch."""

    @property
    def thread_budget(self) -> dict[str, int]:
        """The threads of the slots and their total, against the cores.

        :returns: Threads of the slots, the total and the cores.
        """
        slots = self.slots * self.threads_per_slot
        return {"slots": slots, "total": slots, "cores": self.cores}

    @property
    def over_memory(self) -> bool:
        """Whether the slots and batches, fixed by hand, need more than the memory budget."""
        return bool(self.memory_budget_bytes and self.planned_bytes > self.memory_budget_bytes)

    def describe(self) -> str:
        """One line for the log.

        :returns: The description.
        """
        memory = f"{self.memory_bytes / 1024**3:.1f} GiB" if self.memory_bytes else "unknown memory"
        cut = f" (ENGINE_THREADS_PER_SLOT={self.wanted_threads} cut to fit the cores)" if self.wanted_threads else ""
        total = self.thread_budget["total"]
        over = "; more threads than cores: lower ENGINE_SLOTS" if total > self.cores else ""
        peak = ""
        if self.planned_bytes:
            peak = f"; up to {self.planned_bytes / 1024**3:.1f} GiB"
            if self.over_memory:
                peak += f", more than the budget of {self.memory_budget_bytes / 1024**3:.1f} GiB: lower ENGINE_SLOTS or ENGINE_BATCH_TOKENS"
        return f"{self.cores} cores, {memory}: {self.slots} slots x {self.threads_per_slot} threads{cut}; {total} threads for {self.cores} cores{over}{peak}"


def _read(path: Path) -> Optional[str]:
    try:
        return path.read_text(encoding="utf-8").strip()
    except OSError:
        return None


def available_cores(cgroup: Path = CGROUP) -> int:
    """Cores the container may use: its CPU quota when it has one, else the host's.

    :param cgroup: Root of the cgroup file system.
    :returns: Whole cores, at least one.
    """
    quota = _read(cgroup / "cpu.max")
    if quota and not quota.startswith("max"):
        limit, period = quota.split()
        return max(1, int(int(limit) / int(period)))
    return max(1, len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else os.cpu_count() or 1)


def memory_limit(cgroup: Path = CGROUP, meminfo: Path = MEMINFO) -> Optional[int]:
    """Memory the container may use: its limit when it has one, else the host's total.

    :param cgroup: Root of the cgroup file system.
    :param meminfo: The kernel's memory summary.
    :returns: Bytes, or None when it cannot be read.
    """
    limit = _read(cgroup / "memory.max")
    if limit and limit != "max":
        return int(limit)
    info = _read(meminfo)
    if info:
        for line in info.splitlines():
            if line.startswith("MemTotal:"):
                return int(line.split()[1]) * 1024
    return None


def work_out(cores: int, memory: Optional[int], share: float, slots: int = 0, threads: int = 0, batch_tokens: int = 0,
             model_bytes: int = MODEL_MEMORY_BYTES, token_bytes: int = TOKEN_MEMORY_BYTES, model_batch_tokens: int = MAX_BATCH_TOKENS) -> Plan:
    """The plan for a machine. Fixed values win, except threads per slot that do not fit the
    cores; the rest is worked out.

    Four threads per slot keep a CPU model busy with the largest batches the memory allows:
    on 8 cores, 2 slots of 4 threads with batches of 2048 tokens translated as many words
    per second as 4 slots of 2 threads or 8 of 1, each block in a third to a half of the
    time, with less memory. The slots are first planned with four threads each, or the
    cores when there are fewer; the memory left after the weights is then shared among the slots in
    tokens per batch, at most the batch of the models; while a slot would get fewer than
    `MIN_BATCH_TOKENS`, one slot less is planned. The slots finally share out the cores,
    at most eight threads each; threads fixed by hand are cut to that share when they do
    not fit.

    :param cores: Cores available.
    :param memory: Memory available, in bytes, if known.
    :param share: Part of the memory the engine may plan for.
    :param slots: Fixed number of slots, or 0.
    :param threads: Fixed threads per slot, or 0.
    :param batch_tokens: Fixed tokens per batch, or 0.
    :param model_bytes: Memory the weights of the models take, loaded once.
    :param token_bytes: Memory one token of a batch in flight takes, for the hungriest model.
    :param model_batch_tokens: The largest batch the models were measured with, in tokens.
    :returns: The plan.
    """
    budget = int(memory * share) if memory else None
    base = threads or max(1, min(BASE_THREADS_PER_SLOT, cores))
    room = (budget - model_bytes) if budget else None

    def fits(count: int) -> int:
        if room is None:
            return model_batch_tokens
        return max(0, room // max(1, count * token_bytes)) // BATCH_STEP * BATCH_STEP

    if not slots:
        slots = max(1, cores // base)
        while slots > 1 and fits(slots) < MIN_BATCH_TOKENS:
            slots -= 1
    tokens = batch_tokens or max(BATCH_STEP, min(model_batch_tokens, fits(slots)))
    share_of_cores = max(1, cores // slots)
    wanted = 0
    if not threads:
        threads = min(MAX_THREADS_PER_SLOT, share_of_cores)
    elif threads > share_of_cores:
        wanted, threads = threads, share_of_cores
    planned = model_bytes + slots * tokens * token_bytes if budget else 0
    return Plan(cores, memory, slots, threads, tokens, budget, wanted, planned)


def visible_processors() -> int:
    """Processors the threads of the engine may run on, as OpenMP counts them: the affinity
    of the process, which a cpuset narrows and a CPU quota does not.

    :returns: The processors, at least one.
    """
    return max(1, len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else os.cpu_count() or 1)


def openmp_warning(models: int, slots: int, threads: int, processors: int) -> Optional[str]:
    """What to tell when the teams of the models hold more threads than OpenMP sees processors.

    Every model keeps a team of `threads` threads per slot. When OpenMP counts more of its
    threads than processors, it stops spinning between the steps of a batch and its threads
    sleep and wake at every step: in a container pinned to 8 cores the engine then used 4.8 of
    them instead of 7.7. A CPU quota leaves every processor of the node visible and does not
    have this problem.

    :param models: Models loaded.
    :param slots: Slots of the plan.
    :param threads: Threads per slot.
    :param processors: Processors OpenMP sees.
    :returns: The warning, or None when the threads fit.
    """
    held = models * slots * threads
    if threads <= 1 or held <= processors:
        return None
    return (f"the {models} models hold {held} threads of OpenMP for {processors} visible processors, so they wait without spinning "
            f"and the cores stay partly idle: give the container a CPU quota instead of a set of cores, or set ENGINE_THREADS_PER_SLOT=1 "
            f"and ENGINE_SLOTS={processors}")


def plan(share: float, slots: int = 0, threads: int = 0, batch_tokens: int = 0, model_bytes: int = MODEL_MEMORY_BYTES,
         token_bytes: int = TOKEN_MEMORY_BYTES, model_batch_tokens: int = MAX_BATCH_TOKENS) -> Plan:
    """The plan for this machine.

    :param share: Part of the memory the engine may plan for.
    :param slots: Fixed number of slots, or 0.
    :param threads: Fixed threads per slot, or 0.
    :param batch_tokens: Fixed tokens per batch, or 0.
    :param model_bytes: Memory the weights of the models take, loaded once.
    :param token_bytes: Memory one token of a batch in flight takes, for the hungriest model.
    :param model_batch_tokens: The largest batch the models were measured with, in tokens.
    :returns: The plan.
    """
    return work_out(available_cores(), memory_limit(), share, slots, threads, batch_tokens, model_bytes, token_bytes, model_batch_tokens)
