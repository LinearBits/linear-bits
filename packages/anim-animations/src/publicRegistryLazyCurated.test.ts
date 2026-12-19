import { describe, expect, it, vi } from 'vitest';

describe('public curated animation loading', () => {
  it('does not import curated plugins when opening a prep animation', async () => {
    vi.resetModules();
    const curatedLoaded = vi.fn();
    vi.doMock('./publicCurated', () => {
      curatedLoaded();
      return { loadPublicCuratedAnimation: vi.fn() };
    });

    try {
      const registry = await import('./publicRegistry');
      await registry.loadAnimation('prep-arrays-two-sum');
      expect(curatedLoaded).not.toHaveBeenCalled();

      await registry.loadAnimation('binary-search');
      expect(curatedLoaded).toHaveBeenCalledTimes(1);
    } finally {
      vi.doUnmock('./publicCurated');
    }
  });

  it('resolves every curated manifest animation by id', async () => {
    vi.resetModules();
    const registry = await import('./publicRegistry');
    const ids = registry
      .listAnimationMeta()
      .filter((meta) => meta.group === 'curated')
      .map((meta) => meta.id);
    // At least the 19 baseline curated problems, plus replays per alternate solution.
    expect(ids.filter((id) => !id.includes('--')).length).toBeGreaterThanOrEqual(19);
    expect(ids.filter((id) => id.includes('--')).length).toBeGreaterThan(0);

    const plugins = await Promise.all(ids.map((id) => registry.loadAnimation(id)));
    expect(plugins.map((plugin) => plugin?.meta.id)).toEqual(ids);
  }, 20_000);
});
