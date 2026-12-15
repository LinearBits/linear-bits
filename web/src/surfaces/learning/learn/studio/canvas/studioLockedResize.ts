import type { Node, NodeChange, NodeDimensionChange, NodePositionChange } from '@xyflow/react';
import type { BentoDir, BentoRect } from './studioBento';

const LOCKED_SPINE_MIN = 120;

/** Changes that carry a node id (excludes `add`, which only has `item`). */
type NodeChangeWithId = Extract<NodeChange<Node>, { id: string }>;
/** Partner nudges are only dimension/position writes. */
export type SpineNudgeChange = NodeDimensionChange | NodePositionChange;

function isSpineSideId(id: string): boolean {
  return id === 'problem';
}

function nodeSize(node: Node): { w: number; h: number } {
  return {
    w: node.width ?? node.measured?.width ?? 0,
    h: node.height ?? node.measured?.height ?? 0,
  };
}

function changeId(change: NodeChange<Node>): string | undefined {
  return 'id' in change ? change.id : undefined;
}

function applyNodeChangesLocal(node: Node, changes: NodeChange<Node>[]): Node {
  let next: Node = { ...node, position: { ...node.position } };
  for (const change of changes) {
    if (changeId(change) !== node.id) continue;
    if (change.type === 'dimensions' && change.dimensions) {
      next = {
        ...next,
        width: change.dimensions.width,
        height: change.dimensions.height,
      };
    }
    if (change.type === 'position' && change.position) {
      next = { ...next, position: { ...change.position } };
    }
  }
  return next;
}

function activelyResizingIds(changes: NodeChange<Node>[]): Set<string> {
  return new Set(
    changes
      .filter(
        (change): change is NodeDimensionChange =>
          change.type === 'dimensions' && change.resizing === true,
      )
      .map((change) => change.id),
  );
}

function pushDimensions(
  nudges: SpineNudgeChange[],
  id: string,
  width: number,
  height: number,
  skipIds: ReadonlySet<string>,
) {
  if (skipIds.has(id)) return;
  nudges.push({
    id,
    type: 'dimensions',
    dimensions: { width, height },
  });
}

function pushPosition(
  nudges: SpineNudgeChange[],
  id: string,
  x: number,
  y: number,
  skipIds: ReadonlySet<string>,
) {
  if (skipIds.has(id)) return;
  nudges.push({
    id,
    type: 'position',
    position: { x, y },
  });
}

/**
 * After a locked spine resize, nudge the partner so the shared seam stays flush.
 * Never emits dimension/position changes for a node that is actively
 * `resizing: true` (avoids fighting NodeResizer mid-gesture).
 */
export function lockedSpinePartnerNudge(
  nodes: Node[],
  changes: NodeChange<Node>[],
  axis: BentoDir,
): SpineNudgeChange[] {
  const dimIds = new Set(
    changes
      .filter(
        (c): c is Extract<NodeChangeWithId, { type: 'dimensions' }> => c.type === 'dimensions',
      )
      .map((c) => c.id),
  );
  const side = nodes.find((n) => isSpineSideId(n.id));
  const ws = nodes.find((n) => n.id === 'workspace');
  if (!side || !ws) return [];
  if (!dimIds.has(side.id) && !dimIds.has('workspace')) return [];

  const skipIds = activelyResizingIds(changes);
  const side0 = nodeSize(side);
  const ws0 = nodeSize(ws);
  if (side0.w <= 0 || side0.h <= 0 || ws0.w <= 0 || ws0.h <= 0) return [];

  const sideNext = applyNodeChangesLocal(side, changes);
  const wsNext = applyNodeChangesLocal(ws, changes);
  const sideN = nodeSize(sideNext);
  const wsN = nodeSize(wsNext);
  if (sideN.w <= 0 || sideN.h <= 0 || wsN.w <= 0 || wsN.h <= 0) return [];

  const sideDriven = dimIds.has(side.id);
  const wsDriven = dimIds.has('workspace');
  const nudges: SpineNudgeChange[] = [];

  if (axis === 'TB') {
    let stackTop = Math.min(side.position.y, ws.position.y);
    let stackBottom = Math.max(side.position.y + side0.h, ws.position.y + ws0.h);
    // Outer-edge drags may grow/shrink the stack; seam drags steal from the partner.
    if (sideDriven && !wsDriven && sideNext.position.y !== side.position.y) {
      stackTop = sideNext.position.y;
    }
    if (wsDriven && !sideDriven && wsNext.position.y === ws.position.y) {
      stackBottom = wsNext.position.y + wsN.h;
    }
    const span = stackBottom - stackTop;
    if (span < LOCKED_SPINE_MIN * 2) return [];

    let seam: number;
    if (sideDriven && !wsDriven) {
      seam = sideNext.position.y + sideN.h;
    } else {
      seam = wsNext.position.y;
    }
    seam = Math.min(stackBottom - LOCKED_SPINE_MIN, Math.max(stackTop + LOCKED_SPINE_MIN, seam));

    const nextSideH = Math.round(seam - sideNext.position.y);
    const nextWsY = Math.round(seam);
    const nextWsH = Math.round(stackBottom - seam);
    const widthDriver = sideDriven ? sideN.w : wsN.w;
    const xDriver = sideDriven ? sideNext.position.x : wsNext.position.x;
    const nextW = Math.round(widthDriver);

    if (nextSideH !== Math.round(sideN.h) || nextW !== Math.round(sideN.w)) {
      pushDimensions(nudges, side.id, nextW, nextSideH, skipIds);
    }
    if (xDriver !== sideNext.position.x) {
      pushPosition(nudges, side.id, xDriver, sideNext.position.y, skipIds);
    }
    if (nextWsY !== wsNext.position.y || xDriver !== wsNext.position.x) {
      pushPosition(nudges, 'workspace', xDriver, nextWsY, skipIds);
    }
    if (nextWsH !== Math.round(wsN.h) || nextW !== Math.round(wsN.w)) {
      pushDimensions(nudges, 'workspace', nextW, nextWsH, skipIds);
    }
    return nudges;
  }

  let stackLeft = Math.min(side.position.x, ws.position.x);
  let stackRight = Math.max(side.position.x + side0.w, ws.position.x + ws0.w);
  if (sideDriven && !wsDriven && sideNext.position.x !== side.position.x) {
    stackLeft = sideNext.position.x;
  }
  if (wsDriven && !sideDriven && wsNext.position.x === ws.position.x) {
    stackRight = wsNext.position.x + wsN.w;
  }
  const span = stackRight - stackLeft;
  if (span < LOCKED_SPINE_MIN * 2) return [];

  let seam: number;
  if (sideDriven && !wsDriven) {
    seam = sideNext.position.x + sideN.w;
  } else {
    seam = wsNext.position.x;
  }
  seam = Math.min(stackRight - LOCKED_SPINE_MIN, Math.max(stackLeft + LOCKED_SPINE_MIN, seam));

  const nextSideW = Math.round(seam - sideNext.position.x);
  const nextWsX = Math.round(seam);
  const nextWsW = Math.round(stackRight - seam);
  const heightDriver = sideDriven ? sideN.h : wsN.h;
  const yDriver = sideDriven ? sideNext.position.y : wsNext.position.y;
  const nextH = Math.round(heightDriver);

  if (nextSideW !== Math.round(sideN.w) || nextH !== Math.round(sideN.h)) {
    pushDimensions(nudges, side.id, nextSideW, nextH, skipIds);
  }
  if (yDriver !== sideNext.position.y) {
    pushPosition(nudges, side.id, sideNext.position.x, yDriver, skipIds);
  }
  if (nextWsX !== wsNext.position.x || yDriver !== wsNext.position.y) {
    pushPosition(nudges, 'workspace', nextWsX, yDriver, skipIds);
  }
  if (nextWsW !== Math.round(wsN.w) || nextH !== Math.round(wsN.h)) {
    pushDimensions(nudges, 'workspace', nextWsW, nextH, skipIds);
  }
  return nudges;
}

/** Apply pending changes, then return spine rects for cell-home sync. */
export function spineRectsAfterChanges(
  nodes: Node[],
  changes: NodeChange<Node>[],
): { sideId: string; side: BentoRect; workspace: BentoRect } | null {
  const side = nodes.find((n) => isSpineSideId(n.id));
  const ws = nodes.find((n) => n.id === 'workspace');
  if (!side || !ws) return null;
  const sideNext = applyNodeChangesLocal(side, changes);
  const wsNext = applyNodeChangesLocal(ws, changes);
  const sideN = nodeSize(sideNext);
  const wsN = nodeSize(wsNext);
  if (sideN.w <= 0 || sideN.h <= 0 || wsN.w <= 0 || wsN.h <= 0) return null;
  return {
    sideId: side.id,
    side: {
      x: sideNext.position.x,
      y: sideNext.position.y,
      w: sideN.w,
      h: sideN.h,
    },
    workspace: {
      x: wsNext.position.x,
      y: wsNext.position.y,
      w: wsN.w,
      h: wsN.h,
    },
  };
}
