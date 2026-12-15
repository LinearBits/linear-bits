// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPendingDeletes } from './pendingDeletes';
import { setSyncActive } from './syncSession';

const KEY = 'linear-pad:test-deletes-cross-tab';

function otherTabWrote(ids: string[] | null): void {
  const newValue = ids === null ? null : JSON.stringify(ids);
  if (newValue === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, newValue);
  window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue }));
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  setSyncActive(false);
  vi.useRealTimers();
});

describe('createPendingDeletes across tabs', () => {
  it('stops retrying a delete another tab cancelled by re-writing the row', async () => {
    const send = vi.fn(async () => ({ ok: false, retryable: true, status: 503 }));
    const deletes = createPendingDeletes({ storageKey: () => KEY, send });
    setSyncActive(true);

    deletes.track('note:two-sum');
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);

    // The learner writes the note again in another tab, which forgets the tombstone.
    otherTabWrote(null);
    await vi.advanceTimersByTimeAsync(5 * 60_000);

    expect(send).toHaveBeenCalledTimes(1);
    expect(deletes.has('note:two-sum')).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('keeps another tab tombstones when this tab persists its own', () => {
    const deletes = createPendingDeletes({ storageKey: () => KEY, send: vi.fn() });
    deletes.track('note:mine');

    otherTabWrote(['note:mine', 'read:theirs']);
    deletes.track('note:later');

    expect(JSON.parse(localStorage.getItem(KEY) ?? '[]')).toEqual([
      'note:mine',
      'read:theirs',
      'note:later',
    ]);
  });
});
