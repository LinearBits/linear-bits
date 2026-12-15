import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  groupIdeaNotes,
  ideaBoardMaps,
  moveIdeaNotes,
  readIdeaBoard,
  reconnectIdeaLink,
  removeIdeaItems,
  removeIdeaNoteBridged,
  reverseIdeaLink,
  styleIdeaLink,
  updateIdeaLink,
  updateIdeaNote,
  updateIdeaSection,
} from './ideaBoardDocument';
import { copyIdeaSelection, parseIdeaClipboard, pasteIdeaClipboard } from './ideaBoardClipboard';
import { layoutIdeaGraph } from '@/lib/canvas/ideaBoardLayout';

const size = () => ({ width: 280, height: 184 });

function chain() {
  const doc = new Y.Doc();
  const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Ana', null, { title: 'A' })!;
  const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Ana', null, { title: 'B' })!;
  const c = addIdeaNote(doc, { x: 800, y: 0 }, 'Ana', null, { title: 'C' })!;
  return { doc, a, b, c };
}

describe('ideas board flow document', () => {
  it('stores link route, colour, dash, arrows and animation, with safe defaults', () => {
    const { doc, a, b } = chain();
    const id = addIdeaLink(doc, a, b)!;
    expect(readIdeaBoard(doc).links[0]).toMatchObject({
      path: 'bezier',
      color: 'accent',
      dash: 'solid',
      marker: 'end',
      animated: false,
    });
    styleIdeaLink(doc, id, { path: 'smoothstep', color: 'mint', dash: 'dashed', marker: 'both' });
    styleIdeaLink(doc, id, { animated: true, path: 'nonsense' as never });
    expect(readIdeaBoard(doc).links[0]).toMatchObject({
      path: 'bezier',
      color: 'mint',
      dash: 'dashed',
      marker: 'both',
      animated: true,
    });
  });

  it('validates connections: no self loops, no duplicates, also on reconnect and reverse', () => {
    const { doc, a, b, c } = chain();
    expect(addIdeaLink(doc, a, a)).toBeUndefined();
    const ab = addIdeaLink(doc, a, b)!;
    expect(addIdeaLink(doc, a, b)).toBeUndefined();
    const cb = addIdeaLink(doc, c, b)!;
    expect(reconnectIdeaLink(doc, cb, 'source', a)).toBe(false);
    expect(reconnectIdeaLink(doc, cb, 'target', a)).toBe(true);
    reverseIdeaLink(doc, ab);
    expect(readIdeaBoard(doc).links.find((link) => link.id === ab)).toMatchObject({
      source: b,
      target: a,
    });
  });

  it('deletes a middle card and keeps the flow by bridging its neighbours', () => {
    const { doc, a, b, c } = chain();
    addIdeaLink(doc, a, b, { color: 'rose' });
    const bc = addIdeaLink(doc, b, c)!;
    updateIdeaLink(doc, bc, 'then');
    expect(removeIdeaNoteBridged(doc, b)).toBe(1);
    const board = readIdeaBoard(doc);
    expect(board.notes.map((note) => note.title).sort()).toEqual(['A', 'C']);
    expect(board.links).toHaveLength(1);
    expect(board.links[0]).toMatchObject({ source: a, target: c, color: 'rose', label: 'then' });
  });

  it('moves, removes and groups many cards in one transaction', () => {
    const { doc, a, b, c } = chain();
    let transactions = 0;
    doc.on('afterTransaction', () => transactions++);
    moveIdeaNotes(doc, [
      { id: a, x: 10, y: 20 },
      { id: b, x: 30, y: 40 },
    ]);
    expect(transactions).toBe(1);
    const section = groupIdeaNotes(doc, [a, b], { x: 10, y: 20, width: 300, height: 204 }, 'Plan')!;
    const board = readIdeaBoard(doc);
    expect(board.sections[0]).toMatchObject({ id: section, title: 'Plan', x: -18, y: -56 });
    expect(board.notes.filter((note) => note.sectionId === section)).toHaveLength(2);
    removeIdeaItems(doc, { notes: [a, c], sections: [section] });
    expect(readIdeaBoard(doc).notes.map((note) => note.id)).toEqual([b]);
    expect(readIdeaBoard(doc).sections).toHaveLength(0);
  });

  it('bulk-deletes in one pass over the links and cards, not one per card or section', () => {
    const doc = new Y.Doc();
    const sections = [addIdeaSection(doc, { x: 0, y: 0 })!, addIdeaSection(doc, { x: 0, y: 900 })!];
    const ids = Array.from({ length: 40 }, (_, i) =>
      addIdeaNote(doc, { x: i * 300, y: 0 }, 'Ana', i < 4 ? sections[i % 2]! : null, {
        title: `N${i}`,
      })!,
    );
    for (let i = 1; i < ids.length; i += 1) addIdeaLink(doc, ids[i - 1]!, ids[i]!);
    const maps = ideaBoardMaps(doc);
    const linkPasses = vi.spyOn(maps.links, 'forEach');
    const notePasses = vi.spyOn(maps.notes, 'forEach');
    // Every card but the first and last two, plus both sections.
    removeIdeaItems(doc, { notes: ids.slice(1, -2), sections });
    expect(linkPasses.mock.calls.length).toBeLessThanOrEqual(1);
    expect(notePasses.mock.calls.length).toBeLessThanOrEqual(1);
    linkPasses.mockRestore();
    notePasses.mockRestore();
    const board = readIdeaBoard(doc);
    expect(board.notes.map((note) => note.title)).toEqual(['N0', 'N38', 'N39']);
    expect(board.notes.every((note) => note.sectionId === null)).toBe(true);
    expect(board.sections).toHaveLength(0);
    expect(board.links.map((link) => [link.source, link.target])).toEqual([[ids[38], ids[39]]]);
  });

  it('keeps shapes and folded sections', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ana', null, { shape: 'diamond' })!;
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    expect(readIdeaBoard(doc).notes[0]!.shape).toBe('diamond');
    updateIdeaNote(doc, id, { shape: 'bogus' as never });
    expect(readIdeaBoard(doc).notes[0]!.shape).toBe('card');
    updateIdeaSection(doc, section, { collapsed: true });
    expect(readIdeaBoard(doc).sections[0]!.collapsed).toBe(true);
  });

  it('pastes a formatted card with its rich text, not just the plain mirror', () => {
    const doc = new Y.Doc();
    const rich = JSON.stringify({
      blocks: [
        {
          key: 'a',
          type: 'unstyled',
          text: 'bold claim',
          inlineStyleRanges: [{ offset: 0, length: 4, style: 'BOLD' }],
        },
      ],
      entityMap: {},
    });
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ana', null, { title: 'Formatted', rich })!;
    const clip = parseIdeaClipboard(JSON.stringify(copyIdeaSelection(readIdeaBoard(doc), [id])))!;
    const target = new Y.Doc();
    pasteIdeaClipboard(target, clip, { x: 0, y: 0 }, 'Bo', size);
    const copy = readIdeaBoard(target).notes[0]!;
    expect(copy.body).toBe('bold claim');
    expect(copy.rich).toBe(rich);
  });

  it('copies cards with their internal links and pastes fresh copies at a point', () => {
    const { doc, a, b, c } = chain();
    addIdeaLink(doc, a, b, { path: 'step' });
    addIdeaLink(doc, b, c);
    const clip = copyIdeaSelection(readIdeaBoard(doc), [a, b])!;
    expect(clip.notes).toHaveLength(2);
    expect(clip.links).toHaveLength(1);
    const parsed = parseIdeaClipboard(JSON.stringify(clip))!;
    expect(parseIdeaClipboard('just some text')).toBeNull();
    const target = new Y.Doc();
    const ids = pasteIdeaClipboard(target, parsed, { x: 1000, y: 500 }, 'Bo', size);
    const pasted = readIdeaBoard(target);
    expect(ids).toHaveLength(2);
    const byX = [...pasted.notes].sort((left, right) => left.x - right.x);
    expect(byX.map((note) => [note.title, note.x, note.y])).toEqual([
      ['A', 1000, 500],
      ['B', 1400, 500],
    ]);
    expect(pasted.links).toHaveLength(1);
    expect(pasted.links[0]).toMatchObject({ source: byX[0]!.id, target: byX[1]!.id, path: 'step' });
  });

  it('drops a paste into an open frame, never into a folded one (its cards are hidden)', () => {
    const { doc, a } = chain();
    const clip = copyIdeaSelection(readIdeaBoard(doc), [a])!;
    const target = new Y.Doc();
    const open = addIdeaSection(target, { x: 0, y: 0 })!;
    const folded = addIdeaSection(target, { x: 2000, y: 0 })!;
    updateIdeaSection(target, folded, { collapsed: true });
    const [inOpen] = pasteIdeaClipboard(target, clip, { x: 100, y: 120 }, 'Bo', size);
    // Under the folded frame's strip, inside the rect it has when unfolded.
    const [underFolded] = pasteIdeaClipboard(target, clip, { x: 2100, y: 120 }, 'Bo', size);
    const notes = readIdeaBoard(target).notes;
    expect(notes.find((note) => note.id === inOpen)?.sectionId).toBe(open);
    expect(notes.find((note) => note.id === underFolded)?.sectionId).toBeNull();
  });

  it('lays linked cards out in ranks along the chosen direction', async () => {
    const items = ['a', 'b', 'c'].map((id, index) => ({
      id,
      rect: { x: 500 - index * 200, y: index * 37, width: 280, height: 184 },
    }));
    const links = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
    ];
    const lr = await layoutIdeaGraph(items, links, 'LR');
    expect(lr.get('a')!.x).toBeLessThan(lr.get('b')!.x);
    expect(lr.get('b')!.x).toBeLessThan(lr.get('c')!.x);
    const tb = await layoutIdeaGraph(items, links, 'TB');
    expect(tb.get('a')!.y).toBeLessThan(tb.get('b')!.y);
    expect(Math.min(...[...tb.values()].map((p) => p.x))).toBe(100);
  });
});
