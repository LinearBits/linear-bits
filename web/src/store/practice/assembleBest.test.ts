import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readRushBestSeconds, maybeWriteRushBest } from './assembleBest';

function mockStorage() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  } as Storage;
}

describe('assembleBest', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mockStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists rush scores', () => {
    expect(maybeWriteRushBest('learner-1', 'two-sum', 0, 12.5)).toBe(true);
    expect(readRushBestSeconds('learner-1', 'two-sum', 0)).toBe(12.5);
    expect(maybeWriteRushBest('learner-1', 'two-sum', 0, 10)).toBe(true);
    expect(readRushBestSeconds('learner-1', 'two-sum', 0)).toBe(10);
    expect(readRushBestSeconds('learner-2', 'two-sum', 0)).toBeNull();
  });
});
