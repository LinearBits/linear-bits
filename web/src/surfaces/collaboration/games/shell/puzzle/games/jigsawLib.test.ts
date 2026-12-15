import { describe, expect, it } from 'vitest';
import { IMG_H, IMG_W, makeGeometry, pieceId } from '../catArt';
import {
  adoptUnions,
  clusterLinks,
  clusterMembers,
  countClusters,
  dragItems,
  findRoot,
  freshParents,
  JIGSAW_BOARD_H,
  JIGSAW_BOARD_W,
  jigsawPercent,
  lockAll,
  resolveDrop,
  scatterNodes,
  solvedPosition,
  withDropSettled,
  withMatesFollowing,
  withRemoteDrag,
  withRemoteDrop,
  type PieceFlowNode,
} from './jigsawLib';

const g = makeGeometry(2, 2);
const picture = { id: 'cat', name: 'Cat', art: 'cat' as const };

function piece(row: number, col: number, x: number, y: number): PieceFlowNode {
  return {
    id: pieceId(row, col),
    type: 'piece',
    position: { x, y },
    width: g.pieceW,
    height: g.pieceH,
    data: { row, col, rows: g.rows, cols: g.cols, art: 'cat' },
  };
}

describe('jigsaw clusters', () => {
  it('starts with every piece its own cluster', () => {
    const parents = freshParents(g);
    expect([...parents.keys()]).toEqual(['piece-0-0', 'piece-0-1', 'piece-1-0', 'piece-1-1']);
    expect(countClusters(parents)).toBe(4);
    expect(clusterLinks(parents)).toEqual([]);
  });

  it('finds roots with path compression and lists a cluster’s members', () => {
    const parents = freshParents(g);
    parents.set('piece-0-0', 'piece-0-1');
    parents.set('piece-0-1', 'piece-1-1');
    expect(findRoot(parents, 'piece-0-0')).toBe('piece-1-1');
    expect(parents.get('piece-0-0')).toBe('piece-1-1');
    expect(clusterMembers(parents, 'piece-1-1')).toEqual(['piece-0-0', 'piece-0-1', 'piece-1-1']);
    expect(countClusters(parents)).toBe(2);
    expect(clusterLinks(parents)).toEqual([
      ['piece-0-0', 'piece-1-1'],
      ['piece-0-1', 'piece-1-1'],
    ]);
  });

  it('replays a friend’s merges and counts what is left', () => {
    const parents = freshParents(g);
    expect(
      adoptUnions(parents, [
        ['piece-0-0', 'piece-0-1'],
        ['piece-1-0', 'piece-0-0'],
      ]),
    ).toBe(2);
    expect(findRoot(parents, 'piece-1-0')).toBe(findRoot(parents, 'piece-0-1'));
  });

  it('locks every piece together for the auto-solve', () => {
    const parents = freshParents(g);
    lockAll(parents);
    expect(countClusters(parents)).toBe(1);
  });

  it('reports progress from loose (0%) to one cluster (100%)', () => {
    expect(jigsawPercent(12, 12)).toBe(0);
    expect(jigsawPercent(12, 1)).toBe(100);
    expect(jigsawPercent(5, 3)).toBe(50);
    expect(jigsawPercent(1, 1)).toBe(100);
  });
});

describe('jigsaw layout', () => {
  it('scatters every piece fully inside the board', () => {
    const nodes = scatterNodes(picture, g);
    expect(nodes).toHaveLength(4);
    for (const n of nodes) {
      expect(n.position.x).toBeGreaterThanOrEqual(8);
      expect(n.position.y).toBeGreaterThanOrEqual(8);
      expect(n.position.x + g.pieceW).toBeLessThanOrEqual(JIGSAW_BOARD_W - 8);
      expect(n.position.y + g.pieceH).toBeLessThanOrEqual(JIGSAW_BOARD_H - 8);
    }
  });

  it('centres the solved picture on the board', () => {
    expect(solvedPosition(0, 0, g)).toEqual({
      x: (JIGSAW_BOARD_W - IMG_W) / 2 - g.pad,
      y: (JIGSAW_BOARD_H - IMG_H) / 2 - g.pad,
    });
    expect(solvedPosition(1, 1, g).x - solvedPosition(0, 0, g).x).toBe(g.cellW);
  });
});

describe('resolveDrop', () => {
  const far = [piece(1, 0, 900, 600), piece(1, 1, 600, 600)];

  it('snaps a piece dropped within range onto its neighbour', () => {
    const parents = freshParents(g);
    const dropped = piece(0, 1, 100 + g.cellW + 10, 105);
    const outcome = resolveDrop(dropped, [piece(0, 0, 100, 100), dropped, ...far], parents, g);
    expect(outcome).toMatchObject({
      snapped: true,
      missed: false,
      corrected: false,
      unions: [['piece-0-1', 'piece-0-0']],
    });
    expect(outcome?.pos.get('piece-0-1')).toEqual({ x: 100 + g.cellW, y: 100 });
    expect(outcome?.finalMembers.sort()).toEqual(['piece-0-0', 'piece-0-1']);
    expect([...(outcome?.fxById.values() ?? [])]).toEqual(['snap', 'snap']);
    expect(countClusters(parents)).toBe(3);
  });

  it('shakes a near miss without joining', () => {
    const parents = freshParents(g);
    const dropped = piece(0, 1, 100 + g.cellW + g.snapDist + 20, 100);
    const outcome = resolveDrop(dropped, [piece(0, 0, 100, 100), dropped, ...far], parents, g);
    expect(outcome).toMatchObject({ snapped: false, missed: true, unions: [] });
    expect([...(outcome?.fxById ?? [])]).toEqual([['piece-0-1', 'miss']]);
    expect(countClusters(parents)).toBe(4);
  });

  it('slides a cluster dropped past the edge back onto the board', () => {
    const parents = freshParents(g);
    const dropped = piece(1, 1, 1200, 100);
    const outcome = resolveDrop(
      dropped,
      [piece(0, 0, 100, 600), piece(0, 1, 400, 600), piece(1, 0, 700, 600), dropped],
      parents,
      g,
    );
    expect(outcome).toMatchObject({ snapped: false, corrected: true, missed: false });
    expect(outcome?.pos.get('piece-1-1')).toEqual({ x: JIGSAW_BOARD_W - g.pieceW, y: 100 });
  });

  it('squares up a locked cluster on the dropped piece', () => {
    const parents = freshParents(g);
    parents.set('piece-0-1', 'piece-0-0');
    const dropped = piece(0, 0, 100, 100);
    const outcome = resolveDrop(dropped, [dropped, piece(0, 1, 345, 103), ...far], parents, g);
    expect(outcome?.corrected).toBe(true);
    expect(outcome?.pos.get('piece-0-1')).toEqual({ x: 100 + g.cellW, y: 100 });
  });

  it('ignores a piece that is not on the board', () => {
    expect(resolveDrop(piece(0, 0, 0, 0), [], freshParents(g), g)).toBeNull();
  });
});

describe('jigsaw node updates', () => {
  const nodes = [piece(0, 0, 0, 0), piece(0, 1, 10, 10), piece(1, 0, 20, 20)];

  it('moves the mates of a dragged cluster, but not pieces in their own drag', () => {
    const mates = new Map([
      ['piece-0-0', { x: 0, y: 0 }],
      ['piece-0-1', { x: 10, y: 10 }],
      ['piece-1-0', { x: 20, y: 20 }],
    ]);
    const moved = withMatesFollowing(
      nodes,
      'piece-0-0',
      mates,
      { x: 5, y: 7 },
      new Set(['piece-1-0']),
    );
    expect(moved.map((n) => n.position)).toEqual([
      { x: 0, y: 0 },
      { x: 15, y: 17 },
      { x: 20, y: 20 },
    ]);
    expect(dragItems({ id: 'piece-0-0', position: { x: 5, y: 7 } }, mates, { x: 5, y: 7 })).toEqual(
      [
        ['piece-0-0', 5, 7],
        ['piece-0-1', 15, 17],
        ['piece-1-0', 25, 27],
      ],
    );
  });

  it('applies a friend’s drag, keeping the same array when nothing here moved', () => {
    expect(withRemoteDrag(nodes, [['piece-1-1', 1, 1]], new Set())).toBe(nodes);
    expect(withRemoteDrag(nodes, [['piece-0-1', 1, 2]], new Set(['piece-0-1']))).toBe(nodes);
    expect(withRemoteDrag(nodes, [['piece-0-1', 1, 2]], new Set())[1]?.position).toEqual({
      x: 1,
      y: 2,
    });
  });

  it('settles a friend’s drop and pops it only when it joined clusters', () => {
    const quiet = withRemoteDrop(nodes, [['piece-0-0', 3, 4]], false, 9);
    expect(quiet[0]).toMatchObject({ position: { x: 3, y: 4 } });
    expect(quiet[0]?.data.fx).toBeUndefined();
    const joined = withRemoteDrop(nodes, [['piece-0-0', 3, 4]], true, 9);
    expect(joined[0]?.data).toMatchObject({ fx: 'snap', fxKey: 9 });
    expect(joined[1]).toBe(nodes[1]);
  });

  it('settles our own drop with its effect', () => {
    const settled = withDropSettled(
      nodes,
      new Map([['piece-0-0', { x: 50, y: 60 }]]),
      new Map([['piece-0-1', 'miss' as const]]),
      4,
    );
    expect(settled[0]?.position).toEqual({ x: 50, y: 60 });
    expect(settled[0]?.data.fx).toBeUndefined();
    expect(settled[1]).toMatchObject({
      position: { x: 10, y: 10 },
      data: { fx: 'miss', fxKey: 4 },
    });
    expect(settled[2]).toBe(nodes[2]);
  });
});
