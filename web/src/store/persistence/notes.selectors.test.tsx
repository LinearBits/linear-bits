// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  notesSnapshot,
  setItemEdgeCasesBody,
  setItemNote,
  useProblemNotes,
  useWrittenNoteCount,
} from './notes';

describe('narrow notes readers', () => {
  beforeEach(() => {
    localStorage.clear();
    for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
  });

  it('are not woken by scratch-pad keystrokes or edge-case writes', () => {
    setItemNote('binary-search', 'remember the mid overflow');
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return { notes: useProblemNotes(), written: useWrittenNoteCount() };
    });
    const first = result.current.notes;
    const before = renders;

    act(() => setItemNote(SCRATCH_PAD_ITEM_ID, 'a'));
    act(() => setItemNote(SCRATCH_PAD_ITEM_ID, 'ab'));
    act(() => setItemEdgeCasesBody('binary-search', '{"empty":true}'));
    expect(renders).toBe(before);
    expect(result.current.notes).toBe(first);

    act(() => setItemNote('binary-search', 'check lo <= hi'));
    expect(renders).toBeGreaterThan(before);
    expect(result.current.notes['binary-search']?.body).toBe('check lo <= hi');
  });

  it('count only problem notes that have writing in them', () => {
    setItemNote('binary-search', 'remember the mid overflow');
    // Erasing a note in an editor stores an empty body rather than deleting it.
    setItemNote('two-sum-sorted', '   ');
    setItemNote(SCRATCH_PAD_ITEM_ID, 'free-form pad text');
    const { result } = renderHook(() => useWrittenNoteCount());
    expect(result.current).toBe(1);
  });
});
