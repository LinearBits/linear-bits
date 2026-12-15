/**
 * Cat Jigsaw's pure rules: scattering pieces, the union-find over locked
 * clusters, and what a drop does — square the cluster up, snap it onto any
 * neighbour in range (chaining joins), keep it on the board, and pick the
 * snap / near-miss effect.
 */
import type { Node } from '@xyflow/react';
import { IMG_H, IMG_W, pieceId, type JigsawGeometry } from '../catArt';
import type { PictureDef } from '../photoPicker';

export const JIGSAW_BOARD_W = 1280;
export const JIGSAW_BOARD_H = 880;

type PieceData = {
  row: number;
  col: number;
  rows: number;
  cols: number;
  art: 'cat' | string;
  fx?: 'snap' | 'miss';
  fxKey?: number;
};
export type PieceFlowNode = Node<PieceData, 'piece'>;

export type PieceItem = [id: string, x: number, y: number];
export type JigMsg =
  | { k: 'layout'; dimsId: string; items: PieceItem[]; unions: [string, string][] }
  | { k: 'drag'; items: PieceItem[] }
  | { k: 'drop'; items: PieceItem[]; unions: [string, string][] }
  | { k: 'solve' };

type Point = { x: number; y: number };

const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function scatterNodes(picture: PictureDef, g: JigsawGeometry): PieceFlowNode[] {
  const nodes: PieceFlowNode[] = [];
  for (let row = 0; row < g.rows; row++) {
    for (let col = 0; col < g.cols; col++) {
      nodes.push({
        id: pieceId(row, col),
        type: 'piece',
        position: {
          x: 8 + Math.random() * (JIGSAW_BOARD_W - g.pieceW - 16),
          y: 8 + Math.random() * (JIGSAW_BOARD_H - g.pieceH - 16),
        },
        width: g.pieceW,
        height: g.pieceH,
        data: { row, col, rows: g.rows, cols: g.cols, art: picture.art },
      });
    }
  }
  return nodes;
}

export function freshParents(g: JigsawGeometry): Map<string, string> {
  const parents = new Map<string, string>();
  for (let row = 0; row < g.rows; row++) {
    for (let col = 0; col < g.cols; col++) {
      const id = pieceId(row, col);
      parents.set(id, id);
    }
  }
  return parents;
}

export function solvedPosition(row: number, col: number, g: JigsawGeometry): Point {
  return {
    x: (JIGSAW_BOARD_W - IMG_W) / 2 + col * g.cellW - g.pad,
    y: (JIGSAW_BOARD_H - IMG_H) / 2 + row * g.cellH - g.pad,
  };
}

/** How far along the picture is: 0% with every piece loose, 100% as one cluster. */
export function jigsawPercent(count: number, clusters: number): number {
  return count > 1
    ? Math.min(100, Math.max(0, Math.round((100 * (count - clusters)) / (count - 1))))
    : 100;
}

/** The root of `id`'s cluster, compressing the path on the way. */
export function findRoot(parents: Map<string, string>, id: string): string {
  let root = id;
  while (parents.get(root) !== root) root = parents.get(root) ?? root;
  let cursor = id;
  while (cursor !== root) {
    const next = parents.get(cursor) ?? root;
    parents.set(cursor, root);
    cursor = next;
  }
  return root;
}

/** Every piece locked into `id`'s cluster (including `id`). */
export function clusterMembers(parents: Map<string, string>, id: string): string[] {
  const root = findRoot(parents, id);
  return [...parents.keys()].filter((other) => findRoot(parents, other) === root);
}

export function countClusters(parents: Map<string, string>): number {
  const roots = new Set<string>();
  for (const id of parents.keys()) roots.add(findRoot(parents, id));
  return roots.size;
}

/** Replays a friend's merges onto fresh parents; returns how many clusters remain. */
export function adoptUnions(parents: Map<string, string>, unions: [string, string][]): number {
  for (const [a, b] of unions) {
    const rootOf = (id: string): string => {
      let root = id;
      while (parents.get(root) !== root) root = parents.get(root) ?? root;
      return root;
    };
    parents.set(rootOf(a), rootOf(b));
  }
  const roots = new Set<string>();
  for (const id of parents.keys()) {
    let root = id;
    while (parents.get(root) !== root) root = parents.get(root) ?? root;
    roots.add(root);
  }
  return roots.size;
}

/** The merges a friend joining mid-game needs, as [piece, root] links. */
export function clusterLinks(parents: Map<string, string>): [string, string][] {
  const unions: [string, string][] = [];
  for (const id of parents.keys()) {
    const root = findRoot(parents, id);
    if (root !== id) unions.push([id, root]);
  }
  return unions;
}

/** Locks every piece into one cluster (the auto-solve). */
export function lockAll(parents: Map<string, string>): void {
  const ids = [...parents.keys()];
  const root = ids[0];
  if (root) for (const id of ids) parents.set(id, root);
}

type DragMates = ReadonlyMap<string, Point>;

/** The rest of a dragged cluster follows the dragged piece (skipping pieces in their own drag). */
export function withMatesFollowing(
  nodes: PieceFlowNode[],
  draggedId: string,
  mates: DragMates,
  delta: Point,
  dragging: { has(id: string): boolean },
): PieceFlowNode[] {
  return nodes.map((n) => {
    if (n.id === draggedId || dragging.has(n.id)) return n;
    const base = mates.get(n.id);
    return base ? { ...n, position: { x: base.x + delta.x, y: base.y + delta.y } } : n;
  });
}

/** The dragged cluster as streamed to the room: the dragged piece first, then its mates. */
export function dragItems(
  dragged: { id: string; position: Point },
  mates: DragMates,
  delta: Point,
): PieceItem[] {
  const items: PieceItem[] = [[dragged.id, dragged.position.x, dragged.position.y]];
  for (const [id, base] of mates) {
    if (id !== dragged.id) items.push([id, base.x + delta.x, base.y + delta.y]);
  }
  return items;
}

/** A friend's live drag; the same array back when none of their pieces moved here. */
export function withRemoteDrag(
  nodes: PieceFlowNode[],
  items: PieceItem[],
  dragging: { has(id: string): boolean },
): PieceFlowNode[] {
  const byId = new Map(items.map(([id, x, y]) => [id, { x, y }]));
  let changed = false;
  const next = nodes.map((n) => {
    const p = byId.get(n.id);
    if (!p || dragging.has(n.id)) return n;
    changed = true;
    return { ...n, position: p };
  });
  return changed ? next : nodes;
}

/** A friend's drop: their pieces settle, popping when the drop joined clusters. */
export function withRemoteDrop(
  nodes: PieceFlowNode[],
  items: PieceItem[],
  joined: boolean,
  fxKey: number,
): PieceFlowNode[] {
  const byId = new Map(items.map(([id, x, y]) => [id, { x, y }]));
  return nodes.map((n) => {
    const p = byId.get(n.id);
    if (!p) return n;
    return {
      ...n,
      position: p,
      data: joined ? { ...n.data, fx: 'snap' as const, fxKey } : n.data,
    };
  });
}

/** Our own drop: settled positions plus the snap / near-miss effect. */
export function withDropSettled(
  nodes: PieceFlowNode[],
  pos: ReadonlyMap<string, Point>,
  fxById: ReadonlyMap<string, 'snap' | 'miss'>,
  fxKey: number,
): PieceFlowNode[] {
  return nodes.map((n) => {
    const p = pos.get(n.id);
    const fx = fxById.get(n.id);
    if (!p && !fx) return n;
    return {
      ...n,
      position: p ?? n.position,
      data: fx ? { ...n.data, fx, fxKey } : n.data,
    };
  });
}

interface DropOutcome {
  /** Every piece's position after the drop settled. */
  readonly pos: Map<string, Point>;
  /** Joins this drop made, as [piece, neighbour] pairs. */
  readonly unions: [string, string][];
  readonly snapped: boolean;
  /** A locked cluster was squared up or slid back onto the board. */
  readonly corrected: boolean;
  /** A neighbour was close but out of snap range. */
  readonly missed: boolean;
  /** The dropped piece's cluster after any joins. */
  readonly finalMembers: string[];
  readonly fxById: Map<string, 'snap' | 'miss'>;
}

/**
 * Settles a dropped piece against every piece's current position. Mutates
 * `parents` with the joins it makes; `null` when the piece is not on the board.
 */
export function resolveDrop(
  dropped: { id: string; data: { row: number; col: number } },
  all: PieceFlowNode[],
  parents: Map<string, string>,
  g: JigsawGeometry,
): DropOutcome | null {
  const find = (id: string) => findRoot(parents, id);
  const byId = new Map(all.map((n) => [n.id, n]));
  const pos = new Map(all.map((n) => [n.id, { ...n.position }]));

  // Re-enforce exact grid geometry across the dragged cluster (anchored on the
  // dragged piece) so concurrent drags can never leave a locked cluster skewed.
  const anchor = pos.get(dropped.id);
  if (!anchor) return null;
  let corrected = false;
  const members = clusterMembers(parents, dropped.id);
  for (const id of members) {
    if (id === dropped.id) continue;
    const piece = byId.get(id);
    const mp = pos.get(id);
    if (!piece || !mp) continue;
    const gx = anchor.x + (piece.data.col - dropped.data.col) * g.cellW;
    const gy = anchor.y + (piece.data.row - dropped.data.row) * g.cellH;
    if (mp.x !== gx || mp.y !== gy) {
      mp.x = gx;
      mp.y = gy;
      corrected = true;
    }
  }

  // Pull the dragged cluster onto any neighbour within snap range; repeat
  // until stable so one drop can chain several joins.
  const unions: [string, string][] = [];
  let snapped = false;
  let merging = true;
  while (merging) {
    merging = false;
    const draggedRoot = find(dropped.id);
    for (const id of parents.keys()) {
      if (find(id) !== draggedRoot) continue;
      const piece = byId.get(id);
      const p = pos.get(id);
      if (!piece || !p) continue;
      for (const [dr, dc] of NEIGHBOURS) {
        const row = piece.data.row + dr;
        const col = piece.data.col + dc;
        if (row < 0 || row >= g.rows || col < 0 || col >= g.cols) continue;
        const otherId = pieceId(row, col);
        if (find(otherId) === draggedRoot) continue;
        const q = pos.get(otherId);
        if (!q) continue;
        const offsetX = q.x - (p.x + dc * g.cellW);
        const offsetY = q.y - (p.y + dr * g.cellH);
        if (Math.abs(offsetX) > g.snapDist || Math.abs(offsetY) > g.snapDist) continue;
        for (const memberId of parents.keys()) {
          if (find(memberId) !== draggedRoot) continue;
          const mp = pos.get(memberId);
          if (mp) {
            mp.x += offsetX;
            mp.y += offsetY;
          }
        }
        parents.set(draggedRoot, find(otherId));
        unions.push([id, otherId]);
        snapped = true;
        merging = true;
        break;
      }
      if (merging) break;
    }
  }

  // Keep the final cluster (merged or not) fully inside the board. Runs after
  // snapping so joins attempted past a board edge still land, then slide back in.
  const finalMembers = clusterMembers(parents, dropped.id);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const id of finalMembers) {
    const p = pos.get(id);
    if (!p) continue;
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + g.pieceW);
    maxY = Math.max(maxY, p.y + g.pieceH);
  }
  const shiftX = minX < 0 ? -minX : maxX > JIGSAW_BOARD_W ? JIGSAW_BOARD_W - maxX : 0;
  const shiftY = minY < 0 ? -minY : maxY > JIGSAW_BOARD_H ? JIGSAW_BOARD_H - maxY : 0;
  if (shiftX !== 0 || shiftY !== 0) {
    corrected = true;
    for (const id of finalMembers) {
      const p = pos.get(id);
      if (p) {
        p.x += shiftX;
        p.y += shiftY;
      }
    }
  }

  // Effects: pop the merged cluster on a snap, shake on a near-miss.
  const fxById = new Map<string, 'snap' | 'miss'>();
  let missed = false;
  if (snapped) {
    for (const id of finalMembers) fxById.set(id, 'snap');
  } else {
    let nearest = Infinity;
    for (const id of members) {
      const piece = byId.get(id);
      const p = pos.get(id);
      if (!piece || !p) continue;
      for (const [dr, dc] of NEIGHBOURS) {
        const row = piece.data.row + dr;
        const col = piece.data.col + dc;
        if (row < 0 || row >= g.rows || col < 0 || col >= g.cols) continue;
        const otherId = pieceId(row, col);
        if (find(otherId) === find(dropped.id)) continue;
        const q = pos.get(otherId);
        if (!q) continue;
        const err = Math.max(
          Math.abs(q.x - (p.x + dc * g.cellW)),
          Math.abs(q.y - (p.y + dr * g.cellH)),
        );
        nearest = Math.min(nearest, err);
      }
    }
    if (nearest <= g.snapDist * 3) {
      for (const id of members) fxById.set(id, 'miss');
      missed = true;
    }
  }

  return { pos, unions, snapped, corrected, missed, finalMembers, fxById };
}
