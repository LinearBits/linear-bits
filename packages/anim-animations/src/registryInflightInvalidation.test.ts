import { describe, expect, it, vi } from 'vitest';

const id = 'prep-arrays-two-sum';

describe('registry first-load invalidation', () => {
  it.each(['id', 'all'] as const)(
    'does not coalesce post-%s-invalidation work with a deferred first import',
    async (mode) => {
      vi.resetModules();
      const events: string[] = [];
      let releaseModule!: () => void;
      const moduleGate = new Promise<void>((resolve) => {
        releaseModule = resolve;
      });
      let serial = 0;
      const loadPrepAnimation = vi.fn(async (pluginId: string) => {
        events.push(`load:${pluginId}`);
        return { meta: { id: pluginId }, serial: (serial += 1) };
      });
      const invalidateRuntimePrepAnimation = vi.fn((pluginId?: string) => {
        events.push(`invalidate:${pluginId ?? 'all'}`);
      });
      vi.doMock('./imported/runtimePrep', async () => {
        await moduleGate;
        return { loadPrepAnimation, invalidateRuntimePrepAnimation };
      });

      const registry = await import('./registry');
      const first = registry.loadAnimation(id);
      if (mode === 'id') registry.invalidateAnimation(id);
      else registry.invalidateAnimation();
      const second = registry.loadAnimation(id);
      expect(second).not.toBe(first);

      releaseModule();
      const [firstPlugin, secondPlugin] = await Promise.all([first, second]);
      expect(firstPlugin).not.toBe(secondPlugin);
      expect(loadPrepAnimation).toHaveBeenCalledTimes(2);
      expect(events).toEqual([
        `load:${id}`,
        `invalidate:${mode === 'id' ? id : 'all'}`,
        `load:${id}`,
      ]);

      vi.doUnmock('./imported/runtimePrep');
    },
    30_000,
  );
});
