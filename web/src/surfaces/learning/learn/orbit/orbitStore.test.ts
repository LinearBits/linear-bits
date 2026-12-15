import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrbitSnapshot } from '@/platform';

const { fetchOrbit } = vi.hoisted(() => ({ fetchOrbit: vi.fn() }));
vi.mock('@/platform', () => ({ fetchOrbit }));

import {
  ORBIT_FRESH_MS,
  loadOrbit,
  orbitEntry,
  patchOrbit,
  resetOrbitStoreForTests,
  subscribeOrbit,
} from './orbitStore';

const snapshot: OrbitSnapshot = {
  entityType: 'item',
  entityId: 'two-sum-sorted',
  levels: [
    { reaction: 'locks-in', count: 0 },
    { reaction: 'over-the-top', count: 1 },
    { reaction: 'hard-to-picture', count: 0 },
  ],
  electrons: [],
  overflow: {},
  mine: null,
  comments: [],
  nextBefore: null,
  nextBeforeId: null,
  commentCount: 0,
  canModerate: false,
};

beforeEach(() => {
  resetOrbitStoreForTests();
  fetchOrbit.mockReset();
  fetchOrbit.mockResolvedValue({ ok: true, status: 200, data: snapshot });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('orbitStore', () => {
  it('reads once for concurrent callers and keeps the snapshot fresh for a minute', async () => {
    await Promise.all([loadOrbit('item', 'two-sum-sorted'), loadOrbit('item', 'two-sum-sorted')]);
    expect(fetchOrbit).toHaveBeenCalledTimes(1);
    expect(orbitEntry('item', 'two-sum-sorted').status).toBe('ready');

    await loadOrbit('item', 'two-sum-sorted');
    expect(fetchOrbit).toHaveBeenCalledTimes(1);

    await loadOrbit('item', 'two-sum-sorted', { force: true });
    expect(fetchOrbit).toHaveBeenCalledTimes(2);
  });

  it('re-reads after the freshness window and for a new viewer', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-14T12:00:00Z'));
    await loadOrbit('item', 'two-sum-sorted', { audience: 1 });
    // `mine` is per viewer: a sign-in must not inherit the guest's read.
    await loadOrbit('item', 'two-sum-sorted', { audience: 2 });
    expect(fetchOrbit).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date(Date.now() + ORBIT_FRESH_MS + 1));
    await loadOrbit('item', 'two-sum-sorted', { audience: 2 });
    expect(fetchOrbit).toHaveBeenCalledTimes(3);
  });

  it('does not let a guest read land for the next viewer', async () => {
    let resolveGuest: (value: { ok: true; status: number; data: OrbitSnapshot }) => void = () => {};
    fetchOrbit.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveGuest = resolve;
      }),
    );
    const guest = loadOrbit('item', 'two-sum-sorted', { audience: 1 });
    fetchOrbit.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...snapshot, commentCount: 4 },
    });

    const member = loadOrbit('item', 'two-sum-sorted', { audience: 2 });
    expect(orbitEntry('item', 'two-sum-sorted').snapshot).toBeNull();

    resolveGuest({ ok: true, status: 200, data: { ...snapshot, commentCount: 1 } });
    await guest;
    await member;

    expect(orbitEntry('item', 'two-sum-sorted').audience).toBe(2);
    expect(orbitEntry('item', 'two-sum-sorted').snapshot?.commentCount).toBe(4);
    expect(fetchOrbit).toHaveBeenCalledTimes(2);
  });

  it('drops the previous viewer snapshot when the new read fails', async () => {
    await loadOrbit('item', 'two-sum-sorted', { audience: 1 });
    fetchOrbit.mockResolvedValueOnce({ ok: false, status: 500, error: 'down' });

    await loadOrbit('item', 'two-sum-sorted', { audience: 2 });

    const entry = orbitEntry('item', 'two-sum-sorted');
    expect(entry.audience).toBe(2);
    expect(entry.status).toBe('error');
    expect(entry.snapshot).toBeNull();
  });

  it('marks a 503 as paused and keeps the last snapshot on an error', async () => {
    await loadOrbit('item', 'two-sum-sorted');
    fetchOrbit.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    await loadOrbit('item', 'two-sum-sorted', { force: true });
    const paused = orbitEntry('item', 'two-sum-sorted');
    expect(paused.status).toBe('paused');
    expect(paused.snapshot).toEqual(snapshot);

    fetchOrbit.mockRejectedValueOnce(new Error('offline'));
    await loadOrbit('item', 'two-sum-sorted', { force: true });
    expect(orbitEntry('item', 'two-sum-sorted').status).toBe('error');
  });

  it('notifies subscribers of a patch and ignores patches on an empty entry', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOrbit('item', 'two-sum-sorted', listener);
    patchOrbit('item', 'two-sum-sorted', (current) => ({ ...current, commentCount: 9 }));
    expect(listener).not.toHaveBeenCalled();

    await loadOrbit('item', 'two-sum-sorted');
    patchOrbit('item', 'two-sum-sorted', (current) => ({ ...current, commentCount: 9 }));
    expect(orbitEntry('item', 'two-sum-sorted').snapshot?.commentCount).toBe(9);
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });

  it('ignores patches from a stale audience generation', async () => {
    await loadOrbit('item', 'two-sum-sorted', { audience: 2 });
    patchOrbit('item', 'two-sum-sorted', (current) => ({ ...current, commentCount: 99 }), {
      audience: 1,
    });
    expect(orbitEntry('item', 'two-sum-sorted').snapshot?.commentCount).toBe(0);

    patchOrbit('item', 'two-sum-sorted', (current) => ({ ...current, commentCount: 5 }), {
      audience: 2,
    });
    expect(orbitEntry('item', 'two-sum-sorted').snapshot?.commentCount).toBe(5);
  });

  it('drops a read that started before a local write', async () => {
    await loadOrbit('item', 'two-sum-sorted');
    let resolveRead: (value: { ok: true; status: number; data: OrbitSnapshot }) => void = () => {};
    fetchOrbit.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRead = resolve;
      }),
    );
    const read = loadOrbit('item', 'two-sum-sorted', { force: true });
    patchOrbit('item', 'two-sum-sorted', (current) => ({ ...current, mine: 'locks-in' }));

    resolveRead({ ok: true, status: 200, data: snapshot });
    await read;
    const entry = orbitEntry('item', 'two-sum-sorted');
    expect(entry.snapshot?.mine).toBe('locks-in');
    expect(entry.status).toBe('ready');
  });

  it('does not let a forced read after a write share the older in-flight read', async () => {
    await loadOrbit('item', 'two-sum-sorted');
    let resolveOld: (value: { ok: true; status: number; data: OrbitSnapshot }) => void = () => {};
    fetchOrbit.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    );
    const old = loadOrbit('item', 'two-sum-sorted', { force: true });
    patchOrbit('item', 'two-sum-sorted', (current) => ({ ...current, mine: 'locks-in' }));
    // The write failed; the server still has no reaction for this viewer.
    fetchOrbit.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...snapshot, commentCount: 3 },
    });
    await loadOrbit('item', 'two-sum-sorted', { force: true });
    expect(fetchOrbit).toHaveBeenCalledTimes(3);
    expect(orbitEntry('item', 'two-sum-sorted').snapshot?.mine).toBeNull();

    resolveOld({ ok: true, status: 200, data: snapshot });
    await old;
    expect(orbitEntry('item', 'two-sum-sorted').snapshot?.commentCount).toBe(3);
  });
});
