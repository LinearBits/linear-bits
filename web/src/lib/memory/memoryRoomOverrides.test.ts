import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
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
  let runtime = createTestRuntime();

  beforeEach(() => {
    runtime = createTestRuntime();
    resetMemoryRoomOverridesForTests(undefined, runtime);
  });

  it('starts empty — every lookup misses until seeded', () => {
    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)).toBeUndefined();
  });

  it('setMemoryRoomOverrides indexes rows by item and room', () => {
    setMemoryRoomOverrides(
      [row({ hidden: true }), row({ itemId: 'n-queens', roomId: 'alt' })],
      runtime,
    );

    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)).toEqual(row({ hidden: true }));
    expect(memoryRoomOverride('n-queens', 'alt', runtime)).toEqual(
      row({ itemId: 'n-queens', roomId: 'alt' }),
    );
    expect(memoryRoomOverride('n-queens', 'unknown-room', runtime)).toBeUndefined();
    expect(memoryRoomOverride('unknown-item', 'problem', runtime)).toBeUndefined();
  });

  it('setMemoryRoomOverrides replaces the whole map rather than merging', () => {
    setMemoryRoomOverrides([row({ hidden: true })], runtime);
    setMemoryRoomOverrides([row({ itemId: 'n-queens', roomId: 'alt' })], runtime);

    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)).toBeUndefined();
    expect(memoryRoomOverride('n-queens', 'alt', runtime)).toEqual(
      row({ itemId: 'n-queens', roomId: 'alt' }),
    );
  });

  it('replaces one problem after a live admin edit and keeps other problems', () => {
    setMemoryRoomOverrides(
      [row({ isDefault: true }), row({ itemId: 'n-queens', roomId: 'problem-extended' })],
      runtime,
    );
    replaceMemoryRoomOverridesForItem(
      'two-sum-sorted',
      [
        row({ roomId: 'problem-extended', isDefault: true }),
        row({ itemId: 'n-queens', roomId: 'untrusted' }),
      ],
      runtime,
    );

    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)).toBeUndefined();
    expect(memoryRoomOverride('two-sum-sorted', 'problem-extended', runtime)?.isDefault).toBe(true);
    expect(memoryRoomOverride('n-queens', 'problem-extended', runtime)).toBeTruthy();
    expect(memoryRoomOverride('n-queens', 'untrusted', runtime)).toBeUndefined();
  });

  it('keeps an item the staff desk just reported when an older mirror lands later', () => {
    setMemoryRoomOverrides([row({ roomId: 'cue', isDefault: true })], runtime);
    replaceMemoryRoomOverridesForItem(
      'two-sum-sorted',
      [row({ roomId: 'cue', publishStatus: 'unpublished', hidden: true })],
      runtime,
    );

    // The mirror fetched before the write (or a cache still holding it) arrives now.
    setMemoryRoomOverrides(
      [
        row({ roomId: 'cue', isDefault: true }),
        row({ itemId: 'n-queens', roomId: 'alt', hidden: true }),
      ],
      runtime,
    );

    expect(memoryRoomOverride('two-sum-sorted', 'cue', runtime)?.hidden).toBe(true);
    expect(memoryRoomOverride('two-sum-sorted', 'cue', runtime)?.isDefault).toBe(false);
    expect(memoryRoomOverride('n-queens', 'alt', runtime)?.hidden).toBe(true);
  });

  it('resetMemoryRoomOverridesForTests re-seeds or clears the map', () => {
    resetMemoryRoomOverridesForTests([row({ isDefault: true })], runtime);
    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)).toEqual(
      row({ isDefault: true }),
    );

    resetMemoryRoomOverridesForTests(undefined, runtime);
    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)).toBeUndefined();
  });

  it('re-derives hidden from publishStatus so a stale flag cannot leak', () => {
    setMemoryRoomOverrides([row({ publishStatus: 'unpublished', hidden: false })], runtime);
    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)?.hidden).toBe(true);

    resetMemoryRoomOverridesForTests([row({ publishStatus: 'published', hidden: true })], runtime);
    expect(memoryRoomOverride('two-sum-sorted', 'problem', runtime)?.hidden).toBe(false);
  });
});
