import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import { buildPresentationSlides } from './ideaBoardPresentation';
import {
  addDeckView,
  moveInOrder,
  pageRef,
  patchDeck,
  readDeck,
  resetDeckOrder,
  sequenceFor,
  setSlideIncluded,
  startIndexFor,
  writeDeckOrder,
  type Deck,
} from './ideaBoardDeck';

const size = () => ({ width: 100, height: 80 });

function note(id: string, x: number, y: number, sectionId: string | null = null): IdeaNote {
  return { id, x, y, sectionId, title: `Card ${id}`, kind: 'idea' } as unknown as IdeaNote;
}

function section(id: string, x: number, y: number): IdeaSection {
  return {
    id,
    x,
    y,
    width: 400,
    height: 300,
    title: `Section ${id}`,
    label: '',
    description: '',
    collapsed: false,
  } as unknown as IdeaSection;
}

const board = {
  sections: [section('b', 600, 0), section('a', 0, 0)],
  notes: [
    note('1', 20, 20, 'a'),
    note('2', 200, 20, 'a'),
    note('3', 620, 20, 'b'),
    note('x', 0, 900),
  ],
};

const ids = (deck: Deck) => sequenceFor(board, deck, size).slides.map((slide) => slide.id);

describe('the slide sequence', () => {
  it('defaults to the derived order', () => {
    expect(ids({})).toEqual(buildPresentationSlides(board, size).map((slide) => slide.id));
    expect(ids({})).toEqual(['overview', 'section:a', 'section:b', 'cards:loose']);
  });

  it('offers each card on its own, slotted right after its section', () => {
    const { available } = sequenceFor(board, {}, size);
    expect(available.map((row) => row.id)).toEqual(['card:1', 'card:2', 'card:3', 'card:x']);
    expect(ids({ 'card:2': { skip: false } })).toEqual([
      'overview',
      'section:a',
      'card:2',
      'section:b',
      'cards:loose',
    ]);
  });

  it('skips, reorders, renames and keeps unpositioned slides after positioned ones', () => {
    const deck: Deck = {
      overview: { skip: true },
      'section:b': { pos: 0, title: '  Start here ' },
      'cards:loose': { pos: 1 },
    };
    const { slides } = sequenceFor(board, deck, size);
    expect(slides.map((slide) => slide.id)).toEqual(['section:b', 'cards:loose', 'section:a']);
    expect(slides[0]!.title).toBe('Start here');
  });

  it('carries notes, a focus card and a zoom onto the slide', () => {
    const deck: Deck = { 'section:a': { notes: 'Say hi', focus: '2', zoom: 1.5 } };
    const slide = sequenceFor(board, deck, size).slides.find((s) => s.id === 'section:a')!;
    expect(slide.notes).toBe('Say hi');
    expect(slide.focus).toEqual({ x: 200, y: 20, width: 100, height: 80 });
    expect(slide.scale).toBe(1.5);
    // A focus card that was deleted frames the whole slide again.
    const gone = sequenceFor(board, { 'section:a': { focus: 'nope' } }, size).slides[1]!;
    expect(gone.focus).toBeUndefined();
  });

  it('shows saved views and lets the overview back in when it was dropped', () => {
    const deck: Deck = {
      'view:v1': { rect: { x: 0, y: 0, width: 300, height: 200 }, title: 'Zoomed', at: 1 },
    };
    const { slides } = sequenceFor(board, deck, size);
    const view = slides.at(-1)!;
    expect(view).toMatchObject({ id: 'view:v1', kind: 'view', title: 'Zoomed', count: 2 });

    const single = { sections: [], notes: [note('only', 0, 0)] };
    const one = sequenceFor(single, {}, size);
    expect(one.slides.map((s) => s.id)).toEqual(['card:only']);
    expect(one.available.map((row) => row.id)).toEqual(['overview']);
  });

  it('starts "Present from here" on the slide, or the next shown one when it is skipped', () => {
    const deck: Deck = { 'section:a': { skip: true } };
    const { rows, catalog } = sequenceFor(board, deck, size);
    expect(startIndexFor(rows, catalog, 'section:b')).toBe(1);
    expect(rows[startIndexFor(rows, catalog, 'section:a')]!.id).toBe('section:b');
    expect(startIndexFor(rows, catalog, undefined)).toBe(0);
    expect(startIndexFor(rows, catalog, 'section:missing')).toBe(0);
  });

  it('moves one slide within the order', () => {
    expect(moveInOrder(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveInOrder(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveInOrder(['a', 'b'], 0, 9)).toEqual(['b', 'a']);
  });
});

describe('a deck per board page', () => {
  const page2 = {
    sections: [section('c', 0, 0)],
    notes: [note('5', 20, 20, 'c'), note('6', 0, 900)],
  };
  const idsOn = (deck: Deck, page?: string) =>
    sequenceFor(page2, deck, size, undefined, page).slides.map((slide) => slide.id);

  it('scopes the page-level slides off the first page, keeping old refs on the first', () => {
    expect(pageRef('overview')).toBe('overview');
    expect(pageRef('cards:loose', 'main')).toBe('cards:loose');
    expect(pageRef('overview', 'p2')).toBe('overview@p2');
    expect(pageRef('section:c', 'p2')).toBe('section:c');
    expect(idsOn({}, 'p2')).toEqual(['overview@p2', 'section:c', 'cards:loose@p2']);
    // An older deck's edits stay with the first page.
    const legacy: Deck = { overview: { skip: true, title: 'Hello' }, 'cards:loose': { pos: 0 } };
    expect(ids(legacy)).toEqual(['cards:loose', 'section:a', 'section:b']);
    expect(idsOn(legacy, 'p2')).toEqual(['overview@p2', 'section:c', 'cards:loose@p2']);
    const renamed = sequenceFor(
      page2,
      { 'overview@p2': { title: 'Second' } },
      size,
      undefined,
      'p2',
    );
    expect(renamed.slides[0]!.title).toBe('Second');
    expect(sequenceFor(board, { 'overview@p2': { title: 'Second' } }, size).slides[0]!.title).toBe(
      'Overview',
    );
  });

  it("slots loose cards after their own page's loose slide", () => {
    const { available } = sequenceFor(page2, {}, size, undefined, 'p2');
    expect(available.map((row) => row.id)).toEqual(['card:5', 'card:6']);
    expect(idsOn({ 'card:6': { skip: false } }, 'p2')).toEqual([
      'overview@p2',
      'section:c',
      'cards:loose@p2',
      'card:6',
    ]);
  });

  it('shows a saved view only on the page it was saved on', () => {
    const doc = new Y.Doc();
    const first = addDeckView(doc, {}, { x: 0, y: 0, width: 300, height: 200 }, 'First');
    const second = addDeckView(
      doc,
      readDeck(doc),
      { x: 0, y: 0, width: 300, height: 200 },
      'Two',
      'p2',
    );
    const deck = readDeck(doc);
    expect(deck[first]!.page).toBeUndefined();
    expect(deck[second]!.page).toBe('p2');
    expect(ids(deck)).toContain(first);
    expect(ids(deck)).not.toContain(second);
    expect(idsOn(deck, 'p2')).toContain(second);
    expect(idsOn(deck, 'p2')).not.toContain(first);
  });

  it("resets one page's order without touching another's", () => {
    const doc = new Y.Doc();
    writeDeckOrder(doc, ['section:b', 'section:a']);
    writeDeckOrder(doc, ['section:c', 'overview@p2']);
    resetDeckOrder(doc, ['overview@p2', 'section:c', 'cards:loose@p2']);
    expect(readDeck(doc)).toEqual({ 'section:b': { pos: 0 }, 'section:a': { pos: 1 } });
  });
});

describe('the deck in the document', () => {
  it('stores edits, drops empty entries, and syncs to another copy of the board', () => {
    const doc = new Y.Doc();
    const other = new Y.Doc();
    doc.on('update', (update: Uint8Array) => Y.applyUpdate(other, update));

    patchDeck(doc, 'section:a', { title: 'Intro', notes: 'Breathe' });
    writeDeckOrder(doc, ['section:b', 'section:a']);
    expect(readDeck(other)).toEqual({
      'section:a': { title: 'Intro', notes: 'Breathe', pos: 1 },
      'section:b': { pos: 0 },
    });

    patchDeck(doc, 'section:b', { pos: null });
    expect(readDeck(doc)['section:b']).toBeUndefined();

    resetDeckOrder(doc);
    expect(readDeck(other)).toEqual({ 'section:a': { title: 'Intro', notes: 'Breathe' } });
  });

  it('includes and skips slides, appending to a custom order', () => {
    const doc = new Y.Doc();
    writeDeckOrder(doc, ['section:b', 'section:a']);
    setSlideIncluded(doc, readDeck(doc), { id: 'card:3', byDefault: false }, true);
    expect(readDeck(doc)['card:3']).toEqual({ skip: false, pos: 2 });
    setSlideIncluded(doc, readDeck(doc), { id: 'card:3', byDefault: false }, false);
    expect(readDeck(doc)['card:3']).toEqual({ pos: 2 });
    setSlideIncluded(doc, readDeck(doc), { id: 'overview', byDefault: true }, false);
    expect(readDeck(doc).overview).toEqual({ skip: true });
  });

  it('saves a camera view as the last slide', () => {
    const doc = new Y.Doc();
    const ref = addDeckView(doc, {}, { x: 1.4, y: 2.6, width: 300.2, height: 200 }, 'View 1');
    expect(ref).toMatch(/^view:/);
    expect(readDeck(doc)[ref]).toMatchObject({
      rect: { x: 1, y: 3, width: 300, height: 200 },
      title: 'View 1',
    });
    expect(ids(readDeck(doc)).at(-1)).toBe(ref);
  });

  it('ignores malformed entries', () => {
    const doc = new Y.Doc();
    const entry = new Y.Map<unknown>();
    doc.getMap('idea-board-deck-v1').set('section:a', entry);
    entry.set('pos', 'first');
    entry.set('zoom', 40);
    entry.set('rect', { x: 0 });
    expect(readDeck(doc)).toEqual({ 'section:a': { zoom: 3 } });
  });
});
