import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPendingDeletes } from './pendingDeletes';
import { setSyncActive } from './syncSession';

const KEY = 'linear-pad:test-deletes';

beforeEach(() => {
  localStorage.clear();
  setSyncActive(false);
});

afterEach(() => {
  setSyncActive(false);
  vi.useRealTimers();
});

describe('createPendingDeletes', () => {
  it('records a tombstone while sync is inactive and defers the request', () => {
    const send = vi.fn(async () => ({ ok: true }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });

    deletes.track('note:two-sum');

    // The delete happened offline: nothing goes out, but the tombstone exists so
    // the next hydrate cannot pull the row back.
    expect(send).not.toHaveBeenCalled();
    expect(deletes.has('note:two-sum')).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '[]')).toEqual(['note:two-sum']);
  });

  it('sends the time the learner deleted the row, not the time of a later resume', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-01T10:00:00.000Z'));
    const send = vi.fn(async (_id: string, _at?: string) => ({ ok: true }));
    createPendingDeletes({ storageKey: () => KEY, send }).track('note:two-sum');

    vi.setSystemTime(new Date('2026-11-03T08:00:00.000Z'));
    const reloaded = createPendingDeletes({ storageKey: () => KEY, send });
    setSyncActive(true);
    reloaded.resume();
    await Promise.resolve();

    expect(send).toHaveBeenCalledWith('note:two-sum', '2026-11-01T10:00:00.000Z');
    await Promise.resolve();
    expect(localStorage.getItem(`${KEY}:at`)).toBeNull();
  });

  it('survives a reload: a fresh instance rehydrates and replays outstanding tombstones', async () => {
    localStorage.setItem(KEY, JSON.stringify(['note:two-sum']));
    const send = vi.fn(async () => ({ ok: true }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });

    expect(deletes.has('note:two-sum')).toBe(true); // survived the tab close

    setSyncActive(true);
    deletes.resume();
    await Promise.resolve();

    expect(send).toHaveBeenCalledWith('note:two-sum');
    expect(deletes.size).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull(); // acked → released
  });

  it('keeps the tombstone persisted after the in-session retry loop gives up', async () => {
    vi.useFakeTimers();
    const send = vi.fn(async () => ({ ok: false }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });
    setSyncActive(true);

    deletes.track('read:lesson-1');
    await vi.advanceTimersByTimeAsync(5 * 60_000);

    // The retry loop is bounded — but the row is still deleted locally, so the id
    // has to outlive the loop or the next pull resurrects the lesson.
    expect(send.mock.calls.length).toBeLessThanOrEqual(7);
    expect(deletes.has('read:lesson-1')).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '[]')).toEqual(['read:lesson-1']);
  });

  it('drops poison non-retryable failures so they cannot loop forever', async () => {
    const send = vi.fn(async () => ({ ok: false, retryable: false, status: 400 }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });
    setSyncActive(true);

    deletes.track('note:bad-id');
    await Promise.resolve();

    expect(deletes.has('note:bad-id')).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('treats 404 as acknowledged (already deleted remotely)', async () => {
    const send = vi.fn(async () => ({ ok: false, retryable: false, status: 404 }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });
    setSyncActive(true);

    deletes.track('read:gone');
    await Promise.resolve();

    expect(deletes.size).toBe(0);
  });

  it('holds auth failures without dropping the tombstone', async () => {
    const send = vi.fn(async () => ({ ok: false, retryable: false, status: 401 }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });
    setSyncActive(true);

    deletes.track('note:two-sum');
    await Promise.resolve();

    expect(send).toHaveBeenCalledTimes(1);
    expect(deletes.has('note:two-sum')).toBe(true);
  });

  it('scopes tombstones per profile so one account cannot strip another account rows', () => {
    let scope = 'user-a';
    const send = vi.fn(async () => ({ ok: true }));
    const deletes = createPendingDeletes({ storageKey: () => `${KEY}:${scope}`, send });

    deletes.track('note:two-sum');
    expect(deletes.has('note:two-sum')).toBe(true);

    scope = 'user-b';
    expect(deletes.has('note:two-sum')).toBe(false);
    expect(deletes.size).toBe(0);
  });

  it('forgets a tombstone once the row is written again', () => {
    const send = vi.fn(async () => ({ ok: true }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });

    deletes.track('note:two-sum');
    deletes.forget('note:two-sum');

    expect(deletes.has('note:two-sum')).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  // FE-PERSIST-011: sign-out used to wipe the account's un-acked deletes, so its
  // next sign-in pulled the deleted rows back. Only another account's scope
  // must not see them.
  it('clear keeps the persisted set for the same account (sign-out)', () => {
    let scope = 'user-a';
    const send = vi.fn(async () => ({ ok: true }));
    const deletes = createPendingDeletes({ storageKey: () => `${KEY}:${scope}`, send });

    deletes.track('note:two-sum');
    deletes.clear();
    scope = 'guest';
    expect(deletes.size).toBe(0);
    expect(JSON.parse(localStorage.getItem(`${KEY}:user-a`) ?? '[]')).toEqual(['note:two-sum']);

    scope = 'user-a';
    expect(deletes.has('note:two-sum')).toBe(true);
  });

  it('flushAndWait sends every outstanding tombstone and reports the outcome', async () => {
    const send = vi.fn(async (id: string) =>
      id === 'note:offline' ? { ok: false, retryable: true, status: 0 } : { ok: true },
    );
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });
    deletes.track('note:two-sum');
    deletes.track('note:offline');
    setSyncActive(true);

    await expect(deletes.flushAndWait()).resolves.toBe(false);
    expect(deletes.has('note:two-sum')).toBe(false);
    expect(deletes.has('note:offline')).toBe(true);

    deletes.forget('note:offline');
    await expect(deletes.flushAndWait()).resolves.toBe(true);
  });
});
