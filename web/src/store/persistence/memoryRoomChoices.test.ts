/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  chooseMemoryRoom,
  createEmptyMemoryRoomChoices,
  hydrateMemoryRoomChoices,
  memoryRoomChoicesSnapshot,
  mergeMemoryRoomChoices,
  readMemoryRoomChoice,
  resetMemoryRoomChoice,
  resetMemoryRoomChoicesForTests,
} from './memoryRoomChoices';

const KEY = STORAGE_KEYS.MEMORY_ROOM_CHOICES;

afterEach(() => {
  localStorage.clear();
  resetMemoryRoomChoicesForTests();
});

describe('memoryRoomChoices', () => {
  it('keeps the original stamp when the same room is chosen again', () => {
    chooseMemoryRoom('two-sum-sorted', 'problem-lighthouse', 1_800_000_000_000);
    chooseMemoryRoom('two-sum-sorted', 'problem-lighthouse', 1_800_000_000_500);

    expect(memoryRoomChoicesSnapshot().choices['two-sum-sorted']).toEqual({
      roomId: 'problem-lighthouse',
      chosenAt: 1_800_000_000_000,
    });

    chooseMemoryRoom('two-sum-sorted', 'two-pointers', 1_800_000_000_900);
    expect(memoryRoomChoicesSnapshot().choices['two-sum-sorted']).toEqual({
      roomId: 'two-pointers',
      chosenAt: 1_800_000_000_900,
    });
  });

  it('persists a pick per item and reads it back', () => {
    chooseMemoryRoom('two-sum-sorted', 'problem-lighthouse', 1_800_000_000_000);

    expect(readMemoryRoomChoice('two-sum-sorted')).toBe('problem-lighthouse');
    expect(memoryRoomChoicesSnapshot().choices['two-sum-sorted']).toEqual({
      roomId: 'problem-lighthouse',
      chosenAt: 1_800_000_000_000,
    });
    expect(JSON.parse(localStorage.getItem(KEY)!).choices['two-sum-sorted'].roomId).toBe(
      'problem-lighthouse',
    );
  });

  it('resets to the site default with a newer row, so the merge cannot resurrect the pick', () => {
    chooseMemoryRoom('two-sum-sorted', 'problem-lighthouse', 1_800_000_000_000);
    resetMemoryRoomChoice('two-sum-sorted', 1_800_000_000_500);

    expect(readMemoryRoomChoice('two-sum-sorted')).toBeUndefined();
    const remote = hydrateMemoryRoomChoices({
      choices: { 'two-sum-sorted': { roomId: 'problem-lighthouse', chosenAt: 1_800_000_000_000 } },
    });
    const merged = mergeMemoryRoomChoices(memoryRoomChoicesSnapshot(), remote);
    expect(merged.choices['two-sum-sorted']?.chosenAt).toBe(1_800_000_000_500);
    expect(merged.choices['two-sum-sorted']?.roomId).not.toBe('problem-lighthouse');

    // Nothing to reset is not a write: no row is invented for an unpicked problem.
    resetMemoryRoomChoice('three-sum');
    expect(memoryRoomChoicesSnapshot().choices['three-sum']).toBeUndefined();
  });

  it('ignores an unslugged pick rather than storing something the server rejects', () => {
    chooseMemoryRoom('two-sum-sorted', 'Not A Slug');
    chooseMemoryRoom('  ', 'problem');

    expect(readMemoryRoomChoice('two-sum-sorted')).toBeUndefined();
    expect(Object.keys(memoryRoomChoicesSnapshot().choices)).toEqual([]);
  });

  it('reads the pre-sync flat shape so existing picks survive the upgrade', () => {
    const hydrated = hydrateMemoryRoomChoices({
      'two-sum-sorted': 'two-pointers',
      'n-queens': 'problem',
    });

    expect(hydrated.choices['two-sum-sorted']).toEqual({ roomId: 'two-pointers', chosenAt: 0 });
    expect(hydrated.choices['n-queens']?.roomId).toBe('problem');
  });

  it('drops junk keys, bad rooms, and prototype keys', () => {
    const hydrated = hydrateMemoryRoomChoices({
      choices: {
        'two-sum-sorted': { roomId: 'problem', chosenAt: 12 },
        __proto__: { roomId: 'problem', chosenAt: 12 },
        'bad-room': { roomId: 'NOT OK', chosenAt: 12 },
        'no-room': { chosenAt: 12 },
      },
    });

    expect(Object.keys(hydrated.choices)).toEqual(['two-sum-sorted']);
    expect(({} as Record<string, unknown>).roomId).toBeUndefined();
    expect(hydrateMemoryRoomChoices(['nope'])).toEqual(createEmptyMemoryRoomChoices());
    expect(hydrateMemoryRoomChoices(null)).toEqual(createEmptyMemoryRoomChoices());
  });

  it('merges last-write-wins per item, exactly as the server does', () => {
    const local = hydrateMemoryRoomChoices({
      choices: {
        'two-sum-sorted': { roomId: 'problem', chosenAt: 200 },
        'n-queens': { roomId: 'problem', chosenAt: 100 },
      },
    });
    const remote = hydrateMemoryRoomChoices({
      choices: {
        // Older than local — must not win.
        'two-sum-sorted': { roomId: 'two-pointers', chosenAt: 100 },
        // Newer than local — must win.
        'n-queens': { roomId: 'backtracking', chosenAt: 300 },
        // Only on the server — must be adopted.
        'prep-design-tiny-url': { roomId: 'hash-table', chosenAt: 50 },
      },
    });

    const merged = mergeMemoryRoomChoices(local, remote);

    expect(merged.choices['two-sum-sorted']?.roomId).toBe('problem');
    expect(merged.choices['n-queens']?.roomId).toBe('backtracking');
    expect(merged.choices['prep-design-tiny-url']?.roomId).toBe('hash-table');
  });

  it('survives a corrupt payload', () => {
    localStorage.setItem(KEY, '"not-an-object"');
    resetMemoryRoomChoicesForTests();
    expect(memoryRoomChoicesSnapshot()).toEqual(createEmptyMemoryRoomChoices());
  });
});

describe('memoryRoomChoices legacy aliases', () => {
  it('keeps the newer pick when a legacy alias and its curated twin collide', () => {
    const hydrated = hydrateMemoryRoomChoices({
      choices: {
        'imp-26-subsets': { roomId: 'problem-lighthouse', chosenAt: 2_000 },
        subsets: { roomId: 'problem', chosenAt: 1_000 },
      },
    });
    expect(hydrated.choices).toEqual({
      subsets: { roomId: 'problem-lighthouse', chosenAt: 2_000 },
    });
  });
});
