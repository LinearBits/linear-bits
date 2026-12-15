import {
  twoSumSortedMemoryNotes,
  type TwoSumSortedMemoryNote,
} from '@/content/memory/twoSumSortedMemoryNotes';
import { twoSumSortedWoodenRodNotes } from '@/content/memory/twoSumSortedWoodenRodNotes';

type AuthoredCue = TwoSumSortedMemoryNote;

export type RoomCodeCue = AuthoredCue &
  Readonly<{
    step: number;
    total: number;
  }>;

type CueSet = (source: string) => ReadonlyMap<number, AuthoredCue>;

// Each painting owns its own cue set. A new painting gets a new entry and can
// tell a different visual story for the same solution lines.
const roomCueSets = new Map<string, ReadonlyMap<string, CueSet>>([
  [
    'two-sum-sorted',
    new Map([
      [
        'problem-alternate-visual-cue-edit-1',
        (source: string) => twoSumSortedMemoryNotes('two-sum-sorted', source),
      ],
      ['problem-alternate-wooden-rods-v2-2026-10-25', twoSumSortedWoodenRodNotes],
    ]),
  ],
]);

const EMPTY_CUES: ReadonlyMap<number, RoomCodeCue> = new Map();

export function roomCodeCuesFor(
  itemId: string,
  roomId: string | null | undefined,
  source: string | undefined,
): ReadonlyMap<number, RoomCodeCue> {
  const build = roomId ? roomCueSets.get(itemId)?.get(roomId) : undefined;
  if (!build || !source) return EMPTY_CUES;
  const notes = [...build(source)].sort(([a], [b]) => a - b);
  return new Map<number, RoomCodeCue>(
    notes.map(([line, note], index) => [line, { ...note, step: index + 1, total: notes.length }]),
  );
}
