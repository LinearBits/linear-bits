import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pullSceneTopic = vi.fn();
vi.mock('@/platform', () => ({ pullSceneTopic: (id: string) => pullSceneTopic(id) }));

import { clearSceneBookCaches, loadSceneBookTopicEntries } from './sceneBookVolumeLoaders';
import { setContentBodyCacheAudience } from '@/platform/api/contentBodyCache';
import { apiUrl } from '@linearbits/shared/api';

function samplePayload(id: string) {
  return { id, title: id, trigger: '', story: '', motifIds: [], art: { kind: 'drawn', spec: {} } };
}

function entryPayload(id: string, sampleCount = 3) {
  return {
    problem: { id, family: '', title: '', invariant: '', steps: [] },
    eyebrow: '',
    method: '',
    accent: 'amber',
    requiredMotifIds: [],
    samples: Array.from({ length: sampleCount }, (_, i) => samplePayload(`${id}-sample-${i}`)),
  };
}

/**
 * Volumes arrive from GET /api/learn/scenes, so "no entries" is what a closed
 * flag or dropped request looks like. Memoizing that answer left a reader
 * staring at a blank book for the rest of the tab's life.
 */
describe('loadSceneBookTopicEntries', () => {
  const runtime = createTestRuntime();
  beforeEach(() => {
    installAppRuntime(runtime);
    clearSceneBookCaches(runtime);
    pullSceneTopic.mockReset();
  });

  afterEach(() => vi.restoreAllMocks());

  it('rejects on a transport failure so the reader sees the retry notice', async () => {
    pullSceneTopic.mockResolvedValueOnce({ ok: false, status: 500, data: null });
    await expect(loadSceneBookTopicEntries('trees', runtime)).rejects.toThrow(/trees/);

    // ...and the failure is not memoized.
    pullSceneTopic.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { entries: [entryPayload('prep-trees-inorder')] },
    });
    const recovered = await loadSceneBookTopicEntries('trees', runtime);
    expect(recovered).toHaveLength(1);
  });

  it('resolves uploaded art against the API and catalog art through Learn', async () => {
    const uploaded = `/api/learn/scene-images/${'a'.repeat(64)}.webp`;
    const cdn =
      'https://assets.linearbits.com/catalog/learn-scenes/hash-brown-cafe.9dd7a4e1cb9c.webp';
    const entry = entryPayload('prep-trees-inorder', 2);
    entry.samples[0]!.art = { kind: 'image', src: uploaded } as never;
    entry.samples[1]!.art = { kind: 'image', src: cdn } as never;
    pullSceneTopic.mockResolvedValueOnce({ ok: true, status: 200, data: { entries: [entry] } });

    const [loaded] = await loadSceneBookTopicEntries('trees', runtime);
    expect(loaded!.samples.map((sample) => sample.art)).toEqual([
      { kind: 'image', src: apiUrl(uploaded) },
      { kind: 'image', src: '/catalog/learn-scenes/hash-brown-cafe.9dd7a4e1cb9c.webp' },
    ]);
  });

  it('treats a paywall denial as an empty topic, not an error', async () => {
    pullSceneTopic.mockResolvedValueOnce({ ok: false, status: 403, data: null });
    await expect(loadSceneBookTopicEntries('trees', runtime)).resolves.toEqual([]);
  });

  it('keeps problem notes when an admin has retired every sample', async () => {
    pullSceneTopic.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { entries: [entryPayload('prep-trees-inorder', 2), entryPayload('prep-trees-lca', 0)] },
    });
    const entries = await loadSceneBookTopicEntries('trees', runtime);
    // Two samples stay two — never padded with a blank, unpickable scene.
    expect(entries).toHaveLength(2);
    expect(entries[0]!.samples).toHaveLength(2);
    expect(entries[0]!.samples.every((sample) => sample.id !== '')).toBe(true);
    expect(entries[1]!.samples).toHaveLength(0);
  });

  it('retries after an empty answer instead of caching the blank book', async () => {
    pullSceneTopic.mockResolvedValueOnce({ ok: false, status: 402, data: null });
    await expect(loadSceneBookTopicEntries('trees', runtime)).resolves.toEqual([]);

    pullSceneTopic.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { entries: [entryPayload('prep-trees-inorder')] },
    });
    const second = await loadSceneBookTopicEntries('trees', runtime);
    expect(second.map((entry) => entry.problem.id)).toEqual(['prep-trees-inorder']);
    expect(pullSceneTopic).toHaveBeenCalledTimes(2);
  });

  it('caches a topic that actually loaded', async () => {
    pullSceneTopic.mockResolvedValue({
      ok: true,
      status: 200,
      data: { entries: [entryPayload('prep-trees-inorder')] },
    });
    await loadSceneBookTopicEntries('trees', runtime);
    await loadSceneBookTopicEntries('trees', runtime);
    expect(pullSceneTopic).toHaveBeenCalledTimes(1);
  });

  it('drops viewer-painted scene payloads when the identity audience changes', async () => {
    pullSceneTopic.mockResolvedValue({
      ok: true,
      status: 200,
      data: { entries: [entryPayload('prep-trees-inorder')] },
    });
    setContentBodyCacheAudience('scene-viewer-a');
    await loadSceneBookTopicEntries('trees', runtime);
    setContentBodyCacheAudience('scene-viewer-b');
    await loadSceneBookTopicEntries('trees', runtime);

    expect(pullSceneTopic).toHaveBeenCalledTimes(2);
  });

  it('refreshes a settled topic so admin scene changes converge without signing out', async () => {
    let now = 1_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    pullSceneTopic
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { entries: [entryPayload('before-admin-edit')] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { entries: [entryPayload('after-admin-edit')] },
      });

    await expect(loadSceneBookTopicEntries('trees', runtime)).resolves.toHaveLength(1);
    now += 10 * 60 * 1_000 + 1;
    const refreshed = await loadSceneBookTopicEntries('trees', runtime);

    expect(refreshed[0]?.problem.id).toBe('after-admin-edit');
    expect(pullSceneTopic).toHaveBeenCalledTimes(2);
  });

  it('serves a settled topic at once and refetches it in the background after a minute', async () => {
    let now = 1_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const ok = (id: string) => ({ ok: true, status: 200, data: { entries: [entryPayload(id)] } });
    pullSceneTopic.mockResolvedValueOnce(ok('before-admin-edit'));
    await loadSceneBookTopicEntries('trees', runtime);

    now += 30_000;
    await loadSceneBookTopicEntries('trees', runtime);
    expect(pullSceneTopic).toHaveBeenCalledTimes(1);

    let finish: (value: unknown) => void = () => {};
    pullSceneTopic.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    now += 31_000;
    const stale = await loadSceneBookTopicEntries('trees', runtime);
    expect(stale[0]?.problem.id).toBe('before-admin-edit');
    // A second read while the refetch is in flight does not start another.
    await loadSceneBookTopicEntries('trees', runtime);
    expect(pullSceneTopic).toHaveBeenCalledTimes(2);

    finish(ok('after-admin-edit'));
    await vi.waitFor(async () =>
      expect((await loadSceneBookTopicEntries('trees', runtime))[0]?.problem.id).toBe(
        'after-admin-edit',
      ),
    );
    expect(pullSceneTopic).toHaveBeenCalledTimes(2);
  });

  it('drops a background refetch that lands after the audience changed', async () => {
    let now = 1_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    pullSceneTopic.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { entries: [entryPayload('viewer-a')] },
    });
    setContentBodyCacheAudience('scene-swr-a');
    await loadSceneBookTopicEntries('trees', runtime);

    let finish: (value: unknown) => void = () => {};
    pullSceneTopic.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    now += 61_000;
    await loadSceneBookTopicEntries('trees', runtime);
    setContentBodyCacheAudience('scene-swr-b');
    finish({ ok: true, status: 200, data: { entries: [entryPayload('late-viewer-a')] } });
    await Promise.resolve();

    pullSceneTopic.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { entries: [entryPayload('viewer-b')] },
    });
    const fresh = await loadSceneBookTopicEntries('trees', runtime);
    expect(fresh[0]?.problem.id).toBe('viewer-b');
    expect(pullSceneTopic).toHaveBeenCalledTimes(3);
  });
});
