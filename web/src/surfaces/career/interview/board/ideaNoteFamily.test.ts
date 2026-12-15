import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { draftRawFromPlainText } from '@linearbits/draft-editor/raw';
import {
  IDEA_PAGE_BLOCK_LIMIT,
  addIdeaNote,
  duplicateIdeaNote,
  ideaNoteHasPage,
  ideaPageFits,
  readIdeaBoard,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  updateIdeaNoteRich,
  type IdeaNote,
} from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import {
  NOTE_TYPES,
  convertNoteKind,
  isNoteFamily,
  notePaperOf,
  notePaperPatch,
} from './ideaNoteFamily';
import { nodeSizeBounds, presetNodeSize, resizeNodeTo } from './ideaNodeCommonActions';
import { nodeDefaultSize } from './ideaNodeKinds';
import { LOCK_META_KEY } from './ideaBoardNavigation';

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'n1',
    title: 'Card',
    body: 'Body text',
    blocksJson: '',
    rich: '',
    referenceId: '',
    palaceId: '',
    media: '',
    language: 'java',
    color: 'sun',
    kind: 'idea',
    shape: 'card',
    strokes: [],
    x: 0,
    y: 0,
    votes: [],
    priority: false,
    status: 'open',
    assignee: '',
    tags: [],
    sectionId: null,
    meta: {},
    author: 'Ada',
    createdAt: 1,
    ...overrides,
  };
}

function makeBoard(): IdeaNodeBodyProps['board'] {
  return {
    canEdit: true,
    checkpoint: vi.fn(),
    updateNote: vi.fn(),
    updateNoteRich: vi.fn(),
    updateNoteBlocks: vi.fn(),
    setNoteMeta: vi.fn(),
  } as unknown as IdeaNodeBodyProps['board'];
}

const makeEnv = () => ({ notify: vi.fn() }) as unknown as IdeaNodeEnv;

function convert(note: IdeaNote, to: Parameters<typeof convertNoteKind>[1]) {
  const board = makeBoard();
  const env = makeEnv();
  const changed = convertNoteKind({ note, board, env }, to);
  return { board, env, changed };
}

describe('note family', () => {
  it('names the five note types and nothing else', () => {
    expect(NOTE_TYPES.map((type) => [type.kind, type.label])).toEqual([
      ['idea', 'Note'],
      ['question', 'Question'],
      ['decision', 'Decision'],
      ['doc', 'Document'],
      ['code', 'Code'],
    ]);
    expect(isNoteFamily('doc')).toBe(true);
    expect(isNoteFamily('whiteboard')).toBe(false);
  });

  describe('convertNoteKind', () => {
    /** The kind change, with the links the document would otherwise drop. */
    const kindChange = (kind: string, extra: Record<string, unknown> = {}) => ({
      kind,
      referenceId: '',
      palaceId: '',
      ...extra,
    });

    it('switches between text types without touching the document', () => {
      const { board, changed } = convert(makeNote({ rich: '{"blocks":[]}' }), 'question');
      expect(changed).toBe(true);
      expect(board.checkpoint).toHaveBeenCalledTimes(1);
      expect(board.updateNoteRich).not.toHaveBeenCalled();
      expect(board.updateNote).toHaveBeenCalledWith('n1', kindChange('question'));
    });

    it('keeps the problem and palace a note is linked to', () => {
      const note = makeNote({ kind: 'code', body: 'x', referenceId: 'two-sum', palaceId: 'p1' });
      const { board } = convert(note, 'doc');
      expect(board.updateNote).toHaveBeenCalledWith(
        'n1',
        kindChange('doc', { referenceId: 'two-sum', palaceId: 'p1' }),
      );
    });

    it('does nothing for the same type or a kind outside the family', () => {
      expect(convert(makeNote(), 'idea').changed).toBe(false);
      const { board, changed } = convert(makeNote({ kind: 'whiteboard' }), 'idea');
      expect(changed).toBe(false);
      expect(board.updateNote).not.toHaveBeenCalled();
    });

    it('turns code into a page holding one code block, escaped', () => {
      const { board } = convert(makeNote({ kind: 'code', body: 'if (a < b) {}' }), 'doc');
      const page = JSON.parse(vi.mocked(board.updateNoteBlocks).mock.calls[0]![1]) as {
        type: string;
        content: string;
      }[];
      expect(page).toHaveLength(1);
      expect(page[0]).toMatchObject({ type: 'code', content: 'if (a &lt; b) {}' });
      expect(board.updateNote).toHaveBeenCalledWith('n1', kindChange('doc'));
    });

    it('gives a page turned into code and back its page, unless the code changed', () => {
      const blocksJson = JSON.stringify([
        { id: 'h', type: 'heading-1', content: 'Plan' },
        { id: 'p', type: 'paragraph', content: 'Use a <b>heap</b>' },
      ]);
      const back = convert(makeNote({ kind: 'code', blocksJson, body: 'Plan\nUse a heap' }), 'doc');
      expect(back.board.updateNoteBlocks).not.toHaveBeenCalled();
      expect(back.board.updateNote).toHaveBeenCalledWith('n1', kindChange('doc'));
      const edited = convert(makeNote({ kind: 'code', blocksJson, body: 'heap.pop()' }), 'doc');
      expect(edited.board.updateNoteBlocks).toHaveBeenCalledTimes(1);
    });

    it('refuses a page with more lines than a document holds, or one too big', () => {
      const body = Array.from({ length: IDEA_PAGE_BLOCK_LIMIT + 1 }, (_, i) => `l${i}`).join('\n');
      const long = convert(makeNote({ body }), 'doc');
      expect(long.changed).toBe(false);
      expect(long.board.updateNoteBlocks).not.toHaveBeenCalled();
      expect(long.env.notify).toHaveBeenCalledWith(expect.stringContaining('Too many lines'));

      const board = makeBoard();
      vi.mocked(board.updateNoteBlocks).mockReturnValue(false);
      const env = makeEnv();
      expect(convertNoteKind({ note: makeNote({ body: 'hi' }), board, env }, 'doc')).toBe(false);
      expect(vi.mocked(board.updateNote).mock.calls.at(-1)).toEqual(['n1', kindChange('idea')]);
      expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('Too big'));
    });

    it('turns a page into a question or decision through its Draft document', () => {
      const blocksJson = JSON.stringify([{ id: 'h', type: 'heading-1', content: 'Why?' }]);
      for (const to of ['question', 'decision'] as const) {
        const { board } = convert(makeNote({ kind: 'doc', blocksJson }), to);
        const raw = JSON.parse(vi.mocked(board.updateNoteRich).mock.calls[0]![1]) as {
          blocks: { type: string; text: string }[];
        };
        expect(raw.blocks[0]).toMatchObject({ type: 'header-one', text: 'Why?' });
        expect(board.updateNote).toHaveBeenCalledWith('n1', kindChange(to));
      }
    });

    it('turns a page into code with its whole text, not the mirror cut at 4000', () => {
      const source = 'x'.repeat(6000);
      const blocksJson = JSON.stringify([{ id: 'c', type: 'code', content: source }]);
      const note = makeNote({ kind: 'doc', blocksJson, body: source.slice(0, 4000) });
      const { board } = convert(note, 'code');
      expect(board.updateNoteRich).not.toHaveBeenCalled();
      expect(board.updateNoteBlocks).not.toHaveBeenCalled();
      expect(board.updateNote).toHaveBeenCalledWith('n1', kindChange('code', { body: source }));
      const short = convert(makeNote({ kind: 'doc', body: 'return x;' }), 'code');
      expect(short.board.updateNote).toHaveBeenCalledWith('n1', kindChange('code'));
    });

    it('turns a long sticky into code from its Draft document', () => {
      const text = 'y'.repeat(5000);
      const note = makeNote({ rich: draftRawFromPlainText(text), body: text.slice(0, 4000) });
      expect(convert(note, 'code').board.updateNote).toHaveBeenCalledWith(
        'n1',
        kindChange('code', { body: text }),
      );
    });

    it('keeps marks in place past an emoji when a sticky becomes a page', () => {
      const rich = JSON.stringify({
        blocks: [
          {
            key: 'a',
            type: 'unstyled',
            text: 'Ship 🚀 now',
            depth: 0,
            inlineStyleRanges: [{ offset: 7, length: 3, style: 'BOLD' }],
            entityRanges: [],
            data: {},
          },
        ],
        entityMap: {},
      });
      const { board, changed } = convert(makeNote({ rich, body: 'Ship 🚀 now' }), 'doc');
      expect(changed).toBe(true);
      const page = JSON.parse(vi.mocked(board.updateNoteBlocks).mock.calls[0]![1]) as {
        content: string;
      }[];
      expect(page[0]!.content).toBe('Ship 🚀 <b>now</b>');
    });

    it('keeps a page with pictures or tables a page instead of dropping them', () => {
      const blocksJson = JSON.stringify([
        { id: 'p', type: 'paragraph', content: 'Intro' },
        { id: 'i', type: 'image', content: '', props: { src: 'https://example.com/a.png' } },
      ]);
      const { board, env, changed } = convert(makeNote({ kind: 'doc', blocksJson }), 'idea');
      expect(changed).toBe(false);
      expect(board.updateNoteRich).not.toHaveBeenCalled();
      expect(board.updateNote).not.toHaveBeenCalled();
      expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('pictures, tables'));
    });

    describe('on a real board document', () => {
      /** The board calls a card body makes, straight onto a Y.Doc. */
      function docBoard(doc: Y.Doc): IdeaNodeBodyProps['board'] {
        return {
          canEdit: true,
          checkpoint: vi.fn(),
          updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
            updateIdeaNote(doc, id, change),
          updateNoteRich: (id: string, raw: string) => updateIdeaNoteRich(doc, id, raw),
          updateNoteBlocks: (id: string, json: string) => updateIdeaNoteBlocks(doc, id, json),
          pageFits: (id: string, json: string) => ideaPageFits(doc, id, json),
          setNoteMeta: vi.fn(),
        } as unknown as IdeaNodeBodyProps['board'];
      }
      const read = (doc: Y.Doc, id: string) => readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      const switchTo = (doc: Y.Doc, id: string, to: Parameters<typeof convertNoteKind>[1]) =>
        convertNoteKind({ note: read(doc, id), board: docBoard(doc), env: makeEnv() }, to);
      const blockTypes = (note: IdeaNote) =>
        (JSON.parse(note.blocksJson) as { type: string }[]).map((block) => block.type);

      it('turns code with no indentation into a code block, not paragraphs', () => {
        const doc = new Y.Doc();
        const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, {
          kind: 'code',
          body: 'SELECT *\nFROM t\nWHERE x = 1',
        })!;
        expect(switchTo(doc, id, 'doc')).toBe(true);
        const page = read(doc, id);
        expect(page.kind).toBe('doc');
        expect(blockTypes(page)).toEqual(['code']);
      });

      it('carries a long page through code and back whole', () => {
        const doc = new Y.Doc();
        const line = 'Keep the heap at k entries and pop the smallest one each time. '.repeat(2);
        const blocks = [
          { id: 'h', type: 'heading-1', content: 'Top k' },
          ...Array.from({ length: 50 }, (_, i) => ({
            id: `p${i}`,
            type: 'paragraph',
            content: line,
          })),
        ];
        const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'doc', title: 'Top k' })!;
        updateIdeaNoteBlocks(doc, id, JSON.stringify(blocks));
        const whole = read(doc, id).blocksJson;

        expect(switchTo(doc, id, 'code')).toBe(true);
        const code = read(doc, id);
        expect(code.kind).toBe('code');
        expect(code.body.length).toBeGreaterThan(4000);
        expect(code.body.startsWith('Top k\n')).toBe(true);

        expect(switchTo(doc, id, 'doc')).toBe(true);
        expect(read(doc, id).blocksJson).toBe(whole);
      });

      it('shows the code a page turned into, and turns edited code into a code block', () => {
        const doc = new Y.Doc();
        const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'doc' })!;
        updateIdeaNoteBlocks(
          doc,
          id,
          JSON.stringify([{ id: 'p', type: 'paragraph', content: 'draft' }]),
        );
        switchTo(doc, id, 'code');
        updateIdeaNote(doc, id, { body: 'return heap.poll();' });
        expect(read(doc, id).body).toBe('return heap.poll();');
        switchTo(doc, id, 'doc');
        const page = read(doc, id);
        expect(blockTypes(page)).toEqual(['code']);
        expect(page.body).toBe('return heap.poll();');
      });

      it('keeps a copied code card its own code and gives it no page', () => {
        const doc = new Y.Doc();
        const source = Array.from(
          { length: 90 },
          (_, i) => `  long value${i} = Math.multiplyExact(${i}L, ${i}L);`,
        ).join('\n');
        const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'code', body: source })!;
        const original = read(doc, id);
        const copyId = duplicateIdeaNote(doc, id, 'Ada')!;
        const copy = read(doc, copyId);
        expect(source.length).toBeGreaterThan(4000);
        expect(copy.body).toBe(source);
        expect(ideaNoteHasPage(copy)).toBe(false);
        expect(updateIdeaNoteBlocks(doc, copyId, original.blocksJson)).toBe(true);
        expect(read(doc, copyId).body).toBe(source);
        expect(switchTo(doc, copyId, 'doc')).toBe(true);
        expect(blockTypes(read(doc, copyId))).toEqual(['code']);
      });

      it('turns a text card holding a long page into code whole, and back into that page', () => {
        const doc = new Y.Doc();
        const blocks = Array.from({ length: 60 }, (_, i) => ({
          id: `c${i}`,
          type: 'check-list',
          content: `Step ${i}: compare the window sum against the target and move the left edge`,
          props: { checked: i % 2 === 0 },
        }));
        const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'idea' })!;
        updateIdeaNoteBlocks(doc, id, JSON.stringify(blocks));
        const page = read(doc, id).blocksJson;
        expect(read(doc, id).body.length).toBe(4000);

        expect(switchTo(doc, id, 'code')).toBe(true);
        expect(read(doc, id).body.length).toBeGreaterThan(4000);
        expect(switchTo(doc, id, 'doc')).toBe(true);
        expect(read(doc, id).blocksJson).toBe(page);
      });

      it('gives a sticky turned into code its formatting back while the code is unchanged', () => {
        const rich = JSON.stringify({
          blocks: [
            {
              key: 'a',
              type: 'header-one',
              text: 'Plan',
              depth: 0,
              inlineStyleRanges: [],
              entityRanges: [],
              data: {},
            },
            {
              key: 'b',
              type: 'unstyled',
              text: 'Use a heap',
              depth: 0,
              inlineStyleRanges: [{ offset: 6, length: 4, style: 'BOLD' }],
              entityRanges: [],
              data: {},
            },
          ],
          entityMap: {},
        });
        const doc = new Y.Doc();
        const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'idea', rich })!;
        switchTo(doc, id, 'code');
        expect(read(doc, id).body).toBe('Plan\nUse a heap');
        expect(switchTo(doc, id, 'question')).toBe(true);
        expect(read(doc, id).rich).toBe(rich);

        switchTo(doc, id, 'code');
        expect(switchTo(doc, id, 'doc')).toBe(true);
        expect(blockTypes(read(doc, id))).toEqual(['heading-1', 'paragraph']);

        const edited = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'idea', rich })!;
        switchTo(doc, edited, 'code');
        updateIdeaNote(doc, edited, { body: 'heap.poll()' });
        switchTo(doc, edited, 'idea');
        expect(read(doc, edited).rich).not.toBe(rich);
        expect(read(doc, edited).body).toBe('heap.poll()');
      });
    });

    it('keeps code too long for a text card as code and says so', () => {
      const body = Array.from({ length: 2000 }, (_, i) => `line ${i}`).join('\n');
      const { board, env, changed } = convert(makeNote({ kind: 'code', body }), 'idea');
      expect(changed).toBe(false);
      expect(board.updateNote).not.toHaveBeenCalled();
      expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('too long for a note'));
    });
  });

  describe('paper', () => {
    it('lines text notes by default and gives other kinds none', () => {
      expect(notePaperOf(makeNote())).toBe('lined');
      expect(notePaperOf(makeNote({ kind: 'decision', meta: { paper: 'grid' } }))).toBe('grid');
      expect(notePaperOf(makeNote({ meta: { paper: 'bogus' } }))).toBe('lined');
      expect(notePaperOf(makeNote({ kind: 'doc' }))).toBeNull();
      expect(notePaperOf(makeNote({ kind: 'code', meta: { paper: 'dots' } }))).toBeNull();
    });

    it('stores only a paper that is not the default', () => {
      expect(notePaperPatch('lined')).toEqual({ paper: null });
      expect(notePaperPatch('plain')).toEqual({ paper: 'plain' });
    });
  });

  describe('size', () => {
    it('makes wide cards wider and tall cards taller than the default', () => {
      const note = makeNote();
      const base = nodeDefaultSize('idea');
      const wide = presetNodeSize(note, 'wide');
      const tall = presetNodeSize(note, 'tall');
      expect(presetNodeSize(note, 'm')).toEqual(base);
      expect(wide.width).toBeGreaterThan(base.width);
      expect(wide.height).toBeLessThan(base.height);
      expect(tall.height).toBeGreaterThan(base.height);
      expect(tall.width).toBeLessThan(base.width);
    });

    it('sets an exact size within the kind bounds and drops maximize', () => {
      const note = makeNote({ meta: { maximized: true } });
      const board = makeBoard();
      resizeNodeTo({ note, board }, { width: 10, height: 99_999 });
      const { min, max } = nodeSizeBounds(note);
      expect(board.updateNote).toHaveBeenCalledWith('n1', {
        width: min.width,
        height: max.height,
      });
      expect(board.setNoteMeta).toHaveBeenCalledWith('n1', {
        maximized: null,
        prevWidth: null,
        prevHeight: null,
        collapsed: null,
      });
    });

    it('unfolds a collapsed card given a typed size', () => {
      const note = makeNote({ meta: { collapsed: true } });
      const board = makeBoard();
      resizeNodeTo({ note, board }, { height: 300 });
      expect(board.setNoteMeta).toHaveBeenCalledWith(
        'n1',
        expect.objectContaining({ collapsed: null }),
      );
      expect(board.updateNote).toHaveBeenCalledWith('n1', expect.objectContaining({ height: 300 }));
    });

    it('leaves an unchanged or locked card alone', () => {
      const board = makeBoard();
      const base = nodeDefaultSize('idea');
      resizeNodeTo({ note: makeNote(), board }, { width: base.width });
      resizeNodeTo({ note: makeNote({ meta: { [LOCK_META_KEY]: true } }), board }, { width: 400 });
      expect(board.updateNote).not.toHaveBeenCalled();
      expect(board.checkpoint).not.toHaveBeenCalled();
    });
  });

  it('falls back to plain body without crashing when blocksJson is malformed on doc conversion (F048)', () => {
    const malformed = makeNote({
      kind: 'idea',
      body: 'Fallback text',
      blocksJson: '{not valid json',
      rich: '',
    });
    const { board, changed } = convert(malformed, 'doc');
    expect(changed).toBe(true);
    expect(board.updateNoteBlocks).toHaveBeenCalledTimes(1);
    const writtenJson = (board.updateNoteBlocks as ReturnType<typeof vi.fn>).mock
      .calls[0]![1] as string;
    const blocks = JSON.parse(writtenJson) as Array<{ content: string }>;
    expect(blocks[0]?.content).toBe('Fallback text');
  });
});
