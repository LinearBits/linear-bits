import { Position } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { resolvePanelKind } from '@/core/panelAliases';
import type { LayoutVisualizeOptions } from '@/lib/canvas/layoutPrefs';
import { SPINE_ORDER } from '@/lib/canvas/studioTabs';
import {
  CANVAS_MARGIN,
  CANVAS_NODE_SEP,
  MIN_VIEWPORT_HEIGHT,
  NODE_W,
  layoutEstimate,
  layoutHeight,
} from '../tokens';

export type LayoutDir = 'TB' | 'LR';

const nodeW = (n: PanelFlowNode) => n.width ?? layoutEstimate(n.data.kind ?? n.id).w;
const nodeH = (n: PanelFlowNode) => layoutHeight(n.data.kind ?? n.id, n.id, n.height);

const stackHandles = (n: PanelFlowNode) => ({
  ...n,
  sourcePosition: Position.Bottom,
  targetPosition: Position.Top,
});

const rowHandles = (n: PanelFlowNode) => ({
  ...n,
  sourcePosition: Position.Right,
  targetPosition: Position.Left,
});

function findKind(nodes: PanelFlowNode[], kind: string) {
  return nodes.find((n) => n.id === kind || n.data.kind === kind);
}

/**
 * The problem node hosts the animation inside its Brief, so the board is just
 * problem + Code Studio.
 */
const PROBLEM_BOARD_KINDS = ['problem', 'code'] as const;
const BOARD_GAP = 12;
/** Share of the board width given to the problem column (it carries the animation). */
const BOARD_PROBLEM_SHARE = 0.42;
/** Readable measure for the problem column (flow units), never past half the board. */
const BOARD_PROBLEM_MIN_W = 420;
const BOARD_PROBLEM_MAX_W = 720;
/**
 * Viewport zoom the docked problem board renders at. The board is laid out at
 * `viewport / zoom` flow units so it still fills the pane, with more of each
 * panel's content visible.
 */
export const PROBLEM_BOARD_ZOOM = 0.8;

function problemBoardPieces(nodes: PanelFlowNode[]): PanelFlowNode[] {
  return PROBLEM_BOARD_KINDS.map((kind) => findKind(nodes, kind)).filter(
    (n): n is PanelFlowNode => !!n,
  );
}

/** The canvas holds only the split problem pieces (problem + code), both of them. */
export function isProblemBoard(nodes: PanelFlowNode[]): boolean {
  if (nodes.length !== 2) return false;
  let hasProblem = false;
  let hasCode = false;
  for (let i = 0; i < 2; i++) {
    const n = nodes[i]!;
    const kind = n.data?.kind ?? n.id;
    if (kind === 'problem') hasProblem = true;
    else if (kind === 'code') hasCode = true;
    else if (kind === 'workbench') return false;
  }
  return hasProblem && hasCode;
}

/** A problem board still tiled to the pane — no piece has been moved by hand. */
export function isDockedProblemBoard(nodes: PanelFlowNode[]): boolean {
  return isProblemBoard(nodes) && !nodes.some((n) => n.data.freeform);
}

/**
 * Docks the problem pieces into the viewport side by side: the problem (brief +
 * animation) on the left, Code Studio filling the right.
 */
function layoutProblemBoard(
  pieces: PanelFlowNode[],
  vp: { width: number; height: number },
): PanelFlowNode[] {
  const gap = BOARD_GAP;
  const innerW = Math.max(1, Math.round(vp.width / PROBLEM_BOARD_ZOOM) - gap * 2);
  const innerH = Math.max(1, Math.round(vp.height / PROBLEM_BOARD_ZOOM) - gap * 2);
  const problem = findKind(pieces, 'problem');
  const code = findKind(pieces, 'code');
  const splitW = innerW - gap;
  const leftW = Math.round(
    Math.min(
      splitW / 2,
      Math.max(BOARD_PROBLEM_MIN_W, Math.min(BOARD_PROBLEM_MAX_W, splitW * BOARD_PROBLEM_SHARE)),
    ),
  );
  const filled = ({
    data: { freeform: _freeform, ...data },
    ...n
  }: PanelFlowNode): PanelFlowNode => ({
    ...n,
    data: { ...data, snapFill: true },
  });

  const positioned: PanelFlowNode[] = [];
  if (problem) {
    positioned.push(
      rowHandles(
        filled({ ...problem, position: { x: gap, y: gap }, width: leftW, height: innerH }),
      ),
    );
  }
  if (code) {
    positioned.push(
      rowHandles(
        filled({
          ...code,
          position: { x: gap + leftW + gap, y: gap },
          width: Math.max(1, innerW - leftW - gap),
          height: innerH,
        }),
      ),
    );
  }
  return positioned;
}

/** Visualize mode: unified workbench fills the viewport; optional panels lay out to the right. */
export function layoutVisualizeCanvas(
  nodes: PanelFlowNode[],
  options?: LayoutVisualizeOptions,
): PanelFlowNode[] {
  if (nodes.length === 0) return nodes;

  const vp = options?.viewport;
  const workbench = findKind(nodes, 'workbench');
  const rest = nodes.filter((n) => n !== workbench);

  if (vp && isProblemBoard(nodes)) return layoutProblemBoard(problemBoardPieces(nodes), vp);

  const colX = CANVAS_MARGIN;
  const colY = CANVAS_MARGIN;

  // A lone workbench is the dashboard: it fills the viewport the way the
  // interview console fills its board, instead of floating in a graph margin.
  if (workbench && vp && rest.length === 0) {
    return [
      rowHandles({
        ...workbench,
        position: { x: 0, y: 0 },
        width: Math.max(1, Math.round(vp.width)),
        height: Math.max(1, Math.round(vp.height)),
      }),
    ];
  }

  if (workbench && vp) {
    const availW = Math.max(NODE_W * 2, vp.width - CANVAS_MARGIN * 2);
    const availH = Math.max(MIN_VIEWPORT_HEIGHT, vp.height - CANVAS_MARGIN * 2);
    const wbH = Math.max(availH, nodeH(workbench));
    const positioned: PanelFlowNode[] = [
      rowHandles({
        ...workbench,
        position: { x: colX, y: colY },
        width: availW,
        height: wbH,
      }),
    ];

    let x = colX + availW + CANVAS_NODE_SEP;
    for (const n of rest) {
      positioned.push(
        rowHandles({
          ...n,
          position: { x, y: colY + Math.max(0, (wbH - nodeH(n)) / 2) },
        }),
      );
      x += nodeW(n) + CANVAS_NODE_SEP;
    }
    return positioned;
  }

  if (workbench) {
    const wbH = nodeH(workbench);
    const positioned: PanelFlowNode[] = [
      rowHandles({
        ...workbench,
        position: { x: colX, y: colY },
        width: nodeW(workbench),
        height: wbH,
      }),
    ];
    let x = colX + nodeW(workbench) + CANVAS_NODE_SEP;
    for (const n of rest) {
      positioned.push(
        rowHandles({
          ...n,
          position: { x, y: colY + Math.max(0, (wbH - nodeH(n)) / 2) },
        }),
      );
      x += nodeW(n) + CANVAS_NODE_SEP;
    }
    return positioned;
  }

  let rx = CANVAS_MARGIN;
  let rH = 0;
  const heights = new Map<string, number>();
  for (const n of nodes) {
    const h = nodeH(n);
    heights.set(n.id, h);
    if (h > rH) rH = h;
  }
  return nodes.map((n) => {
    const h = heights.get(n.id) ?? nodeH(n);
    const pos = { x: rx, y: CANVAS_MARGIN + Math.max(0, (rH - h) / 2) };
    rx += nodeW(n) + CANVAS_NODE_SEP;
    return rowHandles({ ...n, position: pos });
  });
}

/**
 * Studio mode: a docked "IDE" arrangement — a left rail of reference/practice
 * panels beside a stage column of the animation board + Code Studio. Honors
 * `dir`: TB stacks the stage top-to-bottom (animation over code), LR flows the
 * stage left-to-right. Used by the Learning Studio problem canvas.
 */
/**
 * Kinds that occupy the studio "stage" column (the full IDE surface) rather than
 * the left reference rail. The canonical learning-spine stages are derived from
 * {@link SPINE_ORDER} (overview → run → quiz) so a
 * new spine stage is classified here automatically instead of silently drifting
 * into the rail; the remaining entries are the non-spine board/practice surfaces.
 *
 * Legacy kinds are matched via {@link resolvePanelKind}, so a saved board that
 * still carries `practice`/`typing`/`recall` stays on the stage.
 */
export const STUDIO_STAGE_KINDS = new Set<string>([
  ...SPINE_ORDER,
  'viz',
  'design-board',
  'code',
  'cases',
  'simulate',
  'workbench',
  'whiteboard',
  'scratch',
  // reassemble / recall / typing / assemble collapse via PANEL_KIND_ALIASES.
  // Left the spine when it split into run + reflect; saved boards still carry it.
  'practice',
  // `build` is no longer a spine stage (split into run + practice) but stays a
  // full stage surface for any board that still carries a legacy build node.
  'build',
  'copy',
  'collab-code',
]);

function isStudioStage(n: PanelFlowNode): boolean {
  const kind = n.data.kind ?? n.id;
  return STUDIO_STAGE_KINDS.has(kind) || STUDIO_STAGE_KINDS.has(resolvePanelKind(kind));
}

export function layoutStudioCanvas(nodes: PanelFlowNode[], dir: LayoutDir = 'TB'): PanelFlowNode[] {
  if (nodes.length === 0) return nodes;
  const rail: PanelFlowNode[] = [];
  const stage: PanelFlowNode[] = [];
  for (const n of nodes) {
    if (isStudioStage(n)) stage.push(n);
    else rail.push(n);
  }
  const gap = CANVAS_NODE_SEP;
  const x0 = CANVAS_MARGIN;
  const y0 = CANVAS_MARGIN;
  const positioned: PanelFlowNode[] = [];

  // Left rail: reference/practice panels stacked vertically.
  let railW = 0;
  for (const n of rail) {
    const w = nodeW(n);
    if (w > railW) railW = w;
  }
  let ry = y0;
  for (const n of rail) {
    positioned.push(stackHandles({ ...n, position: { x: x0, y: ry } }));
    ry += nodeH(n) + gap;
  }

  const stageX = rail.length ? x0 + railW + gap : x0;
  if (dir === 'LR') {
    let sx = stageX;
    for (const n of stage) {
      positioned.push(rowHandles({ ...n, position: { x: sx, y: y0 } }));
      sx += nodeW(n) + gap;
    }
  } else {
    let sy = y0;
    for (const n of stage) {
      positioned.push(stackHandles({ ...n, position: { x: stageX, y: sy } }));
      sy += nodeH(n) + gap;
    }
  }

  return positioned;
}
