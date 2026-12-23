/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import * as Y from 'yjs';
import {
  IDEA_NOTE_LIMIT,
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  readIdeaBoard,
  setIdeaNoteMedia,
  toggleIdeaVote,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  updateIdeaSection,
  type IdeaBoardSnapshot,
} from './ideaBoardDocument';
import type { BlueprintBoard } from './ideaBoardPresets';
import { resetReferenceAccessForTests, setReferenceAccess } from './ideaReferenceAccess';
import {
  BOARD_SHARE_TYPE,
  applySharedBoard,
  boardMarkdown,
  clearShareFromLocation,
  decodeBoardShare,
  encodeBoardShare,
  exportBoardJson,
  parseBoardJson,
  readShareFromLocation,
  sanitizeSharedBoard,
  shareUrlFor,
  toSharedBoard,
} from './ideaBoardShare';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

/** A board with a section, three cards (one sketch, one image), links, votes and rich text. */
function sampleBoard(): { doc: Y.Doc; snapshot: IdeaBoardSnapshot } {
  const doc = new Y.Doc();
  const section = addIdeaSection(doc, { x: 0, y: 0 })!;
  updateIdeaSection(doc, section, {
    title: 'Plan',
    color: 'mint',
    label: 'Phase 1',
    description: 'First pass',
    width: 700,
  });
  const a = addIdeaNote(doc, { x: 40, y: 80 }, 'Ada', section, {
    kind: 'question',
    title: 'Clarify',
    body: 'Inputs?',
    color: 'sky',
    tags: ['scope'],
    meta: { minutes: 5 },
  })!;
  const b = addIdeaNote(doc, { x: 400, y: 80 }, 'Ada', section, {
    kind: 'metric',
    title: 'Hire signal',
    meta: { tier: 'north-star', value: 3.2, goal: 3 },
  })!;
  const c = addIdeaNote(doc, { x: 900, y: 300 }, 'Grace', null, {
    kind: 'image',
    title: 'Diagram',
  })!;
  setIdeaNoteMedia(doc, c, PNG);
  updateIdeaNote(doc, a, { status: 'working', assignee: 'Ada', priority: true });
  updateIdeaNoteBlocks(
    doc,
    a,
    JSON.stringify([{ id: 'b1', type: 'paragraph', content: '<b>Inputs?</b>' }]),
  );
  toggleIdeaVote(doc, a, 'voter-1');
  addIdeaLink(doc, a, b, { relation: 'supports', weight: 0.6, dash: 'dashed' }, 'evidence');
  addIdeaLink(doc, b, c);
  return { doc, snapshot: readIdeaBoard(doc) };
}

/** A real board API over a Y.Doc, so imports are checked end to end. */
function docBoard(doc: Y.Doc) {
  return {
    checkpoint: vi.fn(),
    addSection: (point: { x: number; y: number }) => addIdeaSection(doc, point),
    updateSection: (id: string, change: Parameters<typeof updateIdeaSection>[2]) =>
      updateIdeaSection(doc, id, change),
    addNote: (
      point: { x: number; y: number },
      sectionId: string | null,
      preset: Parameters<typeof addIdeaNote>[4],
    ) => addIdeaNote(doc, point, 'importer', sectionId, preset),
    updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
      updateIdeaNote(doc, id, change),
    updateNoteBlocks: (id: string, json: string) => updateIdeaNoteBlocks(doc, id, json),
    addLink: (...args: Parameters<typeof addIdeaLink> extends [unknown, ...infer R] ? R : never) =>
      addIdeaLink(doc, ...args),
  } as unknown as BlueprintBoard;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('toSharedBoard', () => {
  it('keeps content, drops votes, authors and (for links) embedded images and rich text', () => {
    const { snapshot } = sampleBoard();
    const shared = toSharedBoard(snapshot, { title: 'Loop' });
    const text = JSON.stringify(shared);
    expect(shared.title).toBe('Loop');
    expect(shared.sections).toEqual([
      {
        key: 's1',
        title: 'Plan',
        color: 'mint',
        label: 'Phase 1',
        description: 'First pass',
        x: 0,
        y: 0,
        width: 700,
        height: 460,
      },
    ]);
    const clarify = shared.notes.find((note) => note.title === 'Clarify')!;
    expect(clarify).toMatchObject({
      sectionKey: 's1',
      kind: 'question',
      status: 'working',
      assignee: 'Ada',
      priority: true,
      tags: ['scope'],
      meta: { minutes: 5 },
    });
    expect(clarify.blocksJson).toBeUndefined();
    expect(text).not.toContain('voter-1');
    expect(text).not.toContain('Grace');
    expect(text).not.toContain('createdAt');
    expect(text).not.toContain('data:image');
    // Cards made in the same millisecond order by random id, so look keys up by title.
    const key = (title: string) => shared.notes.find((note) => note.title === title)!.key;
    expect(new Set(shared.notes.map((note) => note.key))).toEqual(new Set(['n1', 'n2', 'n3']));
    expect(shared.links).toHaveLength(2);
    expect(shared.links).toEqual(
      expect.arrayContaining([
        {
          from: key('Clarify'),
          to: key('Hire signal'),
          label: 'evidence',
          relation: 'supports',
          weight: 0.6,
          dash: 'dashed',
        },
        { from: key('Hire signal'), to: key('Diagram') },
      ]),
    );
  });

  it('keeps images and formatting when embedding (JSON files)', () => {
    const { snapshot } = sampleBoard();
    const shared = toSharedBoard(snapshot, { embedImages: true });
    expect(shared.notes.find((note) => note.kind === 'image')?.media).toBe(PNG);
    expect(shared.notes.find((note) => note.title === 'Clarify')?.blocksJson).toContain('<b>');
  });

  it('shares a code card as its code, without the page it was turned from', () => {
    const { doc } = sampleBoard();
    const id = addIdeaNote(doc, { x: 0, y: 600 }, 'Ada', null, { kind: 'doc', title: 'Draft' })!;
    updateIdeaNoteBlocks(
      doc,
      id,
      JSON.stringify([{ id: 'p', type: 'paragraph', content: 'an earlier draft' }]),
    );
    updateIdeaNote(doc, id, { kind: 'code', body: 'return 1;' });
    const shared = toSharedBoard(readIdeaBoard(doc), { embedImages: true });
    const code = shared.notes.find((note) => note.title === 'Draft')!;
    expect(code.body).toBe('return 1;');
    expect(code.blocksJson).toBeUndefined();
    expect(code.rich).toBeUndefined();
  });
});

describe('share links', () => {
  it('round-trips through deflate-raw when CompressionStream exists', async () => {
    const { snapshot } = sampleBoard();
    const encoded = await encodeBoardShare(snapshot, { title: 'Loop' });
    expect(encoded.startsWith('b1z.')).toBe(true);
    expect(encoded).toMatch(/^b1z\.[A-Za-z0-9_-]+$/);
    const decoded = await decodeBoardShare(encoded);
    expect(decoded).toEqual(toSharedBoard(snapshot, { title: 'Loop' }));
  });

  it('falls back to plain base64url without CompressionStream', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const { snapshot } = sampleBoard();
    const encoded = await encodeBoardShare(snapshot);
    expect(encoded.startsWith('b1j.')).toBe(true);
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await decodeBoardShare(encoded)).toEqual(toSharedBoard(snapshot));
  });

  it('cannot read a deflated link without DecompressionStream', async () => {
    const encoded = await encodeBoardShare(sampleBoard().snapshot);
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await decodeBoardShare(encoded)).toBeNull();
  });

  it('accepts a full share URL and rejects junk', async () => {
    const { snapshot } = sampleBoard();
    const encoded = await encodeBoardShare(snapshot);
    const url = shareUrlFor(encoded, 'https://linearpad.test/interview/abc?x=1#tab=board');
    expect(url).toBe(`https://linearpad.test/interview/abc?x=1#tab=board&board=${encoded}`);
    expect((await decodeBoardShare(url))?.notes).toHaveLength(3);
    expect(await decodeBoardShare('')).toBeNull();
    expect(await decodeBoardShare('hello')).toBeNull();
    expect(await decodeBoardShare('b1z.***')).toBeNull();
    expect(await decodeBoardShare('b1z.AAAA')).toBeNull();
    expect(await decodeBoardShare(`b1j.${btoa('{not json')}`)).toBeNull();
    expect(await decodeBoardShare(`b1j.${'A'.repeat(1_600_000)}`)).toBeNull();
  });

  it('leaves the live room out of a share link: a copy, never a way into the room', () => {
    const url = new URL(
      shareUrlFor(
        'b1j.abc',
        'https://linearpad.test/interview?room=ABCD1234&sessionKind=interview&variant=interview&view=ideas#guestToken=tok&tab=board',
      ),
    );
    expect(url.searchParams.get('room')).toBeNull();
    expect(url.searchParams.get('sessionKind')).toBeNull();
    expect(url.searchParams.get('variant')).toBeNull();
    expect(url.searchParams.get('view')).toBe('ideas');
    expect(url.hash).toBe('#tab=board&board=b1j.abc');
    expect(url.toString()).not.toContain('tok');
  });

  it('leaves a planning-poker join code out of a share link, with the tool it lands on', () => {
    const poker = new URL(
      shareUrlFor('b1j.abc', 'https://linearpad.test/interview?poker=PKR23456&tool=timer&x=1'),
    );
    expect(poker.searchParams.get('poker')).toBeNull();
    expect(poker.searchParams.get('tool')).toBeNull();
    expect(poker.searchParams.get('x')).toBe('1');
    const toolRoom = new URL(
      shareUrlFor('b1j.abc', 'https://linearpad.test/interview?tool=poker&room=ABCD2345'),
    );
    expect(toolRoom.searchParams.get('room')).toBeNull();
    expect(toolRoom.searchParams.get('tool')).toBeNull();
    // Without a room, `tool` is only where the page opens.
    const solo = new URL(shareUrlFor('b1j.abc', 'https://linearpad.test/interview?tool=timer'));
    expect(solo.searchParams.get('tool')).toBe('timer');
  });

  it('reads and clears the board from the location hash', () => {
    expect(readShareFromLocation({ hash: '#tab=1&board=b1j.abc' })).toBe('b1j.abc');
    expect(readShareFromLocation({ hash: '#tab=1' })).toBeNull();
    window.history.replaceState(null, '', '/room?x=1#tab=1&board=b1j.abc');
    expect(readShareFromLocation()).toBe('b1j.abc');
    clearShareFromLocation();
    expect(window.location.hash).toBe('#tab=1');
    expect(window.location.search).toBe('?x=1');
  });
});

describe('sanitizeSharedBoard', () => {
  it('clamps, validates and drops what does not fit', () => {
    const board = sanitizeSharedBoard({
      title: 'x'.repeat(500),
      sections: [
        { key: 's', title: 'S', color: 'neon', x: 1e9, y: 0, width: 5, height: 99999 },
        { key: 's', title: 'duplicate', x: 0, y: 0 },
        { key: 'bad', x: 'left', y: 0 },
      ],
      notes: [
        {
          key: 'a',
          sectionKey: 's',
          kind: 'spaceship',
          title: 'A',
          x: 0,
          y: 0,
          media: PNG,
          status: 'nope',
          tags: ['one', 2, ''],
          meta: { ok: 1, 'bad key': 2, nested: { no: true } },
        },
        { key: 'b', sectionKey: 'missing', kind: 'metric', title: 'B', x: 10, y: 10 },
        { key: 'c', title: 'C', x: 10, y: 10, media: 'https://example.com/a.png' },
        { title: 'no key', x: 0, y: 0 },
      ],
      links: [
        { from: 'a', to: 'b', weight: 7, relation: 'blocks', path: 'zigzag' },
        { from: 'a', to: 'a' },
        { from: 'a', to: 'ghost' },
      ],
    })!;
    expect(board.title).toHaveLength(120);
    expect(board.sections).toEqual([
      { key: 's', title: 'S', color: 'sky', x: 10000, y: 0, width: 340, height: 2000 },
    ]);
    expect(board.notes.map((note) => note.key)).toEqual(['a', 'b', 'c']);
    expect(board.notes[0]).toEqual({
      key: 'a',
      sectionKey: 's',
      kind: 'idea',
      title: 'A',
      x: 0,
      y: 0,
      tags: ['one'],
      meta: { ok: 1 },
    });
    expect(board.notes[1]!.sectionKey).toBeUndefined();
    expect(board.notes[2]!.media).toBe('https://example.com/a.png');
    expect(board.links).toEqual([{ from: 'a', to: 'b', weight: 1, relation: 'blocks' }]);
  });

  it('caps cards at the board limit and rejects empty or malformed boards', () => {
    const notes = Array.from({ length: IDEA_NOTE_LIMIT + 100 }, (_, index) => ({
      key: `n${index}`,
      title: 'x',
      x: 0,
      y: 0,
    }));
    expect(sanitizeSharedBoard({ sections: [], notes, links: [] })!.notes).toHaveLength(
      IDEA_NOTE_LIMIT,
    );
    expect(sanitizeSharedBoard({ sections: [], notes: [], links: [] })).toBeNull();
    expect(sanitizeSharedBoard({ notes: 'many' })).toBeNull();
    expect(sanitizeSharedBoard(null)).toBeNull();
  });
});

describe('JSON files', () => {
  it('round-trips the whole board, images included', () => {
    const { snapshot } = sampleBoard();
    const json = exportBoardJson(snapshot, { title: 'Loop' });
    expect(JSON.parse(json)).toMatchObject({ type: BOARD_SHARE_TYPE, version: 1, title: 'Loop' });
    expect(parseBoardJson(json)).toEqual(
      toSharedBoard(snapshot, { embedImages: true, title: 'Loop' }),
    );
  });

  it('rejects other JSON and future versions', () => {
    expect(parseBoardJson('{"hello":1}')).toBeNull();
    expect(parseBoardJson('not json')).toBeNull();
    expect(
      parseBoardJson(
        JSON.stringify({ type: BOARD_SHARE_TYPE, version: 9, sections: [], notes: [] }),
      ),
    ).toBeNull();
  });

  it('also accepts copied Ideas-board cards', () => {
    const clip = {
      type: 'linear-pad/idea-board@1',
      notes: [
        { id: 'one', kind: 'idea', title: 'One', x: 0, y: 0, status: 'done', tags: [] },
        { id: 'two', kind: 'idea', title: 'Two', x: 300, y: 0, tags: [] },
      ],
      links: [{ source: 'one', target: 'two', label: 'next', relation: 'leads' }],
    };
    const shared = parseBoardJson(JSON.stringify(clip))!;
    expect(shared.notes.map((note) => [note.key, note.status])).toEqual([
      ['one', 'done'],
      ['two', undefined],
    ]);
    expect(shared.links).toEqual([{ from: 'one', to: 'two', label: 'next', relation: 'leads' }]);
  });
});

describe('applySharedBoard', () => {
  it('rebuilds an equivalent board around the anchor', async () => {
    const { snapshot } = sampleBoard();
    const decoded = (await decodeBoardShare(await encodeBoardShare(snapshot)))!;
    const target = new Y.Doc();
    const board = docBoard(target);
    const applied = applySharedBoard(board, decoded, { x: 5000, y: 5000 });
    expect(board.checkpoint).toHaveBeenCalledTimes(2);
    expect(applied.noteIds).toHaveLength(3);
    expect(applied.sectionIds).toHaveLength(1);

    const copy = readIdeaBoard(target);
    expect(copy.sections[0]).toMatchObject({ title: 'Plan', label: 'Phase 1', width: 700 });
    const clarify = copy.notes.find((note) => note.title === 'Clarify')!;
    expect(clarify).toMatchObject({
      kind: 'question',
      status: 'working',
      assignee: 'Ada',
      priority: true,
      sectionId: copy.sections[0]!.id,
      author: 'importer',
      votes: [],
    });
    expect(copy.notes.find((note) => note.kind === 'image')?.media).toBe('');
    expect(copy.links).toHaveLength(2);
    expect(copy.links.find((link) => link.label === 'evidence')).toMatchObject({
      relation: 'supports',
      weight: 0.6,
      dash: 'dashed',
    });
    // Same relative layout, moved near the anchor.
    const dx = clarify.x - snapshot.notes.find((note) => note.title === 'Clarify')!.x;
    expect(copy.sections[0]!.x - snapshot.sections[0]!.x).toBe(dx);
    expect(Math.abs(dx - 5000)).toBeLessThan(1000);
  });

  it('restores images and formatting from a JSON file', () => {
    const { snapshot } = sampleBoard();
    const target = new Y.Doc();
    applySharedBoard(docBoard(target), parseBoardJson(exportBoardJson(snapshot))!, { x: 0, y: 0 });
    const copy = readIdeaBoard(target);
    expect(copy.notes.find((note) => note.kind === 'image')?.media).toBe(PNG);
    expect(copy.notes.find((note) => note.title === 'Clarify')?.blocksJson).toContain('<b>');
  });

  it('brings a doc page with pasted screenshots back whole from a JSON file', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'doc', title: 'Notes' })!;
    const shot = `data:image/png;base64,${'A'.repeat(300_000)}`;
    const page = JSON.stringify([
      { id: 'h', type: 'heading-1', content: 'Design' },
      { id: 'i1', type: 'image', content: '', props: { url: shot } },
      { id: 'i2', type: 'image', content: '', props: { url: shot } },
    ]);
    updateIdeaNoteBlocks(doc, id, page);
    const target = new Y.Doc();
    const file = parseBoardJson(exportBoardJson(readIdeaBoard(doc)))!;
    applySharedBoard(docBoard(target), file, { x: 0, y: 0 });
    const blocks = JSON.parse(readIdeaBoard(target).notes[0]!.blocksJson) as { id: string }[];
    expect(blocks.map((block) => block.id)).toEqual(['h', 'i1', 'i2']);
  });

  it('keeps a sticky’s formatting through a share link', async () => {
    const doc = new Y.Doc();
    const rich = JSON.stringify({
      blocks: [
        { key: 'a', type: 'header-one', text: 'Plan', inlineStyleRanges: [], entityRanges: [] },
        {
          key: 'b',
          type: 'unordered-list-item',
          text: 'Cache reads',
          inlineStyleRanges: [{ offset: 0, length: 5, style: 'BOLD' }],
          entityRanges: [],
        },
      ],
      entityMap: {},
    });
    addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'idea', title: 'Sticky', rich });
    const decoded = (await decodeBoardShare(await encodeBoardShare(readIdeaBoard(doc))))!;
    const target = new Y.Doc();
    applySharedBoard(docBoard(target), decoded, { x: 0, y: 0 });
    const copy = readIdeaBoard(target).notes[0]!;
    expect(JSON.parse(copy.rich).blocks.map((block: { type: string }) => block.type)).toEqual([
      'header-one',
      'unordered-list-item',
    ]);
    expect(copy.body).toBe('Plan\nCache reads');
  });
});

describe('boardMarkdown', () => {
  it('lists sections as checklists, unsorted cards, then connections', () => {
    const { snapshot } = sampleBoard();
    const markdown = boardMarkdown(snapshot, { title: 'Loop' });
    expect(markdown).toContain('# Loop');
    expect(markdown).toContain('_3 cards · 1 section · 2 links_');
    expect(markdown).toContain('## Plan');
    expect(markdown).toContain(
      '- [ ] **Clarify** (question · in progress · 1 vote · @Ada · #scope)',
    );
    expect(markdown).toContain('## Unsorted cards');
    expect(markdown).toContain('- Clarify → Hire signal (supports, +0.6): evidence');
    expect(markdown).toContain('- Hire signal → Diagram');
    expect(boardMarkdown({ notes: [], sections: [], links: [] })).toContain('# Ideas board');
  });

  it('gives each page its own heading once cards sit on more than one page', () => {
    const { snapshot } = sampleBoard();
    const [first, ...rest] = snapshot.notes;
    const paged = {
      ...snapshot,
      notes: [{ ...first!, sectionId: null, page: 'p2' }, ...rest],
    };
    const pages = [
      { id: 'main', title: 'Page 1' },
      { id: 'p2', title: 'Design' },
    ];
    const markdown = boardMarkdown(paged, { title: 'Loop', pages });
    expect(markdown).toContain('## Page 1');
    expect(markdown).toContain('### Plan');
    expect(markdown).toContain('## Design');
    expect(markdown.indexOf('## Design')).toBeLessThan(markdown.indexOf(first!.title));
    // One page in use: no page headings, sections stay at ##.
    expect(boardMarkdown(snapshot, { title: 'Loop', pages })).not.toContain('## Page 1');
  });

  it('escapes Markdown/HTML injection in board title, page headings, and connection labels', () => {
    const { snapshot } = sampleBoard();
    const md = boardMarkdown(
      {
        ...snapshot,
        links: [
          {
            ...snapshot.links[0]!,
            label: 'click [here](javascript:alert(1))\n# Injected',
          },
        ],
      },
      { title: 'Board\n<script>alert(1)</script>' },
    );
    expect(md).not.toContain('<script>');
    expect(md).not.toContain('\n# Injected');
    expect(md).toContain('\\[here\\](javascript:alert(1))');
  });
});

describe('row keys and reference code in copies', () => {
  afterEach(() => resetReferenceAccessForTests());

  it('carries every ticked row and the whole case list through a JSON file', () => {
    const doc = new Y.Doc();
    const cases = JSON.stringify(
      Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, input: 'x'.repeat(60) })),
    );
    const ticks = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`row-c${i}`, true]));
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'test-matrix',
      title: 'Cases',
      meta: { testCases: cases, ...ticks },
    });
    const parsed = parseBoardJson(exportBoardJson(readIdeaBoard(doc), { title: 'B' }))!;
    const meta = parsed.notes[0]!.meta!;
    expect(meta.testCases).toBe(cases);
    expect(Object.keys(meta).filter((key) => key.startsWith('row-'))).toHaveLength(30);
  });

  it('leaves out a reference solution’s code this viewer may not read', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'code',
      title: 'Solution.java',
      body: 'class Secret {}',
      meta: { reference: true, problem: 'two-sum' },
    });
    const runtime = createTestRuntime();
    expect(toSharedBoard(readIdeaBoard(doc)).notes[0]!.body).toBeUndefined();
    setReferenceAccess('two-sum', true, runtime);
    expect(toSharedBoard(readIdeaBoard(doc), { runtime }).notes[0]!.body).toBe('class Secret {}');
  });
});
