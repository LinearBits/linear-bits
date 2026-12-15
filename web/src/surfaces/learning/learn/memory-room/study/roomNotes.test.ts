/** @vitest-environment happy-dom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_ROOM_NOTE,
  MEMORY_ROOM_NOTES_KEY,
  resetMemoryRoomNotesForTests,
  roomNoteFor,
  setRoomNote,
  useRoomNote,
  useRoomNotesLog,
} from './roomNotes';

/** Seed rows straight into storage so `at` is fixed — these suites use real timers. */
function seed(rows: Readonly<Record<string, Readonly<{ body: string; at: number }>>>): void {
  localStorage.setItem(MEMORY_ROOM_NOTES_KEY, JSON.stringify(rows));
}

afterEach(() => {
  cleanup();
  resetMemoryRoomNotesForTests();
});

describe('roomNotes', () => {
  it('reads, writes and clears a room opened under a legacy alias id as the canonical room', () => {
    const alias = 'imp-24-number-of-islands';
    expect(setRoomNote(alias, 'grid flood fill')).toBe('saved');
    // The note used to vanish on read-back: reads folded the alias, writes did not.
    expect(roomNoteFor(alias)).toBe('grid flood fill');
    expect(roomNoteFor('number-of-islands')).toBe('grid flood fill');
    const hook = renderHook(() => useRoomNote(alias));
    expect(hook.result.current).toBe('grid flood fill');

    expect(setRoomNote(alias, '')).toBe('cleared');
    expect(roomNoteFor('number-of-islands')).toBe('');
    expect(JSON.parse(localStorage.getItem(MEMORY_ROOM_NOTES_KEY) ?? '{}')).toEqual({});
  });

  it('folds a retired twin’s room note into its primary’s, keeping both bodies', () => {
    seed({
      'prep-stacks-queues-trapping-rain-water': { body: 'bars hold water', at: 2 },
      'prep-arrays-trap-rain-water': { body: 'two pointers', at: 5 },
    });
    expect(roomNoteFor('prep-stacks-queues-trapping-rain-water')).toBe(
      'bars hold water\n\ntwo pointers',
    );
    expect(roomNoteFor('prep-arrays-trap-rain-water')).toBe('bars hold water\n\ntwo pointers');
  });

  it('writes and reads back a note, and reports an empty one for an unwritten room', () => {
    expect(setRoomNote('two-sum', 'Two hands walk inward until they meet.')).toBe('saved');
    expect(roomNoteFor('two-sum')).toBe('Two hands walk inward until they meet.');
    expect(roomNoteFor('nothing-here')).toBe('');
  });

  it('trims the stored body so leading and trailing whitespace never counts', () => {
    setRoomNote('two-sum', '   sorted pair walk   ');
    expect(roomNoteFor('two-sum')).toBe('sorted pair walk');
  });

  it('deletes the note when the body is empty or whitespace, rather than storing an empty row', () => {
    setRoomNote('two-sum', 'a sentence');
    expect(setRoomNote('two-sum', '   \n  ')).toBe('cleared');
    expect(roomNoteFor('two-sum')).toBe('');
    const stored: unknown = JSON.parse(localStorage.getItem(MEMORY_ROOM_NOTES_KEY) ?? '{}');
    expect(Object.keys(stored as Record<string, unknown>)).toEqual([]);
  });

  it('clearing a room that has no note is a no-op, not a failure', () => {
    expect(setRoomNote('never-written', '')).toBe('cleared');
  });

  it('refuses an item id longer than 200 characters', () => {
    const huge = 'x'.repeat(201);
    expect(setRoomNote(huge, 'a sentence')).toBe('invalid');
    expect(setRoomNote('', 'a sentence')).toBe('invalid');
    expect(roomNoteFor(huge)).toBe('');
  });

  it('refuses a note over the character cap instead of truncating it', () => {
    expect(setRoomNote('two-sum', 'x'.repeat(MAX_ROOM_NOTE))).toBe('saved');
    expect(setRoomNote('two-sum', 'y'.repeat(MAX_ROOM_NOTE + 1))).toBe('too-long');
    // The refused write must not have replaced what was already there.
    expect(roomNoteFor('two-sum')).toBe('x'.repeat(MAX_ROOM_NOTE));
  });

  it('refuses a write that would push the payload past 64 KB, and still allows a delete', () => {
    const rows: Record<string, { body: string; at: number }> = {};
    for (let index = 0; index < 45; index += 1) {
      rows[`room-${index}`] = { body: 'x'.repeat(1_500), at: index };
    }
    seed(rows);

    expect(setRoomNote('one-more', 'a short sentence')).toBe('full');
    expect(roomNoteFor('one-more')).toBe('');
    // Emptying a full store must never be refused, or it could not be recovered.
    expect(setRoomNote('room-0', '')).toBe('cleared');
    expect(roomNoteFor('room-0')).toBe('');
  });

  it('measures the cap in UTF-8 bytes, not characters', () => {
    const rows: Record<string, { body: string; at: number }> = {};
    // 17 x 1000 emoji = 34k UTF-16 units but 68 KB of UTF-8 — a character
    // count would wave this through.
    for (let index = 0; index < 17; index += 1) {
      rows[`room-${index}`] = { body: '\u{1F600}'.repeat(1_000), at: index };
    }
    seed(rows);
    expect(JSON.stringify(rows).length).toBeLessThan(64 * 1024);
    expect(setRoomNote('one-more', 'a short sentence')).toBe('full');
  });

  it('caps at 500 rooms, evicting the least recently written one', () => {
    const rows: Record<string, { body: string; at: number }> = {};
    // Insertion order deliberately disagrees with write order: `room-499` is
    // written first in the object but is the oldest note, and is the one that
    // must go.
    rows['room-499'] = { body: 'oldest', at: 1 };
    for (let index = 0; index < 499; index += 1) {
      rows[`room-${index}`] = { body: 'kept', at: 1_000 + index };
    }
    seed(rows);

    expect(setRoomNote('newcomer', 'the newest sentence')).toBe('saved');
    expect(roomNoteFor('room-499')).toBe('');
    expect(roomNoteFor('room-0')).toBe('kept');
    expect(roomNoteFor('newcomer')).toBe('the newest sentence');
  });

  it('ignores rows that are not notes, without discarding the good ones', () => {
    localStorage.setItem(
      MEMORY_ROOM_NOTES_KEY,
      JSON.stringify({
        'two-sum': { body: 'a good sentence', at: 5 },
        'no-time': { body: 'no timestamp' },
        'empty-body': { body: '', at: 5 },
        'over-cap': { body: 'x'.repeat(MAX_ROOM_NOTE + 1), at: 5 },
        'not-a-row': 'just a string',
        ['x'.repeat(201)]: { body: 'id too long', at: 5 },
      }),
    );
    expect(roomNoteFor('two-sum')).toBe('a good sentence');
    expect(roomNoteFor('no-time')).toBe('');
    expect(roomNoteFor('empty-body')).toBe('');
    expect(roomNoteFor('over-cap')).toBe('');
    expect(roomNoteFor('not-a-row')).toBe('');
  });

  it('survives unparseable storage and a non-object payload', () => {
    localStorage.setItem(MEMORY_ROOM_NOTES_KEY, '{{{');
    expect(roomNoteFor('two-sum')).toBe('');
    localStorage.setItem(MEMORY_ROOM_NOTES_KEY, '["nope"]');
    expect(roomNoteFor('two-sum')).toBe('');
  });

  describe('hooks', () => {
    it('useRoomNote follows writes to its own room and ignores other rooms', () => {
      const { result } = renderHook(() => useRoomNote('two-sum'));
      expect(result.current).toBe('');

      act(() => {
        setRoomNote('two-sum', 'hands walking inward');
      });
      expect(result.current).toBe('hands walking inward');

      act(() => {
        setRoomNote('three-sum', 'a different room');
      });
      expect(result.current).toBe('hands walking inward');

      act(() => {
        setRoomNote('two-sum', '');
      });
      expect(result.current).toBe('');
    });

    it('useRoomNotesLog hands back bodies, and the same reference until the store changes', () => {
      const { result, rerender } = renderHook(() => useRoomNotesLog());
      act(() => {
        setRoomNote('two-sum', 'hands walking inward');
      });
      const first = result.current;
      expect(first).toEqual({ 'two-sum': 'hands walking inward' });

      rerender();
      expect(result.current).toBe(first);

      act(() => {
        setRoomNote('three-sum', 'a different room');
      });
      expect(result.current).not.toBe(first);
      expect(result.current).toEqual({
        'two-sum': 'hands walking inward',
        'three-sum': 'a different room',
      });
    });

    it('adopts a note another tab wrote', () => {
      const { result } = renderHook(() => useRoomNote('two-sum'));
      act(() => {
        localStorage.setItem(
          MEMORY_ROOM_NOTES_KEY,
          JSON.stringify({ 'two-sum': { body: 'written next door', at: 9 } }),
        );
        window.dispatchEvent(new StorageEvent('storage', { key: MEMORY_ROOM_NOTES_KEY }));
      });
      expect(result.current).toBe('written next door');
    });
  });
});
