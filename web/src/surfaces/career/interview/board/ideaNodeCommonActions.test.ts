import { describe, expect, it, vi } from 'vitest';
import type { IdeaLink, IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import { LOCK_META_KEY } from './ideaBoardNavigation';
import { allNodeActions, arrangeFromNode } from './ideaNodeCommonActions';

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'n1',
    title: 'Card 1',
    body: 'Body text',
    blocksJson: '',
    rich: '',
    referenceId: '',
    palaceId: '',
    media: '',
    language: 'typescript',
    color: 'amber',
    kind: 'idea',
    shape: 'card',
    strokes: [],
    x: 100,
    y: 120,
    votes: [],
    priority: false,
    status: 'open',
    assignee: '',
    tags: [],
    sectionId: null,
    meta: {},
    author: 'Alice',
    createdAt: 1,
    ...overrides,
  };
}

function makeLink(
  overrides: Partial<IdeaLink> & Pick<IdeaLink, 'id' | 'source' | 'target'>,
): IdeaLink {
  return {
    label: '',
    path: 'bezier',
    color: 'ink',
    dash: 'solid',
    marker: 'none',
    relation: 'none',
    weight: 2,
    animated: false,
    ...overrides,
  };
}

function makeBoard(
  overrides: Partial<IdeaNodeBodyProps['board']> = {},
): IdeaNodeBodyProps['board'] {
  return {
    canEdit: true,
    voterId: 'user-1',
    checkpoint: vi.fn(),
    updateNote: vi.fn(),
    updateNoteRich: vi.fn(),
    updateNoteBlocks: vi.fn(),
    updateNoteCode: vi.fn(),
    setNoteMeta: vi.fn(),
    toggleVote: vi.fn(),
    removeNote: vi.fn(),
    moveNotes: vi.fn(),
    notes: [],
    links: [],
    ...overrides,
  } as unknown as IdeaNodeBodyProps['board'];
}

function makeEnv(overrides: Partial<IdeaNodeEnv> = {}): IdeaNodeEnv {
  return {
    board: () => makeBoard(),
    selfName: () => 'Alice',
    peers: () => [],
    notify: vi.fn(),
    addLinked: vi.fn(),
    ...overrides,
  } as IdeaNodeEnv;
}

describe('ideaNodeCommonActions', () => {
  describe('arrangeFromNode', () => {
    it('terminates cleanly and arranges cards when connected links form a cycle', () => {
      const n1 = makeNote({ id: 'n1', x: 100, y: 100 });
      const n2 = makeNote({ id: 'n2', x: 300, y: 100 });
      const n3 = makeNote({ id: 'n3', x: 500, y: 100 });
      const moveNotes = vi.fn();
      const board = makeBoard({
        notes: [n1, n2, n3],
        links: [
          makeLink({ id: 'l1', source: 'n1', target: 'n2' }),
          makeLink({ id: 'l2', source: 'n2', target: 'n3' }),
          makeLink({ id: 'l3', source: 'n3', target: 'n1' }),
        ],
        moveNotes,
      });

      const count = arrangeFromNode({ note: n1, board, env: makeEnv() }, 'LR');
      expect(count).toBe(3);
      expect(moveNotes).toHaveBeenCalledTimes(1);
      const moves = moveNotes.mock.calls[0]![0] as { id: string; x: number; y: number }[];
      expect(moves.map((m) => m.id)).toEqual(['n1', 'n2', 'n3']);
      expect(moves[0]!.x).toBeLessThan(moves[1]!.x);
      expect(moves[1]!.x).toBeLessThan(moves[2]!.x);
    });

    it('does not place unlocked cards on top of a locked starting card', () => {
      const lockedStart = makeNote({
        id: 'locked',
        x: 50,
        y: 60,
        meta: { [LOCK_META_KEY]: true },
      });
      const n2 = makeNote({ id: 'n2', x: 400, y: 220 });
      const n3 = makeNote({ id: 'n3', x: 700, y: 320 });
      const moveNotes = vi.fn();
      const board = makeBoard({
        notes: [lockedStart, n2, n3],
        links: [
          makeLink({ id: 'l1', source: 'locked', target: 'n2' }),
          makeLink({ id: 'l2', source: 'n2', target: 'n3' }),
        ],
        moveNotes,
      });

      const count = arrangeFromNode({ note: lockedStart, board, env: makeEnv() }, 'LR');
      expect(count).toBe(2);
      const moves = moveNotes.mock.calls[0]![0] as { id: string; x: number; y: number }[];
      expect(moves[0]).toMatchObject({ id: 'n2', x: 400, y: 220 });
    });
  });

  describe('allNodeActions permissions and masking', () => {
    it('disables mutating actions when mayEditNote returns false for another user card', () => {
      const docNote = makeNote({ id: 'host-doc', kind: 'doc' });
      const board = makeBoard({
        canEdit: true,
        mayEditNote: (id) => id !== 'host-doc',
      });
      const actions = allNodeActions(
        {
          note: docNote,
          board,
          env: makeEnv(),
          selected: true,
          editing: false,
          setEditing: vi.fn(),
          far: false,
        },
        { rename: vi.fn(), duplicate: vi.fn() },
      );

      for (const actionId of [
        'rename',
        'status',
        'pin',
        'lock',
        'focus',
        'assign-me',
        'turn-into-idea',
      ]) {
        const action = actions.find((a) => a.id === actionId);
        expect(action?.disabled, `Expected ${actionId} to be disabled`).toBe(true);
      }
    });

    it('disables rename and mutating actions on masked room cards when hideHints is active', () => {
      const roomNote = makeNote({
        id: 'room-1',
        kind: 'room',
        title: 'Secret Monotonic Stack Room',
      });
      const board = makeBoard({ canEdit: true });
      const env = makeEnv({
        role: () => 'guest',
        candidatePolicy: () => ({
          hideHints: true,
          hideSolutions: false,
          codeEditable: true,
        }),
      });
      const actions = allNodeActions(
        {
          note: roomNote,
          board,
          env,
          selected: true,
          editing: false,
          setEditing: vi.fn(),
          far: false,
        },
        { rename: vi.fn(), duplicate: vi.fn() },
      );

      expect(actions.find((a) => a.id === 'rename')?.disabled).toBe(true);
      expect(actions.find((a) => a.id === 'status')?.disabled).toBe(true);
      expect(actions.find((a) => a.id === 'pin')?.disabled).toBe(true);
    });
  });

  describe('turn into', () => {
    function run(note: IdeaNote, id: string) {
      const board = makeBoard();
      const env = makeEnv();
      const actions = allNodeActions(
        { note, board, env, selected: true, editing: false, setEditing: vi.fn(), far: false },
        { rename: vi.fn(), duplicate: vi.fn() },
      );
      actions.find((action) => action.id === id)!.run();
      return { board, env };
    }

    it('turns a sticky into a page from its formatted document, not the cut-off body', () => {
      const long = 'w'.repeat(9000);
      const rich = JSON.stringify({
        blocks: [
          { key: 'a', type: 'header-one', text: 'Plan', inlineStyleRanges: [], entityRanges: [] },
          {
            key: 'b',
            type: 'unstyled',
            text: 'Cache <reads>',
            inlineStyleRanges: [{ offset: 0, length: 5, style: 'BOLD' }],
            entityRanges: [],
          },
          {
            key: 'c',
            type: 'unstyled',
            text: '- [x] Asked',
            inlineStyleRanges: [],
            entityRanges: [],
          },
          { key: 'd', type: 'unstyled', text: long, inlineStyleRanges: [], entityRanges: [] },
        ],
        entityMap: {},
      });
      const { board } = run(makeNote({ rich, body: 'Plan\nCache <reads>' }), 'turn-into-doc');
      const page = JSON.parse(vi.mocked(board.updateNoteBlocks).mock.calls[0]![1]) as {
        type: string;
        content: string;
        checked?: boolean;
      }[];
      expect(page.map((block) => block.type)).toEqual([
        'heading-1',
        'paragraph',
        'check-list',
        'paragraph',
      ]);
      expect(page[1]!.content).toBe('<b>Cache</b> &lt;reads&gt;');
      expect(page[2]).toMatchObject({ content: 'Asked', checked: true });
      expect(page[3]!.content).toHaveLength(9000);
    });

    it('turns a page into a sticky keeping its headings, lists and checklist', () => {
      const blocksJson = JSON.stringify([
        { id: 'h', type: 'heading-1', content: 'Plan' },
        { id: 'l', type: 'bullet-list', content: '<b>Cache</b> reads' },
        { id: 'c', type: 'check-list', content: 'Asked', checked: true },
      ]);
      const { board } = run(makeNote({ kind: 'doc', blocksJson, body: 'cut' }), 'turn-into-idea');
      const raw = JSON.parse(vi.mocked(board.updateNoteRich).mock.calls[0]![1]) as {
        blocks: { type: string; text: string }[];
      };
      expect(raw.blocks.map((block) => [block.type, block.text])).toEqual([
        ['header-one', 'Plan'],
        ['unordered-list-item', 'Cache reads'],
        ['unstyled', '- [x] Asked'],
      ]);
      expect(board.updateNote).toHaveBeenCalledWith('n1', {
        kind: 'idea',
        referenceId: '',
        palaceId: '',
      });
    });

    it('grows a small sticky to the new kind minimum when it turns into code', () => {
      const { board } = run(makeNote({ width: 160, height: 60 }), 'turn-into-code');
      expect(board.updateNote).toHaveBeenCalledWith('n1', {
        kind: 'code',
        referenceId: '',
        palaceId: '',
      });
      expect(board.updateNote).toHaveBeenLastCalledWith('n1', { width: 220, height: 120 });
      expect(board.checkpoint).toHaveBeenCalledTimes(1);
    });

    it('leaves a card that was never resized at its new kind default', () => {
      const { board } = run(makeNote(), 'turn-into-doc');
      expect(board.updateNote).toHaveBeenCalledTimes(1);
    });

    it('gives a card still at its old default size the new type default size', () => {
      // A problem card the spread laid out at its default turns into a replay at the replay's.
      const problem = makeNote({
        kind: 'problem',
        referenceId: 'two-sum',
        width: 360,
        height: 300,
      });
      const { board } = run(problem, 'turn-into-animation');
      expect(board.updateNote).toHaveBeenLastCalledWith('n1', { width: 520, height: 560 });
    });

    it('moves an interview panel to the next panel size, but leaves a resized one', () => {
      const setup = makeNote({
        kind: 'interview',
        meta: { panel: 'setup' },
        width: 440,
        height: 520,
      });
      expect(run(setup, 'turn-into-interview-plan').board.updateNote).toHaveBeenLastCalledWith(
        'n1',
        { width: 480, height: 540 },
      );
      const resized = makeNote({
        kind: 'interview',
        meta: { panel: 'setup' },
        width: 700,
        height: 600,
      });
      const { board } = run(resized, 'turn-into-interview-plan');
      expect(board.updateNote).not.toHaveBeenCalledWith(
        'n1',
        expect.objectContaining({ width: 480 }),
      );
    });

    it('keeps a page too long for a sticky as a doc and says so', () => {
      const blocksJson = JSON.stringify([
        { id: 'p', type: 'paragraph', content: 'x'.repeat(50_000) },
      ]);
      const { board, env } = run(makeNote({ kind: 'doc', blocksJson }), 'turn-into-idea');
      expect(board.updateNoteRich).not.toHaveBeenCalled();
      expect(board.updateNote).not.toHaveBeenCalled();
      expect(env.notify).toHaveBeenCalledWith(expect.stringContaining('too long'));
    });
  });
});
