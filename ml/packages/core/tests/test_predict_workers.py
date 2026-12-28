from __future__ import annotations

import asyncio
import threading

import pytest

from linearml_core.predict_workers import CapacityBusyError, PredictWorkers


def test_invalid_concurrency_raises() -> None:
    with pytest.raises(ValueError, match="concurrency must be positive"):
        PredictWorkers(0)
    with pytest.raises(ValueError, match="concurrency must be positive"):
        PredictWorkers(-2)


def test_run_returns_result_and_releases_slot_on_error() -> None:
    async def scenario() -> None:
        workers = PredictWorkers(1, thread_name_prefix="test-workers")
        try:
            assert await workers.run(lambda: 42, timeout=2.0) == 42
            with pytest.raises(KeyError, match="boom"):

                def fail() -> int:
                    raise KeyError("boom")

                await workers.run(fail, timeout=2.0)
            assert await workers.run(lambda: "recovered", timeout=2.0) == "recovered"
        finally:
            workers.close()

    asyncio.run(scenario())


def test_queued_execution_respects_concurrency() -> None:
    async def scenario() -> None:
        workers = PredictWorkers(2)
        gate = threading.Event()
        entered = 0
        max_seen = 0
        lock = threading.Lock()

        def task() -> int:
            nonlocal entered, max_seen
            with lock:
                entered += 1
                max_seen = max(max_seen, entered)
            gate.wait(timeout=2.0)
            with lock:
                entered -= 1
            return max_seen

        try:
            first = asyncio.create_task(workers.run(task, timeout=2.0))
            second = asyncio.create_task(workers.run(task, timeout=2.0))
            third = asyncio.create_task(workers.run(task, timeout=2.0))
            await asyncio.sleep(0.05)
            assert max_seen == 2
            gate.set()
            await asyncio.gather(first, second, third)
            assert max_seen == 2
        finally:
            gate.set()
            workers.close()

    asyncio.run(scenario())


def test_fail_fast_raises_capacity_busy_until_slot_frees() -> None:
    async def scenario() -> None:
        workers = PredictWorkers(1)
        started = threading.Event()
        release = threading.Event()

        def blocker() -> str:
            started.set()
            release.wait(timeout=2.0)
            return "done"

        try:
            inflight = asyncio.create_task(workers.run(blocker, timeout=2.0, fail_fast=True))
            await asyncio.to_thread(started.wait, 2.0)
            with pytest.raises(CapacityBusyError, match="busy"):
                await workers.run(lambda: "rejected", timeout=2.0, fail_fast=True)
            release.set()
            assert await inflight == "done"
            assert await workers.run(lambda: "ok", timeout=2.0, fail_fast=True) == "ok"
        finally:
            release.set()
            workers.close()

    asyncio.run(scenario())


def test_timeout_holds_slot_until_worker_exits() -> None:
    async def scenario() -> None:
        workers = PredictWorkers(1)
        started = threading.Event()
        release = threading.Event()

        def slow() -> str:
            started.set()
            release.wait(timeout=2.0)
            return "finished"

        try:
            with pytest.raises(TimeoutError):
                await workers.run(slow, timeout=0.05)
            await asyncio.to_thread(started.wait, 2.0)
            with pytest.raises(CapacityBusyError):
                await workers.run(lambda: "blocked", timeout=1.0, fail_fast=True)
            release.set()
            for _ in range(40):
                await asyncio.sleep(0.01)
                try:
                    result = await workers.run(lambda: "freed", timeout=1.0, fail_fast=True)
                    assert result == "freed"
                    return
                except CapacityBusyError:
                    continue
            raise AssertionError("slot was not released after timed-out worker finished")
        finally:
            release.set()
            workers.close()

    asyncio.run(scenario())
