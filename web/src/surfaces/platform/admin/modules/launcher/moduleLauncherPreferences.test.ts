/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  loadLauncherPreferences,
  recordRecent,
  saveLauncherPreferences,
  toggleFavorite,
  useLauncherPreferences,
  type ModuleLauncherPreferences,
} from './moduleLauncherPreferences';
import { memoryStorage } from '@admin/test/memoryStorage';

const OWNER_A = 'admin-1';
const OWNER_B = 'admin-2';
const storageKey = (ownerId: string) =>
  `linear-pad.admin.launcher.v2.${encodeURIComponent(ownerId)}`;
const defaults: ModuleLauncherPreferences = {
  favorites: [],
  recent: [],
  density: 'compact',
};

describe('moduleLauncherPreferences', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('returns fresh defaults when preferences are absent or malformed', () => {
    const first = loadLauncherPreferences(OWNER_A);
    expect(first).toEqual(defaults);
    first.favorites.push('content');
    expect(loadLauncherPreferences(OWNER_A)).toEqual(defaults);

    localStorage.setItem(storageKey(OWNER_A), '{not-json');
    expect(loadLauncherPreferences(OWNER_A)).toEqual(defaults);
  });

  it('validates ids and migrates legacy comfortable density to compact', () => {
    localStorage.setItem(
      storageKey(OWNER_A),
      JSON.stringify({
        favorites: ['content', ' content ', '', 7, 'pages', 'content'],
        recent: ['one', 'two', 'one', 'three', 'four', 'five', 'six'],
        density: 'comfortable',
        sort: 'newest',
      }),
    );

    expect(loadLauncherPreferences(OWNER_A)).toEqual({
      favorites: ['content', 'pages'],
      recent: ['one', 'two', 'three', 'four', 'five'],
      density: 'compact',
    });
  });

  it('normalizes and persists valid preferences', () => {
    const saved = saveLauncherPreferences(
      {
        favorites: [' content ', 'content', 'pages'],
        recent: ['six', 'five', 'four', 'three', 'two', 'one'],
        density: 'compact',
      },
      OWNER_A,
    );

    expect(saved).toEqual({
      favorites: ['content', 'pages'],
      recent: ['six', 'five', 'four', 'three', 'two'],
      density: 'compact',
    });
    expect(JSON.parse(localStorage.getItem(storageKey(OWNER_A)) || 'null')).toEqual(saved);
  });

  it('isolates persisted preferences by owner', () => {
    saveLauncherPreferences({ ...defaults, favorites: ['content'] }, OWNER_A);
    saveLauncherPreferences({ ...defaults, favorites: ['pages'] }, OWNER_B);

    expect(loadLauncherPreferences(OWNER_A).favorites).toEqual(['content']);
    expect(loadLauncherPreferences(OWNER_B).favorites).toEqual(['pages']);
  });

  it('adds and removes a favorite without writing storage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const added = toggleFavorite(defaults, ' content ');
    expect(added).toEqual({ ...defaults, favorites: ['content'] });

    const removed = toggleFavorite(added, 'content');
    expect(removed).toEqual(defaults);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('records unique recent modules without writing storage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const current: ModuleLauncherPreferences = {
      ...defaults,
      recent: ['one', 'two', 'three', 'four', 'five'],
    };

    const moved = recordRecent(current, 'three');
    expect(moved.recent).toEqual(['three', 'one', 'two', 'four', 'five']);

    const added = recordRecent(moved, 'six');
    expect(added.recent).toEqual(['six', 'three', 'one', 'two', 'four']);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('ignores invalid ids and swallows storage failures', () => {
    expect(toggleFavorite(defaults, '   ')).toEqual(defaults);
    expect(recordRecent(defaults, '')).toEqual(defaults);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadLauncherPreferences(OWNER_A)).toEqual(defaults);
    vi.restoreAllMocks();

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(saveLauncherPreferences({ ...defaults, favorites: ['content'] }, OWNER_A)).toEqual({
      ...defaults,
      favorites: ['content'],
    });
  });

  it('keeps the same preferences object across writes that change nothing it reads', () => {
    const { result } = renderHook(() => useLauncherPreferences(OWNER_A));
    const first = result.current;
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'some-other-key' }));
      saveLauncherPreferences(defaults, OWNER_A);
    });
    expect(result.current).toBe(first);
    act(() => {
      saveLauncherPreferences({ ...defaults, favorites: ['content'] }, OWNER_A);
    });
    expect(result.current.favorites).toEqual(['content']);
  });
});
