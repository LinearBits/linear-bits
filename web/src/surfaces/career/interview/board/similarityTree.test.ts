import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { addIdeaLink, addIdeaNote, ideaBoardMaps, readIdeaBoard } from './ideaBoardDocument';
import { TREE_SPINE } from './ideaBoardGeometry';
import {
  TREE_NODE_SIZE,
  expandTreeNode,
  foldTreeNode,
  setTreeLayout,
  setTreeView,
  setTreeViewAll,
  syncTree,
  treeBranchSize,
  treeChildren,
  treeLayout,
  treeNodeId,
  type TreePick,
} from './similarityTree';
import { cardView, treeLayoutOf, treeRootOf } from './similarityTreeView';

const { width: W, height: H } = TREE_NODE_SIZE;
const ROW = H + 150;
const INDENT = TREE_SPINE + 64;

function treeDoc(options: { page?: string; layout?: 'horizontal' } = {}): {
  doc: Y.Doc;
  root: string;
} {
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
      meta: { treeRoot: true, ...(options.layout ? { treeLayout: options.layout } : {}) },
    },
    treeNodeId('two-sum'),
  )!;
  if (options.page) ideaBoardMaps(doc).notes.get(root)?.set('page', options.page);
  return { doc, root };
}

const picks = (...ids: string[]): TreePick[] =>
  ids.map((id) => ({ itemId: id, title: `Problem ${id}`, why: 'Same pattern' }));

const card = (doc: Y.Doc, id: string) => readIdeaBoard(doc).notes.find((note) => note.id === id)!;

describe('similarity tree', () => {
  it('stacks a level under the card it came from, past its branch point', () => {
    const { doc, root } = treeDoc({ page: 'study-similarity-rooms' });
    const added = expandTreeNode(doc, root, picks('a', 'b', 'c'), 'me', 7);
    expect(added).toEqual(['a', 'b', 'c'].map(treeNodeId));
    const board = readIdeaBoard(doc);
    expect(treeChildren(board.notes, root).map((note) => note.referenceId)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(card(doc, root)).toMatchObject({ x: 0, y: 0 });
    added.forEach((id, index) => {
      expect(card(doc, id)).toMatchObject({
        kind: 'problem-tree',
        page: 'study-similarity-rooms',
        x: INDENT,
        y: H + 72 + index * (H + 64),
        meta: { treeParent: root, treeOrder: index, treeWhy: 'Same pattern' },
      });
    });
    // The header chip names the kinship; the links are clean lines.
    expect(board.links.map((link) => [link.source, link.target, link.label])).toEqual(
      added.map((id) => [root, id, '']),
    );
  });

  it('pushes the cards below an opened branch further down', () => {
    const { doc, root } = treeDoc();
    expandTreeNode(doc, root, picks('a', 'b'), 'me', 7);
    expandTreeNode(doc, treeNodeId('a'), picks('c', 'd'), 'me', 5);
    const a = card(doc, treeNodeId('a'));
    const c = card(doc, treeNodeId('c'));
    const d = card(doc, treeNodeId('d'));
    const b = card(doc, treeNodeId('b'));
    expect(c).toMatchObject({ x: a.x + INDENT, y: a.y + H + 72 });
    expect(d.y).toBe(c.y + H + 64);
    expect(b).toMatchObject({ x: INDENT, y: d.y + H + 64 });
  });

  it('lays a horizontal tree out as rows, each card centred over its branch', () => {
    const { doc, root } = treeDoc({ layout: 'horizontal' });
    const added = expandTreeNode(doc, root, picks('a', 'b', 'c'), 'me', 7);
    const row = 3 * W + 2 * 72;
    added.forEach((id, index) => {
      expect(card(doc, id)).toMatchObject({
        x: Math.round(W / 2 - row / 2 + index * (W + 72)),
        y: ROW,
      });
    });
    expandTreeNode(doc, treeNodeId('a'), picks('d', 'e', 'f'), 'me', 5);
    const a = card(doc, treeNodeId('a'));
    const kids = ['d', 'e', 'f'].map((id) => card(doc, treeNodeId(id)));
    expect(kids.every((kid) => kid.y === 2 * ROW)).toBe(true);
    expect(a.x + W / 2).toBe(kids[1]!.x + W / 2);
    expect(card(doc, treeNodeId('b')).x).toBeGreaterThanOrEqual(kids[2]!.x + W + 72);
    expect(card(doc, root)).toMatchObject({ x: 0, y: 0 });
  });

  it('turns the tree between vertical and horizontal around a root that stays put', () => {
    const { doc, root } = treeDoc();
    expandTreeNode(doc, root, picks('a', 'b'), 'me', 7);
    setTreeLayout(doc, 'horizontal');
    let board = readIdeaBoard(doc);
    expect(treeLayoutOf(treeRootOf(board.notes))).toBe('horizontal');
    expect(card(doc, treeNodeId('a')).y).toBe(card(doc, treeNodeId('b')).y);
    setTreeLayout(doc, 'vertical');
    board = readIdeaBoard(doc);
    expect(treeRootOf(board.notes)?.meta.treeLayout).toBeUndefined();
    expect(card(doc, treeNodeId('a')).x).toBe(card(doc, treeNodeId('b')).x);
    expect(card(doc, root)).toMatchObject({ x: 0, y: 0 });
  });

  it('never repeats a problem and keeps to the limit', () => {
    const { doc, root } = treeDoc();
    expandTreeNode(doc, root, picks('a', 'b'), 'me', 7);
    const fromA = expandTreeNode(
      doc,
      treeNodeId('a'),
      picks('two-sum', 'b', 'c', 'd', 'e'),
      'me',
      2,
    );
    expect(fromA).toEqual([treeNodeId('c'), treeNodeId('d')]);
    expect(expandTreeNode(doc, treeNodeId('b'), picks('a', 'c', 'two-sum'), 'me', 5)).toEqual([]);
  });

  it('counts two catalog ids of one problem once', () => {
    const { doc, root } = treeDoc();
    const canonical = (id: string) => (id === 'prep-two-sum' ? 'two-sum' : id);
    expect(
      expandTreeNode(doc, root, picks('prep-two-sum', 'a', 'a-alias'), 'me', 7, (id) =>
        canonical(id === 'a-alias' ? 'a' : id),
      ),
    ).toEqual([treeNodeId('a')]);
  });

  it('folds a branch away with every card below it', () => {
    const { doc, root } = treeDoc();
    expandTreeNode(doc, root, picks('a', 'b'), 'me', 7);
    expandTreeNode(doc, treeNodeId('a'), picks('c', 'd'), 'me', 5);
    expect(treeBranchSize(readIdeaBoard(doc).notes, root)).toBe(4);
    expect(foldTreeNode(doc, treeNodeId('a'))).toBe(2);
    expect(
      readIdeaBoard(doc)
        .notes.map((note) => note.referenceId)
        .sort(),
    ).toEqual(['a', 'b', 'two-sum']);
    expect(foldTreeNode(doc, root)).toBe(2);
    const board = readIdeaBoard(doc);
    expect(board.notes.map((note) => note.id)).toEqual([root]);
    expect(board.links).toEqual([]);
    expect(foldTreeNode(doc, root)).toBe(0);
  });

  it('sets the view for the whole tree or one card', () => {
    const { doc, root } = treeDoc();
    expandTreeNode(doc, root, picks('a', 'b'), 'me', 7);
    const views = () => {
      const notes = readIdeaBoard(doc).notes;
      const top = treeRootOf(notes);
      return notes.map((note) => cardView(note, top));
    };
    expect(views()).toEqual(['room', 'room', 'room']);
    setTreeView(doc, treeNodeId('a'), 'code');
    expect(card(doc, treeNodeId('a')).meta.treeView).toBe('code');
    setTreeViewAll(doc, 'problem');
    expect(views()).toEqual(['problem', 'problem', 'problem']);
    expect(card(doc, treeNodeId('a')).meta.treeView).toBeUndefined();
    // Picking what the tree already shows clears the card's own choice.
    setTreeView(doc, treeNodeId('b'), 'problem');
    expect(card(doc, treeNodeId('b')).meta.treeView).toBeUndefined();
  });

  it('sizes cards to their content out of undo, and lays the tree out again', () => {
    const { doc, root } = treeDoc();
    expandTreeNode(doc, root, picks('a', 'b'), 'me', 7);
    const undo = new Y.UndoManager(ideaBoardMaps(doc).notes);
    syncTree(
      doc,
      new Map([
        [root, { width: 700, height: 300, view: 'code' as const }],
        [treeNodeId('a'), { width: 620, height: 150, view: 'room' as const }],
      ]),
    );
    expect(card(doc, root)).toMatchObject({
      width: 700,
      height: 300,
      meta: { treeAuto: '700x300', treeAutoView: 'code' },
    });
    expect(card(doc, treeNodeId('a'))).toMatchObject({ y: 300 + 72, height: 150 });
    expect(card(doc, treeNodeId('b')).y).toBe(300 + 72 + 150 + 64);
    expect(undo.canUndo()).toBe(false);
  });

  it('clears the kinship labels older trees drew on their links', () => {
    const { doc, root } = treeDoc();
    expandTreeNode(doc, root, picks('a'), 'me', 7);
    ideaBoardMaps(doc).links.delete(`${treeNodeId('a')}:from`);
    addIdeaLink(doc, root, treeNodeId('a'), {}, 'same pattern', `${treeNodeId('a')}:from`);
    syncTree(doc, new Map());
    expect(readIdeaBoard(doc).links.map((link) => link.label)).toEqual(['']);
  });

  it('lays out cards whose parents point at each other', () => {
    const place = (id: string, parent: string | null) => ({
      id,
      referenceId: id,
      parent,
      order: 0,
      x: 0,
      y: 0,
      width: W,
      height: H,
    });
    expect(treeLayout([place('a', 'b'), place('b', 'a')]).size).toBe(2);
    expect(treeLayout([place('a', 'b'), place('b', 'a')], 'horizontal').size).toBe(2);
  });
});
