/**
 * The interview board, saved into its durable session for the debrief.
 *
 * The room's live document goes away when the interview ends, so the host keeps
 * the board in the session's `canvas` JSON (next to anything else stored there,
 * such as the final code snapshot) as a shared-board file, with the comment
 * threads and the slide deck that refer to its cards. Reopening an ended
 * interview from My Interviews rebuilds a board from it.
 */
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  readIdeaBoard,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  updateIdeaSection,
  type IdeaBoardSnapshot,
} from './ideaBoardDocument';
import { applyBoardBlueprint, blueprintBounds, type BlueprintBoard } from './ideaBoardPresets';
import { sanitizeSharedBoard, toKeyedSharedBoard, type SharedBoard } from './ideaBoardShare';
import { withHostLayer } from './ideaBoardPrivateLayer';
import { sharedOnly } from './boardSharePolicy';
import { DEFAULT_PAGE_ID, pagesSideBySide, readIdeaPages } from './ideaBoardPages';
import { readComments, restoreThreads, savedThreads, type CardThread } from './ideaBoardComments';
import { patchDeck, readDeck, type Deck, type DeckEntry } from './ideaBoardDeck';
import type { Rect } from './ideaBoardGeometry';

/** Key inside the session's `canvas` object. */
export const SESSION_BOARD_KEY = 'ideaBoard';

/**
 * A saved board, plus what refers to its cards and sections by their keys in
 * it: comment threads (`noteId` is a card key) and slide-deck entries
 * (`card:<key>`, `section:<key>`, saved views, the overview).
 */
export interface SessionBoard extends SharedBoard {
  comments?: CardThread[];
  deck?: Record<string, DeckEntry>;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function rectOf(value: unknown): Rect | undefined {
  if (!isObject(value)) return undefined;
  const { x, y, width, height } = value;
  return finite(x) && finite(y) && finite(width) && finite(height) && width > 0 && height > 0
    ? { x, y, width, height }
    : undefined;
}

/** A deck entry from saved JSON: known fields of the right type only. */
function deckEntryOf(value: unknown): DeckEntry | null {
  if (!isObject(value)) return null;
  const out: DeckEntry = {};
  if (finite(value.pos)) out.pos = value.pos;
  if (typeof value.skip === 'boolean') out.skip = value.skip;
  if (typeof value.title === 'string') out.title = value.title.slice(0, 200);
  if (typeof value.notes === 'string') out.notes = value.notes.slice(0, 4000);
  if (typeof value.focus === 'string') out.focus = value.focus;
  if (finite(value.zoom)) out.zoom = value.zoom;
  const rect = rectOf(value.rect);
  if (rect) out.rect = rect;
  if (finite(value.at)) out.at = value.at;
  return Object.keys(out).length ? out : null;
}

/** The board saved in a session's `canvas`, if any. */
export function sessionBoardOf(canvas: unknown): SessionBoard | null {
  if (!isObject(canvas)) return null;
  const raw = canvas[SESSION_BOARD_KEY];
  const board = sanitizeSharedBoard(raw, true, { allowInterview: true });
  if (!board || !isObject(raw)) return board;
  const comments = savedThreads(raw.comments);
  const deck: Record<string, DeckEntry> = {};
  if (isObject(raw.deck))
    for (const [ref, value] of Object.entries(raw.deck).slice(0, 400)) {
      const entry = deckEntryOf(value);
      if (entry && ref.length <= 120) deck[ref] = entry;
    }
  return {
    ...board,
    ...(comments.length ? { comments } : {}),
    ...(Object.keys(deck).length ? { deck } : {}),
  };
}

/** Speaker notes and private framing (kept in the host's local layer) laid over the room's deck. */
function withLocalDeck(shared: Deck, local: Deck): Deck {
  const out: Record<string, DeckEntry> = { ...shared };
  for (const [ref, entry] of Object.entries(local)) {
    const overlay: DeckEntry = {};
    if (entry.notes) overlay.notes = entry.notes;
    if (entry.title !== undefined) overlay.title = entry.title;
    if (entry.focus !== undefined) overlay.focus = entry.focus;
    if (entry.zoom !== undefined) overlay.zoom = entry.zoom;
    if (Object.keys(overlay).length) out[ref] = { ...out[ref], ...overlay };
  }
  return out;
}

const PAGE_LEVEL = /^(overview|cards:loose)(?:@(.+))?$/;

/**
 * The deck re-keyed to the saved board, which has one page (pages side by
 * side): entries for items left out (private cards) and the page-level slides
 * of other pages go, saved views move with their page, and a show spread over
 * pages runs them in tab order.
 */
function sessionDeck(
  deck: Deck,
  board: IdeaBoardSnapshot,
  flat: Pick<IdeaBoardSnapshot, 'notes' | 'sections'>,
  pageOrder: readonly string[],
  noteKeys: ReadonlyMap<string, string>,
  sectionKeys: ReadonlyMap<string, string>,
): Record<string, DeckEntry> {
  const pageOf = (item: { page?: string | undefined } | undefined) => item?.page ?? DEFAULT_PAGE_ID;
  const notePage = new Map(board.notes.map((note) => [note.id, pageOf(note)]));
  const sectionPage = new Map(board.sections.map((section) => [section.id, pageOf(section)]));
  // How far each page moved when the pages were laid side by side.
  const shift = new Map<string, number>();
  board.notes.forEach((note, index) => {
    const page = pageOf(note);
    if (!shift.has(page)) shift.set(page, (flat.notes[index]?.x ?? note.x) - note.x);
  });
  board.sections.forEach((section, index) => {
    const page = pageOf(section);
    if (!shift.has(page)) shift.set(page, (flat.sections[index]?.x ?? section.x) - section.x);
  });
  const kept: { ref: string; page: string; entry: DeckEntry }[] = [];
  for (const [ref, original] of Object.entries(deck)) {
    const { page: viewPage, ...entry } = original;
    let saved: string | null = null;
    let page = DEFAULT_PAGE_ID;
    const level = PAGE_LEVEL.exec(ref);
    if (level) {
      // The copy has one page: only the first page's overview and loose cards carry over.
      if (level[2] && level[2] !== DEFAULT_PAGE_ID) continue;
      saved = level[1]!;
    } else if (ref.startsWith('section:')) {
      const id = ref.slice('section:'.length);
      const key = sectionKeys.get(id);
      if (key) saved = `section:${key}`;
      page = sectionPage.get(id) ?? DEFAULT_PAGE_ID;
    } else if (ref.startsWith('card:')) {
      const id = ref.slice('card:'.length);
      const key = noteKeys.get(id);
      if (key) saved = `card:${key}`;
      page = notePage.get(id) ?? DEFAULT_PAGE_ID;
    } else if (ref.startsWith('view:') && entry.rect) {
      page = viewPage ?? DEFAULT_PAGE_ID;
      const by = shift.get(page) ?? (shift.size ? null : 0);
      if (by !== null) {
        saved = ref;
        entry.rect = { ...entry.rect, x: entry.rect.x + by };
      }
    }
    if (!saved) continue;
    if (entry.focus) {
      const key = noteKeys.get(entry.focus);
      if (key) entry.focus = key;
      else delete entry.focus;
    }
    kept.push({ ref: saved, page, entry });
  }
  // One show over every page: page by page in tab order, each page's own order kept.
  const rank = (page: string) => {
    const index = pageOrder.indexOf(page);
    return index < 0 ? pageOrder.length : index;
  };
  if (new Set(kept.map((item) => item.page)).size > 1)
    kept
      .filter((item) => item.entry.pos !== undefined)
      .sort((a, b) => rank(a.page) - rank(b.page) || a.entry.pos! - b.entry.pos!)
      .forEach((item, index) => {
        item.entry.pos = index;
      });
  return Object.fromEntries(kept.map((item) => [item.ref, item.entry]));
}

/** What a copy over its size cap leaves out (`withSessionBoard`). */
interface CopyTrim {
  /** Keep only this many cards, the most recently made. */
  maxNotes?: number;
  pages?: boolean;
  resolved?: boolean;
  deck?: boolean;
}

/** `content` with only its `count` newest shareable cards, in board order. */
function newestCards<T extends Pick<IdeaBoardSnapshot, 'notes' | 'sections' | 'links'>>(
  content: T,
  count: number,
): T {
  const keep = new Set(
    [...sharedOnly(content).notes]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, count)
      .map((note) => note.id),
  );
  return { ...content, notes: content.notes.filter((note) => keep.has(note.id)) };
}

/**
 * `canvas` with the board written in; every other key is kept. Pictures stay
 * out (size cap); doc pages are kept without their inlined uploads. The host's
 * interviewer cards (`hostLayer`) are kept for the debrief — this is the
 * host's own session — but private cards never are, nor the threads and
 * slides that name them.
 */
export function withSessionBoard(
  canvas: unknown,
  doc: Y.Doc,
  hostLayer: Y.Doc | null = null,
  /**
   * The most UTF-8 bytes the board copy may take (the server caps the whole
   * canvas). A copy over it sheds what the debrief misses least instead of
   * failing: resolved threads, page formatting, the oldest cards (prep and
   * template cards; the interview's own are the newest), then the deck.
   */
  maxBytes?: number,
): Record<string, unknown> {
  const shared = readIdeaBoard(doc);
  const board = hostLayer ? withHostLayer(shared, hostLayer) : shared;
  const pages = readIdeaPages(doc);
  const flat = pagesSideBySide(board, pages);
  const sharedIds = new Set(shared.notes.map((note) => note.id));
  const hostNoteIds = new Set(
    board.notes.filter((note) => !sharedIds.has(note.id)).map((note) => note.id),
  );
  const allComments =
    !hostLayer || hostLayer === doc
      ? readComments(doc)
      : [
          ...readComments(doc),
          ...readComments(hostLayer).filter((thread) => hostNoteIds.has(thread.noteId)),
        ].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  const fullDeck = hostLayer ? withLocalDeck(readDeck(doc), readDeck(hostLayer)) : readDeck(doc);
  const copy = ({
    maxNotes,
    pages: keepPages = true,
    resolved = true,
    deck: keepDeck = true,
  }: CopyTrim = {}): SessionBoard => {
    const keyed = toKeyedSharedBoard(maxNotes === undefined ? flat : newestCards(flat, maxNotes), {
      title: 'Collaboration board',
      keepInterviewCards: true,
      pages: keepPages,
    });
    const comments = allComments
      .filter((thread) => keyed.noteKeys.has(thread.noteId) && (resolved || !thread.resolved))
      .map((thread) => ({ ...thread, noteId: keyed.noteKeys.get(thread.noteId)! }));
    const deck = keepDeck
      ? sessionDeck(
          fullDeck,
          board,
          flat,
          pages.map((page) => page.id),
          keyed.noteKeys,
          keyed.sectionKeys,
        )
      : {};
    return {
      ...keyed.board,
      ...(comments.length ? { comments } : {}),
      ...(Object.keys(deck).length ? { deck } : {}),
    };
  };
  let saved = copy();
  if (maxBytes !== undefined) {
    let size = utf8Length(JSON.stringify(saved));
    let trim: CopyTrim = {};
    for (const step of [{ resolved: false }, { pages: false }] satisfies CopyTrim[]) {
      if (size <= maxBytes) break;
      trim = { ...trim, ...step };
      saved = copy(trim);
      size = utf8Length(JSON.stringify(saved));
    }
    while (size > maxBytes && saved.notes.length > 0) {
      const count = saved.notes.length;
      const maxNotes = Math.max(
        0,
        Math.min(count - 1, Math.floor((count * maxBytes * 0.95) / size)),
      );
      saved = copy({ ...trim, maxNotes });
      size = utf8Length(JSON.stringify(saved));
    }
    if (size > maxBytes) {
      saved = copy({ ...trim, maxNotes: 0, deck: false });
      size = utf8Length(JSON.stringify(saved));
    }
    // Never a copy over the cap: the server would refuse it, and every later one.
    if (size > maxBytes) saved = { title: saved.title, sections: [], notes: [], links: [] };
  }
  return { ...(isObject(canvas) ? canvas : {}), [SESSION_BOARD_KEY]: saved };
}

/** Bytes `text` takes as UTF-8, which is what the server measures. */
export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

/** A standalone board document built from a saved board, at its saved positions. */
export function docFromSessionBoard(shared: SessionBoard): Y.Doc {
  const doc = new Y.Doc();
  // The blueprint adds each section and card once, in order: the ids it gets
  // here, by the keys the copy saved, re-attach comments and slides.
  const sectionIds: (string | null)[] = [];
  const noteIds: (string | null)[] = [];
  const board: BlueprintBoard = {
    checkpoint: () => {},
    transact: (fn) => {
      let result: ReturnType<typeof fn> | undefined;
      doc.transact(() => {
        result = fn(doc);
      });
      return result;
    },
    notes: [],
    sections: [],
    links: [],
    addSection: (point) => {
      const id = addIdeaSection(doc, point);
      sectionIds.push(id ?? null);
      return id;
    },
    updateSection: (id, change) => updateIdeaSection(doc, id, change),
    addNote: (point, sectionId, preset) => {
      const id = addIdeaNote(doc, point, 'debrief', sectionId, preset);
      noteIds.push(id ?? null);
      return id;
    },
    updateNote: (id, change) => updateIdeaNote(doc, id, change),
    updateNoteBlocks: (id, json) => updateIdeaNoteBlocks(doc, id, json),
    addLink: (source, target, style, label) => addIdeaLink(doc, source, target, style, label),
  };
  const bounds = blueprintBounds(shared);
  applyBoardBlueprint(
    board,
    shared,
    bounds ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 } : { x: 0, y: 0 },
  );
  const noteOf = new Map(shared.notes.map((note, index) => [note.key, noteIds[index] ?? null]));
  const sectionOf = new Map(
    shared.sections.map((section, index) => [section.key, sectionIds[index] ?? null]),
  );
  if (shared.comments?.length) restoreThreads(doc, shared.comments, (key) => noteOf.get(key));
  for (const [ref, saved] of Object.entries(shared.deck ?? {})) {
    let target: string | null = ref;
    if (ref.startsWith('card:')) {
      const id = noteOf.get(ref.slice('card:'.length));
      target = id ? `card:${id}` : null;
    } else if (ref.startsWith('section:')) {
      const id = sectionOf.get(ref.slice('section:'.length));
      target = id ? `section:${id}` : null;
    }
    if (!target) continue;
    const { focus, ...entry } = saved;
    const focusId = focus ? noteOf.get(focus) : null;
    patchDeck(doc, target, { ...entry, ...(focusId ? { focus: focusId } : {}) });
  }
  return doc;
}
