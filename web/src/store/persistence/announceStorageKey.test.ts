/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { announceStorageKey } from './announceStorageKey';

describe('announceStorageKey', () => {
  it('dispatches a same-document storage event carrying the key and the new value', () => {
    const seen: Array<[string | null, string | null]> = [];
    const onStorage = (event: StorageEvent): void => {
      seen.push([event.key, event.newValue]);
    };
    window.addEventListener('storage', onStorage);
    try {
      announceStorageKey('linear-pad:notes:two-sum', 'body');
      announceStorageKey('linear-pad:notes:two-sum', null);
    } finally {
      window.removeEventListener('storage', onStorage);
    }
    expect(seen).toEqual([
      ['linear-pad:notes:two-sum', 'body'],
      ['linear-pad:notes:two-sum', null],
    ]);
  });
});
