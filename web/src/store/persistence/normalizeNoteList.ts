/**
 * The shared hydrator for "personal note" lists — the short, user-written cards
 * the memory labs let a learner pin to a deck.
 *
 * Four labs (memorize-array, memorize-dp, memory-hub, data-structure-memory)
 * each shipped a byte-identical copy of this loop, and the copies had already
 * drifted apart in exactly the way duplicated hardening does: each carried its
 * own private `RESERVED_RECORD_KEYS` set, and none of them rejected an id
 * containing a NUL byte, so a hand-edited or hostile localStorage blob could
 * smuggle one through. Routing every list through `normalizeRecordItemId` here
 * means a fix to the id rules lands in all four at once instead of in whichever
 * copy someone remembered.
 *
 * Deliberately NOT reusing `nonNegativeInt` for timestamps: that rounds, these
 * truncate. Swapping it would quietly move every stored `createdAt` by up to a
 * millisecond, which is a behaviour change dressed up as a cleanup.
 */
import { isRecord } from '@/lib/utils/isRecord';
import { normalizeRecordItemId } from './normalize';

/** Fields every lab's note carries; a lab may add more via `extra`. */
export type NormalizedNote = {
  id: string;
  title: string;
  body: string;
  createdAt: number;
};

export type NormalizeNoteListOptions<TNote extends NormalizedNote> = {
  /** Hard cap on retained notes — the rest of the array is dropped. */
  max: number;
  /** Cap on a note id, applied after trimming. */
  maxId: number;
  maxTitle: number;
  maxBody: number;
  /**
   * Extra fields for labs whose note is wider than the four shared ones. Called
   * with the raw record and the already-normalized base, so a derived field
   * (`updatedAt` falling back to `createdAt`) can be computed without
   * re-normalizing anything.
   */
  extra?: (raw: Record<string, unknown>, base: NormalizedNote) => Omit<TNote, keyof NormalizedNote>;
};

/** Trimmed, capped free text; empty string for anything that is not a string. */
export function normalizeNoteText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

/** Whole, non-negative epoch milliseconds. Truncates — see the module note. */
export function normalizeNoteTimestamp(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0;
}

/**
 * Safe, de-duplicated, capped note list. A note with no usable id, no title or
 * no body is dropped rather than repaired: a card the learner cannot read is
 * worse than a card that is gone, and keeping it would let a blank row occupy
 * one of the deck's few slots.
 */
export function normalizeNoteList<TNote extends NormalizedNote>(
  value: unknown,
  { max, maxId, maxTitle, maxBody, extra }: NormalizeNoteListOptions<TNote>,
): TNote[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const notes: TNote[] = [];
  for (const candidate of value) {
    if (notes.length >= max) break;
    if (!isRecord(candidate)) continue;
    const id = normalizeRecordItemId(candidate.id, maxId);
    const title = normalizeNoteText(candidate.title, maxTitle);
    const body = normalizeNoteText(candidate.body, maxBody);
    if (!id || !title || !body || seen.has(id)) continue;
    seen.add(id);
    const base: NormalizedNote = {
      id,
      title,
      body,
      createdAt: normalizeNoteTimestamp(candidate.createdAt),
    };
    notes.push((extra ? { ...base, ...extra(candidate, base) } : base) as TNote);
  }
  return notes;
}
