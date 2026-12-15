import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { ideaNoteUrl } from './ideaBoardLinks';
import {
  IDEA_BOARD_BYTES_LIMIT,
  IDEA_PAGE_LIMIT,
  IDEA_RICH_LIMIT,
  ideaBoardMaps,
  ideaPageFits,
  ideaRowFlagKey,
  setIdeaNoteMedia,
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  addIdeaTemplate,
  arrangeIdeaBoard,
  duplicateIdeaNote,
  groupIdeaNotes,
  readIdeaBoard,
  removeIdeaNote,
  setIdeaNoteMeta,
  removeIdeaSection,
  replaceIdeaStrokes,
  updateIdeaLink,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  updateIdeaNoteRich,
  updateIdeaSection,
  setIdeaTimer,
  toggleIdeaVote,
} from './ideaBoardDocument';

describe('shared ideas board document', () => {
  it('keeps locked or oversized selections out of a section that cannot contain them', () => {
    const doc = new Y.Doc();
    const first = addIdeaNote(doc, { x: 0, y: 0 }, 'Host')!;
    const second = addIdeaNote(doc, { x: 200, y: 0 }, 'Host')!;
    setIdeaNoteMeta(doc, first, { lock: true });
    expect(
      groupIdeaNotes(doc, [first, second], { x: 0, y: 0, width: 500, height: 300 }),
    ).toBeUndefined();
    setIdeaNoteMeta(doc, first, { lock: null });
    expect(
      groupIdeaNotes(doc, [first, second], { x: 0, y: 0, width: 1600, height: 300 }),
    ).toBeUndefined();
    expect(readIdeaBoard(doc).sections).toHaveLength(0);
    expect(readIdeaBoard(doc).notes.every((note) => note.sectionId === null)).toBe(true);
  });
  it('keeps a remote block edit when a delayed local save uses an older snapshot', () => {
    const host = new Y.Doc();
    const id = addIdeaNote(host, { x: 0, y: 0 }, 'Host', null, { body: 'One\nTwo' })!;
    const initial = readIdeaBoard(host).notes[0]!.blocksJson;
    updateIdeaNoteBlocks(host, id, initial);
    const guest = new Y.Doc();
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));
    const base = readIdeaBoard(guest).notes[0]!.blocksJson;
    const blocks = JSON.parse(base) as Array<{ id: string; type: string; content: string }>;

    updateIdeaNoteBlocks(
      host,
      id,
      JSON.stringify([{ ...blocks[0], content: 'One from host' }, blocks[1]]),
      base,
    );
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));
    updateIdeaNoteBlocks(
      guest,
      id,
      JSON.stringify([blocks[0], { ...blocks[1], content: 'Two from guest' }]),
      base,
    );
    Y.applyUpdate(host, Y.encodeStateAsUpdate(guest));

    expect(readIdeaBoard(host).notes[0]!.body).toBe('One from host\nTwo from guest');
    expect(readIdeaBoard(guest).notes[0]!.blocksJson).toBe(
      readIdeaBoard(host).notes[0]!.blocksJson,
    );
  });

  it('merges edits to separate rich blocks and duplicates their structure', () => {
    const host = new Y.Doc();
    const id = addIdeaNote(host, { x: 80, y: 100 }, 'Host', null, { body: 'First\nSecond' })!;
    const original = JSON.parse(readIdeaBoard(host).notes[0]!.blocksJson) as Array<{
      id: string;
      type: string;
      content: string;
    }>;
    updateIdeaNoteBlocks(host, id, JSON.stringify(original));
    const guest = new Y.Doc();
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));
    updateIdeaNoteBlocks(
      host,
      id,
      JSON.stringify([{ ...original[0], content: 'First from host' }, original[1]]),
    );
    updateIdeaNoteBlocks(
      guest,
      id,
      JSON.stringify([original[0], { ...original[1], content: 'Second from guest' }]),
    );
    Y.applyUpdate(host, Y.encodeStateAsUpdate(guest));
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));
    const merged = readIdeaBoard(host).notes[0]!;
    expect(merged.body).toBe('First from host\nSecond from guest');
    expect(readIdeaBoard(guest).notes[0]!.blocksJson).toBe(merged.blocksJson);
    const copy = duplicateIdeaNote(host, id, 'Host')!;
    expect(readIdeaBoard(host).notes.find((note) => note.id === copy)?.body).toBe(merged.body);
  });
  it('places a duplicate past cards on its own page only, from the board as already read', () => {
    const doc = new Y.Doc();
    const original = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Second page' })!;
    ideaBoardMaps(doc).notes.get(original)!.set('page', 'p2');
    // On the first page, right where the copy goes: not in its way.
    addIdeaNote(doc, { x: 310, y: 0 }, 'Host', null, { title: 'First page' });
    const read = readIdeaBoard(doc);
    const copy = duplicateIdeaNote(doc, original, 'Host', read)!;
    expect(readIdeaBoard(doc).notes.find((note) => note.id === copy)).toMatchObject({
      title: 'Second page',
      x: 310,
      y: 0,
    });
    // A card a peer deleted since that read is not brought back.
    removeIdeaNote(doc, original);
    expect(duplicateIdeaNote(doc, original, 'Host', read)).toBeUndefined();
  });
  it('keeps notes, sections, and labeled connections after a second client joins', () => {
    const host = new Y.Doc();
    const section = addIdeaSection(host, { x: 100, y: 120 })!;
    updateIdeaSection(host, section, { title: 'Approaches' });
    const first = addIdeaNote(host, { x: 140, y: 200 }, 'Ahmed', section)!;
    const second = addIdeaNote(host, { x: 470, y: 200 }, 'Teammate', section)!;
    updateIdeaNote(host, first, { title: 'Two pointers', body: 'Sort, then scan.', color: 'mint' });
    updateIdeaNote(host, second, { title: 'Hash map', body: 'Trade space for time.' });
    const link = addIdeaLink(host, first, second)!;
    updateIdeaLink(host, link, 'compare tradeoffs');

    const guest = new Y.Doc();
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));
    const joined = readIdeaBoard(guest);
    expect(joined.sections).toMatchObject([{ title: 'Approaches' }]);
    expect(joined.notes.find((note) => note.id === first)).toMatchObject({
      title: 'Two pointers',
      body: 'Sort, then scan.',
      color: 'mint',
      sectionId: section,
    });
    expect(joined.notes.find((note) => note.id === second)).toMatchObject({
      title: 'Hash map',
      body: 'Trade space for time.',
      sectionId: section,
    });
    expect(joined.links).toMatchObject([
      { source: first, target: second, label: 'compare tradeoffs' },
    ]);

    updateIdeaNote(guest, first, { body: 'Sort once, then scan.' });
    Y.applyUpdate(host, Y.encodeStateAsUpdate(guest, Y.encodeStateVector(host)));
    expect(readIdeaBoard(host).notes.find((note) => note.id === first)?.body).toBe(
      'Sort once, then scan.',
    );
  });

  it('merges simultaneous text edits and moves grouped notes with a section', () => {
    const host = new Y.Doc();
    const section = addIdeaSection(host, { x: 100, y: 100 })!;
    const note = addIdeaNote(host, { x: 130, y: 180 }, 'Host', section)!;
    const guest = new Y.Doc();
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));

    updateIdeaNote(host, note, { body: 'Alpha' });
    updateIdeaNote(guest, note, { body: 'Beta' });
    Y.applyUpdate(host, Y.encodeStateAsUpdate(guest));
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));
    const body = readIdeaBoard(host).notes[0]!.body;
    expect(body).toContain('Alpha');
    expect(body).toContain('Beta');
    expect(readIdeaBoard(guest).notes[0]!.body).toBe(body);

    updateIdeaSection(host, section, { x: 220, y: 260 });
    expect(readIdeaBoard(host).notes[0]).toMatchObject({ x: 250, y: 340 });
  });

  it('organizes notes, removes connected links with a deleted note, and preserves notes when a section is deleted', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 100, y: 100 })!;
    const a = addIdeaNote(doc, { x: 130, y: 160 }, 'A', section)!;
    const b = addIdeaNote(doc, { x: 300, y: 160 }, 'B', section)!;
    const c = addIdeaNote(doc, { x: 900, y: 900 }, 'C')!;
    expect(addIdeaLink(doc, a, a)).toBeUndefined();
    expect(addIdeaLink(doc, a, b)).toBeTruthy();
    expect(addIdeaLink(doc, a, b)).toBeUndefined();
    expect(addIdeaLink(doc, b, c)).toBeTruthy();
    arrangeIdeaBoard(doc);
    expect(readIdeaBoard(doc).notes.find((note) => note.id === c)?.x).toBe(80);
    removeIdeaNote(doc, b);
    expect(readIdeaBoard(doc).links).toHaveLength(0);
    removeIdeaSection(doc, section);
    expect(readIdeaBoard(doc).notes.find((note) => note.id === a)?.sectionId).toBeNull();
  });

  it('organizes around a section that holds a locked card, leaving the frame with its card', () => {
    const doc = new Y.Doc();
    const pinned = addIdeaSection(doc, { x: 900, y: 600 })!;
    const locked = addIdeaNote(doc, { x: 930, y: 680 }, 'A', pinned)!;
    const free = addIdeaNote(doc, { x: 1240, y: 680 }, 'A', pinned)!;
    setIdeaNoteMeta(doc, locked, { lock: true });
    const other = addIdeaSection(doc, { x: 2000, y: 2000 })!;
    arrangeIdeaBoard(doc);
    const board = readIdeaBoard(doc);
    expect(board.sections.find((section) => section.id === pinned)).toMatchObject({
      x: 900,
      y: 600,
    });
    expect(board.notes.find((note) => note.id === free)).toMatchObject({ x: 1240, y: 680 });
    expect(board.sections.find((section) => section.id === other)).toMatchObject({ x: 80, y: 80 });
  });

  it('shares problem and memory-room review metadata, votes, and a timer across clients', () => {
    const host = new Y.Doc();
    const problemSection = addIdeaTemplate(host, 'problem', { x: 80, y: 100 }, 'Host')!;
    const roomSection = addIdeaTemplate(host, 'room', { x: 80, y: 700 }, 'Host')!;
    expect(
      readIdeaBoard(host).sections.find((section) => section.id === problemSection)?.title,
    ).toBe('Solve a problem');
    expect(readIdeaBoard(host).sections.find((section) => section.id === roomSection)?.title).toBe(
      'Review a memory room',
    );
    expect(readIdeaBoard(host).notes).toHaveLength(8);
    const problem = addIdeaNote(host, { x: 800, y: 100 }, 'Host', null, {
      kind: 'problem',
      title: 'Two Sum',
      referenceId: 'two-sum',
      color: 'sky',
    })!;
    updateIdeaNote(host, problem, {
      status: 'working',
      assignee: 'Jordan Rivera',
      tags: ['Array', 'array', 'Hash map'],
      priority: true,
    });
    toggleIdeaVote(host, problem, 'host-1');
    setIdeaTimer(host, 5);
    const guest = new Y.Doc();
    Y.applyUpdate(guest, Y.encodeStateAsUpdate(host));
    expect(readIdeaBoard(guest).notes.find((note) => note.id === problem)).toMatchObject({
      kind: 'problem',
      title: 'Two Sum',
      referenceId: 'two-sum',
      status: 'working',
      assignee: 'Jordan Rivera',
      tags: ['Array', 'Hash map'],
      priority: true,
      votes: ['host-1'],
    });
    expect(readIdeaBoard(guest).timerEndsAt).toBeGreaterThan(Date.now());
    toggleIdeaVote(guest, problem, 'guest-1');
    Y.applyUpdate(host, Y.encodeStateAsUpdate(guest));
    expect(readIdeaBoard(host).notes.find((note) => note.id === problem)?.votes).toEqual([
      'guest-1',
      'host-1',
    ]);
    const copy = duplicateIdeaNote(host, problem, 'Host')!;
    expect(readIdeaBoard(host).notes.find((note) => note.id === copy)).toMatchObject({
      kind: 'problem',
      referenceId: 'two-sum',
      status: 'working',
      votes: [],
    });
    updateIdeaNote(host, copy, { kind: 'question' });
    expect(readIdeaBoard(host).notes.find((note) => note.id === copy)?.referenceId).toBe('');
    setIdeaTimer(host, null);
    expect(readIdeaBoard(host).timerEndsAt).toBeNull();
  });

  it('keeps a duplicated template card clear of its filled section and opens room references', () => {
    const doc = new Y.Doc();
    const sectionId = addIdeaTemplate(doc, 'room', { x: 80, y: 100 }, 'Host')!;
    const original = readIdeaBoard(doc).notes.find((note) => note.sectionId === sectionId)!;
    const copyId = duplicateIdeaNote(doc, original.id, 'Guest')!;
    const snapshot = readIdeaBoard(doc);
    const copy = snapshot.notes.find((note) => note.id === copyId)!;
    expect(copy.sectionId).toBeNull();
    expect(
      snapshot.notes
        .filter((note) => note.id !== copyId)
        .every(
          (note) =>
            copy.x >= note.x + 280 ||
            copy.x + 280 <= note.x ||
            copy.y >= note.y + 184 ||
            copy.y + 184 <= note.y,
        ),
    ).toBe(true);
    updateIdeaNote(doc, copyId, {
      kind: 'room',
      referenceId: 'two-pointers',
      palaceId: 'algorithms-quest',
    });
    expect(ideaNoteUrl(readIdeaBoard(doc).notes.find((note) => note.id === copyId)!)).toBe(
      '/learn/rooms-studio?palace=algorithms-quest&chamber=two-pointers',
    );
  });

  it('keeps a code card language in its own field, reading older cards from referenceId', () => {
    const doc = new Y.Doc();
    const legacy = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'code',
      referenceId: 'python',
    })!;
    const problem = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, {
      kind: 'problem',
      referenceId: 'two-sum',
    })!;
    const byId = () => new Map(readIdeaBoard(doc).notes.map((note) => [note.id, note]));
    expect(byId().get(legacy)?.language).toBe('python');
    expect(byId().get(problem)?.language).toBe('');

    updateIdeaNote(doc, legacy, { language: 'rust' });
    expect(byId().get(legacy)).toMatchObject({ language: 'rust', referenceId: 'python' });

    const fresh = addIdeaNote(doc, { x: 800, y: 0 }, 'Host', null, {
      kind: 'code',
      language: 'go',
    })!;
    const copy = duplicateIdeaNote(doc, fresh, 'Host')!;
    expect(byId().get(copy)).toMatchObject({ kind: 'code', language: 'go' });
  });
});

describe('board size', () => {
  it('refuses a page edit that would grow the board past what the room keeps, never a shrink', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'doc', title: 'Notes' })!;
    const page = (size: number) =>
      JSON.stringify([{ id: 'b1', type: 'paragraph', content: 'y'.repeat(size), props: {} }]);
    expect(ideaPageFits(doc, id, page(1_000_000))).toBe(true);
    // Four big pictures already take most of what the room keeps.
    const picture = `data:image/png;base64,${'A'.repeat(1_500_000)}`;
    for (let i = 0; i < 4; i++) {
      const image = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'image' })!;
      setIdeaNoteMedia(doc, image, picture);
    }
    const full = Y.encodeStateAsUpdate(doc).byteLength;
    expect(full).toBeGreaterThan(5_900_000);
    // A 1.7 MB page is well under its own cap, but not under the board's.
    expect(1_700_000).toBeLessThan(IDEA_PAGE_LIMIT);
    expect(ideaPageFits(doc, id, page(1_700_000))).toBe(false);
    expect(ideaPageFits(doc, id, page(10))).toBe(true);
    expect(IDEA_BOARD_BYTES_LIMIT).toBeLessThan(8 * 1024 * 1024);
  });

  it('refuses a picture that would grow the board past what the room keeps', () => {
    const doc = new Y.Doc();
    const picture = (fill: string) => `data:image/png;base64,${fill.repeat(1_500_000)}`;
    for (let i = 0; i < 4; i++) {
      const image = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'image' })!;
      expect(setIdeaNoteMedia(doc, image, picture('A'))).toBe(true);
    }
    const fifth = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'image' })!;
    expect(setIdeaNoteMedia(doc, fifth, picture('B'))).toBe(false);
    expect(readIdeaBoard(doc).notes.find((note) => note.id === fifth)!.media).toBe('');
    // A pasted picture arrives with its card: refused with it.
    expect(
      addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'image', media: picture('C') }),
    ).toBeUndefined();
    expect(Y.encodeStateAsUpdate(doc).byteLength).toBeLessThan(IDEA_BOARD_BYTES_LIMIT);
    // Swapping a picture for a smaller one always saves.
    expect(setIdeaNoteMedia(doc, fifth, 'data:image/png;base64,AAAA')).toBe(true);
  });

  it('reports a page edit refused for size so the card can say so', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'doc', title: 'Notes' })!;
    const page = (size: number) =>
      JSON.stringify([{ id: 'b1', type: 'paragraph', content: 'y'.repeat(size), props: {} }]);
    expect(updateIdeaNoteBlocks(doc, id, page(10))).toBe(true);
    expect(updateIdeaNoteBlocks(doc, id, page(IDEA_PAGE_LIMIT + 1))).toBe(false);
  });
});

describe('sketch stroke replace', () => {
  it('keeps two peers’ moves of different strokes without doubling the sketch', () => {
    const a = new Y.Doc();
    const id = addIdeaNote(a, { x: 0, y: 0 }, 'Host', null, {
      kind: 'whiteboard',
      strokes: ['#111|2|0,0 1,1', '#222|2|5,5 6,6', '#333|2|9,9 8,8'],
    })!;
    const b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    // Both move a stroke (and b erases one) within one round trip.
    replaceIdeaStrokes(a, id, ['#111|2|10,10 11,11', '#222|2|5,5 6,6', '#333|2|9,9 8,8']);
    replaceIdeaStrokes(b, id, ['#111|2|0,0 1,1', '#222|2|50,50 60,60']);
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    const strokes = (doc: Y.Doc) => readIdeaBoard(doc).notes[0]!.strokes;
    expect(strokes(a)).toEqual(['#111|2|10,10 11,11', '#222|2|50,50 60,60']);
    expect(strokes(b)).toEqual(strokes(a));
  });
});

describe('per-row flags', () => {
  it('keeps two peers’ ticks on different rows, where one JSON list would keep only one', () => {
    const a = new Y.Doc();
    const id = addIdeaNote(a, { x: 0, y: 0 }, 'Host', null, {
      kind: 'test-matrix',
      meta: { testCases: JSON.stringify([{ id: 'r1' }, { id: 'r2' }]) },
    })!;
    const b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    // Both tick at once, before either hears from the other.
    setIdeaNoteMeta(a, id, { [ideaRowFlagKey('r1')!]: true });
    setIdeaNoteMeta(b, id, { [ideaRowFlagKey('r2')!]: true });
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    for (const doc of [a, b]) {
      const meta = readIdeaBoard(doc).notes[0]!.meta;
      expect([meta['row-r1'], meta['row-r2']]).toEqual([true, true]);
    }
  });

  it('keeps two peers’ edits to different trace steps', () => {
    const a = new Y.Doc();
    const id = addIdeaNote(a, { x: 0, y: 0 }, 'Host', null, { kind: 'trace-table' })!;
    const b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    setIdeaNoteMeta(a, id, { 'row-s1': JSON.stringify({ vars: 'i=0' }) });
    setIdeaNoteMeta(b, id, { 'row-s2': JSON.stringify({ vars: 'j=4' }) });
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    const meta = readIdeaBoard(a).notes[0]!.meta;
    expect([meta['row-s1'], meta['row-s2']]).toEqual(['{"vars":"i=0"}', '{"vars":"j=4"}']);
  });

  it('takes booleans and short text only, under their own cap, beside the card’s other keys', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'test-matrix' })!;
    const others = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, i]));
    const flags = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [`row-r${i}`, true]));
    setIdeaNoteMeta(doc, id, { 'row-text': 'yes', 'row-num': 3, 'row-long': 'x'.repeat(2001) });
    let meta = readIdeaBoard(doc).notes[0]!.meta;
    expect([meta['row-text'], meta['row-num'], meta['row-long']]).toEqual([
      'yes',
      undefined,
      undefined,
    ]);
    setIdeaNoteMeta(doc, id, { ...others, ...flags });
    meta = readIdeaBoard(doc).notes[0]!.meta;
    const keys = Object.keys(meta);
    expect(keys.filter((key) => key.startsWith('row-'))).toHaveLength(64);
    expect(keys.filter((key) => !key.startsWith('row-'))).toHaveLength(24);
    expect(ideaRowFlagKey('a b')).toBeNull();
    expect(ideaRowFlagKey('x'.repeat(40))).toBeNull();
  });
});

describe('rich text cards', () => {
  it('stores Draft.js content, mirrors its plain text, and clears it on a blocks write', async () => {
    const { draftRawFromPlainText } = await import('@linearbits/draft-editor/raw');
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'me', null, { kind: 'idea', title: 'Note' })!;
    updateIdeaNoteRich(doc, id, draftRawFromPlainText('first line\nsecond'));
    let note = readIdeaBoard(doc).notes.find((item) => item.id === id)!;
    expect(note.body).toBe('first line\nsecond');
    expect(JSON.parse(note.rich).blocks).toHaveLength(2);

    // Garbage never lands; the previous body survives.
    updateIdeaNoteRich(doc, id, '{"blocks":"x"}');
    note = readIdeaBoard(doc).notes.find((item) => item.id === id)!;
    expect(note.rich).toBe('');
    expect(note.body).toBe('first line\nsecond');

    // A duplicate carries the rich text with it.
    updateIdeaNoteRich(doc, id, draftRawFromPlainText('again'));
    const copy = duplicateIdeaNote(doc, id, 'me')!;
    expect(readIdeaBoard(doc).notes.find((item) => item.id === copy)?.rich).toContain('again');

    // Turning the note into block content makes the blocks the source of truth.
    updateIdeaNoteBlocks(
      doc,
      id,
      JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'blocks' }]),
    );
    note = readIdeaBoard(doc).notes.find((item) => item.id === id)!;
    expect(note.rich).toBe('');
    expect(note.body).toBe('blocks');

    // And back: a rich write retires the blocks so the mirror cannot go stale.
    updateIdeaNoteRich(doc, id, draftRawFromPlainText('draft wins'));
    note = readIdeaBoard(doc).notes.find((item) => item.id === id)!;
    expect(note.body).toBe('draft wins');
    expect(JSON.parse(note.blocksJson)[0].id).toMatch(/-legacy-/);
  });

  it('accepts the doc kind and seeds a note from a rich preset', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'me', null, {
      kind: 'doc',
      title: 'Spec',
      rich: JSON.stringify({
        blocks: [{ key: 'a', type: 'unstyled', text: 'seeded' }],
        entityMap: {},
      }),
    })!;
    const note = readIdeaBoard(doc).notes.find((item) => item.id === id)!;
    expect(note.kind).toBe('doc');
    expect(note.body).toBe('seeded');
    expect(note.rich).toContain('seeded');
  });

  it('keeps a locked card in its section when a move to elsewhere is refused', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const id = addIdeaNote(doc, { x: 40, y: 90 }, 'Host', section)!;
    setIdeaNoteMeta(doc, id, { lock: true });
    updateIdeaNote(doc, id, { x: 2000, y: 2000, sectionId: null });
    expect(readIdeaBoard(doc).notes[0]).toMatchObject({ x: 40, y: 90, sectionId: section });
    // Membership alone (no move) still changes: the card stays where it is.
    updateIdeaNote(doc, id, { sectionId: null });
    expect(readIdeaBoard(doc).notes[0]).toMatchObject({ x: 40, y: 90, sectionId: null });
  });

  it('leaves an oversized rich document out of a new card instead of cutting it short', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      title: 'Pasted',
      body: 'plain copy',
      rich: `{"blocks":[{"text":"${'x'.repeat(IDEA_RICH_LIMIT)}"}]}`,
    });
    expect(readIdeaBoard(doc).notes[0]).toMatchObject({ rich: '', body: 'plain copy' });
  });

  it('keeps push order when several cards are stamped in the same millisecond', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { body: 'Keep' });
    addIdeaNote(doc, { x: 40, y: 0 }, 'Host', null, { body: 'Drop' });
    addIdeaNote(doc, { x: 80, y: 0 }, 'Host', null, { body: 'Try' });
    expect(readIdeaBoard(doc).notes.map((note) => note.body)).toEqual(['Keep', 'Drop', 'Try']);
  });
});

describe('peer-written values', () => {
  const block = (id: string, content: string, props: Record<string, unknown> = {}) => ({
    id,
    type: 'paragraph',
    content,
    props,
  });

  it('refuses a doc page past the cap whole and reads past an oversized peer block', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, { kind: 'doc', title: 'Page' })!;
    updateIdeaNoteBlocks(doc, id, JSON.stringify([block('a', 'kept')]));
    const huge = `data:image/png;base64,${'A'.repeat(IDEA_PAGE_LIMIT)}`;
    updateIdeaNoteBlocks(
      doc,
      id,
      JSON.stringify([block('a', 'kept'), block('b', '', { url: huge })]),
    );
    expect(JSON.parse(readIdeaBoard(doc).notes[0]!.blocksJson)).toEqual([block('a', 'kept')]);

    // A peer writing straight into the shared map: a block past the cap still
    // reads (a writer may keep such a page); only one past the abuse bound is left out.
    const note = ideaBoardMaps(doc).notes.get(id)!;
    const plant = (blockId: string, length: number) =>
      doc.transact(() => {
        const planted = new Y.Map<unknown>();
        planted.set('type', 'paragraph');
        planted.set('content', new Y.Text('x'.repeat(length)));
        planted.set('props', {});
        (note.get('blocks') as Y.Map<unknown>).set(blockId, planted);
        (note.get('blockOrder') as Y.Array<string>).push([blockId]);
      });
    const ids = () =>
      (JSON.parse(readIdeaBoard(doc).notes[0]!.blocksJson) as { id: string }[]).map((b) => b.id);
    plant('big', IDEA_PAGE_LIMIT + 1);
    expect(ids()).toEqual(['a', 'big']);
    plant('abuse', 4 * IDEA_PAGE_LIMIT);
    expect(ids()).toEqual(['a', 'big']);
  });

  it('keeps a page with several uploaded images and saves edits that do not grow one past the cap', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, { kind: 'doc', title: 'Page' })!;
    const image = (blockId: string) =>
      block(blockId, '', { url: `data:image/png;base64,${'A'.repeat(1_200_000)}` });
    const three = [image('i1'), image('i2'), image('i3'), block('t', 'caption')];
    updateIdeaNoteBlocks(doc, id, JSON.stringify(three));
    const read = () => JSON.parse(readIdeaBoard(doc).notes[0]!.blocksJson) as { id: string }[];
    expect(read().map((b) => b.id)).toEqual(['i1', 'i2', 'i3', 't']);

    // A peer pushed the page past the cap: a deletion still saves, growth does not.
    const note = ideaBoardMaps(doc).notes.get(id)!;
    doc.transact(() => {
      const planted = new Y.Map<unknown>();
      planted.set('type', 'paragraph');
      planted.set('content', new Y.Text('x'.repeat(IDEA_PAGE_LIMIT)));
      planted.set('props', {});
      (note.get('blocks') as Y.Map<unknown>).set('peer', planted);
      (note.get('blockOrder') as Y.Array<string>).push(['peer']);
    });
    const full = readIdeaBoard(doc).notes[0]!.blocksJson;
    const pageNow = JSON.parse(full) as ReturnType<typeof block>[];
    updateIdeaNoteBlocks(doc, id, JSON.stringify([...pageNow, image('i4')]), full);
    expect(read().map((b) => b.id)).toEqual(['i1', 'i2', 'i3', 't', 'peer']);
    const shrunk = JSON.stringify(pageNow.filter((b) => b.id !== 't'));
    updateIdeaNoteBlocks(doc, id, shrunk, full);
    expect(read().map((b) => b.id)).toEqual(['i1', 'i2', 'i3', 'peer']);
  });

  it('reads past a bigint a peer put in block props instead of throwing', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, { kind: 'doc', title: 'Page' })!;
    updateIdeaNoteBlocks(doc, id, JSON.stringify([block('a', 'kept', { level: 1 })]));
    const entry = (ideaBoardMaps(doc).notes.get(id)!.get('blocks') as Y.Map<unknown>).get(
      'a',
    ) as Y.Map<unknown>;
    entry.set('props', { level: BigInt(2) });
    expect(JSON.parse(readIdeaBoard(doc).notes[0]!.blocksJson)).toEqual([block('a', 'kept')]);
    // Writing over it works too.
    updateIdeaNoteBlocks(doc, id, JSON.stringify([block('a', 'kept', { level: 3 })]));
    expect(JSON.parse(readIdeaBoard(doc).notes[0]!.blocksJson)).toEqual([
      block('a', 'kept', { level: 3 }),
    ]);
  });

  it('keeps https and data image media but not plain http', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, { kind: 'image' })!;
    expect(setIdeaNoteMedia(doc, id, 'http://img.example/a.png')).toBe(false);
    expect(readIdeaBoard(doc).notes[0]!.media).toBe('');
    expect(setIdeaNoteMedia(doc, id, 'https://img.example/a.png')).toBe(true);
    expect(readIdeaBoard(doc).notes[0]!.media).toBe('https://img.example/a.png');
    ideaBoardMaps(doc).notes.get(id)!.set('media', 'http://img.example/b.png');
    expect(readIdeaBoard(doc).notes[0]!.media).toBe('');
  });

  it('reads an oversized or non-string reference id as empty', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, {
      kind: 'room',
      referenceId: 'two-pointers',
      palaceId: 'algorithms-house',
    })!;
    expect(readIdeaBoard(doc).notes[0]).toMatchObject({
      referenceId: 'two-pointers',
      palaceId: 'algorithms-house',
    });
    const note = ideaBoardMaps(doc).notes.get(id)!;
    note.set('referenceId', 'x'.repeat(161));
    note.set('palaceId', 42);
    expect(readIdeaBoard(doc).notes[0]).toMatchObject({ referenceId: '', palaceId: '' });
  });
});

describe('text edits and surrogate pairs', () => {
  it('replaces a whole emoji, never half of its surrogate pair', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada')!;
    updateIdeaNote(doc, id, { title: 'go 😀 now' });
    const title = ideaBoardMaps(doc).notes.get(id)!.get('title') as Y.Text;
    const deltas: unknown[] = [];
    title.observe((event) => deltas.push(event.delta));
    updateIdeaNote(doc, id, { title: 'go 😃 now' });
    expect(deltas).toEqual([[{ retain: 3 }, { delete: 2 }, { insert: '😃' }]]);
    expect(title.toString()).toBe('go 😃 now');
  });
});
