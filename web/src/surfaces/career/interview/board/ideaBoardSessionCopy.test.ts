import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  ideaBoardMaps,
  readIdeaBoard,
  updateIdeaNoteBlocks,
} from './ideaBoardDocument';
import { addThread, readComments, replyThread, setThreadResolved } from './ideaBoardComments';
import { patchDeck, readDeck } from './ideaBoardDeck';
import { addIdeaPage, moveToIdeaPage } from './ideaBoardPages';
import {
  SESSION_BOARD_KEY,
  docFromSessionBoard,
  sessionBoardOf,
  utf8Length,
  withSessionBoard,
} from './ideaBoardSessionCopy';

describe('board copy in the interview session', () => {
  it('saves next to what the session canvas already holds and rebuilds at the same spots', () => {
    const room = new Y.Doc();
    const section = addIdeaSection(room, { x: 100, y: 80 })!;
    const code = addIdeaNote(room, { x: 140, y: 160 }, 'guest', section, {
      kind: 'code',
      title: 'Candidate code',
      body: 'return sorted(nums)',
    })!;
    const question = addIdeaNote(room, { x: 600, y: 160 }, 'host', null, { kind: 'question' })!;
    addIdeaLink(room, code, question);

    const canvas = withSessionBoard({ code: { text: 'final' } }, room);
    expect(canvas.code).toEqual({ text: 'final' });
    expect(canvas[SESSION_BOARD_KEY]).toBeTruthy();

    const saved = sessionBoardOf(JSON.parse(JSON.stringify(canvas)));
    expect(saved).not.toBeNull();
    const rebuilt = readIdeaBoard(docFromSessionBoard(saved!));
    expect(rebuilt.notes).toHaveLength(2);
    expect(rebuilt.sections).toHaveLength(1);
    expect(rebuilt.links).toHaveLength(1);
    const rebuiltCode = rebuilt.notes.find((note) => note.kind === 'code')!;
    expect(rebuiltCode.body).toBe('return sorted(nums)');
    expect({ x: rebuiltCode.x, y: rebuiltCode.y }).toEqual({ x: 140, y: 160 });
    expect(rebuiltCode.sectionId).toBe(rebuilt.sections[0]!.id);
  });

  it('keeps every card and section a full board can hold', () => {
    const room = new Y.Doc();
    for (let i = 0; i < 60; i += 1) addIdeaSection(room, { x: i * 1000, y: 0 });
    for (let i = 0; i < 400; i += 1)
      addIdeaNote(room, { x: (i % 20) * 320, y: 2000 + Math.floor(i / 20) * 220 }, 'host', null, {
        title: `Card ${i}`,
      });
    const board = readIdeaBoard(room);
    expect([board.notes.length, board.sections.length]).toEqual([400, 60]);

    const saved = sessionBoardOf(JSON.parse(JSON.stringify(withSessionBoard({}, room))));
    expect([saved!.notes.length, saved!.sections.length]).toEqual([400, 60]);
    const rebuilt = readIdeaBoard(docFromSessionBoard(saved!));
    expect([rebuilt.notes.length, rebuilt.sections.length]).toEqual([400, 60]);
  });

  it('reads nothing from a canvas without a board copy', () => {
    expect(sessionBoardOf(null)).toBeNull();
    expect(sessionBoardOf({ elements: [] })).toBeNull();
    expect(sessionBoardOf([])).toBeNull();
  });

  it('keeps comment threads and the slide deck with the cards they name', () => {
    const room = new Y.Doc();
    const section = addIdeaSection(room, { x: 0, y: 0 })!;
    const card = addIdeaNote(room, { x: 40, y: 80 }, 'guest', section, { kind: 'idea' })!;
    const ada = { id: 'g1', name: 'Ada' };
    const thread = addThread(room, card, 'Why a heap here?', ada)!;
    replyThread(room, thread, 'Top-k stays small', { id: 'h1', name: 'Host' });
    setThreadResolved(room, thread, true, { id: 'h1', name: 'Host' });
    patchDeck(room, `section:${section}`, { title: 'Warm-up', pos: 1, focus: card });
    patchDeck(room, `card:${card}`, { skip: true });
    patchDeck(room, 'overview', { pos: 0 });

    const saved = sessionBoardOf(JSON.parse(JSON.stringify(withSessionBoard({}, room))))!;
    const rebuilt = docFromSessionBoard(saved);
    const board = readIdeaBoard(rebuilt);
    const newCard = board.notes[0]!.id;
    const newSection = board.sections[0]!.id;

    const [copy] = readComments(rebuilt);
    expect(copy).toMatchObject({
      noteId: newCard,
      authorName: 'Ada',
      text: 'Why a heap here?',
      resolved: true,
      resolvedBy: 'Host',
    });
    expect(copy!.replies.map((reply) => reply.text)).toEqual(['Top-k stays small']);

    const deck = readDeck(rebuilt);
    expect(deck[`section:${newSection}`]).toMatchObject({
      title: 'Warm-up',
      pos: 1,
      focus: newCard,
    });
    expect(deck[`card:${newCard}`]).toMatchObject({ skip: true });
    expect(deck.overview).toMatchObject({ pos: 0 });
  });

  it('runs a show spread over pages page by page, and drops other pages’ overviews', () => {
    const room = new Y.Doc();
    const first = addIdeaNote(room, { x: 0, y: 0 }, 'host', null, { kind: 'idea' })!;
    const second = addIdeaNote(room, { x: 0, y: 0 }, 'host', null, { kind: 'idea' })!;
    const page = addIdeaPage(room, 'Deep dive')!;
    moveToIdeaPage(room, { notes: [second] }, page);
    patchDeck(room, `card:${second}`, { pos: 0 });
    patchDeck(room, `card:${first}`, { pos: 0 });
    patchDeck(room, `overview@${page}`, { title: 'Second page' });

    const saved = sessionBoardOf(JSON.parse(JSON.stringify(withSessionBoard({}, room))))!;
    expect(Object.keys(saved.deck ?? {}).some((ref) => ref.startsWith('overview'))).toBe(false);
    const rebuilt = docFromSessionBoard(saved);
    const deck = readDeck(rebuilt);
    const positions = Object.values(deck).map((entry) => entry.pos);
    expect(positions.sort()).toEqual([0, 1]);
  });

  it('keeps a doc card’s page, without its inlined uploads', () => {
    const room = new Y.Doc();
    const id = addIdeaNote(room, { x: 0, y: 0 }, 'host', null, { kind: 'doc', title: 'Notes' })!;
    updateIdeaNoteBlocks(
      room,
      id,
      JSON.stringify([
        { id: 'h', type: 'heading-1', content: 'Signals' },
        { id: 'c', type: 'check-list', content: 'Asked about scale', checked: true },
        {
          id: 'i',
          type: 'image',
          content: '',
          props: { url: `data:image/png;base64,${'A'.repeat(50_000)}` },
        },
      ]),
    );
    const canvas = JSON.parse(JSON.stringify(withSessionBoard({}, room)));
    expect(JSON.stringify(canvas)).not.toContain('data:image');
    const rebuilt = readIdeaBoard(docFromSessionBoard(sessionBoardOf(canvas)!));
    const blocks = JSON.parse(rebuilt.notes[0]!.blocksJson) as { id: string; type: string }[];
    expect(blocks.map((block) => [block.id, block.type])).toEqual([
      ['h', 'heading-1'],
      ['c', 'check-list'],
      ['i', 'image'],
    ]);
  });

  it('over its cap keeps the interview’s newest cards, not the oldest prep cards', () => {
    const room = new Y.Doc();
    const made = (id: string, at: number) =>
      ideaBoardMaps(room).notes.get(id)!.set('createdAt', at);
    for (let i = 0; i < 200; i += 1)
      made(
        addIdeaNote(room, { x: i * 10, y: 0 }, 'host', null, {
          title: `Prep ${i}`,
          body: 'p'.repeat(200),
        })!,
        i,
      );
    for (let i = 0; i < 3; i += 1)
      made(
        addIdeaNote(room, { x: i * 10, y: 500 }, 'guest', null, {
          kind: 'code',
          title: `Live ${i}`,
        })!,
        10_000 + i,
      );
    const maxBytes = 20_000;
    const saved = withSessionBoard({}, room, null, maxBytes)[SESSION_BOARD_KEY] as {
      notes: { title: string }[];
    };
    expect(utf8Length(JSON.stringify(saved))).toBeLessThanOrEqual(maxBytes);
    const titles = saved.notes.map((note) => note.title);
    expect(titles).toEqual(expect.arrayContaining(['Live 0', 'Live 1', 'Live 2']));
    expect(titles).not.toContain('Prep 0');
  });

  it('never saves a copy over its cap, even when the deck alone is too big', () => {
    const room = new Y.Doc();
    addIdeaNote(room, { x: 0, y: 0 }, 'host', null, { title: 'One' });
    for (let i = 0; i < 40; i += 1)
      patchDeck(room, `view:v${i}`, {
        notes: 'n'.repeat(3000),
        rect: { x: 0, y: 0, width: 100, height: 100 },
      });
    const maxBytes = 5_000;
    const saved = withSessionBoard({}, room, null, maxBytes)[SESSION_BOARD_KEY];
    expect(utf8Length(JSON.stringify(saved))).toBeLessThanOrEqual(maxBytes);
  });

  it('leaves out threads saved on cards the copy does not have', () => {
    const saved = sessionBoardOf({
      [SESSION_BOARD_KEY]: {
        title: '',
        sections: [],
        notes: [{ key: 'n1', kind: 'idea', title: 'One', x: 0, y: 0 }],
        links: [],
        comments: [
          { id: 'c1', noteId: 'n1', text: 'Kept', authorId: 'a', authorName: 'A', at: 1 },
          { id: 'c2', noteId: 'n9', text: 'Orphan', authorId: 'a', authorName: 'A', at: 2 },
          { id: 'c3', noteId: 'n1', text: '' },
          'junk',
        ],
        deck: { 'card:n1': { title: 7, skip: true }, 'card:n9': { pos: 'x' } },
      },
    })!;
    const rebuilt = docFromSessionBoard(saved);
    expect(readComments(rebuilt).map((thread) => thread.text)).toEqual(['Kept']);
    expect(Object.values(readDeck(rebuilt))).toEqual([{ skip: true }]);
  });

  it('never leaks private-layer threads from hostLayer into the saved session board', () => {
    const room = new Y.Doc();
    const hostLayer = new Y.Doc();
    const sharedCard = addIdeaNote(room, { x: 0, y: 0 }, 'host', null, { title: 'Shared' })!;
    const hostCard = addIdeaNote(hostLayer, { x: 200, y: 0 }, 'host', null, {
      kind: 'interview',
      title: 'Scorecard',
    })!;
    ideaBoardMaps(hostLayer).notes.get(hostCard)!.set('layer', 'host');
    const privateCard = addIdeaNote(hostLayer, { x: 400, y: 0 }, 'host', null, {
      title: 'Private scratch',
    })!;
    ideaBoardMaps(hostLayer).notes.get(privateCard)!.set('layer', 'private');

    const author = { id: 'h1', name: 'Host' };
    addThread(room, sharedCard, 'Shared thread', author, [], 10);
    addThread(hostLayer, hostCard, 'Host scorecard thread', author, [], 20);
    addThread(hostLayer, privateCard, 'Private card thread', author, [], 30);
    addThread(hostLayer, sharedCard, 'Stray private thread on shared card', author, [], 40);

    const saved = sessionBoardOf(
      JSON.parse(JSON.stringify(withSessionBoard({}, room, hostLayer))),
    )!;
    expect(saved.comments?.map((t) => t.text)).toEqual(['Shared thread', 'Host scorecard thread']);
  });
});
