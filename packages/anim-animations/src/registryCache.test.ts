import { describe, expect, it, vi } from 'vitest';
import { PREP_DATA } from './imported/prepManifest';

const loadPrepAnimation = vi.hoisted(() => vi.fn());

vi.mock('./imported/runtimePrep', () => ({
  loadPrepAnimation,
  invalidateRuntimePrepAnimation: vi.fn(),
}));

import { invalidateAnimation, loadAnimation } from './registry';

describe('development animation registry cache', () => {
  it('retains only the eight most recently used plugins', async () => {
    invalidateAnimation();
    loadPrepAnimation.mockImplementation(async (id: string) => ({ meta: { id } }));
    const ids = PREP_DATA.slice(0, 9).map(({ id }) => id);
    for (const id of ids.slice(0, 8)) await loadAnimation(id);
    const first = await loadAnimation(ids[0]);
    await loadAnimation(ids[8]);
    expect(await loadAnimation(ids[0])).toBe(first);
    await loadAnimation(ids[1]);
    expect(loadPrepAnimation).toHaveBeenCalledTimes(10);
  });
});
