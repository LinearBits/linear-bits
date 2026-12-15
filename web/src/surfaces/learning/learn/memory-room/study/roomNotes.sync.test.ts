/** @vitest-environment happy-dom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyRoomNotesFromSync,
  MEMORY_ROOM_NOTES_KEY,
  readRoomNotesForSync,
  resetMemoryRoomNotesForTests,
  roomNoteFor,
  setRoomNote,
  useRoomNotesLog,
} from './roomNotes';
import { onStudyLocalWrite, readStudyTombstones } from './studySyncLedger';

afterEach(() => {
  cleanup();
  resetMemoryRoomNotesForTests();
  localStorage.clear();
  vi.useRealTimers();
});

describe('roomNotes sync surface', () => {
  it('announces a learner write and exposes the row with its write stamp', () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000);
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    expect(setRoomNote('two-sum', '  Ledger remembers the gap.  ')).toBe('saved');
    stop();

    expect(heard).toHaveBeenCalledTimes(1);
    expect(readRoomNotesForSync()).toEqual({
      'two-sum': { body: 'Ledger remembers the gap.', at: 5_000 },
    });
  });

  it('leaves a tombstone when a note is cleared, so the account cannot hand it back', () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000);
    setRoomNote('two-sum', 'Ledger remembers the gap.');
    vi.setSystemTime(9_000);
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    expect(setRoomNote('two-sum', '   ')).toBe('cleared');
    stop();

    expect(heard).toHaveBeenCalledTimes(1);
    expect(readStudyTombstones().notes).toEqual({ 'two-sum': 9_000 });
    expect(readRoomNotesForSync()).toEqual({});
  });

  it('drops the tombstone when the note is written again', () => {
    setRoomNote('two-sum', 'First.');
    setRoomNote('two-sum', '');
    expect(readStudyTombstones().notes).toHaveProperty('two-sum');

    setRoomNote('two-sum', 'Second.');

    expect(readStudyTombstones().notes).toEqual({});
    expect(roomNoteFor('two-sum')).toBe('Second.');
  });

  it('records nothing for a clear that had no note to clear, or a write that was refused', () => {
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    expect(setRoomNote('never-written', '')).toBe('cleared');
    expect(setRoomNote('two-sum', 'x'.repeat(2001))).toBe('too-long');
    stop();

    expect(heard).not.toHaveBeenCalled();
    expect(readStudyTombstones().notes).toEqual({});
  });

  it('applies an account-held set without announcing it as a learner write', () => {
    setRoomNote('stale', 'Only on this device, and the account says otherwise.');
    const { result } = renderHook(() => useRoomNotesLog());
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    act(() => applyRoomNotesFromSync({ 'two-sum': { body: 'From the account.', at: 7_000 } }));

    expect(result.current).toEqual({ 'two-sum': 'From the account.' });
    expect(readRoomNotesForSync()).toEqual({ 'two-sum': { body: 'From the account.', at: 7_000 } });

    act(() => applyRoomNotesFromSync({}));
    stop();

    expect(result.current).toEqual({});
    expect(localStorage.getItem(MEMORY_ROOM_NOTES_KEY)).toBeNull();
    expect(heard).not.toHaveBeenCalled();
  });
});
