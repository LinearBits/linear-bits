import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

const pullContentItem = vi.fn();
const pullContentCheckpointResult = vi.fn();
const pullContentProblem = vi.fn();
const pullContentProblemBrief = vi.fn();
const clearContentProblemCache = vi.fn();

vi.mock('./contentApi', () => ({
  pullContentItemResult: async (...args: unknown[]) => {
    const value = await pullContentItem(...args);
    if (value && typeof value === 'object' && 'ok' in value) return value;
    return { ok: true, status: 200, data: value };
  },
  pullContentCheckpointResult: (...args: unknown[]) => pullContentCheckpointResult(...args),
  pullContentProblem: (...args: unknown[]) => pullContentProblem(...args),
  pullContentProblemBrief: (...args: unknown[]) => pullContentProblemBrief(...args),
  clearContentProblemCache: () => clearContentProblemCache(),
}));

import {
  clearContentBodyCaches,
  invalidateContentCheckpointResult,
  invalidateContentItem,
  loadContentCheckpointResult,
  loadContentItem,
  loadContentItemResult,
  prefetchStudioHoverBody,
  prefetchStudioItem,
  resetContentBodyCacheForTests,
  retryContentItem,
  setContentBodyCacheAudience,
  setContentProblemAccessAudience,
} from './contentBodyCache';

describe('contentBodyCache', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    runtime = createTestRuntime();
    resetContentBodyCacheForTests(runtime);
    pullContentItem.mockReset();
    pullContentCheckpointResult.mockReset();
    pullContentProblem.mockReset();
    pullContentProblemBrief.mockReset();
  });

  it('dedupes in-flight and resolved item fetches', async () => {
    pullContentItem.mockResolvedValue({ id: 'lesson-a', lessonBody: { blocks: [] } });

    const first = loadContentItem('lesson-a', runtime);
    const second = loadContentItem('lesson-a', runtime);
    await expect(first).resolves.toEqual({ id: 'lesson-a', lessonBody: { blocks: [] } });
    await expect(second).resolves.toEqual({ id: 'lesson-a', lessonBody: { blocks: [] } });
    expect(pullContentItem).toHaveBeenCalledTimes(1);

    // Resolved bodies stay warm for reopen.
    await expect(loadContentItem('lesson-a', runtime)).resolves.toEqual({
      id: 'lesson-a',
      lessonBody: { blocks: [] },
    });
    expect(pullContentItem).toHaveBeenCalledTimes(1);
  });

  it('does not pin null/rejected item fetches so remounts can retry', async () => {
    pullContentItem.mockResolvedValueOnce(null);
    await expect(loadContentItem('lesson-miss', runtime)).resolves.toBeNull();
    pullContentItem.mockResolvedValueOnce({ id: 'lesson-miss', lessonBody: { ok: true } });
    await expect(loadContentItem('lesson-miss', runtime)).resolves.toEqual({
      id: 'lesson-miss',
      lessonBody: { ok: true },
    });

    pullContentItem.mockRejectedValueOnce(new Error('offline'));
    await expect(loadContentItem('lesson-b', runtime)).rejects.toThrow('offline');
    pullContentItem.mockResolvedValue({ id: 'lesson-b', lessonBody: null });
    await expect(loadContentItem('lesson-b', runtime)).resolves.toEqual({
      id: 'lesson-b',
      lessonBody: null,
    });
    expect(pullContentItem).toHaveBeenCalledTimes(4);
  });

  it('retryContentItem forces a fresh GET after a cached hit', async () => {
    pullContentItem
      .mockResolvedValueOnce({ id: 'lesson-c', lessonBody: { v: 1 } })
      .mockResolvedValueOnce({ id: 'lesson-c', lessonBody: { v: 2 } });

    await loadContentItem('lesson-c', runtime);
    invalidateContentItem('lesson-c', runtime);
    await expect(retryContentItem('lesson-c', runtime)).resolves.toEqual({
      id: 'lesson-c',
      lessonBody: { v: 2 },
    });
    expect(pullContentItem).toHaveBeenCalledTimes(2);
  });

  it('preserves item HTTP failures for callers that decide whether fallback is safe', async () => {
    pullContentItem
      .mockResolvedValueOnce({ ok: false, status: 404, error: 'missing' })
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });

    await expect(loadContentItemResult('lesson-result', { runtime })).resolves.toEqual({
      ok: false,
      status: 404,
      error: 'missing',
    });
    await expect(loadContentItemResult('lesson-result', { runtime })).resolves.toEqual({
      ok: false,
      status: 503,
      error: 'down',
    });
    expect(pullContentItem).toHaveBeenCalledTimes(2);
  });

  describe('item body cancellation', () => {
    const ABORTED = { ok: false, status: 0, error: 'Aborted', reason: 'aborted' };

    /** Holds every GET open; an aborted one settles the way the platform client does. */
    function holdItemRequests() {
      const requests: { signal: AbortSignal; resolve: (value: unknown) => void }[] = [];
      pullContentItem.mockImplementation(
        (_id: string, init: { signal: AbortSignal }) =>
          new Promise((resolve) => {
            requests.push({ signal: init.signal, resolve });
            init.signal.addEventListener('abort', () => resolve(ABORTED));
          }),
      );
      return requests;
    }

    it('keeps the request going while another caller still waits', async () => {
      const requests = holdItemRequests();
      const leaving = new AbortController();
      const staying = new AbortController();
      const left = loadContentItemResult('lesson-shared', { signal: leaving.signal, runtime });
      const stayed = loadContentItemResult('lesson-shared', { signal: staying.signal, runtime });

      leaving.abort();
      await Promise.resolve();
      expect(requests).toHaveLength(1);
      expect(requests[0]!.signal.aborted).toBe(false);

      requests[0]!.resolve({ id: 'lesson-shared', lessonBody: { blocks: [] } });
      await expect(stayed).resolves.toMatchObject({ ok: true, data: { id: 'lesson-shared' } });
      await expect(left).resolves.toMatchObject({ ok: true });
      await expect(loadContentItemResult('lesson-shared', { runtime })).resolves.toMatchObject({
        ok: true,
      });
      expect(pullContentItem).toHaveBeenCalledTimes(1);
    });

    it('aborts the request once every caller has aborted, and caches nothing', async () => {
      const requests = holdItemRequests();
      const first = new AbortController();
      const second = new AbortController();
      const firstResult = loadContentItemResult('lesson-left', { signal: first.signal, runtime });
      const secondResult = loadContentItemResult('lesson-left', { signal: second.signal, runtime });

      first.abort();
      second.abort();
      await Promise.resolve();
      expect(requests[0]!.signal.aborted).toBe(true);

      // A reader arriving before the aborted GET settles starts its own request.
      const next = loadContentItemResult('lesson-left', { runtime });
      expect(requests).toHaveLength(2);
      requests[1]!.resolve({ id: 'lesson-left', lessonBody: null });
      await expect(next).resolves.toMatchObject({ ok: true, data: { id: 'lesson-left' } });
      await expect(firstResult).resolves.toEqual(ABORTED);
      await expect(secondResult).resolves.toEqual(ABORTED);
      await expect(loadContentItemResult('lesson-left', { runtime })).resolves.toMatchObject({
        ok: true,
      });
      expect(pullContentItem).toHaveBeenCalledTimes(2);
    });

    it('never aborts a body that a caller without a signal is waiting for', async () => {
      const requests = holdItemRequests();
      const awaited = loadContentItemResult('lesson-awaited', { runtime });
      const surface = new AbortController();
      void loadContentItemResult('lesson-awaited', { signal: surface.signal, runtime });

      surface.abort();
      await Promise.resolve();
      expect(requests).toHaveLength(1);
      expect(requests[0]!.signal.aborted).toBe(false);
      requests[0]!.resolve({ id: 'lesson-awaited', lessonBody: null });
      await expect(awaited).resolves.toMatchObject({ ok: true });
    });

    it('lets a prefetched body go once the page reading it is left', async () => {
      // The lesson host warms the body in its own effect, after the surface's
      // effect joined: that hint must not keep a paged-past lesson's GET alive.
      const requests = holdItemRequests();
      const surface = new AbortController();
      void loadContentItemResult('lesson-paged', { signal: surface.signal, runtime });
      prefetchStudioItem({ id: 'lesson-paged', kind: 'reading' }, runtime);

      surface.abort();
      await Promise.resolve();
      expect(requests).toHaveLength(1);
      expect(requests[0]!.signal.aborted).toBe(true);
      void loadContentItemResult('lesson-paged', { runtime });
      expect(requests).toHaveLength(2);
    });

    it('keeps and caches a prefetch that no page has left', async () => {
      const requests = holdItemRequests();
      prefetchStudioItem({ id: 'lesson-warm', kind: 'reading' }, runtime);
      await Promise.resolve();
      expect(requests[0]!.signal.aborted).toBe(false);

      requests[0]!.resolve({ id: 'lesson-warm', lessonBody: null });
      await new Promise((resolve) => setTimeout(resolve, 0));
      await expect(loadContentItemResult('lesson-warm', { runtime })).resolves.toMatchObject({
        ok: true,
      });
      expect(pullContentItem).toHaveBeenCalledTimes(1);
    });

    it('bounds speculative hover reads while a deliberate open still starts', async () => {
      const requests = holdItemRequests();
      for (let index = 0; index < 8; index += 1) {
        prefetchStudioHoverBody({ id: `lesson-hover-${index}`, kind: 'reading' }, runtime);
      }
      prefetchStudioHoverBody({ id: 'lesson-hover-0', kind: 'reading' }, runtime);
      expect(requests).toHaveLength(4);

      const opened = loadContentItemResult('lesson-opened', { runtime });
      expect(requests).toHaveLength(5);
      requests[4]!.resolve({ id: 'lesson-opened', lessonBody: null });
      await expect(opened).resolves.toMatchObject({ ok: true });

      requests[0]!.resolve({ id: 'lesson-hover-0', lessonBody: null });
      await new Promise((resolve) => setTimeout(resolve, 0));
      prefetchStudioHoverBody({ id: 'lesson-hover-4', kind: 'reading' }, runtime);
      expect(requests).toHaveLength(6);
    });

    it('does not let a hover hint pin the request after its reader leaves', async () => {
      const requests = holdItemRequests();
      const surface = new AbortController();
      void loadContentItemResult('lesson-hovered', { signal: surface.signal, runtime });
      prefetchStudioHoverBody({ id: 'lesson-hovered', kind: 'reading' }, runtime);

      surface.abort();
      await Promise.resolve();
      expect(requests).toHaveLength(1);
      expect(requests[0]!.signal.aborted).toBe(true);
    });

    it('releases hover slots on audience change', () => {
      const requests = holdItemRequests();
      for (let index = 0; index < 4; index += 1) {
        prefetchStudioHoverBody({ id: `lesson-old-${index}`, kind: 'reading' }, runtime);
      }
      expect(requests).toHaveLength(4);

      setContentBodyCacheAudience('new-hover-audience', { runtime });
      prefetchStudioHoverBody({ id: 'lesson-new', kind: 'reading' }, runtime);
      expect(requests).toHaveLength(5);
      expect(requests.slice(0, 4).every((request) => request.signal.aborted)).toBe(true);
    });

    it('keeps the request for a caller that aborts and re-subscribes in the same task', async () => {
      const requests = holdItemRequests();
      const mount = new AbortController();
      void loadContentItemResult('lesson-remount', { signal: mount.signal, runtime });
      mount.abort();
      const remount = new AbortController();
      const result = loadContentItemResult('lesson-remount', { signal: remount.signal, runtime });

      await Promise.resolve();
      expect(requests).toHaveLength(1);
      expect(requests[0]!.signal.aborted).toBe(false);
      requests[0]!.resolve({ id: 'lesson-remount', lessonBody: null });
      await expect(result).resolves.toMatchObject({ ok: true });
    });

    it('aborts pending item bodies when the audience changes', async () => {
      const requests = holdItemRequests();
      setContentBodyCacheAudience('cache-test-old-audience', { runtime });
      const old = loadContentItemResult('lesson-owner', { runtime });
      expect(requests).toHaveLength(1);

      setContentBodyCacheAudience('cache-test-new-audience', { runtime });
      expect(requests[0]!.signal.aborted).toBe(true);
      await expect(old).resolves.toEqual(ABORTED);

      const current = loadContentItemResult('lesson-owner', { runtime });
      expect(requests).toHaveLength(2);
      requests[1]!.resolve({ id: 'lesson-owner', lessonBody: { blocks: ['current'] } });
      await expect(current).resolves.toMatchObject({
        ok: true,
        data: { lessonBody: { blocks: ['current'] } },
      });
    });

    it('aborts a stale item GET when that item is invalidated', async () => {
      const requests = holdItemRequests();
      const stale = loadContentItemResult('lesson-edited', { runtime });
      invalidateContentItem('lesson-edited', runtime);
      expect(requests[0]!.signal.aborted).toBe(true);
      await expect(stale).resolves.toEqual(ABORTED);

      const current = loadContentItemResult('lesson-edited', { runtime });
      expect(requests).toHaveLength(2);
      requests[1]!.resolve({ id: 'lesson-edited', lessonBody: { v: 2 } });
      await expect(current).resolves.toMatchObject({
        ok: true,
        data: { lessonBody: { v: 2 } },
      });
    });
  });

  it('caches successful checkpoint results across callers', async () => {
    pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'quiz-a', questions: [] },
    });

    const first = loadContentCheckpointResult('quiz-a', undefined, runtime);
    const second = loadContentCheckpointResult('quiz-a', undefined, runtime);
    await expect(first).resolves.toMatchObject({ ok: true });
    await expect(second).resolves.toMatchObject({ ok: true });
    expect(pullContentCheckpointResult).toHaveBeenCalledTimes(1);
  });

  it('aborts stale checkpoint reads on invalidation and audience change', async () => {
    const aborted = { ok: false, status: 0, error: 'Aborted', reason: 'aborted' };
    const requests: { id: string; signal: AbortSignal; resolve: (value: unknown) => void }[] = [];
    pullContentCheckpointResult.mockImplementation(
      (id: string, init: { signal: AbortSignal }) =>
        new Promise((resolve) => {
          requests.push({ id, signal: init.signal, resolve });
          init.signal.addEventListener('abort', () => resolve(aborted));
        }),
    );
    setContentBodyCacheAudience('checkpoint-old-audience', { runtime });
    const stale = loadContentCheckpointResult('quiz-stale', 'v1', runtime);
    const other = loadContentCheckpointResult('quiz-other', 'v1', runtime);
    expect(requests).toHaveLength(2);

    invalidateContentCheckpointResult('quiz-stale', runtime);
    expect(requests[0]!.signal.aborted).toBe(true);
    expect(requests[1]!.signal.aborted).toBe(false);
    await expect(stale).resolves.toEqual(aborted);

    setContentBodyCacheAudience('checkpoint-new-audience', { runtime });
    expect(requests[1]!.signal.aborted).toBe(true);
    await expect(other).resolves.toEqual(aborted);
    const current = loadContentCheckpointResult('quiz-other', 'v1', runtime);
    expect(requests).toHaveLength(3);
    requests[2]!.resolve({ ok: true, status: 200, data: { id: 'quiz-other', questions: [] } });
    await expect(current).resolves.toMatchObject({ ok: true, data: { id: 'quiz-other' } });
  });

  it('keys checkpoint bodies by the requested catalog version without response-version loops', async () => {
    pullContentCheckpointResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { id: 'quiz-versioned', contentVersion: 'v1', questions: [] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { id: 'quiz-versioned', questions: [{ id: 'server-without-version' }] },
      });

    await loadContentCheckpointResult('quiz-versioned', 'v1', runtime);
    await loadContentCheckpointResult('quiz-versioned', 'v2', runtime);
    await loadContentCheckpointResult('quiz-versioned', 'v2', runtime);

    expect(pullContentCheckpointResult).toHaveBeenCalledTimes(2);
  });

  it('reuses a versioned checkpoint prefetch when the surface loads that version', async () => {
    pullContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'quiz-prefetched', contentVersion: 'v3', questions: [] },
    });

    prefetchStudioItem({ id: 'quiz-prefetched', kind: 'quiz', contentVersion: 'v3' }, runtime);
    await loadContentCheckpointResult('quiz-prefetched', 'v3', runtime);

    expect(pullContentCheckpointResult).toHaveBeenCalledTimes(1);
  });

  it('does not pin an empty checkpoint success', async () => {
    pullContentCheckpointResult
      .mockResolvedValueOnce({ ok: true, status: 204, data: null })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { id: 'quiz-empty', questions: [] },
      });

    await expect(
      loadContentCheckpointResult('quiz-empty', undefined, runtime),
    ).resolves.toMatchObject({ ok: true, data: null });
    await expect(
      loadContentCheckpointResult('quiz-empty', undefined, runtime),
    ).resolves.toMatchObject({ ok: true, data: { id: 'quiz-empty' } });
    expect(pullContentCheckpointResult).toHaveBeenCalledTimes(2);
  });

  it('does not pin failed checkpoint results', async () => {
    pullContentCheckpointResult
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'down' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { id: 'quiz-b', questions: [] },
      });

    await expect(loadContentCheckpointResult('quiz-b', undefined, runtime)).resolves.toMatchObject({
      ok: false,
    });
    await expect(loadContentCheckpointResult('quiz-b', undefined, runtime)).resolves.toMatchObject({
      ok: true,
    });
    expect(pullContentCheckpointResult).toHaveBeenCalledTimes(2);
  });

  it('does not serve a cached guest-stripped body after an identity change', async () => {
    // Guest payload cached, then the viewer signs in: the guest row must not
    // survive the identity change, or a Pro user sees stripped content.
    pullContentItem
      .mockResolvedValueOnce({ id: 'lesson-g', lessonBody: null })
      .mockResolvedValueOnce({ id: 'lesson-g', lessonBody: { blocks: ['pro'] } });
    pullContentCheckpointResult
      .mockResolvedValueOnce({ ok: true, status: 200, data: { id: 'quiz-g', questions: [] } })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { id: 'quiz-g', questions: [{ id: 'q1' }] },
      });

    await expect(loadContentItem('lesson-g', runtime)).resolves.toEqual({
      id: 'lesson-g',
      lessonBody: null,
    });
    await loadContentCheckpointResult('quiz-g', undefined, runtime);
    clearContentProblemCache.mockClear();

    clearContentBodyCaches(runtime);

    await expect(loadContentItem('lesson-g', runtime)).resolves.toEqual({
      id: 'lesson-g',
      lessonBody: { blocks: ['pro'] },
    });
    await expect(loadContentCheckpointResult('quiz-g', undefined, runtime)).resolves.toMatchObject({
      data: { questions: [{ id: 'q1' }] },
    });
    expect(pullContentItem).toHaveBeenCalledTimes(2);
    expect(pullContentCheckpointResult).toHaveBeenCalledTimes(2);
    // The problem cache lives in contentApi — its clear must ride along.
    expect(clearContentProblemCache).toHaveBeenCalledTimes(1);
  });

  it('invalidates module-global bodies on the first render of a new owner audience', async () => {
    pullContentItem
      .mockResolvedValueOnce({ id: 'lesson-owner', lessonBody: { owner: 'a' } })
      .mockResolvedValueOnce({ id: 'lesson-owner', lessonBody: { owner: 'b' } });
    setContentBodyCacheAudience('owner-a:pro', { runtime });
    await expect(loadContentItem('lesson-owner', runtime)).resolves.toMatchObject({
      lessonBody: { owner: 'a' },
    });

    setContentBodyCacheAudience('owner-b:pro', { runtime });
    await expect(loadContentItem('lesson-owner', runtime)).resolves.toMatchObject({
      lessonBody: { owner: 'b' },
    });
    expect(pullContentItem).toHaveBeenCalledTimes(2);
  });

  it('drops paid problem bodies when access changes without discarding lesson bodies', async () => {
    pullContentItem.mockResolvedValue({ id: 'lesson-access', lessonBody: { blocks: [] } });
    await loadContentItem('lesson-access', runtime);
    clearContentProblemCache.mockClear();

    setContentProblemAccessAudience('owner:pro', { runtime });
    setContentProblemAccessAudience('owner:pro', { runtime });
    expect(clearContentProblemCache).toHaveBeenCalledTimes(1);

    setContentProblemAccessAudience('owner:free', { runtime });
    expect(clearContentProblemCache).toHaveBeenCalledTimes(2);
    await loadContentItem('lesson-access', runtime);
    expect(pullContentItem).toHaveBeenCalledTimes(1);
  });

  it('does not wipe bodies started before initial auth hydration when clearOnInitialHydrate is false', async () => {
    pullContentItem.mockResolvedValueOnce({ id: 'lesson-boot', lessonBody: { owner: 'boot' } });
    await expect(loadContentItem('lesson-boot', runtime)).resolves.toMatchObject({
      lessonBody: { owner: 'boot' },
    });
    clearContentProblemCache.mockClear();

    setContentBodyCacheAudience('initial-auth-settled', {
      clearOnInitialHydrate: false,
      runtime,
    });
    await expect(loadContentItem('lesson-boot', runtime)).resolves.toMatchObject({
      lessonBody: { owner: 'boot' },
    });
    expect(pullContentItem).toHaveBeenCalledTimes(1);
    expect(clearContentProblemCache).not.toHaveBeenCalled();

    // A later real account switch still clears the cache.
    pullContentItem.mockResolvedValueOnce({ id: 'lesson-boot', lessonBody: { owner: 'next' } });
    setContentBodyCacheAudience('signed-in-account', {
      clearOnInitialHydrate: false,
      runtime,
    });
    await expect(loadContentItem('lesson-boot', runtime)).resolves.toMatchObject({
      lessonBody: { owner: 'next' },
    });
    expect(pullContentItem).toHaveBeenCalledTimes(2);
    expect(clearContentProblemCache).toHaveBeenCalledTimes(1);
  });

  it('prefetches by kind', async () => {
    pullContentItem.mockResolvedValue(null);
    pullContentCheckpointResult.mockResolvedValue({ ok: true, status: 200, data: null });
    pullContentProblem.mockResolvedValue(null);
    pullContentProblemBrief.mockResolvedValue(null);

    prefetchStudioItem({ id: 'r1', kind: 'reading' }, runtime);
    prefetchStudioItem({ id: 'q1', kind: 'quiz' }, runtime);
    prefetchStudioItem({ id: 'subsets', kind: 'problem', pluginId: 'imp-26-subsets' }, runtime);
    prefetchStudioItem({ id: 'dijkstra', kind: 'problem' }, runtime);
    await Promise.resolve();
    await Promise.resolve();

    expect(pullContentItem).toHaveBeenCalledWith('r1', expect.anything());
    expect(pullContentCheckpointResult).toHaveBeenCalledWith('q1', {
      signal: expect.any(AbortSignal),
    });
    expect(pullContentProblemBrief).toHaveBeenCalledWith('imp-26-subsets', 'subsets', runtime);
    expect(pullContentProblem).toHaveBeenCalledWith('imp-26-subsets', 'subsets', runtime);
    expect(pullContentProblem).not.toHaveBeenCalledWith('dijkstra', expect.anything());
  });

  it('does not start the solutions read until the statement read settles', async () => {
    let releaseBrief: (() => void) | undefined;
    pullContentProblemBrief.mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseBrief = () => resolve(null);
        }),
    );
    pullContentProblem.mockResolvedValue(null);

    prefetchStudioItem({ id: 'subsets', kind: 'problem', pluginId: 'imp-26-subsets' }, runtime);
    await Promise.resolve();
    expect(pullContentProblemBrief).toHaveBeenCalledTimes(1);
    expect(pullContentProblem).not.toHaveBeenCalled();

    releaseBrief?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(pullContentProblem).toHaveBeenCalledWith('imp-26-subsets', 'subsets', runtime);
  });

  it('does not prefetch solutions after the audience changes during the statement read', async () => {
    let releaseBrief: (() => void) | undefined;
    pullContentProblemBrief.mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseBrief = () => resolve({ id: 'old-problem' });
        }),
    );

    prefetchStudioItem({ id: 'old-item', kind: 'problem', pluginId: 'old-problem' }, runtime);
    setContentBodyCacheAudience('new-problem-audience', { runtime });
    releaseBrief?.();
    await Promise.resolve();
    expect(pullContentProblem).not.toHaveBeenCalled();
  });

  it('contains rejected fire-and-forget prefetches', async () => {
    pullContentItem.mockRejectedValueOnce(new Error('lesson offline'));
    pullContentCheckpointResult.mockRejectedValueOnce(new Error('quiz offline'));
    pullContentProblemBrief.mockRejectedValueOnce(new Error('problem brief offline'));

    prefetchStudioItem({ id: 'lesson-offline', kind: 'reading' }, runtime);
    prefetchStudioItem({ id: 'quiz-offline', kind: 'quiz' }, runtime);
    prefetchStudioItem(
      { id: 'problem-offline', kind: 'problem', pluginId: 'problem-offline' },
      runtime,
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(pullContentItem).toHaveBeenCalledWith('lesson-offline', expect.anything());
    expect(pullContentCheckpointResult).toHaveBeenCalledWith('quiz-offline', {
      signal: expect.any(AbortSignal),
    });
    expect(pullContentProblem).not.toHaveBeenCalled();
  });
});
