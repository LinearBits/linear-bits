/**
 * The board's slide deck: which slides a show runs, in what order, under
 * what titles, with which speaker notes and framing. It lives in the
 * board's Yjs document (its own map, outside undo), so a reordered deck
 * reaches every collaborator. Nothing stored means the derived order from
 * `buildPresentationSlides` — the deck only records what someone changed.
 *
 * Every candidate slide has a ref: `overview`, `section:<id>`, `cards:loose`,
 * `card:<id>`, or `view:<id>` (a camera view someone saved as a slide).
 *
 * Each board page runs its own show. Section and card refs are unique board
 * wide; a saved view records its page; the page-level refs (`overview`,
 * `cards:loose`) take an `@<page>` suffix off the first page, so every deck
 * written before pages existed is the first page's deck.
 */
import * as Y from 'yjs';
import { boundsOf, rectsOverlap, type Rect } from './ideaBoardGeometry';
import { UNTRACKED_ORIGIN, type IdeaNote, type IdeaSection } from './ideaBoardDocument';
import { DEFAULT_PAGE_ID } from './ideaBoardPages';
import {
  buildPresentationSlides,
  readingOrder,
  type PresentationSlide,
} from './ideaBoardPresentation';

const DECK_MAP_NAME = 'idea-board-deck-v1';

export interface DeckEntry {
  /** Position in the show; entries without one follow, in the default order. */
  pos?: number;
  /** true leaves a default slide out; false brings in one that is not shown by default. */
  skip?: boolean;
  title?: string;
  /** Speaker notes. */
  notes?: string;
  /** A card id to frame instead of the whole slide. */
  focus?: string;
  /** Framing scale: above 1 closer, below 1 wider. */
  zoom?: number;
  /** Saved views only: the world rect the view shows. */
  rect?: Rect;
  /** Saved views only: when it was saved (orders views without a position). */
  at?: number;
  /** Saved views only: the board page it shows (none: the first page). */
  page?: string;
}

export type Deck = Readonly<Record<string, DeckEntry>>;
export type DeckPatch = { [K in keyof DeckEntry]?: DeckEntry[K] | null };

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const PAGE_ID_MAX = 64;

/** Slides every page has one of; their deck entries are kept per page. */
const PAGE_LEVEL_REFS = new Set(['overview', 'cards:loose']);

/** The deck ref of a slide on `page`: page-level refs off the first page carry the page. */
export function pageRef(ref: string, page: string = DEFAULT_PAGE_ID): string {
  return PAGE_LEVEL_REFS.has(ref) && page !== DEFAULT_PAGE_ID ? `${ref}@${page}` : ref;
}

export function deckMap(doc: Y.Doc): Y.Map<Y.Map<unknown>> {
  return doc.getMap<Y.Map<unknown>>(DECK_MAP_NAME);
}

const num = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

function readRect(value: unknown): Rect | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { x, y, width, height } = value as Record<string, unknown>;
  const rect = { x: num(x), y: num(y), width: num(width), height: num(height) };
  return rect.x !== undefined &&
    rect.y !== undefined &&
    rect.width !== undefined &&
    rect.height !== undefined &&
    rect.width > 0 &&
    rect.height > 0
    ? (rect as Rect)
    : undefined;
}

function readDeckEntry(entry: Y.Map<unknown>): DeckEntry {
  const out: DeckEntry = {};
  const pos = num(entry.get('pos'));
  if (pos !== undefined) out.pos = pos;
  const skip = entry.get('skip');
  if (typeof skip === 'boolean') out.skip = skip;
  const title = str(entry.get('title'));
  if (title) out.title = title;
  const notes = str(entry.get('notes'));
  if (notes) out.notes = notes;
  const focus = str(entry.get('focus'));
  if (focus) out.focus = focus;
  const zoom = num(entry.get('zoom'));
  if (zoom !== undefined) out.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
  const rect = readRect(entry.get('rect'));
  if (rect) out.rect = rect;
  const at = num(entry.get('at'));
  if (at !== undefined) out.at = at;
  const page = str(entry.get('page'));
  if (page && page.length <= PAGE_ID_MAX) out.page = page;
  return out;
}

export function readDeck(doc: Y.Doc | null): Deck {
  if (!doc) return {};
  const out: Record<string, DeckEntry> = {};
  deckMap(doc).forEach((entry, ref) => {
    if (entry instanceof Y.Map) out[ref] = readDeckEntry(entry);
  });
  return out;
}

/** Merge `patch` into one slide's entry; `null` clears a field, and an empty entry goes. */
export function patchDeck(doc: Y.Doc, ref: string, patch: DeckPatch): void {
  doc.transact(() => applyPatch(doc, ref, patch), UNTRACKED_ORIGIN);
}

function applyPatch(doc: Y.Doc, ref: string, patch: DeckPatch): void {
  const map = deckMap(doc);
  let entry = map.get(ref);
  if (!(entry instanceof Y.Map)) {
    if (Object.values(patch).every((value) => value === null || value === undefined)) return;
    entry = new Y.Map<unknown>();
    map.set(ref, entry);
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (value === null || value === '') entry.delete(key);
    else entry.set(key, value);
  }
  if (entry.size === 0) map.delete(ref);
}

/**
 * Positions for the refs as listed (one transaction: a reorder lands whole);
 * `only` picks the refs this document holds (the others keep their index).
 */
export function writeDeckOrder(
  doc: Y.Doc,
  refs: readonly string[],
  only: (ref: string) => boolean = () => true,
): void {
  doc.transact(() => {
    refs.forEach((ref, index) => {
      if (only(ref)) applyPatch(doc, ref, { pos: index });
    });
  }, UNTRACKED_ORIGIN);
}

/**
 * Forget the positions of `refs` (one page's slides), or of every slide: that
 * show runs in the default order again.
 */
export function resetDeckOrder(doc: Y.Doc, refs?: readonly string[]): void {
  doc.transact(() => {
    for (const ref of refs ?? [...deckMap(doc).keys()]) applyPatch(doc, ref, { pos: null });
  }, UNTRACKED_ORIGIN);
}

const nextPos = (deck: Deck) => {
  const positions = Object.values(deck)
    .map((entry) => entry.pos)
    .filter((pos): pos is number => pos !== undefined);
  return positions.length ? Math.max(...positions) + 1 : undefined;
};

/** Put a slide in the show (at the end of a custom order) or take it out. */
export function setSlideIncluded(
  doc: Y.Doc,
  deck: Deck,
  row: { id: string; byDefault: boolean },
  include: boolean,
): void {
  if (include)
    patchDeck(doc, row.id, {
      skip: row.byDefault ? null : false,
      pos: deck[row.id]?.pos ?? nextPos(deck) ?? null,
    });
  else patchDeck(doc, row.id, { skip: row.byDefault ? true : null });
}

/** Save a camera view on `page` as a slide at the end of the show; returns its ref. */
export function addDeckView(
  doc: Y.Doc,
  deck: Deck,
  rect: Rect,
  title: string,
  page: string = DEFAULT_PAGE_ID,
): string {
  const ref = `view:${Math.random().toString(36).slice(2, 10)}`;
  patchDeck(doc, ref, {
    rect: {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
    title,
    at: Date.now(),
    page: page === DEFAULT_PAGE_ID ? null : page,
    pos: nextPos(deck) ?? null,
  });
  return ref;
}

export function removeDeckEntry(doc: Y.Doc, ref: string): void {
  doc.transact(() => deckMap(doc).delete(ref), UNTRACKED_ORIGIN);
}

// ---- the sequence ----

export interface SlideCandidate {
  slide: PresentationSlide;
  /** Default order; fractional ranks slot a card right after its section. */
  rank: number;
  /** In the show when nobody has said otherwise. */
  byDefault: boolean;
}

export interface SequenceRow extends SlideCandidate {
  id: string;
  included: boolean;
  /** The title before any rename. */
  defaultTitle: string;
  entry: DeckEntry;
}

type Board = { notes: readonly IdeaNote[]; sections: readonly IdeaSection[] };
type SizeOf = (note: IdeaNote) => { width: number; height: number };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Every slide `page`'s show could run (`board` is that page's cards and
 * sections): the default slides, plus the overview when it was left out,
 * each card on its own, and the views saved on the page.
 */
function buildSlideCatalog(
  board: Board,
  sizeOf: SizeOf,
  kindLabel: (kind: IdeaNote['kind']) => string = (kind) => kind,
  deck: Deck = {},
  page: string = DEFAULT_PAGE_ID,
): SlideCandidate[] {
  const derived = buildPresentationSlides(board, sizeOf, kindLabel).map((slide) => ({
    ...slide,
    id: pageRef(slide.id, page),
  }));
  const out: SlideCandidate[] = derived.map((slide, rank) => ({ slide, rank, byDefault: true }));
  const has = new Set(derived.map((slide) => slide.id));
  const noteRect = (note: IdeaNote): Rect => ({ x: note.x, y: note.y, ...sizeOf(note) });
  const cardSlide = (note: IdeaNote, rect: Rect): PresentationSlide => ({
    id: `card:${note.id}`,
    title: note.title.trim() || 'Untitled card',
    eyebrow: kindLabel(note.kind),
    kind: 'card',
    rect,
    count: 1,
  });

  const all = boundsOf([...board.notes.map(noteRect), ...board.sections]);
  const overview = pageRef('overview', page);
  if (all && !has.has(overview))
    out.push({
      slide: {
        id: overview,
        title: 'Overview',
        eyebrow: `${plural(board.sections.length, 'section')} · ${plural(board.notes.length, 'card')}`,
        kind: 'overview',
        rect: all,
        count: board.notes.length,
      },
      rank: -1,
      byDefault: false,
    });

  // Each card on its own, right after the slide that holds it.
  const rankOf = new Map(out.map((candidate) => [candidate.slide.id, candidate.rank]));
  const sectionIds = new Set(board.sections.map((section) => section.id));
  const loose = pageRef('cards:loose', page);
  const groups = new Map<string, IdeaNote[]>();
  for (const note of board.notes) {
    if (has.has(`card:${note.id}`)) continue;
    const home =
      note.sectionId && sectionIds.has(note.sectionId) ? `section:${note.sectionId}` : loose;
    const group = groups.get(home);
    if (group) group.push(note);
    else groups.set(home, [note]);
  }
  for (const [home, notes] of groups) {
    const base = rankOf.get(home) ?? out.length;
    const placed = readingOrder(notes.map((note) => ({ ...noteRect(note), note })));
    placed.forEach(({ note, x, y, width, height }, k) => {
      out.push({
        slide: cardSlide(note, { x, y, width, height }),
        rank: base + (k + 1) / (placed.length + 1),
        byDefault: false,
      });
    });
  }

  // The page's saved views, in the order they were saved.
  const views = Object.entries(deck)
    .filter(
      ([ref, entry]) =>
        ref.startsWith('view:') && entry.rect && (entry.page ?? DEFAULT_PAGE_ID) === page,
    )
    .sort(([, a], [, b]) => (a.at ?? 0) - (b.at ?? 0));
  views.forEach(([ref, entry], k) => {
    const rect = entry.rect!;
    const count = board.notes.filter((note) => rectsOverlap(noteRect(note), rect)).length;
    out.push({
      slide: {
        id: ref,
        title: 'Saved view',
        eyebrow: plural(count, 'card'),
        kind: 'view',
        rect,
        count,
      },
      rank: 1e6 + k,
      byDefault: true,
    });
  });

  return out.sort((a, b) => a.rank - b.rank);
}

/**
 * The show as the deck says: included slides in order (positioned ones by
 * position, the rest after them in the default order), with renames, notes
 * and framing applied; and what is left out, in the default order.
 */
function resolveSequence(
  catalog: readonly SlideCandidate[],
  deck: Deck,
  focusRectOf: (cardId: string) => Rect | null = () => null,
): { slides: PresentationSlide[]; rows: SequenceRow[]; available: SequenceRow[] } {
  const rows: SequenceRow[] = catalog.map((candidate) => {
    const entry = deck[candidate.slide.id] ?? {};
    const included = entry.skip === undefined ? candidate.byDefault : !entry.skip;
    const slide: PresentationSlide = { ...candidate.slide };
    if (entry.title?.trim()) slide.title = entry.title.trim();
    if (entry.notes?.trim()) slide.notes = entry.notes;
    const focus = entry.focus ? focusRectOf(entry.focus) : null;
    if (focus) slide.focus = focus;
    if (entry.zoom !== undefined && entry.zoom !== 1) slide.scale = entry.zoom;
    return {
      ...candidate,
      slide,
      id: candidate.slide.id,
      included,
      defaultTitle: candidate.slide.title,
      entry,
    };
  });
  const shown = rows
    .filter((row) => row.included)
    .sort((a, b) => {
      const pa = a.entry.pos;
      const pb = b.entry.pos;
      if (pa !== undefined && pb !== undefined) return pa - pb || a.rank - b.rank;
      if (pa !== undefined) return -1;
      if (pb !== undefined) return 1;
      return a.rank - b.rank;
    });
  return {
    slides: shown.map((row) => row.slide),
    rows: shown,
    available: rows.filter((row) => !row.included),
  };
}

/**
 * Where "Present from here" starts: the slide itself, or — when it is left
 * out of the show — the first shown slide after it in the default order.
 */
export function startIndexFor(
  rows: readonly SequenceRow[],
  catalog: readonly SlideCandidate[],
  ref: string | undefined,
): number {
  if (!ref) return 0;
  const at = rows.findIndex((row) => row.id === ref);
  if (at >= 0) return at;
  const rank = catalog.find((candidate) => candidate.slide.id === ref)?.rank;
  if (rank === undefined) return 0;
  const after = rows.findIndex((row) => row.rank > rank);
  return after >= 0 ? after : 0;
}

/** The deck order after moving the slide at `from` to `to` (both in the shown list). */
export function moveInOrder(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
  return next;
}

/** The catalog and the resolved show for one page of a board (its cards and sections) and the deck. */
export function sequenceFor(
  board: Board,
  deck: Deck,
  sizeOf: SizeOf,
  kindLabel?: (kind: IdeaNote['kind']) => string,
  page: string = DEFAULT_PAGE_ID,
) {
  const catalog = buildSlideCatalog(board, sizeOf, kindLabel, deck, page);
  const byId = new Map(board.notes.map((note) => [note.id, note]));
  const focusRectOf = (id: string) => {
    const note = byId.get(id);
    return note ? { x: note.x, y: note.y, ...sizeOf(note) } : null;
  };
  return { catalog, ...resolveSequence(catalog, deck, focusRectOf) };
}
