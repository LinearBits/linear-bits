import { describe, expect, it } from 'vitest';
import { Position } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import {
  PROBLEM_BOARD_ZOOM,
  STUDIO_STAGE_KINDS,
  isDockedProblemBoard,
  isProblemBoard,
  layoutStudioCanvas,
  layoutVisualizeCanvas,
} from './layoutAlgorithms';

/** Minimal panel node — id doubles as kind so classification reads `data.kind`. */
function node(kind: string): PanelFlowNode {
  return {
    id: kind,
    type: 'panel',
    position: { x: 0, y: 0 },
    data: { kind, title: kind },
  } as PanelFlowNode;
}

function byId(nodes: PanelFlowNode[]): Record<string, PanelFlowNode> {
  return Object.fromEntries(nodes.map((n) => [n.id, n]));
}

describe('STUDIO_STAGE_KINDS', () => {
  it('classifies the spine practice stages as stages, not rail panels', () => {
    for (const kind of ['run', 'practice', 'build']) {
      expect(STUDIO_STAGE_KINDS.has(kind), `${kind} should be a studio stage`).toBe(true);
    }
  });

  it('leaves reference/progress panels as rail (non-stage) kinds', () => {
    for (const kind of ['pattern', 'mastery', 'notes']) {
      expect(STUDIO_STAGE_KINDS.has(kind), `${kind} should stay a rail panel`).toBe(false);
    }
  });
});

describe('layoutStudioCanvas', () => {
  it('returns the input unchanged when there are no nodes', () => {
    expect(layoutStudioCanvas([])).toEqual([]);
  });

  it('splits stages into the stage column and everything else into the left rail', () => {
    // `mastery` is a rail panel; the spine stages land in the stage column.
    const out = byId(layoutStudioCanvas([node('mastery'), node('build'), node('run')], 'TB'));

    const railX = out.mastery!.position.x;
    // Every stage sits to the right of the rail…
    expect(out.build!.position.x).toBeGreaterThan(railX);
    expect(out.run!.position.x).toBeGreaterThan(railX);
    // …in a single shared column, stacked top-to-bottom in input order.
    expect(out.run!.position.x).toBe(out.build!.position.x);
    expect(out.run!.position.y).toBeGreaterThan(out.build!.position.y);
  });

  it('stacks the stage column top-to-bottom for dir=TB', () => {
    const out = byId(layoutStudioCanvas([node('code'), node('viz')], 'TB'));
    // Same column, increasing y.
    expect(out.viz!.position.x).toBe(out.code!.position.x);
    expect(out.viz!.position.y).toBeGreaterThan(out.code!.position.y);
    // TB stages use vertical (stack) handles.
    expect(out.code!.sourcePosition).toBe(Position.Bottom);
    expect(out.code!.targetPosition).toBe(Position.Top);
  });

  it('flows the stage column left-to-right for dir=LR', () => {
    const out = byId(layoutStudioCanvas([node('code'), node('viz')], 'LR'));
    // Same row, increasing x.
    expect(out.viz!.position.y).toBe(out.code!.position.y);
    expect(out.viz!.position.x).toBeGreaterThan(out.code!.position.x);
    // LR stages use horizontal (row) handles.
    expect(out.code!.sourcePosition).toBe(Position.Right);
    expect(out.code!.targetPosition).toBe(Position.Left);
  });
});

describe('problem board', () => {
  const viewport = { width: 1172, height: 599 };

  it('recognizes only problem + code canvases', () => {
    expect(isProblemBoard([node('problem'), node('code')])).toBe(true);
    expect(isProblemBoard([node('problem'), node('viz'), node('code')])).toBe(false);
    expect(isProblemBoard([node('problem')])).toBe(false);
    expect(isProblemBoard([node('problem'), node('code'), node('notes')])).toBe(false);
  });

  it('docks problem and code studio side by side at full height', () => {
    const out = byId(layoutVisualizeCanvas([node('code'), node('problem')], { viewport }));
    const { problem, code } = out;
    // Laid out in flow units so the pinned zoom still fills the pane.
    const boardW = Math.round(viewport.width / PROBLEM_BOARD_ZOOM);
    const boardH = Math.round(viewport.height / PROBLEM_BOARD_ZOOM);
    expect(problem!.position).toEqual({ x: 12, y: 12 });
    expect(code!.position).toEqual({ x: 12 + problem!.width! + 12, y: 12 });
    expect(code!.position.x + code!.width!).toBe(boardW - 12);
    expect(problem!.height).toBe(boardH - 24);
    expect(code!.height).toBe(boardH - 24);
    expect(problem!.width!).toBeLessThanOrEqual(code!.width!);
    expect(Object.values(out).every((n) => n.data.snapFill)).toBe(true);
  });

  it('stops docking once a piece was moved by hand, and tiling re-docks it', () => {
    const moved = { ...node('code'), data: { kind: 'code', title: 'code', freeform: true } };
    expect(isDockedProblemBoard([node('problem'), node('code')])).toBe(true);
    expect(isDockedProblemBoard([node('problem'), moved])).toBe(false);
    const tiled = layoutVisualizeCanvas([node('problem'), moved], { viewport });
    expect(isDockedProblemBoard(tiled)).toBe(true);
  });
});
