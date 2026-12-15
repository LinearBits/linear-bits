/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearDojoProgress,
  dojoCompletedCount,
  getDojoProgressEpoch,
  getDojoProgressStore,
  isDojoLevelUnlocked,
  listPersistedDojoGameIds,
  subscribeDojoProgressEpoch,
  type DojoProgress,
} from './dojoProgress';
import { markLevelComplete, readVimProgress } from '@/store/vim/vimProgress';

describe('clearDojoProgress', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDojoProgress();
  });

  it('empties live stores and sweeps the progress keyspace, keeping settings', () => {
    const store = getDojoProgressStore('heaps');
    store.markLevelComplete('hp-01', 4, 3);
    expect(store.read().levels['hp-01']?.completed).toBe(true);
    localStorage.setItem(STORAGE_KEYS.VIM_PROGRESS, '{"levels":{}}');
    localStorage.setItem(STORAGE_KEYS.DOJO_THEME, '"dark"');

    clearDojoProgress();

    // The in-memory value has to go too: a key sweep alone leaves the previous
    // account's levels on screen and in the next converge push.
    expect(store.read().levels).toEqual({});
    expect(localStorage.getItem(STORAGE_KEYS.DOJO_PROGRESS('heaps'))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.VIM_PROGRESS)).toBeNull();
    // Theme/accent/mute belong to the device, not the account.
    expect(localStorage.getItem(STORAGE_KEYS.DOJO_THEME)).toBe('"dark"');
  });

  it('empties the Vim Dojo store in memory, not just its key', () => {
    markLevelComplete('vim-01', 3, 3);
    expect(readVimProgress().levels['vim-01']?.completed).toBe(true);

    clearDojoProgress();

    // The Vim store is a singleton outside `stores`, so sweeping its key alone
    // left the signed-out account's levels on the hub until a full reload.
    expect(readVimProgress().levels).toEqual({});
    expect(localStorage.getItem(STORAGE_KEYS.VIM_PROGRESS)).toBeNull();
  });

  it('backs the Vim facade with the generic store while retaining its original key', () => {
    const genericVim = getDojoProgressStore('vim');

    markLevelComplete('basic-01', 3, 2);
    expect(genericVim.read().levels['basic-01']).toEqual({
      completed: true,
      bestMoves: 3,
      stars: 2,
    });

    genericVim.markLevelComplete('basic-02', 4, 3);
    expect(readVimProgress().levels['basic-02']?.completed).toBe(true);
    expect(STORAGE_KEYS.DOJO_PROGRESS('vim')).toBe(STORAGE_KEYS.VIM_PROGRESS);
    expect(localStorage.getItem(STORAGE_KEYS.VIM_PROGRESS)).not.toBeNull();
  });

  it('keeps pattern-game and per-problem arcade stores isolated by their exact game id', () => {
    const patternId = 'binary-search';
    const binaryGameId = 'problem-arcade:binary-search';
    const twoSumGameId = 'problem-arcade:two-sum-sorted';
    const pattern = getDojoProgressStore(patternId);
    const binaryGame = getDojoProgressStore(binaryGameId);
    const twoSumGame = getDojoProgressStore(twoSumGameId);
    const binaryGameLevel = `${binaryGameId}:1`;

    pattern.markLevelComplete('bs-01', 3, 2);
    binaryGame.markLevelComplete(binaryGameLevel, 4, 3);

    expect(pattern.read().levels['bs-01']?.completed).toBe(true);
    expect(pattern.read().levels[binaryGameLevel]).toBeUndefined();
    expect(binaryGame.read().levels['bs-01']).toBeUndefined();
    expect(binaryGame.read().levels[binaryGameLevel]?.completed).toBe(true);
    expect(twoSumGame.read().levels).toEqual({});
    expect(localStorage.getItem(STORAGE_KEYS.DOJO_PROGRESS(patternId))).not.toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.DOJO_PROGRESS(binaryGameId))).not.toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.DOJO_PROGRESS(twoSumGameId))).toBeNull();
  });

  it('enumerates exact persisted game ids without treating settings as progress', () => {
    const gameId = 'problem-arcade:binary-search';
    const persistedOnlyGameId = 'problem-arcade:merge-intervals-persisted-only';
    getDojoProgressStore(gameId).markLevelComplete(`${gameId}:1`, 2, 3);
    localStorage.setItem(
      STORAGE_KEYS.DOJO_PROGRESS(persistedOnlyGameId),
      JSON.stringify({ levels: {} }),
    );
    localStorage.setItem(STORAGE_KEYS.DOJO_THEME, '"dark"');

    expect(listPersistedDojoGameIds()).toContain(gameId);
    expect(listPersistedDojoGameIds()).toContain(persistedOnlyGameId);
    expect(listPersistedDojoGameIds()).not.toContain('theme');
  });
});

describe('dojo progress readers', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDojoProgress();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads store values as they are and still normalizes a hand-built map', () => {
    const store = getDojoProgressStore('readers-game');
    store.markLevelComplete('r-01', 3, 2);
    const entries = vi.spyOn(Object, 'entries');
    const unlocked = isDojoLevelUnlocked(['r-01', 'r-02'], 1, store.read());
    const completed = dojoCompletedCount(['r-01', 'r-02'], store.read());
    // The store's value was normalized when it was written; nothing rebuilds it.
    const rebuilds = entries.mock.calls.length;
    entries.mockRestore();
    expect(unlocked).toBe(true);
    expect(completed).toBe(1);
    expect(rebuilds).toBe(0);

    const raw = {
      levels: { ' r-01 ': { completed: true, bestMoves: 3, stars: 9 } },
    } as unknown as DojoProgress;
    expect(isDojoLevelUnlocked(['r-01', 'r-02'], 1, raw)).toBe(true);
    expect(dojoCompletedCount([' r-01', 'r-01', 'r-02'], raw)).toBe(1);
  });

  it('keeps the known game ids without rescanning storage on every read', () => {
    localStorage.setItem(STORAGE_KEYS.DOJO_PROGRESS('persisted-only'), '{"levels":{}}');
    const key = vi.spyOn(localStorage, 'key');
    expect(listPersistedDojoGameIds()).toContain('persisted-only');
    expect(key).toHaveBeenCalled();

    key.mockClear();
    getDojoProgressStore('created-later');
    const ids = listPersistedDojoGameIds();
    expect(ids).toContain('persisted-only');
    expect(ids).toContain('created-later');
    expect(key).not.toHaveBeenCalled();

    // Sign-out drops the cache, so the next read sees storage as it now is.
    clearDojoProgress();
    expect(listPersistedDojoGameIds()).not.toContain('persisted-only');
  });
});

describe('dojo progress epoch', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDojoProgress();
  });

  it('moves on any store write, including one to a store opened later', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDojoProgressEpoch(listener);
    const before = getDojoProgressEpoch();

    getDojoProgressStore('problem-arcade:epoch-a').markLevelComplete('arcade-1', 4, 2);
    expect(getDojoProgressEpoch()).toBeGreaterThan(before);
    expect(listener).toHaveBeenCalled();

    listener.mockClear();
    getDojoProgressStore('problem-arcade:epoch-b').write({
      levels: { 'arcade-1': { completed: true, bestMoves: 1, stars: 3 } },
    });
    expect(listener).toHaveBeenCalled();

    listener.mockClear();
    clearDojoProgress();
    expect(listener).toHaveBeenCalled();

    unsubscribe();
    listener.mockClear();
    getDojoProgressStore('problem-arcade:epoch-a').markLevelComplete('arcade-2', 4, 2);
    expect(listener).not.toHaveBeenCalled();
  });

  it('moves when another tab writes a game this tab never opened', () => {
    listPersistedDojoGameIds();
    const before = getDojoProgressEpoch();
    const key = STORAGE_KEYS.DOJO_PROGRESS('problem-arcade:other-tab');
    localStorage.setItem(key, '{"levels":{}}');
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: '{"levels":{}}' }));
    expect(getDojoProgressEpoch()).toBeGreaterThan(before);
    expect(listPersistedDojoGameIds()).toContain('problem-arcade:other-tab');
  });
});
