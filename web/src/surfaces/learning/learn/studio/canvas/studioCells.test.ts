import { describe, expect, it } from 'vitest';
import {
  cellAtPoint,
  cellOccupant,
  snapNodeToRect,
  swapNodeRects,
  type StudioCell,
} from './studioCells';

const cells: StudioCell[] = [
  { id: 'problem', rect: { x: 0, y: 0, w: 300, h: 600 } },
  { id: 'workspace', rect: { x: 310, y: 0, w: 600, h: 600 } },
];

describe('cellAtPoint', () => {
  it('returns the cell containing the point', () => {
    expect(cellAtPoint(cells, 150, 300)).toBe('problem');
    expect(cellAtPoint(cells, 400, 10)).toBe('workspace');
  });

  it('treats cell edges as inside', () => {
    expect(cellAtPoint(cells, 300, 600)).toBe('problem');
    expect(cellAtPoint(cells, 310, 0)).toBe('workspace');
  });

  it('returns null in gaps and outside the mosaic', () => {
    expect(cellAtPoint(cells, 305, 300)).toBeNull();
    expect(cellAtPoint(cells, -10, 20)).toBeNull();
    expect(cellAtPoint(cells, 1000, 1000)).toBeNull();
  });
});

describe('swapNodeRects', () => {
  const nodes = [
    { id: 'problem', position: { x: 0, y: 0 }, width: 300, height: 600 },
    { id: 'workspace', position: { x: 310, y: 0 }, width: 600, height: 600 },
    { id: 'design-mermaid', position: { x: 0, y: 610 }, width: 910, height: 200 },
  ];

  it('swaps geometry between the dragged node and the target occupant', () => {
    // Dragged 'problem' currently sits mid-drag somewhere else; its start rect
    // is what the displaced occupant should receive.
    const startRect = { x: 0, y: 0, w: 300, h: 600 };
    const swapped = swapNodeRects(nodes, 'problem', 'workspace', startRect);
    const problem = swapped.find((n) => n.id === 'problem')!;
    const workspace = swapped.find((n) => n.id === 'workspace')!;
    expect(problem.position).toEqual({ x: 310, y: 0 });
    expect(problem.width).toBe(600);
    expect(problem.height).toBe(600);
    expect(workspace.position).toEqual({ x: 0, y: 0 });
    expect(workspace.width).toBe(300);
    expect(workspace.height).toBe(600);
  });

  it('leaves bystanders untouched', () => {
    const swapped = swapNodeRects(nodes, 'problem', 'workspace', {
      x: 0,
      y: 0,
      w: 300,
      h: 600,
    });
    expect(swapped.find((n) => n.id === 'design-mermaid')).toEqual(nodes[2]);
  });

  it('no-ops when the target is missing or is the dragged node itself', () => {
    const rect = { x: 0, y: 0, w: 300, h: 600 };
    expect(swapNodeRects(nodes, 'problem', 'problem', rect)).toBe(nodes);
    expect(swapNodeRects(nodes, 'problem', 'ghost', rect)).toBe(nodes);
  });
});

describe('cellOccupant', () => {
  const nodes = [
    { id: 'a', position: { x: 0, y: 0 }, width: 300, height: 600 },
    { id: 'b', position: { x: 310, y: 0 }, width: 600, height: 600 },
  ];

  it('finds the node whose center sits in the rect', () => {
    expect(cellOccupant(nodes, { x: 0, y: 0, w: 300, h: 600 }, 'b')?.id).toBe('a');
    expect(cellOccupant(nodes, { x: 310, y: 0, w: 600, h: 600 }, 'a')?.id).toBe('b');
  });

  it('excludes the dragged node itself', () => {
    expect(cellOccupant(nodes, { x: 0, y: 0, w: 300, h: 600 }, 'a')).toBeNull();
  });

  it('returns null for an empty cell', () => {
    expect(cellOccupant(nodes, { x: 0, y: 700, w: 900, h: 200 }, 'a')).toBeNull();
  });

  it('uses the occupant’s current geometry, not its home cell', () => {
    const moved = [{ id: 'a', position: { x: 400, y: 100 }, width: 100, height: 100 }];
    expect(cellOccupant(moved, { x: 310, y: 0, w: 600, h: 600 }, 'z')?.id).toBe('a');
    expect(cellOccupant(moved, { x: 0, y: 0, w: 300, h: 600 }, 'z')).toBeNull();
  });
});

describe('snapNodeToRect', () => {
  it('snaps only the target node to the cell rect', () => {
    const nodes = [
      { id: 'a', position: { x: 5, y: 5 }, width: 100, height: 100 },
      { id: 'b', position: { x: 310, y: 0 }, width: 600, height: 600 },
    ];
    const snapped = snapNodeToRect(nodes, 'a', { x: 0, y: 700, w: 900, h: 200 });
    expect(snapped.find((n) => n.id === 'a')).toEqual({
      id: 'a',
      position: { x: 0, y: 700 },
      width: 900,
      height: 200,
    });
    expect(snapped.find((n) => n.id === 'b')).toEqual(nodes[1]);
  });
});
