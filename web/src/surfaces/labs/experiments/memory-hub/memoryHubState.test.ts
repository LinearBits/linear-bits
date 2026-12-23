/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { MEMORY_HUB_ALGORITHM_IDS } from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';
import {
  addAlgorithmMemoryNote,
  createEmptyAlgorithmMemoryState,
  hydrateAlgorithmMemoryState,
  readAlgorithmMemoryState,
  removeAlgorithmMemoryNote,
  setAlgorithmMemoryLastCard,
  subscribeAlgorithmMemoryState,
  writeAlgorithmMemoryState,
} from './memoryHubState';

describe('algorithm memory hub state', () => {
  let runtime = createTestRuntime();

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    for (const familyId of MEMORY_HUB_ALGORITHM_IDS) {
      writeAlgorithmMemoryState(runtime, familyId, createEmptyAlgorithmMemoryState());
    }
  });

  it('hydrates only safe, unique, bounded personal notes', () => {
    const overflow = Array.from({ length: 30 }, (_, index) => ({
      id: `note-${index}`,
      title: `Title ${index}`,
      body: `Body ${index}`,
      createdAt: index,
    }));
    const hydrated = hydrateAlgorithmMemoryState({
      version: 1,
      lastCardId: ' graph-card ',
      notes: [
        { id: 'first', title: '  My cue ', body: ' Mark before enqueue. ', createdAt: 4.8 },
        { id: 'first', title: 'Duplicate', body: 'Ignored', createdAt: 5 },
        { id: '__proto__', title: 'Unsafe', body: 'Ignored', createdAt: 6 },
        { id: 'blank', title: ' ', body: 'Ignored', createdAt: 7 },
        ...overflow,
      ],
    });

    expect(hydrated.lastCardId).toBe('graph-card');
    expect(hydrated.notes).toHaveLength(24);
    expect(hydrated.notes[0]).toEqual({
      id: 'first',
      title: 'My cue',
      body: 'Mark before enqueue.',
      createdAt: 4,
    });
    expect(hydrated.notes.some(({ id }) => id === '__proto__')).toBe(false);
  });

  it('namespaces notes and active cards by algorithm family', () => {
    const backtracking = addAlgorithmMemoryNote(
      runtime,
      'backtracking',
      { title: 'Undo receipt', body: 'Restore only what this frame changed.' },
      100,
    );
    const noteId = backtracking.notes[0]?.id;
    setAlgorithmMemoryLastCard(runtime, 'backtracking', noteId ? `note:${noteId}` : null);
    setAlgorithmMemoryLastCard(runtime, 'graphs', 'dijkstra');

    expect(readAlgorithmMemoryState(runtime, 'backtracking')).toMatchObject({
      lastCardId: expect.stringContaining('note:backtracking-'),
      notes: [{ title: 'Undo receipt' }],
    });
    expect(readAlgorithmMemoryState(runtime, 'graphs')).toEqual({
      version: 1,
      notes: [],
      lastCardId: 'dijkstra',
    });
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_HUB_STATE('backtracking'))).toContain(
      'Undo receipt',
    );
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_HUB_STATE('graphs'))).not.toContain(
      'Undo receipt',
    );
  });

  it('publishes changes and removes only the requested family note', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAlgorithmMemoryState(runtime, 'sorting', listener);
    const next = addAlgorithmMemoryNote(
      runtime,
      'sorting',
      { title: 'Pivot border', body: 'Everything left obeys the partition contract.' },
      200,
    );
    const noteId = next.notes[0]?.id;

    expect(listener).toHaveBeenCalled();
    expect(removeAlgorithmMemoryNote(runtime, 'sorting', noteId ?? '').notes).toEqual([]);
    expect(readAlgorithmMemoryState(runtime, 'graphs').notes).toEqual([]);
    unsubscribe();
  });

  it('rejects empty notes and invalid persisted versions', () => {
    const before = readAlgorithmMemoryState(runtime, 'math');
    expect(addAlgorithmMemoryNote(runtime, 'math', { title: ' ', body: 'Keep this' })).toBe(before);
    expect(addAlgorithmMemoryNote(runtime, 'math', { title: 'Keep this', body: ' ' })).toBe(before);
    expect(hydrateAlgorithmMemoryState({ version: 99, notes: [] })).toEqual(
      createEmptyAlgorithmMemoryState(),
    );
  });
});
