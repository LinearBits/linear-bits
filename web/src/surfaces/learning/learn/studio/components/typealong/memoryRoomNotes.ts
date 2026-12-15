import { threeSumMemoryNotes, type ThreeSumMemoryNote } from './threeSumMemoryNotes';
import { twoSumMemoryNotes, type TwoSumMemoryNote } from './twoSumMemoryNotes';
import {
  twoSumSortedMemoryNotes,
  type TwoSumSortedMemoryNote,
} from '@/content/memory/twoSumSortedMemoryNotes';
import {
  publishedRoomItemIds,
  publishedRoomMemoryNotes,
  type PublishedRoomMemoryNote,
} from './publishedRoomMemoryNotes';
import { broadMemoryNotes, hasBroadMemoryNotes, type BroadMemoryNote } from './broadMemoryNotes';
import type { DoodleLineNote } from './doodleCodeNotes';
import type { CodeRole } from '../../notebook/scribble/spec/scribbleSpec';

type MemoryCueNote =
  | TwoSumMemoryNote
  | TwoSumSortedMemoryNote
  | ThreeSumMemoryNote
  | PublishedRoomMemoryNote
  | BroadMemoryNote;
/** A line note: a doodle explainer's, or a memory-room cue (with the role of
    its line once useMemoryRoomNotes has read it). */
export type MemoryRoomNote = DoodleLineNote | (MemoryCueNote & { role?: CodeRole });

export function hasMemoryRoomNotes(itemId: string): boolean {
  return (
    itemId === 'prep-arrays-two-sum' ||
    itemId === 'two-sum-sorted' ||
    itemId === 'three-sum-core' ||
    publishedRoomItemIds.has(itemId) ||
    hasBroadMemoryNotes(itemId)
  );
}

export function memoryRoomNotes(
  itemId: string,
  source: string,
): ReadonlyMap<number, MemoryCueNote> {
  if (itemId === 'prep-arrays-two-sum') return twoSumMemoryNotes(itemId, source);
  if (itemId === 'two-sum-sorted') return twoSumSortedMemoryNotes(itemId, source);
  if (itemId === 'three-sum-core') return threeSumMemoryNotes(itemId, source);
  if (publishedRoomItemIds.has(itemId)) return publishedRoomMemoryNotes(itemId, source);
  return broadMemoryNotes(itemId, source);
}
