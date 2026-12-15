"""Admission control: the engine takes only the work that fits.

There are as many slots as the plan of the machine allows. A request that finds no free
slot is refused at once with 429 and a `Retry-After`, and the control plane puts the job
back in its queue without spending an attempt: work waits in the queue, never in the
memory of the engine.

An urgent request (`X-Engine-Priority: urgent`, a translation someone waits for through
the API) waits up to `ENGINE_URGENT_WAIT_SECONDS` for a slot instead, and while one waits
no other request takes a slot that frees up: the next free slot is the urgent one's.
"""

import threading
from contextlib import contextmanager
from typing import Iterator

from .errors import EngineError


class Slots:
    """See the module."""

    def __init__(self, count: int, urgent_wait_seconds: float = 0.0) -> None:
        """
        :param count: How many tasks may run at once.
        :param urgent_wait_seconds: How long an urgent request waits for a slot.
        """
        self.count = count
        self.urgent_wait_seconds = urgent_wait_seconds
        self._semaphore = threading.BoundedSemaphore(count)
        self._busy = 0
        self._urgent_waiting = 0
        self._lock = threading.Lock()

    @contextmanager
    def take(self, urgent: bool = False) -> Iterator[None]:
        """Holds a slot while the block runs.

        :param urgent: Wait for a slot, ahead of every other request, instead of being refused.
        :raises EngineError: 429 `engine_full` when no slot is free (for an urgent request,
            when none freed up in time).
        """
        if urgent:
            with self._lock:
                self._urgent_waiting += 1
            try:
                acquired = self._semaphore.acquire(timeout=self.urgent_wait_seconds) if self.urgent_wait_seconds > 0 else self._semaphore.acquire(blocking=False)
            finally:
                with self._lock:
                    self._urgent_waiting -= 1
        else:
            with self._lock:
                someone_urgent = self._urgent_waiting > 0
            acquired = not someone_urgent and self._semaphore.acquire(blocking=False)
        if not acquired:
            raise EngineError(429, "engine_full", "Every slot is busy", retryable=True)
        with self._lock:
            self._busy += 1
        try:
            yield
        finally:
            with self._lock:
                self._busy -= 1
            self._semaphore.release()

    @property
    def free(self) -> int:
        """Slots free now."""
        with self._lock:
            return self.count - self._busy
