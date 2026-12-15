import { beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '@linear-anim/animations/manifest.json';
import type { ProblemPlugin } from './types';

const loadAnimation = vi.fn();
const loadPackAnimation = vi.fn();

vi.mock('@linear-anim/animations', () => ({
  loadAnimation: (...args: unknown[]) => loadAnimation(...args),
}));

vi.mock('./packAnimations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./packAnimations')>()),
  loadPackAnimation: (...args: unknown[]) => loadPackAnimation(...args),
}));

import { getPluginMeta } from './pluginMetaSummary';
import { getLoadedPlugin, getProblemAnimations, loadPlugin, problemIdFor } from './registry';

function testPlugin(id: string): ProblemPlugin<any, any> {
  return {
    meta: { id, title: id, difficulty: 'Easy', tags: [], summary: id },
    inputs: [],
    record: () => [],
    View: () => null,
  };
}

describe('plugin registry', () => {
  beforeEach(() => loadAnimation.mockReset());

  it('matches every authored problem and variant without loading implementations', () => {
    const animationById = new Map(
      manifest.animations.map((animation) => [animation.id, animation]),
    );
    for (const problem of manifest.problems) {
      const expected = problem.animations.map((id) => {
        const animation = animationById.get(id)!;
        return {
          id,
          title: animation.title,
          ...(animation.variant ? { variant: animation.variant } : {}),
        };
      });
      expect(getProblemAnimations(problem.id)).toEqual(expected);
      for (const animationId of problem.animations) {
        expect(problemIdFor(animationId)).toBe(problem.id);
      }
    }
    expect(loadAnimation).not.toHaveBeenCalled();
  });

  it('shares one in-flight load between prefetch and workspace open', async () => {
    const plugin = testPlugin('shared-load');
    let resolve!: (value: ProblemPlugin<any, any>) => void;
    const flight = new Promise<ProblemPlugin<any, any>>((done) => {
      resolve = done;
    });
    loadAnimation.mockReturnValueOnce(flight);

    const prefetch = loadPlugin(' Shared-Load ');
    const open = loadPlugin('shared-load');
    expect(open).toBe(prefetch);
    await vi.waitFor(() => expect(loadAnimation).toHaveBeenCalledTimes(1));
    expect(loadAnimation).toHaveBeenCalledWith('shared-load');

    resolve(plugin);
    await expect(open).resolves.toBe(plugin);
    expect(getLoadedPlugin('shared-load')).toBe(plugin);
  });

  it('retries after a failed in-flight load', async () => {
    const plugin = testPlugin('retry-load');
    loadAnimation.mockRejectedValueOnce(new Error('network'));
    loadAnimation.mockResolvedValueOnce(plugin);

    await expect(loadPlugin('retry-load')).rejects.toThrow('network');
    await expect(loadPlugin('retry-load')).resolves.toBe(plugin);
    expect(loadAnimation).toHaveBeenCalledTimes(2);
  });

  it('keeps only eight recently used plugins', async () => {
    loadAnimation.mockImplementation(async (id: string) => testPlugin(id));
    for (let index = 0; index < 8; index += 1) {
      await loadPlugin(`cache-cap-${index}`);
    }
    const first = getLoadedPlugin('cache-cap-0');
    expect(first).toBeDefined();
    await loadPlugin('cache-cap-0');
    await loadPlugin('cache-cap-8');
    expect(getLoadedPlugin('cache-cap-1')).toBeUndefined();
    expect(getLoadedPlugin('cache-cap-0')).toBe(first);

    await loadPlugin('cache-cap-1');
    expect(loadAnimation).toHaveBeenCalledTimes(10);
  });

  it('counts a sync cache hit as a use when evicting', async () => {
    loadAnimation.mockImplementation(async (id: string) => testPlugin(id));
    for (let index = 0; index < 8; index += 1) {
      await loadPlugin(`sync-hit-${index}`);
    }
    const onScreen = getLoadedPlugin('sync-hit-0');
    await loadPlugin('sync-hit-8');
    expect(getLoadedPlugin('sync-hit-0')).toBe(onScreen);
    expect(getLoadedPlugin('sync-hit-1')).toBeUndefined();
  });

  it('lists pack problems from boot metadata and loads their replays from the pack', async () => {
    const { getPackAnimationMeta, packAnimations } = await import('./packAnimations');
    const { getPluginMeta: getFullPluginMeta } = await import('./pluginMetaLookup');
    expect(packAnimations.size).toBeGreaterThan(0);
    for (const [id, animation] of packAnimations) {
      expect(getProblemAnimations(id)).toEqual([{ id, title: animation.meta.title }]);
      expect(getPluginMeta(id)).toEqual({
        id,
        title: animation.meta.title,
        difficulty: animation.meta.difficulty,
        tags: [],
        summary: '',
        group: 'curated',
      });
      expect(getFullPluginMeta(id)).toEqual(getPackAnimationMeta(id));
    }
    const [id] = packAnimations.keys();
    loadPackAnimation.mockResolvedValueOnce(testPlugin(id!));
    expect((await loadPlugin(id!))?.meta.id).toBe(id);
    expect(loadPackAnimation).toHaveBeenCalledWith(id);
    expect(loadAnimation).not.toHaveBeenCalled();
  });

  it('never resolves an inherited Object member as an animation', () => {
    for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(getProblemAnimations(id)).toEqual([]);
      expect(getPluginMeta(id)).toBeUndefined();
    }
  });
});
