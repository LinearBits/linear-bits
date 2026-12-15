import { describe, expect, it, vi } from 'vitest';

const registryModule = vi.hoisted(() => ({ fail: true, attempts: 0 }));

vi.mock('@/core/registry', () => {
  registryModule.attempts += 1;
  if (registryModule.fail) throw new Error('transient registry import failure');
  return { getLoadedPlugin: vi.fn(), loadPlugin: vi.fn() };
});

import { loadPluginRegistry, resetPrefetchPluginForTests } from './prefetchPlugin';

describe('plugin registry import', () => {
  it('retries after a failed import instead of retaining the rejected promise', async () => {
    resetPrefetchPluginForTests();
    await expect(loadPluginRegistry()).rejects.toThrow();
    registryModule.fail = false;
    vi.resetModules();
    await expect(loadPluginRegistry()).resolves.toHaveProperty('loadPlugin');
    expect(registryModule.attempts).toBe(2);
  });
});
