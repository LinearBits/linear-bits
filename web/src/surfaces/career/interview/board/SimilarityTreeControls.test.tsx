/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import SimilarityTreeControls from './SimilarityTreeControls';
import { addIdeaNote, readIdeaBoard, updateIdeaNote } from './ideaBoardDocument';
import { TREE_NODE_SIZE, expandTreeNode, treeNodeId } from './similarityTree';
import { treeCardSize } from './similarityTreeSize';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const CODE = vi.hoisted(
  () => ({ 'three-sum': 'class Solution {\n  int x;\n}\n' }) as Record<string, string>,
);
const LOCKED = vi.hoisted(() => new Set<string>(['four-sum']));

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  return { ...actual, useLiveCatalog: () => ({ getItem: () => undefined }) };
});
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (id: string) => ({ locked: LOCKED.has(id) }),
}));
vi.mock('./ideaReferenceCode', () => ({
  cachedReferenceCode: (id: string) => (CODE[id] ? { text: CODE[id], lang: 'java' } : undefined),
  loadReferenceCode: vi.fn(async () => null),
  useReferenceCodesVersion: () => 0,
}));
vi.mock('./similarityTreeRooms', () => ({
  treeRooms: () => [{ id: 'room', variant: null, imageWidth: 1600, imageHeight: 900 }],
  treeRoomOf: (rooms: { id: string }[]) => rooms[0],
  roomAspect: () => 16 / 9,
}));

afterEach(cleanup);

function setup() {
  const doc = new Y.Doc();
  const root = addIdeaNote(
    doc,
    { x: 0, y: 0 },
    'me',
    null,
    {
      kind: 'problem-tree',
      title: 'Two Sum',
      referenceId: 'two-sum',
      ...TREE_NODE_SIZE,
      meta: { treeRoot: true },
    },
    treeNodeId('two-sum'),
  )!;
  expandTreeNode(
    doc,
    root,
    [
      { itemId: 'three-sum', title: '3Sum', why: 'Same pattern' },
      { itemId: 'four-sum', title: '4Sum', why: 'Same pattern' },
    ],
    'me',
    7,
  );
  const board = () =>
    ({
      doc,
      canEdit: true,
      notes: readIdeaBoard(doc).notes,
      checkpoint: vi.fn(),
      transact: <T,>(fn: (active: Y.Doc) => T) => fn(doc),
    }) as unknown as IdeaBoardApi;
  const card = (problem: string) =>
    readIdeaBoard(doc).notes.find((note) => note.id === treeNodeId(problem))!;
  return { doc, root, board, card };
}

const roomSize = treeCardSize({
  view: 'room',
  roomAspect: 16 / 9,
  manyRooms: false,
  code: undefined,
  locked: false,
})!;

describe('Similarity tab controls', () => {
  it('sizes every card to what it shows and lays the tree out again', () => {
    const { board, card } = setup();
    const { rerender } = render(<SimilarityTreeControls board={board()} />);
    rerender(<SimilarityTreeControls board={board()} />);
    expect(card('two-sum')).toMatchObject({ ...roomSize, x: 0, y: 0 });
    expect(card('three-sum')).toMatchObject({ ...roomSize, y: roomSize.height + 72 });
    // A walled problem folds to its notice.
    expect(card('four-sum')).toMatchObject({
      height: 150,
      y: card('three-sum').y + roomSize.height + 64,
    });
  });

  it('switches every card to code, each sized to its own source', () => {
    const { board, card } = setup();
    const { rerender } = render(<SimilarityTreeControls board={board()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    rerender(<SimilarityTreeControls board={board()} />);
    rerender(<SimilarityTreeControls board={board()} />);
    expect(card('three-sum')).toMatchObject({ width: 620, height: 300 });
    // Code still loading leaves the card as it was.
    expect(card('two-sum')).toMatchObject(roomSize);
    expect(screen.getByRole('button', { name: 'Code' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps a size someone set by hand until the card shows something else', () => {
    const { doc, board, card } = setup();
    const { rerender } = render(<SimilarityTreeControls board={board()} />);
    updateIdeaNote(doc, treeNodeId('three-sum'), { width: 900, height: 700 });
    rerender(<SimilarityTreeControls board={board()} />);
    expect(card('three-sum')).toMatchObject({ width: 900, height: 700 });
    // The cards under the root make way for the bigger card.
    expect(card('four-sum').y).toBe(card('three-sum').y + 700 + 64);
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    rerender(<SimilarityTreeControls board={board()} />);
    expect(card('three-sum')).toMatchObject({ width: 620, height: 300 });
  });

  it('turns the tree horizontal and back', () => {
    const { board, card } = setup();
    const { rerender } = render(<SimilarityTreeControls board={board()} />);
    expect(screen.getByRole('button', { name: 'Vertical' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Horizontal' }));
    rerender(<SimilarityTreeControls board={board()} />);
    expect(card('two-sum').meta.treeLayout).toBe('horizontal');
    expect(card('three-sum').y).toBe(card('four-sum').y);
    expect(screen.getByRole('button', { name: 'Horizontal' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});
