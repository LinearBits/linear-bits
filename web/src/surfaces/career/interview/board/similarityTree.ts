/**
 * The study canvas's similarity tree. The canvas's own problem is the root
 * card; the branch point at its foot opens the first level — the problems
 * most like it, each on a card linked from it — and every card's foot opens
 * its own level the same way. A problem shows up once per tree.
 *
 * A card's place in the tree is its meta: `treeParent` (the card it came
 * from; the root has `treeRoot` instead), `treeOrder` among its siblings and
 * `treeWhy`, the kinship that put it there. The root also holds the tree's
 * layout and view (`similarityTreeView`).
 *
 * Laid out vertical (the default), each level is stacked under the card it
 * came from, indented past that card's branch point; horizontal, each level
 * is a row under it, every card centred over its own branch. The root stays
 * put and the tree is laid out again whenever it changes shape.
 */
import * as Y from 'yjs';
import {
  IDEA_NOTE_LIMIT,
  UNTRACKED_ORIGIN,
  addIdeaLink,
  addIdeaNote,
  ideaBoardMaps,
  removeIdeaNote,
  setIdeaNoteMeta,
  updateIdeaNote,
  type IdeaLinkStyle,
  type IdeaNote,
} from './ideaBoardDocument';
import { TREE_SPINE } from './ideaBoardGeometry';
import { TREE_NODE_PREFIX } from './problemCanvasFamilyIds';
import type { TreeCardSize } from './similarityTreeSize';
import { isTreeNode, type TreeLayout, type TreeView } from './similarityTreeView';

export const TREE_NODE_SIZE = { width: 620, height: 560 } as const;
/** Horizontal: space between siblings, and from a row to the next. */
const COLUMN_GAP = 72;
const ROW_GAP = 150;
/** Vertical: a card's foot to its first child, and between stacked branches. */
const STACK_FIRST = 72;
const STACK_GAP = 64;
/** Vertical: how far a level is indented past its parent's branch point. */
const INDENT = TREE_SPINE + 64;
const TREE_LINK_STYLE: Partial<IdeaLinkStyle> = { path: 'smoothstep', marker: 'end' };

/** A problem offered for the next level, and the kinship it shares with the card above. */
export interface TreePick {
  itemId: string;
  title: string;
  why: string;
}

/** What the layout needs of a tree card. */
export interface TreeNodePlace {
  id: string;
  referenceId: string;
  parent: string | null;
  order: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

type Point = { x: number; y: number };
type TreeCard = Pick<IdeaNote, 'id' | 'kind' | 'meta'>;

export function treeNodeId(problemId: string): string {
  return `${TREE_NODE_PREFIX}${problemId}`;
}

const order = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const num = (value: unknown, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** The cards one level below `id`, in their order. */
export function treeChildren<T extends TreeCard>(notes: readonly T[], id: string): T[] {
  return notes
    .filter((note) => isTreeNode(note) && note.meta.treeParent === id)
    .sort((a, b) => order(a.meta.treeOrder) - order(b.meta.treeOrder) || compare(a.id, b.id));
}

/** How many cards hang below `id`, at every level (what folding it takes away). */
export function treeBranchSize(notes: readonly TreeCard[], id: string): number {
  const kids = new Map<string, string[]>();
  for (const note of notes) {
    const parent = note.meta.treeParent;
    if (!isTreeNode(note) || typeof parent !== 'string') continue;
    const list = kids.get(parent);
    if (list) list.push(note.id);
    else kids.set(parent, [note.id]);
  }
  const seen = new Set([id]);
  const stack = [id];
  while (stack.length)
    for (const child of kids.get(stack.pop()!) ?? []) {
      if (seen.has(child)) continue;
      seen.add(child);
      stack.push(child);
    }
  return seen.size - 1;
}

function metaOf(item: Y.Map<unknown>): Y.Map<unknown> | undefined {
  const meta = item.get('meta');
  return meta instanceof Y.Map ? meta : undefined;
}

/** The tree's cards, read straight from the document. */
function readTree(doc: Y.Doc): (TreeNodePlace & { root: boolean })[] {
  const nodes: (TreeNodePlace & { root: boolean })[] = [];
  ideaBoardMaps(doc).notes.forEach((item, id) => {
    if (!(item instanceof Y.Map) || item.get('kind') !== 'problem-tree') return;
    const meta = metaOf(item);
    const parent = meta?.get('treeParent');
    nodes.push({
      id,
      referenceId: String(item.get('referenceId') ?? ''),
      parent: typeof parent === 'string' && parent ? parent : null,
      order: order(meta?.get('treeOrder')),
      x: num(item.get('x')),
      y: num(item.get('y')),
      width: num(item.get('width'), TREE_NODE_SIZE.width),
      height: num(item.get('height'), TREE_NODE_SIZE.height),
      root: meta?.get('treeRoot') === true,
    });
  });
  return nodes;
}

function rootItem(doc: Y.Doc): { id: string; item: Y.Map<unknown> } | null {
  for (const [id, item] of ideaBoardMaps(doc).notes.entries())
    if (item.get('kind') === 'problem-tree' && metaOf(item)?.get('treeRoot') === true)
      return { id, item };
  return null;
}

function layoutOfDoc(doc: Y.Doc): TreeLayout {
  const root = rootItem(doc);
  return root && metaOf(root.item)?.get('treeLayout') === 'horizontal' ? 'horizontal' : 'vertical';
}

/**
 * Where every card goes. Each tree keeps its root where it is; a card whose
 * parent is gone is the root of what is left.
 */
export function treeLayout(
  nodes: readonly TreeNodePlace[],
  layout: TreeLayout = 'vertical',
): Map<string, Point> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const kids = new Map<string, TreeNodePlace[]>();
  const roots: TreeNodePlace[] = [];
  for (const node of nodes) {
    if (node.parent && node.parent !== node.id && byId.has(node.parent)) {
      const list = kids.get(node.parent);
      if (list) list.push(node);
      else kids.set(node.parent, [node]);
    } else roots.push(node);
  }
  for (const list of kids.values()) list.sort((a, b) => a.order - b.order || compare(a.id, b.id));

  const places = new Map<string, Point>();
  const seen = new Set<string>();
  /** Each card's children, claimed once, so a card never lands twice. */
  const branches = new Map<string, TreeNodePlace[]>();
  const claim = (node: TreeNodePlace) => {
    seen.add(node.id);
    const children = (kids.get(node.id) ?? []).filter((child) => !seen.has(child.id));
    for (const child of children) seen.add(child.id);
    branches.set(node.id, children);
    return children;
  };

  const vertical = (root: TreeNodePlace) => {
    const tall = new Map<string, number>();
    const measure = (node: TreeNodePlace): number => {
      const children = claim(node);
      const below = children.map(measure);
      const height = children.length
        ? node.height +
          STACK_FIRST +
          below.reduce((sum, h) => sum + h, 0) +
          STACK_GAP * (children.length - 1)
        : node.height;
      tall.set(node.id, height);
      return height;
    };
    measure(root);
    const place = (node: TreeNodePlace, x: number, y: number) => {
      places.set(node.id, { x: Math.round(x), y: Math.round(y) });
      let top = y + node.height + STACK_FIRST;
      for (const child of branches.get(node.id) ?? []) {
        place(child, x + INDENT, top);
        top += tall.get(child.id)! + STACK_GAP;
      }
    };
    place(root, root.x, root.y);
  };

  const horizontal = (root: TreeNodePlace) => {
    const rowHeight: number[] = [];
    const span = new Map<string, number>();
    const measure = (node: TreeNodePlace, depth: number): number => {
      rowHeight[depth] = Math.max(rowHeight[depth] ?? 0, node.height);
      const children = claim(node);
      const widths = children.map((child) => measure(child, depth + 1));
      const row = widths.reduce((sum, width) => sum + width, 0);
      const width = Math.max(node.width, row + COLUMN_GAP * Math.max(0, widths.length - 1));
      span.set(node.id, width);
      return width;
    };
    measure(root, 0);
    const rowTop = [root.y];
    for (let depth = 1; depth < rowHeight.length; depth++)
      rowTop[depth] = rowTop[depth - 1]! + rowHeight[depth - 1]! + ROW_GAP;
    const place = (node: TreeNodePlace, left: number, depth: number) => {
      const width = span.get(node.id)!;
      places.set(node.id, {
        x: Math.round(left + (width - node.width) / 2),
        y: Math.round(rowTop[depth]!),
      });
      const children = branches.get(node.id) ?? [];
      const row =
        children.reduce((sum, child) => sum + span.get(child.id)!, 0) +
        COLUMN_GAP * Math.max(0, children.length - 1);
      let x = left + (width - row) / 2;
      for (const child of children) {
        place(child, x, depth + 1);
        x += span.get(child.id)! + COLUMN_GAP;
      }
    };
    place(root, root.x + root.width / 2 - span.get(root.id)! / 2, 0);
  };

  const layoutFrom = layout === 'horizontal' ? horizontal : vertical;
  for (const root of roots.sort((a, b) => compare(a.id, b.id))) layoutFrom(root);
  // Cards whose parents point at each other have no root: the first one is.
  for (const node of nodes) if (!seen.has(node.id)) layoutFrom(node);
  return places;
}

/** Lay every tree on the board out again (cards already in place are left alone). */
function relayoutTree(doc: Y.Doc): void {
  const nodes = readTree(doc);
  const places = treeLayout(nodes, layoutOfDoc(doc));
  doc.transact(() => {
    for (const node of nodes) {
      const place = places.get(node.id);
      if (place && (place.x !== node.x || place.y !== node.y)) updateIdeaNote(doc, node.id, place);
    }
  });
}

/**
 * Bring the tree to the sizes its content asks for, then lay it out again —
 * bookkeeping, so it stays out of undo. A size is recorded with the view it
 * fits (`treeAuto`, `treeAutoView`), which is how a size someone dragged by
 * hand is told apart from one this set.
 */
export function syncTree(
  doc: Y.Doc,
  sizes: ReadonlyMap<string, TreeCardSize & { view: TreeView }>,
): void {
  const maps = ideaBoardMaps(doc);
  doc.transact(() => {
    for (const [id, size] of sizes) {
      const item = maps.notes.get(id);
      if (!(item instanceof Y.Map)) continue;
      if (item.get('width') !== size.width || item.get('height') !== size.height)
        updateIdeaNote(doc, id, { width: size.width, height: size.height });
      setIdeaNoteMeta(doc, id, {
        treeAuto: `${size.width}x${size.height}`,
        treeAutoView: size.view,
      });
    }
    // Trees from before the header chips labelled every link with the kinship.
    maps.links.forEach((link, id) => {
      const label = link.get('label');
      if (id.startsWith(TREE_NODE_PREFIX) && label instanceof Y.Text && label.length)
        label.delete(0, label.length);
    });
    relayoutTree(doc);
  }, UNTRACKED_ORIGIN);
}

/** Turn the tree vertical or horizontal. */
export function setTreeLayout(doc: Y.Doc, layout: TreeLayout): void {
  const root = rootItem(doc);
  if (!root) return;
  doc.transact(() => {
    setIdeaNoteMeta(doc, root.id, { treeLayout: layout === 'vertical' ? null : layout });
    relayoutTree(doc);
  });
}

/** Every card shows `view` (cards' own choices are dropped). */
export function setTreeViewAll(doc: Y.Doc, view: TreeView): void {
  const root = rootItem(doc);
  if (!root) return;
  doc.transact(() => {
    setIdeaNoteMeta(doc, root.id, { treeViewAll: view === 'room' ? null : view });
    for (const node of readTree(doc))
      if (metaOf(ideaBoardMaps(doc).notes.get(node.id)!)?.has('treeView'))
        setIdeaNoteMeta(doc, node.id, { treeView: null });
  });
}

/** One card shows `view`, whatever the tree shows. */
export function setTreeView(doc: Y.Doc, id: string, view: TreeView): void {
  const root = rootItem(doc);
  const all = root ? metaOf(root.item)?.get('treeViewAll') : undefined;
  const tree = typeof all === 'string' ? all : 'room';
  setIdeaNoteMeta(doc, id, { treeView: view === tree ? null : view });
}

/**
 * Open the level below `parentId`: up to `limit` of `picks` not in the tree
 * yet, each a card linked from it, then lay the tree out again. Returns the
 * new cards' ids (none when every pick is already in the tree). `identity`
 * names a problem for that check, so two catalog ids of one problem (a
 * plugin id and its curated item) count once.
 */
export function expandTreeNode(
  doc: Y.Doc,
  parentId: string,
  picks: readonly TreePick[],
  author: string,
  limit: number,
  identity: (problemId: string) => string = (problemId) => problemId,
): string[] {
  const maps = ideaBoardMaps(doc);
  const parent = maps.notes.get(parentId);
  if (!(parent instanceof Y.Map)) return [];
  const tree = readTree(doc);
  const inTree = new Set(tree.map((node) => identity(node.referenceId)));
  const room = Math.max(0, IDEA_NOTE_LIMIT - maps.notes.size);
  const fresh: TreePick[] = [];
  for (const pick of picks) {
    if (fresh.length >= Math.min(limit, room)) break;
    const problem = pick.itemId ? identity(pick.itemId) : '';
    if (!problem || inTree.has(problem) || maps.notes.has(treeNodeId(pick.itemId))) continue;
    inTree.add(problem);
    fresh.push(pick);
  }
  if (!fresh.length) return [];
  const page = parent.get('page');
  const below = {
    x: num(parent.get('x')),
    y: num(parent.get('y')) + num(parent.get('height'), TREE_NODE_SIZE.height) + STACK_FIRST,
  };
  const siblings = tree.filter((node) => node.parent === parentId).length;
  const added: string[] = [];
  doc.transact(() => {
    fresh.forEach((pick, index) => {
      const id = addIdeaNote(
        doc,
        below,
        author,
        null,
        {
          kind: 'problem-tree',
          title: pick.title.slice(0, 100),
          referenceId: pick.itemId,
          color: 'sky',
          width: TREE_NODE_SIZE.width,
          height: TREE_NODE_SIZE.height,
          meta: {
            treeParent: parentId,
            treeOrder: siblings + index,
            ...(pick.why ? { treeWhy: pick.why.slice(0, 40) } : {}),
          },
        },
        treeNodeId(pick.itemId),
      );
      if (!id) return;
      if (typeof page === 'string' && page) maps.notes.get(id)?.set('page', page);
      // The card's header names the kinship; the link stays a clean line.
      addIdeaLink(doc, parentId, id, TREE_LINK_STYLE, '', `${id}:from`);
      added.push(id);
    });
    relayoutTree(doc);
  });
  return added;
}

/** Fold the branch under `id` away (every card below it), then lay the tree out again. */
export function foldTreeNode(doc: Y.Doc, id: string): number {
  const nodes = readTree(doc);
  const doomed: string[] = [];
  const stack = [id];
  const seen = new Set(stack);
  while (stack.length) {
    const parent = stack.pop()!;
    for (const node of nodes) {
      if (node.parent !== parent || seen.has(node.id)) continue;
      seen.add(node.id);
      doomed.push(node.id);
      stack.push(node.id);
    }
  }
  if (!doomed.length) return 0;
  doc.transact(() => {
    for (const node of doomed) removeIdeaNote(doc, node);
    relayoutTree(doc);
  });
  return doomed.length;
}

/** Link a re-made root back to the cards that still name it as their parent. */
export function relinkTreeChildren(doc: Y.Doc, parentId: string): void {
  for (const node of readTree(doc)) {
    if (node.parent !== parentId) continue;
    addIdeaLink(doc, parentId, node.id, TREE_LINK_STYLE, '', `${node.id}:from`);
  }
}
