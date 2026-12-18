import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSafeStorage,
  resetSafeStorageWarningsForTests,
} from './safeStorage';
import { EMPTY_ARR, EMPTY_OBJ } from './void';

describe('shared void constants', () => {
  it('exposes frozen empty array and object references', () => {
    expect(EMPTY_ARR).toEqual([]);
    expect(EMPTY_OBJ).toEqual({});
    expect(Object.isFrozen(EMPTY_ARR)).toBe(true);
    expect(Object.isFrozen(EMPTY_OBJ)).toBe(true);
  });
});

describe('createSafeStorage', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  afterEach(() => {
    resetSafeStorageWarningsForTests();
    vi.restoreAllMocks();
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
  });

  it('returns null / no-ops when the storage getter throws SecurityError', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    const store = createSafeStorage('local');
    expect(store.getItem('a')).toBeNull();
    expect(() => store.setItem('a', '1')).not.toThrow();
    expect(store.keys()).toEqual([]);
  });

  it('deduplicates repeated warnings for the same kind, action, and key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const throwingStorage = {
      length: 0,
      clear() {},
      getItem() {
        throw new Error('blocked');
      },
      key() {
        return null;
      },
      removeItem() {},
      setItem() {},
    } satisfies Storage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: throwingStorage,
    });
    const store = createSafeStorage('local');
    store.getItem('k1');
    store.getItem('k1');
    store.getItem('k2');
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
