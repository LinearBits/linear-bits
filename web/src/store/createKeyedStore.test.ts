import { describe, expect, it } from 'vitest';
import { createKeyedStore } from './createKeyedStore';

describe('createKeyedStore entry budget', () => {
  it('evicts the least recently used inactive entry', () => {
    const store = createKeyedStore<number>({ maxEntries: 2 });
    store.seed('first', 1);
    store.seed('second', 2);
    expect(store.get('first')).toBe(1);

    store.seed('third', 3);
    expect(store.get('second')).toBeNull();
    expect(store.get('first')).toBe(1);
    expect(store.get('third')).toBe(3);
  });

  it('retains subscribed and newly seeded entries until a subscriber leaves', () => {
    const store = createKeyedStore<number>({ maxEntries: 1 });
    const unsubscribe = store.subscribe('active', () => {});
    store.seed('active', 1);
    store.seed('new', 2);

    expect(store.get('active')).toBe(1);
    expect(store.get('new')).toBe(2);
    unsubscribe();
    expect(store.get('active')).toBeNull();
    expect(store.get('new')).toBe(2);
  });

  it('rejects a budget that would discard every snapshot', () => {
    expect(() => createKeyedStore({ maxEntries: 0 })).toThrow(RangeError);
  });
});
