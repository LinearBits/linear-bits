/**
 * Pure helpers behind the board's keyboard flow: pins (`meta.pin`, the ms
 * timestamp a card was pinned), reading order (section by section, row by
 * row), link following and "next unfinished card".
 */
import type { IdeaKind, IdeaLink, IdeaNote, IdeaSection, IdeaStatus } from './ideaBoardDocument';

export const PIN_META_KEY = 'pin';
/** `meta.lock`: the card stays put — no move, resize or delete until unlocked. */
export const LOCK_META_KEY = 'lock';
/** Chrome cards that are tools rather than work: left out of progress counts. */
const UNCOUNTED_KINDS: readonly IdeaKind[] = ['interview', 'tool'];
const ROW_TOLERANCE = 24;

function pinnedAt(note: Pick<IdeaNote, 'meta'>): number | null {
  const value = note.meta[PIN_META_KEY];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function isPinned(note: Pick<IdeaNote, 'meta'>): boolean {
  return pinnedAt(note) !== null;
}

export function isLocked(note: Pick<IdeaNote, 'meta'> | undefined): boolean {
  return note?.meta[LOCK_META_KEY] === true;
}

/** Pinned cards, oldest pin first (the order of the 1–9 keys). */
export function pinnedNotes<T extends Pick<IdeaNote, 'id' | 'meta'>>(notes: readonly T[]): T[] {
  return notes
    .filter((note) => pinnedAt(note) !== null)
    .sort((a, b) => pinnedAt(a)! - pinnedAt(b)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

type Placed = { id: string; x: number; y: number };

/** Rows top to bottom (cards within `tolerance` px share a row), left to right inside a row. */
function rowOrder<T extends Placed>(items: readonly T[], tolerance = ROW_TOLERANCE): T[] {
  const byY = [...items].sort(
    (a, b) => a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const rows: T[][] = [];
  let rowTop = Number.NEGATIVE_INFINITY;
  for (const item of byY) {
    if (!rows.length || item.y - rowTop > tolerance) {
      rows.push([item]);
      rowTop = item.y;
    } else rows[rows.length - 1]!.push(item);
  }
  return rows.flatMap((row) =>
    row.sort((a, b) => a.x - b.x || a.y - b.y || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  );
}

/**
 * The order `.` and `,` walk: sections top-left to bottom-right, each one's
 * cards row by row, then the cards outside any section.
 */
export function readingOrderIds(
  notes: readonly Pick<IdeaNote, 'id' | 'x' | 'y' | 'sectionId'>[],
  sections: readonly Pick<IdeaSection, 'id' | 'x' | 'y'>[],
  tolerance = ROW_TOLERANCE,
): string[] {
  const sectionIds = new Set<string>();
  for (let i = 0; i < sections.length; i++) {
    sectionIds.add(sections[i]!.id);
  }
  const members = new Map<string, Placed[]>();
  const loose: Placed[] = [];
  for (const note of notes) {
    const bucket = note.sectionId && sectionIds.has(note.sectionId) ? note.sectionId : null;
    if (!bucket) loose.push(note);
    else {
      const list = members.get(bucket) ?? [];
      list.push(note);
      members.set(bucket, list);
    }
  }
  const ids: string[] = [];
  for (const section of rowOrder(sections, tolerance))
    for (const note of rowOrder(members.get(section.id) ?? [], tolerance)) ids.push(note.id);
  for (const note of rowOrder(loose, tolerance)) ids.push(note.id);
  return ids;
}

/** `delta` steps from `currentId` along `ids`, wrapping; from nowhere, the first or last. */
export function nextInOrder(
  ids: readonly string[],
  currentId: string | null,
  delta: number,
): string | null {
  if (!ids.length) return null;
  const index = currentId ? ids.indexOf(currentId) : -1;
  if (index < 0) return delta < 0 ? ids[ids.length - 1]! : ids[0]!;
  const n = ids.length;
  return ids[(((index + delta) % n) + n) % n]!;
}

/** Cards a card points at (`out`) and cards pointing at it (`in`), each sorted by id. */
export function linkedNeighbours(
  links: readonly Pick<IdeaLink, 'source' | 'target'>[],
  id: string,
): { out: string[]; in: string[] } {
  const out = new Set<string>();
  const into = new Set<string>();
  for (const link of links) {
    if (link.source === id && link.target !== id) out.add(link.target);
    if (link.target === id && link.source !== id) into.add(link.source);
  }
  const sorted = (set: Set<string>) => [...set].sort((a, b) => a.localeCompare(b));
  return { out: sorted(out), in: sorted(into) };
}

/** The first card after `fromId` (wrapping) that is not done; null when every other card is. */
export function nextOpen(
  ids: readonly string[],
  statusById: ReadonlyMap<string, IdeaStatus> | ((id: string) => IdeaStatus | undefined),
  fromId: string | null,
): string | null {
  if (!ids.length) return null;
  const status = typeof statusById === 'function' ? statusById : (id: string) => statusById.get(id);
  const start = fromId ? ids.indexOf(fromId) : -1;
  for (let step = 1; step <= ids.length; step += 1) {
    const id = ids[(start + step) % ids.length]!;
    if (id === fromId) continue;
    if (status(id) !== 'done') return id;
  }
  return null;
}

/** Work cards (tools and interview panels are chrome, not tasks). */
function countableNotes<T extends Pick<IdeaNote, 'kind'>>(notes: readonly T[]): T[] {
  return notes.filter((note) => !UNCOUNTED_KINDS.includes(note.kind));
}

export function boardProgress(notes: readonly Pick<IdeaNote, 'kind' | 'status'>[]): {
  done: number;
  total: number;
} {
  const counted = countableNotes(notes);
  return {
    done: counted.filter((note) => note.status === 'done').length,
    total: counted.length,
  };
}
