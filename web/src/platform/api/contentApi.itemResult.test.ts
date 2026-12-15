import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearContentProblemCache,
  invalidateContentProblem,
  pullContentBrowse,
  pullContentCatalog,
  pullContentCheckpointResult,
  pullContentItemResult,
  pullContentPatterns,
  pullContentProblem,
  pullContentProblemBrief,
  pullContentProblemBriefResult,
  pullContentProblemResult,
} from './contentApi';
import {
  prefetchContentProblem,
  prefetchContentProblemBrief,
  prefetchStudioItem,
  resetContentBodyCacheForTests,
} from './contentBodyCache';
import { resetPlatformConfiguredCache, setPlatformFetchAudience } from './platformClient';

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('pullContentItemResult cancellation', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
    clearContentProblemCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('cancels only its own read, never one that other callers share', async () => {
    const releases: Array<(response: Response) => void> = [];
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          releases.push(resolve);
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const shared = pullContentItemResult('lesson-a');
    const joined = pullContentItemResult('lesson-a');
    const controller = new AbortController();
    const own = pullContentItemResult('lesson-a', { signal: controller.signal });
    // The two unsigned reads coalesce; the signal-bearing one is its own GET.
    expect(fetchMock).toHaveBeenCalledTimes(2);

    controller.abort();
    await expect(own).resolves.toMatchObject({ ok: false, status: 0, reason: 'aborted' });

    releases[0]!(jsonResponse({ id: 'lesson-a' }));
    const expected = { ok: true, status: 200, data: { id: 'lesson-a' } };
    await expect(shared).resolves.toEqual(expected);
    await expect(joined).resolves.toEqual(expected);
  });
});

describe('pullContentCheckpointResult cancellation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('passes a caller abort through the checkpoint deadline', async () => {
    let requestSignal: AbortSignal | null | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            requestSignal = init?.signal;
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      ),
    );
    const controller = new AbortController();
    const pending = pullContentCheckpointResult('quiz-a', { signal: controller.signal });
    expect(requestSignal?.aborted).toBe(false);
    controller.abort();
    expect(requestSignal?.aborted).toBe(true);
    await expect(pending).resolves.toMatchObject({ ok: false, reason: 'aborted' });
  });
});

describe('problem body prefetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearContentProblemCache();
  });

  it('shares the catalog-item-scoped read with the mounted code view', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      jsonResponse({ id: 'imp-26-subsets', solutions: [] }),
    );
    vi.stubGlobal('fetch', fetchMock);

    prefetchContentProblem('imp-26-subsets', 'subsets');
    await expect(pullContentProblemResult('imp-26-subsets', 'subsets')).resolves.toMatchObject({
      ok: true,
      data: { id: 'imp-26-subsets' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('itemId=subsets');
  });

  it('keeps the statement GET off the solutions payload', async () => {
    const { pullContentProblemBriefResult } = await import('./contentApi');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('view=brief')) {
        return jsonResponse({ id: 'imp-26-subsets', summary: 'subsets', solutions: [] });
      }
      return jsonResponse({
        id: 'imp-26-subsets',
        solutions: [{ language: 'ts', code: 'secret' }],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(pullContentProblemBriefResult('imp-26-subsets', 'subsets')).resolves.toMatchObject(
      {
        ok: true,
        data: { id: 'imp-26-subsets', summary: 'subsets' },
      },
    );
    await expect(pullContentProblemResult('imp-26-subsets', 'subsets')).resolves.toMatchObject({
      ok: true,
      data: { solutions: [{ language: 'ts', code: 'secret' }] },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('view=brief');
    expect(String(fetchMock.mock.calls[1]?.[0])).not.toContain('view=brief');
  });

  it('drops the cached statement and body when the problem is invalidated', async () => {
    let version = 0;
    const fetchMock = vi.fn(async () => {
      version += 1;
      return jsonResponse({ id: 'two-sum', summary: `v${version}` });
    });
    vi.stubGlobal('fetch', fetchMock);

    await pullContentProblemBriefResult('two-sum', 'item');
    await pullContentProblemResult('two-sum', 'item');
    await pullContentProblemBriefResult('two-sum', 'item');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    invalidateContentProblem('two-sum');

    const brief = await pullContentProblemBriefResult('two-sum', 'item');
    const body = await pullContentProblemResult('two-sum', 'item');
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(brief).toMatchObject({ ok: true, data: { summary: 'v3' } });
    expect(body).toMatchObject({ ok: true, data: { summary: 'v4' } });

    await pullContentProblemBriefResult('other', 'item');
    invalidateContentProblem('two-sum');
    await pullContentProblemBriefResult('other', 'item');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('aborts stale problem loads without aborting another problem', async () => {
    const signals: AbortSignal[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            const signal = init?.signal;
            if (!signal) throw new Error('problem load needs an abort signal');
            signals.push(signal);
            signal.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      ),
    );

    const stale = pullContentProblemBriefResult('two-sum', 'item');
    const other = pullContentProblemResult('other', 'item');
    expect(signals).toHaveLength(2);
    invalidateContentProblem('two-sum');
    expect(signals[0]!.aborted).toBe(true);
    expect(signals[1]!.aborted).toBe(false);
    await expect(stale).resolves.toMatchObject({ ok: false, reason: 'aborted' });

    clearContentProblemCache();
    expect(signals[1]!.aborted).toBe(true);
    await expect(other).resolves.toMatchObject({ ok: false, reason: 'aborted' });
  });

  it('coalesces all four problem open callers into one brief GET and one full GET', async () => {
    resetContentBodyCacheForTests();
    let releaseBrief!: () => void;
    let releaseFull!: () => void;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('view=brief')) {
        return new Promise<Response>((resolve) => {
          releaseBrief = () =>
            resolve(
              jsonResponse({
                id: 'prep-math-add-two-big-string-numbers',
                summary: 'brief',
                solutions: [],
              }),
            );
        });
      }
      return new Promise<Response>((resolve) => {
        releaseFull = () =>
          resolve(
            jsonResponse({
              id: 'prep-math-add-two-big-string-numbers',
              summary: 'full',
              solutions: [{ language: 'python', code: 'pass' }],
            }),
          );
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const problemId = 'prep-math-add-two-big-string-numbers';
    // 1. Studio / route open prefetch
    prefetchStudioItem({ id: problemId, kind: 'problem', pluginId: problemId });
    // 2. useWorkspaceRuntime brief warm-up
    prefetchContentProblemBrief(problemId, problemId);
    // 3. ProblemDetailContent / useProblemBrief statement read
    const briefPromise = pullContentProblemBrief(problemId, problemId);
    // 4. useProblemCodeVariants + VariantSwitcher full reads (with and without explicit itemId)
    const fullWithItemPromise = pullContentProblem(problemId, problemId);
    const fullWithoutItemPromise = pullContentProblem(problemId);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('view=brief');
    expect(String(fetchMock.mock.calls[1]?.[0])).not.toContain('view=brief');

    releaseBrief();
    await expect(briefPromise).resolves.toMatchObject({ id: problemId, summary: 'brief' });
    await Promise.resolve();
    await Promise.resolve();

    // After brief resolves, prefetchStudioItem chains prefetchContentProblem — still no 3rd GET.
    expect(fetchMock).toHaveBeenCalledTimes(2);

    releaseFull();
    await expect(fullWithItemPromise).resolves.toMatchObject({ id: problemId, summary: 'full' });
    await expect(fullWithoutItemPromise).resolves.toMatchObject({ id: problemId, summary: 'full' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('catalog, browse, and patterns single-flight deduplication', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps one underlying flight when a StrictMode caller aborts and remounts on the same audience', async () => {
    const releases = new Map<string, (response: Response) => void>();
    const fetchMock = vi.fn(
      (input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          releases.set(String(input), resolve);
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const firstMount = new AbortController();
    const c1 = pullContentCatalog(firstMount.signal);
    const b1 = pullContentBrowse(firstMount.signal);
    const p1 = pullContentPatterns(firstMount.signal);

    // Simulate StrictMode unmount + remount with a fresh AbortController.
    firstMount.abort();
    const secondMount = new AbortController();
    const c2 = pullContentCatalog(secondMount.signal);
    const b2 = pullContentBrowse(secondMount.signal);
    const p2 = pullContentPatterns(secondMount.signal);

    await expect(c1).resolves.toMatchObject({ ok: false, reason: 'aborted' });
    await expect(b1).resolves.toMatchObject({ ok: false, reason: 'aborted' });
    await expect(p1).resolves.toMatchObject({ ok: false, reason: 'aborted' });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    for (const [url, release] of releases) {
      if (url.endsWith('/api/content/browse')) {
        release(jsonResponse({ tracks: [], categories: [] }));
      } else {
        release(jsonResponse([]));
      }
    }

    await expect(c2).resolves.toMatchObject({ ok: true, data: [] });
    await expect(b2).resolves.toMatchObject({ ok: true, data: { tracks: [], categories: [] } });
    await expect(p2).resolves.toMatchObject({ ok: true, data: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('revalidates a fresh catalog pull instead of joining or reusing the cached one', async () => {
    const releases: Array<(response: Response) => void> = [];
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Promise<Response>((resolve) => releases.push(resolve)),
    );
    vi.stubGlobal('fetch', fetchMock);

    const cached = pullContentCatalog();
    const fresh = pullContentCatalog(undefined, { fresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]![1]?.cache).not.toBe('no-cache');
    expect(fetchMock.mock.calls[1]![1]?.cache).toBe('no-cache');

    for (const release of releases) release(jsonResponse([]));
    await expect(cached).resolves.toMatchObject({ ok: true });
    await expect(fresh).resolves.toMatchObject({ ok: true });
  });
});
