import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  ideaBoardMaps,
  readIdeaBoard,
  setIdeaNoteMeta,
  updateIdeaNote,
  updateIdeaSection,
} from './ideaBoardDocument';
import {
  DEFAULT_PAGE_ID,
  addIdeaPage,
  duplicateIdeaPage,
  moveIdeaPage,
  moveToIdeaPage,
  pagesSideBySide,
  readIdeaPages,
  removeIdeaPage,
  renameIdeaPage,
  tagNewItemsWithPage,
} from './ideaBoardPages';

const tagOn = (doc: Y.Doc, page: () => string) =>
  doc.on('afterTransaction', (transaction: Y.Transaction) =>
    tagNewItemsWithPage(doc, transaction, page()),
  );

describe('board pages', () => {
  it('an old board is one implicit first page', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Ada');
    expect(readIdeaPages(doc)).toEqual([{ id: DEFAULT_PAGE_ID, title: 'Page 1', order: -1 }]);
    expect(readIdeaBoard(doc).notes[0]!.page).toBeUndefined();
  });

  it('adds, renames and reorders pages', () => {
    const doc = new Y.Doc();
    const second = addIdeaPage(doc)!;
    const third = addIdeaPage(doc, '  Retro   notes ')!;
    expect(readIdeaPages(doc).map((page) => page.title)).toEqual([
      'Page 1',
      'Page 2',
      'Retro notes',
    ]);
    renameIdeaPage(doc, second, 'Design');
    moveIdeaPage(doc, third, -1);
    expect(readIdeaPages(doc).map((page) => page.id)).toEqual([DEFAULT_PAGE_ID, third, second]);
    renameIdeaPage(doc, second, '   ');
    expect(readIdeaPages(doc).find((page) => page.id === second)!.title).toBe('Design');
  });

  it('new cards and sections land on the page the viewer is on', () => {
    const doc = new Y.Doc();
    let page = DEFAULT_PAGE_ID;
    tagOn(doc, () => page);
    const first = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada')!;
    page = addIdeaPage(doc)!;
    const second = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada')!;
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    // Editing an existing card does not move it to the current page.
    updateIdeaNote(doc, first, { title: 'Still on page 1' });
    const board = readIdeaBoard(doc);
    expect(board.notes.find((note) => note.id === first)!.page).toBeUndefined();
    expect(board.notes.find((note) => note.id === second)!.page).toBe(page);
    expect(board.sections.find((item) => item.id === section)!.page).toBe(page);
  });

  it('moves a section with its cards, and a lone card out of its section', () => {
    const doc = new Y.Doc();
    const page = addIdeaPage(doc)!;
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const inside = addIdeaNote(doc, { x: 40, y: 80 }, 'Ada', section)!;
    const other = addIdeaNote(doc, { x: 60, y: 90 }, 'Ada', section)!;
    expect(moveToIdeaPage(doc, { sections: [section] }, page)).toBe(3);
    const board = readIdeaBoard(doc);
    expect(board.notes.every((note) => note.page === page)).toBe(true);
    moveToIdeaPage(doc, { notes: [other] }, DEFAULT_PAGE_ID);
    const moved = readIdeaBoard(doc).notes.find((note) => note.id === other)!;
    expect(moved.page).toBeUndefined();
    expect(moved.sectionId).toBeNull();
    expect(readIdeaBoard(doc).notes.find((note) => note.id === inside)!.sectionId).toBe(section);
  });

  it('duplicates a page with fresh ids, its sections and the links between its cards', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const a = addIdeaNote(doc, { x: 40, y: 80 }, 'Ada', section, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 400, y: 80 }, 'Ada', null, { title: 'B' })!;
    addIdeaLink(doc, a, b, {}, 'leads');
    const copy = duplicateIdeaPage(doc, DEFAULT_PAGE_ID)!;
    expect(readIdeaPages(doc).map((page) => page.title)).toEqual(['Page 1', 'Page 1 copy']);
    const board = readIdeaBoard(doc);
    const copied = board.notes.filter((note) => note.page === copy);
    expect(copied.map((note) => note.title).sort()).toEqual(['A', 'B']);
    expect(copied.some((note) => note.id === a || note.id === b)).toBe(false);
    const copiedSection = board.sections.find((item) => item.page === copy)!;
    expect(copied.find((note) => note.title === 'A')!.sectionId).toBe(copiedSection.id);
    expect(board.links).toHaveLength(2);
    const link = board.links.find((item) => item.source !== a)!;
    expect(new Set([link.source, link.target])).toEqual(new Set(copied.map((note) => note.id)));
    expect(link.label).toBe('leads');
  });

  it('deletes a page with everything on it, never the last page', () => {
    const doc = new Y.Doc();
    expect(removeIdeaPage(doc, DEFAULT_PAGE_ID)).toBe(false);
    const page = addIdeaPage(doc)!;
    const keep = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada')!;
    const gone = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada')!;
    moveToIdeaPage(doc, { notes: [gone] }, page);
    addIdeaLink(doc, keep, gone, {});
    expect(removeIdeaPage(doc, page)).toBe(true);
    const board = readIdeaBoard(doc);
    expect(board.notes.map((note) => note.id)).toEqual([keep]);
    expect(ideaBoardMaps(doc).links.size).toBe(0);
    // The implicit first page can go too while another page remains.
    const next = addIdeaPage(doc)!;
    expect(removeIdeaPage(doc, DEFAULT_PAGE_ID)).toBe(true);
    expect(readIdeaPages(doc).map((entry) => entry.id)).toEqual([next]);
  });

  it('keeps a page that holds a locked card', () => {
    const doc = new Y.Doc();
    const page = addIdeaPage(doc)!;
    const card = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada')!;
    moveToIdeaPage(doc, { notes: [card] }, page);
    setIdeaNoteMeta(doc, card, { lock: true });
    expect(removeIdeaPage(doc, page)).toBe(false);
    expect(readIdeaBoard(doc).notes.map((note) => note.id)).toEqual([card]);
    setIdeaNoteMeta(doc, card, { lock: null });
    expect(removeIdeaPage(doc, page)).toBe(true);
  });

  it('lays pages side by side for the flat debrief copy', () => {
    const doc = new Y.Doc();
    const page = addIdeaPage(doc)!;
    const first = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { width: 300 })!;
    const other = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { width: 300 })!;
    moveToIdeaPage(doc, { notes: [other] }, page);
    const flat = pagesSideBySide(readIdeaBoard(doc), readIdeaPages(doc));
    // Same timestamp, so the read order is by random id: look them up.
    expect(flat.notes.find((note) => note.id === first)!.x).toBe(0);
    expect(flat.notes.find((note) => note.id === other)!.x).toBeGreaterThanOrEqual(900);
  });

  it('keeps a wide side-by-side spread inside the range a board reads back', () => {
    const doc = new Y.Doc();
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const page = i === 0 ? null : addIdeaPage(doc)!;
      const left = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { width: 300 })!;
      const right = addIdeaNote(doc, { x: 3700, y: 0 }, 'Ada', null, { width: 300 })!;
      if (page) moveToIdeaPage(doc, { notes: [left, right] }, page);
      ids.push(left, right);
    }
    const flat = pagesSideBySide(readIdeaBoard(doc), readIdeaPages(doc));
    const xs = flat.notes.map((note) => note.x);
    expect(new Set(xs).size).toBe(6);
    for (const note of flat.notes) {
      expect(note.x).toBeGreaterThanOrEqual(-10000);
      expect(note.x + (note.width ?? 320)).toBeLessThanOrEqual(10000);
    }
    expect(flat.notes.map((note) => note.id).sort()).toEqual([...ids].sort());
  });
});

describe('locked cards', () => {
  it('ignore moves and resizes from any path, including a section carrying them', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const id = addIdeaNote(doc, { x: 40, y: 80 }, 'Ada', section)!;
    setIdeaNoteMeta(doc, id, { lock: true });
    updateIdeaNote(doc, id, { x: 500, y: 500, width: 600, title: 'Renamed' });
    updateIdeaSection(doc, section, { x: 200, y: 200 });
    const note = readIdeaBoard(doc).notes[0]!;
    expect(note).toMatchObject({ x: 40, y: 80, title: 'Renamed' });
    expect(note.width).toBeUndefined();
  });

  it('stay on their page, leaving a section that moves without them', () => {
    const doc = new Y.Doc();
    const page = addIdeaPage(doc)!;
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const carried = addIdeaNote(doc, { x: 40, y: 80 }, 'Ada', section)!;
    const lockedInside = addIdeaNote(doc, { x: 320, y: 80 }, 'Ada', section)!;
    const lockedLoose = addIdeaNote(doc, { x: 900, y: 80 }, 'Ada', null)!;
    setIdeaNoteMeta(doc, lockedInside, { lock: true });
    setIdeaNoteMeta(doc, lockedLoose, { lock: true });
    addIdeaLink(doc, carried, lockedLoose);
    expect(moveToIdeaPage(doc, { sections: [section], notes: [lockedLoose] }, page)).toBe(2);
    const board = readIdeaBoard(doc);
    const noteOf = (id: string) => board.notes.find((note) => note.id === id)!;
    expect(noteOf(carried)).toMatchObject({ page, sectionId: section });
    expect(noteOf(lockedInside).page).toBeUndefined();
    expect(noteOf(lockedInside).sectionId).toBeNull();
    expect(noteOf(lockedInside)).toMatchObject({ x: 320, y: 80 });
    expect(noteOf(lockedLoose).page).toBeUndefined();
    // Its ends now on two pages, the link would be out of everyone's reach.
    expect(board.links).toEqual([]);
  });
});
