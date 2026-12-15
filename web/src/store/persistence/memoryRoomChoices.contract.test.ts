/**
 * Contract test: everything this client puts on the wire must satisfy the Go
 * validator in backend/internal/domains/learning/learning/memory_rooms_api.go
 * and the CHECK constraints in migration 165.
 *
 * A rejected row is a non-retryable 400 that blocks the whole push, so the local
 * store must never be able to hold a value the server would refuse. If you change
 * `normalizeMemoryRoomChoice` in Go, change the rules transcribed here too.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  chooseMemoryRoom,
  hydrateMemoryRoomChoices,
  memoryRoomChoicesSnapshot,
  resetMemoryRoomChoicesForTests,
} from './memoryRoomChoices';

/* ------------------------------------------------ the Go validator, transcribed */

const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const MAX_ITEM_ID_RUNES = 200;
const MAX_CHOICES = 1000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

function rejectionReason(row: { itemId: string; roomId: string; chosenAt: string }): string | null {
  if (row.itemId.includes('\0') || row.roomId.includes('\0')) return 'NUL';
  const itemId = row.itemId.trim();
  if ([...itemId].length < 1 || [...itemId].length > MAX_ITEM_ID_RUNES) return 'itemId length';
  if (!ROOM_ID.test(row.roomId.trim())) return 'roomId slug';
  const chosenAt = Date.parse(row.chosenAt);
  if (!Number.isFinite(chosenAt) || chosenAt <= 0) return 'chosenAt required';
  if (chosenAt > Date.now() + MAX_CLOCK_SKEW_MS) return 'chosenAt in the future';
  return null;
}

/** What the sync engine would PUT for the current store contents. */
function wireRows(): { itemId: string; roomId: string; chosenAt: string }[] {
  return Object.entries(memoryRoomChoicesSnapshot().choices).map(([itemId, choice]) => ({
    itemId,
    roomId: choice.roomId,
    // Mirrors `isoDate` in memoryRoomChoices.ts.
    chosenAt: new Date(Math.min(Math.max(1, choice.chosenAt), Date.now())).toISOString(),
  }));
}

beforeEach(() => {
  localStorage.clear();
  resetMemoryRoomChoicesForTests();
});

describe('memory room choices wire contract', () => {
  it('accepts every room id the app can actually produce', () => {
    // `problem` (own painting), `problem-<name>` (another of its own), scene ids.
    for (const roomId of [
      'problem',
      'problem-lighthouse',
      'problem-harbour-dns-desk',
      'two-pointers',
      'binary-search-tree',
      'stack-browser-history',
      'two-pointers-alt-01',
      'algorithms',
    ]) {
      chooseMemoryRoom(`item-${roomId}`, roomId);
    }

    const rows = wireRows();
    expect(rows).toHaveLength(8);
    for (const row of rows) expect(rejectionReason(row), JSON.stringify(row)).toBeNull();
  });

  it('never stores a value the server would reject', () => {
    chooseMemoryRoom('two-sum-sorted', 'Not A Slug');
    chooseMemoryRoom('two-sum-sorted', 'room with spaces');
    chooseMemoryRoom('two-sum-sorted', '-leading-dash');
    chooseMemoryRoom('two-sum-sorted', 'x'.repeat(81));
    chooseMemoryRoom('two-sum-sorted', 'nul\0room');
    chooseMemoryRoom('nul\0item', 'problem');
    chooseMemoryRoom('   ', 'problem');
    chooseMemoryRoom('a'.repeat(400), 'problem');

    for (const row of wireRows()) expect(rejectionReason(row), JSON.stringify(row)).toBeNull();
  });

  it('clamps a fast clock so a skewed device keeps syncing', () => {
    chooseMemoryRoom('two-sum-sorted', 'problem', Date.now() + 60 * 60 * 1000);

    const [row] = wireRows();
    expect(rejectionReason(row!)).toBeNull();
    expect(Date.parse(row!.chosenAt)).toBeLessThanOrEqual(Date.now());
  });

  it('never pushes more rows than the server accepts', () => {
    const choices: Record<string, { roomId: string; chosenAt: number }> = {};
    for (let i = 0; i < MAX_CHOICES + 25; i += 1) {
      choices[`item-${i}`] = { roomId: 'problem', chosenAt: i };
    }

    const hydrated = hydrateMemoryRoomChoices({ choices });

    expect(Object.keys(hydrated.choices)).toHaveLength(MAX_CHOICES);
    // The newest picks are the ones kept.
    expect(hydrated.choices['item-0']).toBeUndefined();
    expect(hydrated.choices[`item-${MAX_CHOICES + 24}`]).toBeDefined();
  });

  it('mirrors the local store under the documented storage key', () => {
    chooseMemoryRoom('two-sum-sorted', 'problem');
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_CHOICES)).toContain('two-sum-sorted');
  });
});
