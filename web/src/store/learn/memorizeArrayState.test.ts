/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  MEMORIZE_ARRAY_CANVAS_IDS,
  MEMORIZE_ARRAY_STATE_VERSION,
  addMemorizeArrayHubNote,
  createEmptyMemorizeArrayState,
  hydrateMemorizeArrayState,
  readMemorizeArrayState,
  removeMemorizeArrayHubNote,
  setMemorizeArrayLocation,
  subscribeMemorizeArrayState,
  updateMemorizeArrayProblem,
  updateMemorizeArrayState,
  writeMemorizeArrayState,
} from './memorizeArrayState';

describe('memorizeArrayState', () => {
  beforeEach(() => {
    localStorage.clear();
    writeMemorizeArrayState(createEmptyMemorizeArrayState());
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('publishes the complete ordered canvas contract', () => {
    expect(MEMORIZE_ARRAY_CANVAS_IDS).toEqual([
      'atlas',
      'flashcards',
      'story',
      'forge',
      'mnemonics',
      'contrasts',
      'rebuild',
      'teach-back',
      'review',
    ]);
  });

  it('falls back safely for missing, corrupt, and unsupported state', () => {
    const empty = createEmptyMemorizeArrayState();
    expect(hydrateMemorizeArrayState(null)).toEqual(empty);
    expect(hydrateMemorizeArrayState({ version: 99, problems: {} })).toEqual(empty);

    localStorage.setItem(STORAGE_KEYS.MEMORIZE_ARRAY_STATE, '{broken');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.MEMORIZE_ARRAY_STATE,
        newValue: '{broken',
        storageArea: localStorage,
      }),
    );
    expect(readMemorizeArrayState()).toEqual(empty);
  });

  it('hydrates valid fields while normalizing malformed nested values', () => {
    expect(
      hydrateMemorizeArrayState({
        version: MEMORIZE_ARRAY_STATE_VERSION,
        problems: {
          ' two-sum ': {
            personalMnemonic: 'Pair to target',
            storyAnchor: 42,
            selfTestResponse: ['wrong'],
            teachBackNote: 'Store complements',
            updatedAt: 1234.9,
          },
          invalid: 'not-an-object',
          constructor: {
            personalMnemonic: 'unsafe key',
          },
        },
        lastCanvas: 'story',
        lastProblem: ' two-sum ',
      }),
    ).toEqual({
      version: MEMORIZE_ARRAY_STATE_VERSION,
      problems: {
        'two-sum': {
          personalMnemonic: 'Pair to target',
          storyAnchor: '',
          selfTestResponse: '',
          teachBackNote: 'Store complements',
          updatedAt: 1234,
        },
      },
      hubNotes: [],
      lastCanvas: 'story',
      lastProblem: 'two-sum',
    });
  });

  it('persists writes and recipes using the versioned shape', () => {
    writeMemorizeArrayState({
      version: MEMORIZE_ARRAY_STATE_VERSION,
      problems: {},
      lastCanvas: 'mnemonics',
      lastProblem: 'rotate-array',
    });
    updateMemorizeArrayState((previous) => ({
      ...previous,
      lastCanvas: 'review',
    }));

    expect(readMemorizeArrayState()).toMatchObject({
      version: MEMORIZE_ARRAY_STATE_VERSION,
      lastCanvas: 'review',
      lastProblem: 'rotate-array',
    });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.MEMORIZE_ARRAY_STATE) ?? '')).toMatchObject(
      {
        version: MEMORIZE_ARRAY_STATE_VERSION,
        lastCanvas: 'review',
        lastProblem: 'rotate-array',
      },
    );
  });

  it('persists bounded personal hub cards', () => {
    const afterAdd = addMemorizeArrayHubNote(
      { title: 'Pointer rule', body: 'Move the side that can still improve.' },
      456,
    );

    expect(afterAdd).toMatchObject({
      version: MEMORIZE_ARRAY_STATE_VERSION,
      hubNotes: [
        {
          title: 'Pointer rule',
          body: 'Move the side that can still improve.',
          createdAt: 456,
        },
      ],
    });

    const noteId = afterAdd.hubNotes[0]?.id;
    expect(noteId).toBeTruthy();
    expect(removeMemorizeArrayHubNote(noteId ?? '')).toMatchObject({ hubNotes: [] });
  });

  it('merges personal problem fields without erasing earlier notes', () => {
    updateMemorizeArrayProblem(
      'two-sum',
      { personalMnemonic: 'Complement waits at the gate' },
      100,
    );
    updateMemorizeArrayProblem(
      'two-sum',
      {
        storyAnchor: 'Two guards exchange matching keys',
        selfTestResponse: 'Cue, invariant, first move.',
        teachBackNote: 'Explain the map.',
      },
      200,
    );

    expect(readMemorizeArrayState().problems['two-sum']).toEqual({
      personalMnemonic: 'Complement waits at the gate',
      storyAnchor: 'Two guards exchange matching keys',
      selfTestResponse: 'Cue, invariant, first move.',
      teachBackNote: 'Explain the map.',
      updatedAt: 200,
    });
  });

  it('ignores empty problem ids and patches with no supported fields', () => {
    const before = readMemorizeArrayState();
    expect(updateMemorizeArrayProblem('   ', { personalMnemonic: 'ignored' }, 100)).toBe(before);
    expect(updateMemorizeArrayProblem('two-sum', {}, 100)).toBe(before);
    expect(localStorage.getItem(STORAGE_KEYS.MEMORIZE_ARRAY_STATE)).toBe(JSON.stringify(before));
  });

  it('forgets the departed account after a sign-out cleanup, even when the key went silently', () => {
    updateMemorizeArrayProblem('two-sum', { personalMnemonic: 'Account A only' }, 100);
    localStorage.removeItem(STORAGE_KEYS.MEMORIZE_ARRAY_STATE);

    announceAccountStateCleared();

    expect(readMemorizeArrayState().problems).toEqual({});
    updateMemorizeArrayProblem('n-queens', { personalMnemonic: 'next viewer' }, 200);
    expect(localStorage.getItem(STORAGE_KEYS.MEMORIZE_ARRAY_STATE)).not.toContain('Account A only');
  });

  it('stores the last canvas and optional problem', () => {
    setMemorizeArrayLocation('rebuild', ' next-permutation ');
    expect(readMemorizeArrayState()).toMatchObject({
      lastCanvas: 'rebuild',
      lastProblem: 'next-permutation',
    });

    setMemorizeArrayLocation('atlas');
    expect(readMemorizeArrayState()).toMatchObject({
      lastCanvas: 'atlas',
      lastProblem: null,
    });
  });

  it('notifies subscribers and reloads safe state from another tab', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeMemorizeArrayState(listener);
    const external = {
      version: MEMORIZE_ARRAY_STATE_VERSION,
      problems: {},
      hubNotes: [],
      lastCanvas: 'flashcards',
      lastProblem: 'two-sum',
    };

    localStorage.setItem(STORAGE_KEYS.MEMORIZE_ARRAY_STATE, JSON.stringify(external));
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.MEMORIZE_ARRAY_STATE,
        newValue: JSON.stringify(external),
        storageArea: localStorage,
      }),
    );

    expect(readMemorizeArrayState()).toEqual(external);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('starts updates from the latest persisted tab state', () => {
    const external = {
      version: MEMORIZE_ARRAY_STATE_VERSION,
      problems: {},
      lastCanvas: 'story',
      lastProblem: 'two-sum',
    };
    localStorage.setItem(STORAGE_KEYS.MEMORIZE_ARRAY_STATE, JSON.stringify(external));

    updateMemorizeArrayProblem('two-sum', { personalMnemonic: 'Map the complement' }, 300);

    expect(readMemorizeArrayState()).toMatchObject({
      lastCanvas: 'story',
      lastProblem: 'two-sum',
      problems: {
        'two-sum': {
          personalMnemonic: 'Map the complement',
          updatedAt: 300,
        },
      },
    });
  });
});
