"""Bound inference work by its running threads, even after clients time out."""

import asyncio
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import suppress
from typing import TypeVar

__all__ = ["CapacityBusyError", "PredictWorkers"]

T = TypeVar("T")


class CapacityBusyError(RuntimeError):
    """All worker slots are occupied."""


class PredictWorkers:
    def __init__(self, concurrency: int, *, thread_name_prefix: str = "linearml-predict") -> None:
        if concurrency < 1:
            raise ValueError("concurrency must be positive")
        self._slots = asyncio.Semaphore(concurrency)
        self._executor = ThreadPoolExecutor(
            max_workers=concurrency, thread_name_prefix=thread_name_prefix
        )

    async def run(
        self, work: Callable[[], T], *, timeout: float | None, fail_fast: bool = False
    ) -> T:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout if timeout is not None else None
        if fail_fast:
            if self._slots.locked():
                raise CapacityBusyError("worker capacity is busy")
            await self._slots.acquire()
        else:
            await asyncio.wait_for(self._slots.acquire(), timeout=timeout)
        try:
            if deadline is not None and loop.time() >= deadline:
                raise TimeoutError
            worker = self._executor.submit(work)
        except BaseException:
            self._slots.release()
            raise

        def release_slot(_done: Future[T]) -> None:
            with suppress(RuntimeError):
                loop.call_soon_threadsafe(self._slots.release)

        def consume_exception(done: asyncio.Future[T]) -> None:
            if not done.cancelled():
                done.exception()

        worker.add_done_callback(release_slot)
        wrapped = asyncio.wrap_future(worker, loop=loop)
        wrapped.add_done_callback(consume_exception)
        remaining = deadline - loop.time() if deadline is not None else None
        return await asyncio.wait_for(asyncio.shield(wrapped), timeout=remaining)

    def close(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)
