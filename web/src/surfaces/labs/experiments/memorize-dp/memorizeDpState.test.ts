/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  addMemorizeDpNote,
  createEmptyMemorizeDpState,
  hydrateMemorizeDpState,
  readMemorizeDpState,
  removeMemorizeDpNote,
  setMemorizeDpLastCard,
  writeMemorizeDpState,
} from './memorizeDpState';

describe('memorize DP state', () => {
  let runtime = createTestRuntime();

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    writeMemorizeDpState(runtime, createEmptyMemorizeDpState());
  });

  it('hydrates only safe, bounded personal cards', () => {
    expect(
      hydrateMemorizeDpState({
        version: 1,
        lastCardId: ' coin-change ',
        notes: [
          { id: 'my-note', title: '  Coin cue ', body: ' Start at zero. ', createdAt: 40 },
          { id: 'my-note', title: 'Duplicate', body: 'Ignore this.', createdAt: 41 },
          { id: '__proto__', title: 'Unsafe', body: 'Ignore this.', createdAt: 42 },
          { id: 'blank', title: '', body: 'Ignore this.', createdAt: 43 },
        ],
      }),
    ).toEqual({
      version: 1,
      lastCardId: 'coin-change',
      notes: [{ id: 'my-note', title: 'Coin cue', body: 'Start at zero.', createdAt: 40 }],
    });
  });

  it('persists cards independently and remembers the active card', () => {
    const next = addMemorizeDpNote(
      runtime,
      { title: 'Capacity mantra', body: '0/1 walks backward.' },
      100,
    );
    const noteId = next.notes[0]?.id;
    expect(noteId).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEYS.MEMORIZE_DP_STATE)).toContain('Capacity mantra');

    setMemorizeDpLastCard(runtime, 'note:personal');
    expect(readMemorizeDpState(runtime).lastCardId).toBe('note:personal');
    expect(removeMemorizeDpNote(runtime, noteId ?? '')).toMatchObject({ notes: [] });
  });

  it('rejects empty custom cards', () => {
    const before = readMemorizeDpState(runtime);
    expect(addMemorizeDpNote(runtime, { title: '  ', body: 'remember' })).toBe(before);
    expect(addMemorizeDpNote(runtime, { title: 'remember', body: '  ' })).toBe(before);
  });
});
