// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { resetLearnDeckPrefsForTests } from './learnDeckPrefs';

// The hook is exercised through the store it wraps; both share `load`.
async function read() {
  const mod = await import('./learnDeckPrefs');
  mod.resetLearnDeckPrefsForTests();
  return mod;
}

describe('learnDeckPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    resetLearnDeckPrefsForTests();
  });

  it('starts with every drawer closed', async () => {
    await read();
    // The calm default: nothing open until the learner opens something.
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARN_DECK) ?? '{}');
    expect(raw.open).toEqual([]);
  });

  it('drops ids that are no longer drawers', async () => {
    localStorage.setItem(
      STORAGE_KEYS.LEARN_DECK,
      JSON.stringify({ open: ['progress', 'a-retired-drawer'] }),
    );
    const { resetLearnDeckPrefsForTests: reset } = await read();
    reset();
    // A stale blob from an older build must not open a drawer that is gone.
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARN_DECK) ?? '{}');
    expect(raw.open).toEqual(['progress']);
  });

  it('ignores a malformed blob rather than throwing', async () => {
    localStorage.setItem(STORAGE_KEYS.LEARN_DECK, '{"open":"progress"}');
    const { resetLearnDeckPrefsForTests: reset } = await read();
    expect(() => reset()).not.toThrow();
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARN_DECK) ?? '{}');
    expect(raw.open).toEqual([]);
  });

  it('deduplicates a repeated id', async () => {
    localStorage.setItem(
      STORAGE_KEYS.LEARN_DECK,
      JSON.stringify({ open: ['library', 'library', 'progress'] }),
    );
    const { resetLearnDeckPrefsForTests: reset } = await read();
    reset();
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARN_DECK) ?? '{}');
    expect(raw.open).toEqual(['library', 'progress']);
  });
});
