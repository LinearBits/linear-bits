import { describe, expect, it } from 'vitest';
import manifest from '../manifest.json';
import { getAnimationMeta, invalidateAnimation, loadAnimation } from './registry';

const SAMPLE_IDS = [
  'binary-search',
  'binary-search-recursive',
  'bubble-sort',
  'union-find',
  'imp-0-01-bfs-shortest-reach',
  'prep-arrays-two-sum',
  'prep-arrays-find-duplicate-and-missing',
];

describe('registry contract', () => {
  it('manifest meets catalog floor', () => {
    expect(manifest.count).toBeGreaterThanOrEqual(300);
    expect(manifest.animations.length).toBe(manifest.count);
  });

  it.each(SAMPLE_IDS)(
    'loadAnimation(%s) resolves a plugin with matching id',
    async (id) => {
      expect(getAnimationMeta(id)?.id).toBe(id);
      const plugin = await loadAnimation(id);
      expect(plugin).toBeTruthy();
      expect(plugin!.meta.id).toBe(id);
      expect(typeof plugin!.record).toBe('function');
      expect(typeof plugin!.View).toBe('function');
    },
    20_000,
  );

  it('coalesces concurrent prep loads and rebuilds after invalidation', async () => {
    const id = 'prep-arrays-find-majority-element';
    const firstLoad = loadAnimation(id);
    const secondLoad = loadAnimation(id);
    expect(firstLoad).toBe(secondLoad);
    const [first, second] = await Promise.all([firstLoad, secondLoad]);
    expect(first).toBe(second);

    invalidateAnimation(id);
    const rebuilt = await loadAnimation(id);
    expect(rebuilt).toBeDefined();
    expect(rebuilt).not.toBe(first);

    invalidateAnimation();
    const rebuiltAfterAll = await loadAnimation(id);
    expect(rebuiltAfterAll).toBeDefined();
    expect(rebuiltAfterAll).not.toBe(rebuilt);
  });
});
