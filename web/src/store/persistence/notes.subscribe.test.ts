// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { setItemNote, subscribeItemNote } from './notes';

const itemId = 'two-sum-sorted';

describe('subscribeItemNote', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('hands the listener the value the event carries, not a store re-read', () => {
    // The synthetic announce fires BEFORE the sync engine commits pulled data,
    // and a cross-tab per-item event lands up to 500ms before the blob write
    // that refreshes this tab's store — so the store is the wrong source at
    // notification time. The event body is fresh in every path.
    setItemNote(itemId, 'old local body');

    const seen: (string | null)[] = [];
    const unsubscribe = subscribeItemNote(itemId, (body) => seen.push(body));

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.NOTES(itemId),
        newValue: 'newer remote body',
        storageArea: localStorage,
      }),
    );
    expect(seen).toEqual(['newer remote body']);

    // A remote delete announces null; adopting '' (not the stale store body)
    // is what keeps the next keystroke from resurrecting the deleted note.
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.NOTES(itemId),
        newValue: null,
        storageArea: localStorage,
      }),
    );
    expect(seen).toEqual(['newer remote body', null]);

    unsubscribe();
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.NOTES(itemId),
        newValue: 'after unsubscribe',
        storageArea: localStorage,
      }),
    );
    expect(seen).toHaveLength(2);
  });

  it('ignores other keys', () => {
    const seen: (string | null)[] = [];
    subscribeItemNote(itemId, (body) => seen.push(body));
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.NOTES('binary-search'),
        newValue: 'someone else',
        storageArea: localStorage,
      }),
    );
    expect(seen).toHaveLength(0);
  });
});
