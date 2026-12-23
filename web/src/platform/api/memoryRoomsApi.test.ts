/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformFetchResult }));

import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  clearMemoryRoomCache,
  flushMemoryRoomCacheAudienceInvalidation,
  memoryRoomCacheAudience,
  pullMemoryRoom,
  setMemoryRoomCacheAudience,
  subscribeMemoryRoomCacheInvalidation,
} from './memoryRoomsApi';

const payload = {
  itemId: 'two-sum-sorted',
  spec: { id: 'two-sum-sorted' },
  summary: { id: 'two-sum-sorted' },
  referencedLexicon: { version: 'v2.0', settings: [], beacons: [], props: [], characters: [] },
};

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
  setMemoryRoomCacheAudience('owner-a:pro', runtime);
  clearMemoryRoomCache(runtime);
  platformFetchResult.mockReset();
});

describe('pullMemoryRoom', () => {
  it('keeps only a short per-item successful response', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: payload });

    await pullMemoryRoom('two-sum-sorted', undefined, runtime);
    await pullMemoryRoom('two-sum-sorted', undefined, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    expect(platformFetchResult).toHaveBeenCalledWith('/api/learn/memory-rooms/two-sum-sorted', {});
  });

  it('reuses a completed prefetch for an abortable room view', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: payload });

    await pullMemoryRoom('two-sum-sorted', undefined, runtime);
    const controller = new AbortController();
    await expect(
      pullMemoryRoom('two-sum-sorted', controller.signal, runtime),
    ).resolves.toMatchObject({
      ok: true,
      data: payload,
    });

    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('reuses a successful abortable room view', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: payload });

    await pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);
    await pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('shares an unfinished prefetch while letting the room view abort its wait', async () => {
    let settlePrefetch!: (result: {
      ok: true;
      status: number;
      data: typeof payload & { source: string };
    }) => void;
    platformFetchResult.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settlePrefetch = resolve;
        }),
    );

    const prefetch = pullMemoryRoom('two-sum-sorted', undefined, runtime);
    const controller = new AbortController();
    const view = pullMemoryRoom('two-sum-sorted', controller.signal, runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    controller.abort();
    await expect(view).resolves.toMatchObject({ ok: false, reason: 'aborted' });
    settlePrefetch({ ok: true, status: 200, data: { ...payload, source: 'prefetch' } });
    await prefetch;

    await expect(pullMemoryRoom('two-sum-sorted', undefined, runtime)).resolves.toMatchObject({
      data: { source: 'prefetch' },
    });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('delivers an unfinished prefetch to a view that stays open', async () => {
    let settlePrefetch!: (result: { ok: true; status: number; data: typeof payload }) => void;
    platformFetchResult.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settlePrefetch = resolve;
        }),
    );

    const prefetch = pullMemoryRoom('two-sum-sorted', undefined, runtime);
    const view = pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);
    settlePrefetch({ ok: true, status: 200, data: payload });

    await expect(view).resolves.toMatchObject({ ok: true, data: payload });
    await prefetch;
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('does not cache a signaled response after its caller aborts', async () => {
    let settle!: (result: { ok: true; status: number; data: typeof payload }) => void;
    platformFetchResult
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            settle = resolve;
          }),
      )
      .mockResolvedValueOnce({ ok: true, status: 200, data: payload });

    const controller = new AbortController();
    const cancelled = pullMemoryRoom('two-sum-sorted', controller.signal, runtime);
    controller.abort();
    settle({ ok: true, status: 200, data: payload });
    await cancelled;
    await pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('does not repopulate the cache after it is cleared during a request', async () => {
    let settle!: (result: { ok: true; status: number; data: typeof payload }) => void;
    platformFetchResult
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            settle = resolve;
          }),
      )
      .mockResolvedValueOnce({ ok: true, status: 200, data: payload });

    const stale = pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);
    clearMemoryRoomCache(runtime);
    settle({ ok: true, status: 200, data: payload });
    await stale;
    await pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('does not repopulate the cache after an audience round trip', async () => {
    let settle!: (result: { ok: true; status: number; data: typeof payload }) => void;
    platformFetchResult
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            settle = resolve;
          }),
      )
      .mockResolvedValueOnce({ ok: true, status: 200, data: payload });

    const stale = pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);
    setMemoryRoomCacheAudience('owner-b:pro', runtime);
    setMemoryRoomCacheAudience('owner-a:pro', runtime);
    settle({ ok: true, status: 200, data: payload });
    await stale;
    await pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('evicts older rooms after the recent room limit', async () => {
    platformFetchResult.mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      data: { ...payload, itemId: url.split('/').at(-1) },
    }));

    for (let index = 0; index < 17; index += 1) {
      await pullMemoryRoom(`room-${index}`, undefined, runtime);
    }
    await pullMemoryRoom('room-16', undefined, runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(17);

    await pullMemoryRoom('room-0', undefined, runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(18);
  });

  it('does not let an old failure evict a newer room response', async () => {
    let settleFirst!: (result: { ok: false; status: number; error: string }) => void;
    platformFetchResult
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            settleFirst = resolve;
          }),
      )
      .mockResolvedValue({ ok: true, status: 200, data: payload });

    const stale = pullMemoryRoom('two-sum-sorted', undefined, runtime);
    clearMemoryRoomCache(runtime);
    await pullMemoryRoom('two-sum-sorted', undefined, runtime);
    settleFirst({ ok: false, status: 503, error: 'unavailable' });
    await stale;
    await pullMemoryRoom('two-sum-sorted', undefined, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('does not cache an empty success as a missing room', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 204, data: null });

    await expect(pullMemoryRoom('two-sum-sorted', undefined, runtime)).resolves.toMatchObject({
      ok: false,
      error: 'Response was empty — please try again',
    });
    await pullMemoryRoom('two-sum-sorted', undefined, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('does not cache entitlement or availability failures', async () => {
    platformFetchResult.mockResolvedValue({ ok: false, status: 402, error: 'upgrade required' });

    await pullMemoryRoom('two-sum-sorted', undefined, runtime);
    await pullMemoryRoom('two-sum-sorted', undefined, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('drops paid data when the audience changes', async () => {
    platformFetchResult
      .mockResolvedValueOnce({ ok: true, status: 200, data: { ...payload, owner: 'a' } })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { ...payload, owner: 'b' } })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { ...payload, owner: 'a-new' } });
    await expect(pullMemoryRoom('two-sum-sorted', undefined, runtime)).resolves.toMatchObject({
      data: { owner: 'a' },
    });

    setMemoryRoomCacheAudience('owner-b:pro', runtime);
    await expect(pullMemoryRoom('two-sum-sorted', undefined, runtime)).resolves.toMatchObject({
      data: { owner: 'b' },
    });
    setMemoryRoomCacheAudience('owner-a:pro', runtime);
    await expect(pullMemoryRoom('two-sum-sorted', undefined, runtime)).resolves.toMatchObject({
      data: { owner: 'a-new' },
    });

    expect(platformFetchResult).toHaveBeenCalledTimes(3);
  });

  it('does not retain an aborted response after the audience changes', async () => {
    let settleFirst!: (result: { ok: true; status: number; data: typeof payload }) => void;
    platformFetchResult
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            settleFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({ ok: true, status: 200, data: { ...payload, owner: 'b' } });

    const controller = new AbortController();
    const stale = pullMemoryRoom('two-sum-sorted', controller.signal, runtime);
    controller.abort();
    setMemoryRoomCacheAudience('owner-b:pro', runtime);
    settleFirst({ ok: true, status: 200, data: payload });
    await stale;
    await pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('keeps one room GET when a caller aborts and another joins before the flight is dropped', async () => {
    let requestSignal: AbortSignal | undefined;
    let settle!: (result: { ok: true; status: number; data: typeof payload }) => void;
    platformFetchResult.mockImplementationOnce((_url: string, init?: { signal?: AbortSignal }) => {
      requestSignal = init?.signal;
      return new Promise((resolve) => {
        settle = resolve;
      });
    });

    const leaving = new AbortController();
    const left = pullMemoryRoom('two-sum-sorted', leaving.signal, runtime);
    leaving.abort();
    const staying = new AbortController();
    const stayed = pullMemoryRoom('two-sum-sorted', staying.signal, runtime);

    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    expect(requestSignal?.aborted).toBe(false);
    settle({ ok: true, status: 200, data: payload });
    await expect(left).resolves.toMatchObject({ ok: false, reason: 'aborted' });
    await expect(stayed).resolves.toMatchObject({ ok: true, data: payload });
    await expect(pullMemoryRoom('two-sum-sorted', undefined, runtime)).resolves.toMatchObject({
      ok: true,
    });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('masks the audience synchronously and invalidates dependents only after commit', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeMemoryRoomCacheInvalidation(listener);

    setMemoryRoomCacheAudience('owner-b:pro', runtime);

    expect(memoryRoomCacheAudience(runtime)).toBe('owner-b:pro');
    expect(listener).not.toHaveBeenCalled();
    flushMemoryRoomCacheAudienceInvalidation(runtime);
    expect(listener).toHaveBeenCalledTimes(1);
    flushMemoryRoomCacheAudienceInvalidation(runtime);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('clears cached rooms and aborts flights on account reset', async () => {
    let requestSignal: AbortSignal | undefined;
    platformFetchResult.mockImplementationOnce((_url: string, init?: { signal?: AbortSignal }) => {
      requestSignal = init?.signal;
      return new Promise(() => {});
    });

    void pullMemoryRoom('two-sum-sorted', new AbortController().signal, runtime);
    runtime.resetAccountState();

    expect(requestSignal?.aborted).toBe(true);
  });
});
