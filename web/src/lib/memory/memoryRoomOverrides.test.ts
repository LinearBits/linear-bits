import { beforeEach, describe, expect, it } from 'vitest';
import {
  memoryRoomOverride,
  replaceMemoryRoomOverridesForItem,
  resetMemoryRoomOverridesForTests,
  setMemoryRoomOverrides,
  type MemoryRoomOverride,
} from './memoryRoomOverrides';

const row = (overrides: Partial<MemoryRoomOverride> = {}): MemoryRoomOverride => ({
  itemId: 'two-sum-sorted',
  roomId: 'problem',
  hidden: false,
  isDefault: false,
  sortOrder: null,
  ...overrides,
});

describe('memoryRoomOverrides', () => {
  beforeEach(() => {
    resetMemoryRoomOverridesForTests();
  });

  it('starts empty — every lookup misses until seeded', () => {
    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toBeUndefined();
  });

  it('setMemoryRoomOverrides indexes rows by item and room', () => {
    setMemoryRoomOverrides([row({ hidden: true }), row({ itemId: 'n-queens', roomId: 'alt' })]);

    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toEqual(row({ hidden: true }));
    expect(memoryRoomOverride('n-queens', 'alt')).toEqual(
      row({ itemId: 'n-queens', roomId: 'alt' }),
    );
    expect(memoryRoomOverride('n-queens', 'unknown-room')).toBeUndefined();
    expect(memoryRoomOverride('unknown-item', 'problem')).toBeUndefined();
  });

  it('setMemoryRoomOverrides replaces the whole map rather than merging', () => {
    setMemoryRoomOverrides([row({ hidden: true })]);
    setMemoryRoomOverrides([row({ itemId: 'n-queens', roomId: 'alt' })]);

    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toBeUndefined();
    expect(memoryRoomOverride('n-queens', 'alt')).toEqual(
      row({ itemId: 'n-queens', roomId: 'alt' }),
    );
  });

  it('replaces one problem after a live admin edit and keeps other problems', () => {
    setMemoryRoomOverrides([
      row({ isDefault: true }),
      row({ itemId: 'n-queens', roomId: 'problem-extended' }),
    ]);
    replaceMemoryRoomOverridesForItem('two-sum-sorted', [
      row({ roomId: 'problem-extended', isDefault: true }),
      row({ itemId: 'n-queens', roomId: 'untrusted' }),
    ]);

    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toBeUndefined();
    expect(memoryRoomOverride('two-sum-sorted', 'problem-extended')?.isDefault).toBe(true);
    expect(memoryRoomOverride('n-queens', 'problem-extended')).toBeTruthy();
    expect(memoryRoomOverride('n-queens', 'untrusted')).toBeUndefined();
  });

  it('keeps an item the staff desk just reported when an older mirror lands later', () => {
    setMemoryRoomOverrides([row({ roomId: 'cue', isDefault: true })]);
    replaceMemoryRoomOverridesForItem('two-sum-sorted', [
      row({ roomId: 'cue', publishStatus: 'unpublished', hidden: true }),
    ]);

    // The mirror fetched before the write (or a cache still holding it) arrives now.
    setMemoryRoomOverrides([
      row({ roomId: 'cue', isDefault: true }),
      row({ itemId: 'n-queens', roomId: 'alt', hidden: true }),
    ]);

    expect(memoryRoomOverride('two-sum-sorted', 'cue')?.hidden).toBe(true);
    expect(memoryRoomOverride('two-sum-sorted', 'cue')?.isDefault).toBe(false);
    expect(memoryRoomOverride('n-queens', 'alt')?.hidden).toBe(true);
  });

  it('resetMemoryRoomOverridesForTests re-seeds or clears the map', () => {
    resetMemoryRoomOverridesForTests([row({ isDefault: true })]);
    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toEqual(row({ isDefault: true }));

    resetMemoryRoomOverridesForTests();
    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toBeUndefined();
  });

  it('re-derives hidden from publishStatus so a stale flag cannot leak', () => {
    setMemoryRoomOverrides([row({ publishStatus: 'unpublished', hidden: false })]);
    expect(memoryRoomOverride('two-sum-sorted', 'problem')?.hidden).toBe(true);

    resetMemoryRoomOverridesForTests([row({ publishStatus: 'published', hidden: true })]);
    expect(memoryRoomOverride('two-sum-sorted', 'problem')?.hidden).toBe(false);
  });
});
