/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  addDataStructureMemoryHubNote,
  createEmptyDataStructureMemoryHubState,
  hydrateDataStructureMemoryHubState,
  markDataStructureMemoryHubCardSeen,
  rateDataStructureMemoryHubCard,
  readDataStructureMemoryHubState,
  removeDataStructureMemoryHubNote,
  setDataStructureMemoryHubGuidedMode,
  setDataStructureMemoryHubLastCard,
  updateDataStructureMemoryHubNote,
  writeDataStructureMemoryHubState,
} from './dataStructureMemoryHubState';

describe('data structure memory hub state', () => {
  let runtime = createTestRuntime();

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    writeDataStructureMemoryHubState(
      runtime,
      'memory-hub-strings',
      createEmptyDataStructureMemoryHubState(),
    );
    writeDataStructureMemoryHubState(
      runtime,
      'memory-hub-graphs',
      createEmptyDataStructureMemoryHubState(),
    );
  });

  it('migrates legacy state and hydrates only safe memory data', () => {
    expect(
      hydrateDataStructureMemoryHubState({
        version: 1,
        lastCardId: ' valid-palindrome-core ',
        notes: [
          { id: 'mirror', title: ' Mirror cue ', body: ' Walk inward. ', createdAt: 42.8 },
          { id: 'mirror', title: 'Duplicate', body: 'Ignore.', createdAt: 43 },
          { id: '__proto__', title: 'Unsafe', body: 'Ignore.', createdAt: 44 },
          { id: 'blank', title: '', body: 'Ignore.', createdAt: 45 },
        ],
      }),
    ).toEqual({
      version: 2,
      lastCardId: 'valid-palindrome-core',
      guidedMode: true,
      seenCardIds: [],
      recallByCardId: {},
      notes: [
        {
          id: 'mirror',
          title: 'Mirror cue',
          body: 'Walk inward.',
          createdAt: 42,
          updatedAt: 42,
          problemId: null,
          familyId: null,
        },
      ],
    });

    expect(
      hydrateDataStructureMemoryHubState({
        version: 2,
        notes: [],
        lastCardId: '__proto__',
        guidedMode: false,
        seenCardIds: [' valid-palindrome-core ', 'valid-palindrome-core', '__proto__'],
        recallByCardId: {
          'valid-palindrome-core': { level: 'solid', attempts: 2.8, reviewedAt: 99.9 },
          constructor: { level: 'solid', attempts: 1, reviewedAt: 1 },
          unsafe: { level: 'unknown', attempts: 1, reviewedAt: 1 },
        },
      }),
    ).toEqual({
      version: 2,
      notes: [],
      lastCardId: null,
      guidedMode: false,
      seenCardIds: ['valid-palindrome-core'],
      recallByCardId: {
        'valid-palindrome-core': { level: 'solid', attempts: 2, reviewedAt: 99 },
      },
    });
  });

  it('isolates notes and last-card state by hub', () => {
    const strings = addDataStructureMemoryHubNote(
      runtime,
      'memory-hub-strings',
      {
        title: 'Mirror rule',
        body: 'Normalize, then walk inward.',
        problemId: 'valid-palindrome-core',
        familyId: 'string-mirror-hall',
      },
      100,
    );
    const noteId = strings.notes[0]?.id ?? '';
    setDataStructureMemoryHubLastCard(runtime, 'memory-hub-strings', 'valid-palindrome-core');

    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-strings')).toMatchObject({
      lastCardId: 'valid-palindrome-core',
      notes: [
        {
          title: 'Mirror rule',
          createdAt: 100,
          updatedAt: 100,
          problemId: 'valid-palindrome-core',
          familyId: 'string-mirror-hall',
        },
      ],
    });
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-graphs')).toEqual(
      createEmptyDataStructureMemoryHubState(),
    );
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_HUB_STATE('memory-hub-strings'))).toContain(
      'Mirror rule',
    );
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_HUB_STATE('memory-hub-graphs'))).not.toContain(
      'Mirror rule',
    );

    updateDataStructureMemoryHubNote(
      runtime,
      'memory-hub-strings',
      noteId,
      { title: 'Mirror rule refined', body: 'Skip noise, compare, then move inward.' },
      200,
    );
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-strings').notes[0]).toMatchObject({
      title: 'Mirror rule refined',
      body: 'Skip noise, compare, then move inward.',
      updatedAt: 200,
      problemId: 'valid-palindrome-core',
    });

    expect(removeDataStructureMemoryHubNote(runtime, 'memory-hub-strings', noteId).notes).toEqual(
      [],
    );
  });

  it('tracks guided preference, seen cards, and repeat recall ratings per hub', () => {
    setDataStructureMemoryHubGuidedMode(runtime, 'memory-hub-strings', false);
    markDataStructureMemoryHubCardSeen(runtime, 'memory-hub-strings', 'valid-palindrome-core');
    markDataStructureMemoryHubCardSeen(runtime, 'memory-hub-strings', 'valid-palindrome-core');
    rateDataStructureMemoryHubCard(
      runtime,
      'memory-hub-strings',
      'valid-palindrome-core',
      'needs-work',
      100,
    );
    rateDataStructureMemoryHubCard(
      runtime,
      'memory-hub-strings',
      'valid-palindrome-core',
      'solid',
      200,
    );

    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-strings')).toMatchObject({
      guidedMode: false,
      seenCardIds: ['valid-palindrome-core'],
      recallByCardId: {
        'valid-palindrome-core': { level: 'solid', attempts: 2, reviewedAt: 200 },
      },
    });
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-graphs')).toEqual(
      createEmptyDataStructureMemoryHubState(),
    );
  });
});
