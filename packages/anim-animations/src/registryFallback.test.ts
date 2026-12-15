import { describe, expect, it, vi } from 'vitest';

const legacyPrepImported = vi.hoisted(() => vi.fn());
const runtimePrepLoads = vi.hoisted(() => vi.fn());

vi.mock('../manifest.json', async (importOriginal) => {
  const original = await importOriginal<{ default: typeof import('../manifest.json') }>();
  return {
    default: {
      ...original.default,
      animations: original.default.animations.filter(
        (animation) => animation.id !== 'prep-arrays-two-sum',
      ),
    },
  };
});

vi.mock('./prep', () => {
  legacyPrepImported();
  return { prepPlugins: [], prepCourses: [], PREP_DATA: [] };
});

vi.mock('./imported/runtimePrep', async (importOriginal) => {
  const original = await importOriginal<typeof import('./imported/runtimePrep')>();
  return {
    ...original,
    loadPrepAnimation: (...args: Parameters<typeof original.loadPrepAnimation>) => {
      runtimePrepLoads(...args);
      return original.loadPrepAnimation(...args);
    },
  };
});

import { loadAnimation } from './registry';

describe('registry stale-manifest fallback', () => {
  it('loads a stale prep id without importing the legacy eager prep group', async () => {
    await expect(loadAnimation('prep-arrays-two-sum')).resolves.toMatchObject({
      meta: { id: 'prep-arrays-two-sum' },
    });
    expect(legacyPrepImported).not.toHaveBeenCalled();
    expect(runtimePrepLoads).toHaveBeenCalledOnce();
  });

  it('returns undefined for a missing id without importing the legacy eager prep group', async () => {
    runtimePrepLoads.mockClear();
    await expect(loadAnimation('missing-animation')).resolves.toBeUndefined();
    expect(legacyPrepImported).not.toHaveBeenCalled();
    expect(runtimePrepLoads).not.toHaveBeenCalled();
  });
});
