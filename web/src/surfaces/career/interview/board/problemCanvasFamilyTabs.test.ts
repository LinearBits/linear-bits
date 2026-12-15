import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { readIdeaBoard, removeIdeaNote } from './ideaBoardDocument';
import { ideaPagesMap, readIdeaPages, renameIdeaPage } from './ideaBoardPages';
import { markProblemCanvasSeeded } from './problemCanvasDoc';
import { FAMILY_PROBLEMS, SIMILARITY_PAGE } from './problemCanvasFamilyIds';
import { ensureProblemCanvasSimilarityTab } from './problemCanvasFamilyTabs';
import { TREE_NODE_SIZE, expandTreeNode, treeNodeId } from './similarityTree';

const lookup = (id: string) => ({ 'three-sum-core': { title: '3Sum' } })[id];

function seededDoc(): Y.Doc {
  const doc = new Y.Doc();
  markProblemCanvasSeeded(doc);
  renameIdeaPage(doc, 'main', 'Study');
  return doc;
}

describe('problem canvas Similarity tab', () => {
  it('adds the tab with the canvas problem as the tree root, once', () => {
    const doc = seededDoc();
    const onChanged = vi.fn();
    expect(ensureProblemCanvasSimilarityTab(doc, 'three-sum-core', lookup, onChanged)).toBeNull();
    expect(readIdeaPages(doc).map((page) => [page.id, page.title])).toEqual([
      ['main', 'Study'],
      [SIMILARITY_PAGE, 'Similarity'],
    ]);
    const board = readIdeaBoard(doc);
    expect(board.notes).toHaveLength(1);
    expect(board.notes[0]).toMatchObject({
      id: treeNodeId('three-sum-core'),
      kind: 'problem-tree',
      title: '3Sum',
      referenceId: 'three-sum-core',
      page: SIMILARITY_PAGE,
      x: 0,
      y: 0,
      ...TREE_NODE_SIZE,
      meta: { treeRoot: true },
    });
    expect(ensureProblemCanvasSimilarityTab(doc, 'three-sum-core', lookup, onChanged)).toBeNull();
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('names a curated family root from the family list', () => {
    const doc = seededDoc();
    ensureProblemCanvasSimilarityTab(doc, FAMILY_PROBLEMS[0]!.id, () => undefined);
    expect(readIdeaBoard(doc).notes[0]?.title).toBe(FAMILY_PROBLEMS[0]!.title);
  });

  it('brings back a deleted tab and a deleted root, relinked to its branch', () => {
    const doc = seededDoc();
    ensureProblemCanvasSimilarityTab(doc, 'three-sum-core', lookup);
    const root = treeNodeId('three-sum-core');
    expandTreeNode(
      doc,
      root,
      [{ itemId: 'two-sum', title: 'Two Sum', why: 'Same pattern' }],
      'me',
      7,
    );
    removeIdeaNote(doc, root);
    ideaPagesMap(doc).get(SIMILARITY_PAGE)?.set('deleted', true);
    expect(readIdeaPages(doc).some((page) => page.id === SIMILARITY_PAGE)).toBe(false);
    expect(ensureProblemCanvasSimilarityTab(doc, 'three-sum-core', lookup)).toBeNull();
    expect(readIdeaPages(doc).some((page) => page.id === SIMILARITY_PAGE)).toBe(true);
    const board = readIdeaBoard(doc);
    expect(board.notes.map((note) => note.id).sort()).toEqual([root, treeNodeId('two-sum')].sort());
    expect(board.links.map((link) => [link.source, link.target, link.label])).toEqual([
      [root, treeNodeId('two-sum'), ''],
    ]);
  });
});
