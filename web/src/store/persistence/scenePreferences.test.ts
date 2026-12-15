/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  createEmptyScenePreferences,
  FRONT_SCENE_ID,
  getSceneReactionWeight,
  hydrateScenePreferences,
  isSceneReactionId,
  mergeScenePreferences,
  readPinnedDefaultScene,
  readSceneReaction,
  resetScenePreferencesForTests,
  scenePreferencesSnapshot,
  scenePreferencesToRows,
  setPinnedDefaultScene,
  setSceneReaction,
  togglePinnedDefaultScene,
  toggleSceneReaction,
  usePinnedDefaultScene,
  useProblemSceneReactions,
  useSceneReaction,
} from './scenePreferences';

describe('scenePreferences', () => {
  afterEach(() => {
    localStorage.clear();
    resetScenePreferencesForTests();
  });

  it('accepts only real reaction ids, not Object.prototype members', () => {
    expect(isSceneReactionId('locks-in')).toBe(true);
    expect(isSceneReactionId('constructor')).toBe(false);
    expect(isSceneReactionId('toString')).toBe(false);
  });

  it('does not re-stamp a reaction or default pin that is already set', () => {
    setSceneReaction('subsets', 'subsets-three-doors', 'locks-in', 1000);
    setSceneReaction('subsets', 'subsets-three-doors', 'locks-in', 5000);
    expect(
      Object.values(scenePreferencesSnapshot().entries).find(
        (entry) => entry.sceneId === 'subsets-three-doors',
      )?.updatedAt,
    ).toBe(1000);

    setPinnedDefaultScene('subsets', 'subsets-three-doors', 2000);
    setPinnedDefaultScene('subsets', 'subsets-three-doors', 6000);
    const pinned = Object.values(scenePreferencesSnapshot().entries).find(
      (entry) => entry.sceneId === 'subsets-three-doors',
    );
    expect(pinned).toMatchObject({ isDefault: true, updatedAt: 2000 });

    setSceneReaction('subsets', 'subsets-three-doors', 'over-the-top', 7000);
    expect(
      Object.values(scenePreferencesSnapshot().entries).find(
        (entry) => entry.sceneId === 'subsets-three-doors',
      )?.updatedAt,
    ).toBe(7000);
  });

  it('starts empty and toggles reactions per (problemId, sceneId)', () => {
    expect(scenePreferencesSnapshot()).toEqual(createEmptyScenePreferences());
    expect(readSceneReaction('subsets', 'subsets-three-doors')).toBeUndefined();

    const first = toggleSceneReaction('subsets', 'subsets-three-doors', 'locks-in', 1000);
    expect(first).toBe('locks-in');
    expect(readSceneReaction('subsets', 'subsets-three-doors')).toBe('locks-in');
    expect(getSceneReactionWeight(first)).toBe(2);

    const toggledOff = toggleSceneReaction('subsets', 'subsets-three-doors', 'locks-in', 2000);
    expect(toggledOff).toBe('');
    expect(readSceneReaction('subsets', 'subsets-three-doors')).toBeUndefined();
  });

  it('enforces a single pinned default scene per problem while preserving reactions', () => {
    setSceneReaction('subsets', 'subsets-three-doors', 'locks-in', 1000);
    setSceneReaction('subsets', 'subsets-eight-landings', 'over-the-top', 1100);

    setPinnedDefaultScene('subsets', 'subsets-three-doors', 1200);
    expect(readPinnedDefaultScene('subsets')).toBe('subsets-three-doors');

    setPinnedDefaultScene('subsets', 'subsets-eight-landings', 1300);
    expect(readPinnedDefaultScene('subsets')).toBe('subsets-eight-landings');
    expect(readSceneReaction('subsets', 'subsets-three-doors')).toBe('locks-in');
    expect(readSceneReaction('subsets', 'subsets-eight-landings')).toBe('over-the-top');

    const unpinned = togglePinnedDefaultScene('subsets', 'subsets-eight-landings', 1400);
    expect(unpinned).toBe(false);
    expect(readPinnedDefaultScene('subsets')).toBeUndefined();
  });

  it('supports pinning the front-scene as default', () => {
    setPinnedDefaultScene('two-sum-sorted', FRONT_SCENE_ID, 1500);
    expect(readPinnedDefaultScene('two-sum-sorted')).toBe(FRONT_SCENE_ID);
  });

  it('drops only selected illustration preferences from saved and remote state', () => {
    const data = hydrateScenePreferences({
      entries: {
        removedFront: {
          problemId: 'binary-search',
          sceneId: FRONT_SCENE_ID,
          reaction: 'locks-in',
          isDefault: true,
          updatedAt: 1,
        },
        removedSample: {
          problemId: 'two-sum-sorted',
          sceneId: 'pointer-penguins',
          reaction: 'locks-in',
          isDefault: true,
          updatedAt: 2,
        },
        keptFront: {
          problemId: 'two-sum-sorted',
          sceneId: FRONT_SCENE_ID,
          reaction: 'locks-in',
          isDefault: false,
          updatedAt: 3,
        },
        keptSample: {
          problemId: 'subsets',
          sceneId: 'subsets-three-doors',
          reaction: 'locks-in',
          isDefault: false,
          updatedAt: 4,
        },
      },
    });
    expect(Object.keys(data.entries).sort()).toEqual([
      'subsets:subsets-three-doors',
      'two-sum-sorted:front-scene',
    ]);
    expect(scenePreferencesToRows(data)).toHaveLength(2);

    setPinnedDefaultScene('binary-search', FRONT_SCENE_ID, 5);
    setSceneReaction('two-sum-sorted', 'pointer-penguins', 'locks-in', 6);
    expect(scenePreferencesSnapshot().entries).toEqual({});
  });

  it('merges remote and local preferences with last-write-wins and single default per problem', () => {
    setSceneReaction('subsets', 'subsets-three-doors', 'locks-in', 1000);
    setPinnedDefaultScene('subsets', 'subsets-three-doors', 1000);

    const remote = hydrateScenePreferences({
      entries: {
        'subsets:subsets-three-doors': {
          problemId: 'subsets',
          sceneId: 'subsets-three-doors',
          reaction: 'over-the-top',
          isDefault: false,
          updatedAt: 2000,
        },
        'subsets:subsets-eight-landings': {
          problemId: 'subsets',
          sceneId: 'subsets-eight-landings',
          reaction: 'locks-in',
          isDefault: true,
          updatedAt: 2500,
        },
      },
    });

    const merged = mergeScenePreferences(scenePreferencesSnapshot(), remote);
    expect(merged.entries['subsets:subsets-three-doors']?.reaction).toBe('over-the-top');
    expect(merged.entries['subsets:subsets-three-doors']?.isDefault).toBe(false);
    expect(merged.entries['subsets:subsets-eight-landings']?.isDefault).toBe(true);
    expect(merged.entries['subsets:subsets-eight-landings']?.reaction).toBe('locks-in');
  });

  it('serializes preferences to wire rows and hooks react to updates', () => {
    const { result: reactionHook } = renderHook(() =>
      useSceneReaction('subsets', 'subsets-three-doors'),
    );
    const { result: mapHook } = renderHook(() => useProblemSceneReactions('subsets'));
    const { result: pinHook } = renderHook(() => usePinnedDefaultScene('subsets'));

    act(() => {
      setSceneReaction('subsets', 'subsets-three-doors', 'hard-to-picture', 3000);
      pinHook.current[1]('subsets-three-doors');
    });

    expect(reactionHook.current).toBe('hard-to-picture');
    expect(mapHook.current).toEqual({ 'subsets-three-doors': 'hard-to-picture' });
    expect(pinHook.current[0]).toBe('subsets-three-doors');

    const rows = scenePreferencesToRows(scenePreferencesSnapshot());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      problemId: 'subsets',
      sceneId: 'subsets-three-doors',
      reaction: 'hard-to-picture',
      isDefault: true,
    });
  });

  it('drops invalid keys and unsupported reactions during hydration', () => {
    localStorage.setItem(
      STORAGE_KEYS.SCENE_PREFERENCES,
      JSON.stringify({
        entries: {
          bad: {
            problemId: 'subsets',
            sceneId: '../../bad',
            reaction: 'mind-blowing',
            isDefault: true,
            updatedAt: 100,
          },
          good: {
            problemId: 'subsets',
            sceneId: 'subsets-three-doors',
            reaction: 'not-a-valid-reaction',
            isDefault: true,
            updatedAt: 200,
          },
        },
      }),
    );
    resetScenePreferencesForTests();
    expect(readPinnedDefaultScene('subsets')).toBe('subsets-three-doors');
    expect(readSceneReaction('subsets', 'subsets-three-doors')).toBeUndefined();
  });
});

describe('scenePreferences legacy aliases', () => {
  it('keeps the newer entry when a legacy alias and its curated twin collide', () => {
    const hydrated = hydrateScenePreferences({
      entries: {
        a: {
          problemId: 'imp-26-subsets',
          sceneId: 'subsets-three-doors',
          reaction: 'locks-in',
          isDefault: false,
          updatedAt: 2000,
        },
        b: {
          problemId: 'subsets',
          sceneId: 'subsets-three-doors',
          reaction: '',
          isDefault: false,
          updatedAt: 1000,
        },
      },
    });
    expect(Object.values(hydrated.entries)).toEqual([
      expect.objectContaining({ problemId: 'subsets', reaction: 'locks-in', updatedAt: 2000 }),
    ]);
  });
});
