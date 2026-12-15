import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PREP_DATA } from './prepManifest';

const loadPrepSimulator = vi.hoisted(() => vi.fn());
const invalidatePrepSimulator = vi.hoisted(() => vi.fn());

vi.mock('./prepSimulators/runtime', () => ({
  loadPrepSimulator,
  invalidatePrepSimulator,
}));

import { invalidateRuntimePrepAnimation, loadPrepAnimation } from './runtimePrep';

describe('runtime prep cache', () => {
  beforeEach(() => {
    invalidateRuntimePrepAnimation();
    loadPrepSimulator.mockReset();
    invalidatePrepSimulator.mockClear();
  });

  it('evicts a rejected first load so the next request retries', async () => {
    loadPrepSimulator
      .mockRejectedValueOnce(new Error('transient import failure'))
      .mockResolvedValueOnce(undefined);

    await expect(loadPrepAnimation('prep-arrays-two-sum')).rejects.toThrow(
      'transient import failure',
    );
    await expect(loadPrepAnimation('prep-arrays-two-sum')).resolves.toMatchObject({
      meta: { id: 'prep-arrays-two-sum' },
    });
    expect(loadPrepSimulator).toHaveBeenCalledTimes(2);
  });

  it('clears plugin and simulator ownership for id and all invalidation', async () => {
    loadPrepSimulator.mockResolvedValue(undefined);

    const first = await loadPrepAnimation('prep-arrays-two-sum');
    expect(await loadPrepAnimation('prep-arrays-two-sum')).toBe(first);
    invalidateRuntimePrepAnimation('prep-arrays-two-sum');
    const second = await loadPrepAnimation('prep-arrays-two-sum');
    expect(second).not.toBe(first);
    expect(invalidatePrepSimulator).toHaveBeenCalledWith('prep-arrays-two-sum');

    invalidateRuntimePrepAnimation();
    const third = await loadPrepAnimation('prep-arrays-two-sum');
    expect(third).not.toBe(second);
    expect(invalidatePrepSimulator).toHaveBeenCalledWith(undefined);
    expect(loadPrepSimulator).toHaveBeenCalledTimes(3);
  });

  it('retains only the eight most recently used prep plugins', async () => {
    loadPrepSimulator.mockResolvedValue(undefined);
    const ids = PREP_DATA.slice(0, 9).map(({ id }) => id);
    for (const id of ids.slice(0, 8)) await loadPrepAnimation(id);
    const first = await loadPrepAnimation(ids[0]);
    await loadPrepAnimation(ids[8]);
    expect(await loadPrepAnimation(ids[0])).toBe(first);
    await loadPrepAnimation(ids[1]);
    expect(loadPrepSimulator).toHaveBeenCalledTimes(10);
  });
});
