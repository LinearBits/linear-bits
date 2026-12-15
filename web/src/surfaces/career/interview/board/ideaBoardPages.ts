/**
 * Board pages: one room document holds several canvases, shown as tabs along
 * the board's foot. A card or section belongs to the page in its `page` field;
 * no field means the first page, so every board made before pages existed is
 * simply its own first page. Links have no page: they show when both ends do.
 *
 * The page list lives in the document (`idea-board-pages-v1`, inside board
 * undo) so everyone sees the same tabs; which page a viewer is on is theirs.
 */
import * as Y from 'yjs';
import { LAYER_MOVE_ORIGIN } from './ideaBoardOrigins';
import {
  IDEA_NOTE_LIMIT,
  IDEA_SECTION_LIMIT,
  ideaBoardMaps,
  isLockedItem,
  type IdeaBoardSnapshot,
} from './ideaBoardDocument';

export const DEFAULT_PAGE_ID = 'main';
export const IDEA_PAGE_LIMIT = 24;
const TITLE_LIMIT = 40;
/** Writes that tag new cards with a page: never re-tagged, never recorded as a user edit. */
const PAGE_TAG_ORIGIN = 'idea-board:page-tag';

export interface IdeaBoardPage {
  id: string;
  title: string;
  /** Sort key; ties break on id so every client agrees. */
  order: number;
}

export function ideaPagesMap(doc: Y.Doc): Y.Map<Y.Map<unknown>> {
  return doc.getMap<Y.Map<unknown>>('idea-board-pages-v1');
}

function pageOfItem(item: Y.Map<unknown> | undefined): string {
  const page = item?.get('page');
  return typeof page === 'string' && page ? page : DEFAULT_PAGE_ID;
}

function cleanPageTitle(title: string, fallback: string): string {
  const clean = title.replace(/\s+/g, ' ').trim().slice(0, TITLE_LIMIT);
  return clean || fallback;
}

/** The pages in tab order; the first page is always there, even on an old board. */
export function readIdeaPages(doc: Y.Doc | null): IdeaBoardPage[] {
  const pages: IdeaBoardPage[] = [];
  let hasDefault = false;
  if (doc)
    ideaPagesMap(doc).forEach((item, id) => {
      if (!(item instanceof Y.Map)) return;
      if (id === DEFAULT_PAGE_ID) hasDefault = true;
      if (item.get('deleted') === true) return;
      const order = item.get('order');
      pages.push({
        id,
        title: cleanPageTitle(String(item.get('title') ?? ''), 'Untitled page'),
        order: typeof order === 'number' && Number.isFinite(order) ? order : 0,
      });
    });
  if (!hasDefault) pages.push({ id: DEFAULT_PAGE_ID, title: 'Page 1', order: -1 });
  return pages.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function writePage(doc: Y.Doc, id: string, title: string, order: number): void {
  const map = ideaPagesMap(doc);
  let item = map.get(id);
  if (!(item instanceof Y.Map)) {
    item = new Y.Map<unknown>();
    map.set(id, item);
  }
  item.set('title', title);
  item.set('order', order);
}

/** A new page after the last one. Returns its id, or undefined at the limit. */
export function addIdeaPage(doc: Y.Doc, title?: string): string | undefined {
  const pages = readIdeaPages(doc);
  if (pages.length >= IDEA_PAGE_LIMIT) return undefined;
  const id = `page-${crypto.randomUUID().slice(0, 8)}`;
  const last = pages[pages.length - 1]?.order ?? 0;
  doc.transact(() =>
    writePage(doc, id, cleanPageTitle(title ?? '', `Page ${pages.length + 1}`), last + 1),
  );
  return id;
}

export function renameIdeaPage(doc: Y.Doc, id: string, title: string): void {
  const page = readIdeaPages(doc).find((entry) => entry.id === id);
  if (!page) return;
  doc.transact(() => writePage(doc, id, cleanPageTitle(title, page.title), page.order));
}

/** Move a page one step left or right; every page gets a fresh order so ties cannot form. */
export function moveIdeaPage(doc: Y.Doc, id: string, by: -1 | 1): void {
  const pages = readIdeaPages(doc);
  const at = pages.findIndex((page) => page.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= pages.length) return;
  const [page] = pages.splice(at, 1);
  pages.splice(to, 0, page!);
  doc.transact(() => pages.forEach((entry, index) => writePage(doc, entry.id, entry.title, index)));
}

/** Ids of the cards and sections on `page`. */
export function itemsOnPage(doc: Y.Doc, page: string): { notes: string[]; sections: string[] } {
  const maps = ideaBoardMaps(doc);
  const notes: string[] = [];
  const sections: string[] = [];
  maps.notes.forEach((item, id) => {
    if (item instanceof Y.Map && pageOfItem(item) === page) notes.push(id);
  });
  maps.sections.forEach((item, id) => {
    if (item instanceof Y.Map && pageOfItem(item) === page) sections.push(id);
  });
  return { notes, sections };
}

/**
 * A copy of a page and everything on it, right after it: cards, sections and
 * the links between its cards, with fresh ids. Returns the new page's id, or
 * undefined when the room is full. `copies` receives each copied item's new id.
 */
export function duplicateIdeaPage(
  doc: Y.Doc,
  from: string,
  copies?: Map<string, string>,
): string | undefined {
  const pages = readIdeaPages(doc);
  const source = pages.find((page) => page.id === from);
  if (!source || pages.length >= IDEA_PAGE_LIMIT) return undefined;
  const maps = ideaBoardMaps(doc);
  const { notes, sections } = itemsOnPage(doc, from);
  if (
    maps.notes.size + notes.length > IDEA_NOTE_LIMIT ||
    maps.sections.size + sections.length > IDEA_SECTION_LIMIT
  )
    return undefined;
  const id = `page-${crypto.randomUUID().slice(0, 8)}`;
  const fresh = () => crypto.randomUUID();
  const sectionIds = new Map(sections.map((section) => [section, fresh()]));
  const noteIds = new Map(notes.map((note) => [note, fresh()]));
  const at = pages.indexOf(source);
  doc.transact(() => {
    // Slot the copy in right after its source.
    pages.splice(at + 1, 0, { id, title: '', order: 0 });
    pages.forEach((page, index) =>
      writePage(
        doc,
        page.id,
        page.id === id ? cleanPageTitle(`${source.title} copy`, 'Page copy') : page.title,
        index,
      ),
    );
    // Copies keep their `createdAt`, so the stacking order on the new page matches.
    for (const [old, next] of sectionIds) {
      const copy = maps.sections.get(old)!.clone();
      copy.set('page', id);
      maps.sections.set(next, copy);
    }
    for (const [old, next] of noteIds) {
      const original = maps.notes.get(old)!;
      const copy = original.clone();
      copy.set('page', id);
      // A clone reads empty until it is in the document: read from the original.
      const section = original.get('sectionId');
      copy.set('sectionId', typeof section === 'string' ? (sectionIds.get(section) ?? null) : null);
      maps.notes.set(next, copy);
    }
    maps.links.forEach((link) => {
      const source = noteIds.get(String(link.get('source')));
      const target = noteIds.get(String(link.get('target')));
      if (!source || !target) return;
      const copy = link.clone();
      copy.set('source', source);
      copy.set('target', target);
      maps.links.set(fresh(), copy);
    });
  });
  for (const [old, next] of [...sectionIds, ...noteIds]) copies?.set(old, next);
  return id;
}

/**
 * Copy a local layer's cards and sections on page `from` onto page `to`: its
 * share of a `duplicateIdeaPage` of the shared board. `copies` maps the shared
 * items to their copies, so a private card in a shared section, or a private
 * link to a shared card, follows the copy.
 */
export function duplicateLocalPageItems(
  doc: Y.Doc,
  from: string,
  to: string,
  copies: ReadonlyMap<string, string>,
): void {
  const maps = ideaBoardMaps(doc);
  const { notes, sections } = itemsOnPage(doc, from);
  if (
    maps.notes.size + notes.length > IDEA_NOTE_LIMIT ||
    maps.sections.size + sections.length > IDEA_SECTION_LIMIT
  )
    return;
  const ids = new Map(copies);
  for (const old of [...sections, ...notes]) ids.set(old, crypto.randomUUID());
  doc.transact(() => {
    for (const old of sections) {
      const copy = maps.sections.get(old)!.clone();
      copy.set('page', to);
      maps.sections.set(ids.get(old)!, copy);
    }
    for (const old of notes) {
      const original = maps.notes.get(old)!;
      const copy = original.clone();
      copy.set('page', to);
      const section = original.get('sectionId');
      copy.set('sectionId', typeof section === 'string' ? (ids.get(section) ?? null) : null);
      maps.notes.set(ids.get(old)!, copy);
    }
    maps.links.forEach((link) => {
      const source = ids.get(String(link.get('source')));
      const target = ids.get(String(link.get('target')));
      if (!source || !target) return;
      const copy = link.clone();
      copy.set('source', source);
      copy.set('target', target);
      maps.links.set(crypto.randomUUID(), copy);
    });
  });
}

/**
 * Delete a page and everything on it (cards, sections, the links touching its
 * cards) in one transaction. The last remaining page cannot be deleted, nor a
 * page holding a locked card (a lock means no delete until it is unlocked).
 */
export function removeIdeaPage(doc: Y.Doc, id: string): boolean {
  const pages = readIdeaPages(doc);
  if (pages.length <= 1 || !pages.some((page) => page.id === id)) return false;
  const maps = ideaBoardMaps(doc);
  const { notes, sections } = itemsOnPage(doc, id);
  if (notes.some((note) => isLockedItem(maps.notes.get(note)!))) return false;
  const gone = new Set(notes);
  doc.transact(() => {
    maps.links.forEach((link, linkId) => {
      if (gone.has(String(link.get('source'))) || gone.has(String(link.get('target'))))
        maps.links.delete(linkId);
    });
    for (const note of notes) maps.notes.delete(note);
    for (const section of sections) maps.sections.delete(section);
    if (id === DEFAULT_PAGE_ID) {
      // The first page is implicit; deleting it keeps an entry so it stays gone.
      writePage(doc, id, pages.find((page) => page.id === id)!.title, Number.MAX_SAFE_INTEGER);
      ideaPagesMap(doc).get(id)?.set('deleted', true);
    } else ideaPagesMap(doc).delete(id);
  });
  return true;
}

/**
 * Put cards and sections on another page. A section takes its cards along;
 * a card moved out of a section that stays behind leaves the section. A locked
 * card stays on its page, and leaves a section that goes without it. A link
 * left with its ends on two pages is removed (nobody could see or delete it).
 * `pageOfOther` answers for link ends kept in the other layer's document.
 */
export function moveToIdeaPage(
  doc: Y.Doc,
  items: { notes?: readonly string[]; sections?: readonly string[] },
  page: string,
  pageOfOther: (id: string) => string | undefined = () => undefined,
): number {
  const maps = ideaBoardMaps(doc);
  const sections = new Set(items.sections ?? []);
  const notes = new Set(items.notes ?? []);
  maps.notes.forEach((item, id) => {
    const section = item.get('sectionId');
    if (typeof section === 'string' && sections.has(section)) notes.add(id);
  });
  let moved = 0;
  doc.transact(() => {
    for (const id of sections) {
      const item = maps.sections.get(id);
      if (!item) continue;
      item.set('page', page);
      moved++;
    }
    for (const id of notes) {
      const item = maps.notes.get(id);
      if (!item) continue;
      const section = item.get('sectionId');
      const sectionMoves = typeof section === 'string' && sections.has(section);
      if (isLockedItem(item)) {
        if (sectionMoves) item.set('sectionId', null);
        continue;
      }
      item.set('page', page);
      if (typeof section === 'string' && !sectionMoves) item.set('sectionId', null);
      moved++;
    }
    const pageOf = (id: string) => {
      const item = maps.notes.get(id);
      return item ? pageOfItem(item) : pageOfOther(id);
    };
    maps.links.forEach((link, id) => {
      const source = String(link.get('source'));
      const target = String(link.get('target'));
      if (!notes.has(source) && !notes.has(target)) return;
      const a = pageOf(source);
      const b = pageOf(target);
      if (a !== undefined && b !== undefined && a !== b) maps.links.delete(id);
    });
  });
  return moved;
}

/**
 * Cards and sections a local transaction added without a page land on the
 * page this viewer is looking at. Every way of adding things (catalog, paste,
 * templates, imports, duplicates, the inbox) goes through here, so none of
 * them needs to know about pages.
 */
export function tagNewItemsWithPage(doc: Y.Doc, transaction: Y.Transaction, page: string): void {
  if (page === DEFAULT_PAGE_ID || !transaction.local) return;
  // Tags, undo/redo and layer moves (shared ↔ private) re-create items that
  // already have their page (or none, the first page): never re-tag those.
  if (
    transaction.origin === PAGE_TAG_ORIGIN ||
    transaction.origin === LAYER_MOVE_ORIGIN ||
    transaction.origin instanceof Y.UndoManager
  )
    return;
  const maps = ideaBoardMaps(doc);
  const fresh: Y.Map<unknown>[] = [];
  for (const map of [maps.notes, maps.sections]) {
    const keys = transaction.changed.get(map as unknown as Y.AbstractType<Y.YEvent<any>>);
    if (!keys) continue;
    for (const key of keys) {
      if (typeof key !== 'string') continue;
      const item = map.get(key);
      if (item instanceof Y.Map && !item.has('page')) fresh.push(item);
    }
  }
  if (!fresh.length) return;
  // Same origin as the user's own edits would put it on the undo stack twice; the
  // add itself is already there, and undoing it removes the item with its page.
  doc.transact(() => {
    for (const item of fresh) item.set('page', page);
  }, PAGE_TAG_ORIGIN);
}

const PAGE_GAP = 600;

/**
 * One flat board from every page, pages side by side in tab order (the debrief's
 * saved copy has no pages). Cards and sections keep their places within a page.
 */
export function pagesSideBySide<T extends Pick<IdeaBoardSnapshot, 'notes' | 'sections'>>(
  board: T,
  pages: readonly IdeaBoardPage[],
): T {
  const pageOf = (item: { page?: string | undefined }) => item.page ?? DEFAULT_PAGE_ID;
  const used = new Set([...board.notes, ...board.sections].map(pageOf));
  if (used.size <= 1) return board;
  const offsets = new Map<string, number>();
  const order = [...pages.map((page) => page.id), ...used].filter(
    (id, index, all) => used.has(id) && all.indexOf(id) === index,
  );
  const spans = order.map((page) => {
    const items = [...board.notes, ...board.sections].filter((item) => pageOf(item) === page);
    const minX = Math.min(...items.map((item) => item.x));
    const maxX = Math.max(
      ...items.map((item) => item.x + ('width' in item && item.width ? item.width : 320)),
    );
    return { page, minX, width: maxX - minX };
  });
  // Every way back in (JSON, share link, debrief copy) clamps x to ±10000: a
  // spread that starts at 0 and runs past it piled the last pages onto x=10000.
  const total = spans.reduce((sum, span) => sum + span.width, 0) + PAGE_GAP * (spans.length - 1);
  let left = Math.max(-10000, Math.min(0, 10000 - Math.ceil(total)));
  for (const { page, minX, width } of spans) {
    offsets.set(page, left - minX);
    left += width + PAGE_GAP;
  }
  const shift = <I extends { x: number; page?: string | undefined }>(item: I): I => {
    const by = offsets.get(pageOf(item)) ?? 0;
    return by ? { ...item, x: item.x + by } : item;
  };
  return { ...board, notes: board.notes.map(shift), sections: board.sections.map(shift) };
}
