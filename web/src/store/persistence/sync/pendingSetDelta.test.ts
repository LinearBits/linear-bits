import { describe, expect, it, vi } from 'vitest';
import { syncFailure, SYNC_OK } from '@/lib/network/syncResult';
import { createPendingSetDelta, pushSetDeltaBatches, splitSetDelta } from './pendingSetDelta';

const everything = () => true;
const nothing = () => false;

describe('createPendingSetDelta', () => {
  it('keeps the last intent per member', () => {
    const pending = createPendingSetDelta();
    pending.add('a');
    pending.add('b');
    pending.remove('a');
    pending.remove('c');
    pending.add('c');

    const has = (key: string) => key === 'b' || key === 'c';
    expect(pending.take(has)).toEqual({ add: ['b', 'c'], remove: ['a'] });
    expect(pending.isRemoved('a')).toBe(true);
    expect(pending.isRemoved('c')).toBe(false);
  });

  it('queues many adds at once and lists queued removes as a set', () => {
    const pending = createPendingSetDelta();
    pending.addAll(['a', 'b']);
    pending.remove('c');
    expect(pending.take(() => true).add).toEqual(['a', 'b']);
    expect([...pending.removedKeys()]).toEqual(['c']);
    expect(pending.isRemoved('c')).toBe(true);
  });

  it('records the difference between two snapshots', () => {
    const pending = createPendingSetDelta();
    pending.record(['a', 'b'], ['b', 'c']);
    expect(pending.take((key) => key !== 'a')).toEqual({ add: ['c'], remove: ['a'] });
  });

  it('holds back operations the pushed value no longer agrees with', () => {
    const pending = createPendingSetDelta();
    pending.add('added-then-replaced-away');
    pending.remove('removed-then-merged-back');
    expect(pending.take(nothing).add).toEqual([]);
    expect(pending.take(everything).remove).toEqual([]);
  });

  it('settles what a push delivered unless it was reversed meanwhile', () => {
    const pending = createPendingSetDelta();
    pending.add('a');
    pending.add('b');
    pending.remove('c');
    const sent = pending.take((key) => key !== 'c');

    // While the request was in flight: "a" un-saved, "d" saved.
    pending.remove('a');
    pending.add('d');
    pending.settle(sent);

    expect(pending.take((key) => key === 'd')).toEqual({ add: ['d'], remove: ['a'] });
  });

  it('keeps everything when nothing settles, and forgets everything on clear', () => {
    const pending = createPendingSetDelta();
    pending.add('a');
    pending.remove('b');
    expect(pending.take((key) => key === 'a')).toEqual({ add: ['a'], remove: ['b'] });
    expect(pending.take((key) => key === 'a')).toEqual({ add: ['a'], remove: ['b'] });
    pending.clear();
    expect(pending.take(everything)).toEqual({ add: [], remove: [] });
  });
});

describe('splitSetDelta', () => {
  it('fills each request up to the cap, removals first', () => {
    expect(splitSetDelta({ add: ['a1', 'a2', 'a3'], remove: ['r1', 'r2'] }, 2)).toEqual([
      { remove: ['r1', 'r2'], add: [] },
      { remove: [], add: ['a1', 'a2'] },
      { remove: [], add: ['a3'] },
    ]);
    expect(splitSetDelta({ add: ['a1', 'a2'], remove: ['r1'] }, 2)).toEqual([
      { remove: ['r1'], add: ['a1'] },
      { remove: [], add: ['a2'] },
    ]);
    expect(splitSetDelta({ add: [], remove: [] }, 2)).toEqual([]);
  });
});

describe('pushSetDeltaBatches', () => {
  it('stops at the first failed batch and leaves the rest queued', async () => {
    const pending = createPendingSetDelta();
    for (const key of ['a', 'b', 'c']) pending.add(key);
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ...SYNC_OK, value: ['a'] })
      .mockResolvedValueOnce(syncFailure(503));

    const result = await pushSetDeltaBatches(
      splitSetDelta(pending.take(everything), 1),
      pending,
      send,
    );

    expect(result).toMatchObject({ ok: false, retryable: true });
    expect(send).toHaveBeenCalledTimes(2);
    expect(pending.take(everything)).toEqual({ add: ['b', 'c'], remove: [] });
  });

  it('returns the last response and still asks once when there is nothing to send', async () => {
    const pending = createPendingSetDelta();
    const send = vi.fn().mockResolvedValue({ ...SYNC_OK, value: ['server'] });

    const result = await pushSetDeltaBatches([], pending, send);

    expect(send).toHaveBeenCalledExactlyOnceWith({ add: [], remove: [] });
    expect(result.value).toEqual(['server']);
  });
});
