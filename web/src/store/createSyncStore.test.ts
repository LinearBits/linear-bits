/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSyncStore } from './createSyncStore';
import { readStorageJson } from './persistence/storage';

describe('createSyncStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
  });

  it('seeds its value from load()', () => {
    const store = createSyncStore('linear-pad:test', () => ({ n: 1 }));
    expect(store.get()).toEqual({ n: 1 });
  });

  it('set() persists via the default localStorage persister and updates get()', () => {
    const store = createSyncStore<{ n: number }>('linear-pad:test', () => ({ n: 1 }));
    store.set({ n: 2 });
    expect(store.get()).toEqual({ n: 2 });
    expect(readStorageJson('linear-pad:test', { n: 0 })).toEqual({ n: 2 });
  });

  it('update() derives the next value from the previous one', () => {
    const store = createSyncStore<number>('linear-pad:test', () => 10);
    store.update((prev) => prev + 5);
    expect(store.get()).toBe(15);
  });

  it('notifies subscribers on change and stops after unsubscribe', () => {
    const store = createSyncStore<number>('linear-pad:test', () => 0);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.set(1);
    store.update((n) => n + 1);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    store.set(99);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('uses a custom persister when provided instead of localStorage', () => {
    const save = vi.fn();
    const store = createSyncStore<number>('linear-pad:test', () => 0, save);
    store.set(7);
    expect(save).toHaveBeenCalledWith(7);
    expect(localStorage.getItem('linear-pad:test')).toBeNull();
  });

  it('reloads from storage events for the same key', () => {
    localStorage.setItem('linear-pad:test', JSON.stringify({ n: 1 }));
    const store = createSyncStore<{ n: number }>('linear-pad:test', () =>
      readStorageJson('linear-pad:test', { n: 0 }),
    );
    expect(store.get()).toEqual({ n: 1 });

    const listener = vi.fn();
    store.subscribe(listener);
    localStorage.setItem('linear-pad:test', JSON.stringify({ n: 9 }));
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'linear-pad:test',
        newValue: JSON.stringify({ n: 9 }),
        storageArea: localStorage,
      }),
    );
    expect(store.get()).toEqual({ n: 9 });
    expect(listener).toHaveBeenCalled();
  });

  it('update() reloads from storage before applying so a peer tab write is not clobbered', () => {
    localStorage.setItem('linear-pad:test', JSON.stringify({ n: 1 }));
    const store = createSyncStore<{ n: number }>('linear-pad:test', () =>
      readStorageJson('linear-pad:test', { n: 0 }),
    );
    expect(store.get()).toEqual({ n: 1 });

    // Peer tab wrote 10; this tab's in-memory value is still 1 until update().
    localStorage.setItem('linear-pad:test', JSON.stringify({ n: 10 }));
    store.update((prev) => ({ n: prev.n + 1 }));
    expect(store.get()).toEqual({ n: 11 });
  });
});
