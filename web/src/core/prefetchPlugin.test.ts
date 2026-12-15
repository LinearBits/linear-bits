import { beforeEach, describe, expect, it, vi } from 'vitest';

const getLoadedPlugin = vi.fn();
const loadPlugin = vi.fn();

vi.mock('@/core/registry', () => ({
  getLoadedPlugin: (...args: unknown[]) => getLoadedPlugin(...args),
  loadPlugin: (...args: unknown[]) => loadPlugin(...args),
}));

import { getPrefetchedPlugin, prefetchPlugin, resetPrefetchPluginForTests } from './prefetchPlugin';

describe('prefetchPlugin', () => {
  beforeEach(() => {
    getLoadedPlugin.mockReset();
    loadPlugin.mockReset();
    resetPrefetchPluginForTests();
    getLoadedPlugin.mockReturnValue(undefined);
    loadPlugin.mockResolvedValue({ id: 'two-sum' });
  });

  it('no-ops for empty ids', () => {
    prefetchPlugin(undefined);
    prefetchPlugin('  ');
    expect(loadPlugin).not.toHaveBeenCalled();
  });

  it('loads a plugin that is not cached', async () => {
    prefetchPlugin('two-sum');
    await vi.waitFor(() => {
      expect(loadPlugin).toHaveBeenCalledWith('two-sum');
    });
  });

  it('skips load when the plugin is already cached', async () => {
    getLoadedPlugin.mockReturnValue({ id: 'two-sum' });
    prefetchPlugin('two-sum');
    await vi.waitFor(() => {
      expect(getLoadedPlugin).toHaveBeenCalledWith('two-sum');
    });
    expect(loadPlugin).not.toHaveBeenCalled();
  });

  it('exposes sync hits after the registry module resolves', async () => {
    getLoadedPlugin.mockReturnValue({ id: 'two-sum' });
    prefetchPlugin('two-sum');
    await vi.waitFor(() => {
      expect(getPrefetchedPlugin('two-sum')).toEqual({ id: 'two-sum' });
    });
  });
});
