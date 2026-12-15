import type { NodePositionChange } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { nodeBox, type NodeBox } from './nodeBounds';

/**
 * Smart alignment guides — the "magnetic" drag experience.
 *
 * While a single node is dragged we compare its six anchors (left / centerX /
 * right and top / centerY / bottom) against every other node's anchors. When an
 * anchor lands within `distance` flow-units of another, the drag snaps to it and
 * one guide per axis is emitted. The guide spans every node that shares the
 * snapped line, so a column of three aligned cards reads as one rule.
 */

type GuideKind = 'edge' | 'center';

/** A vertical guide is a fixed x spanning [y1,y2]; horizontal is a fixed y spanning [x1,x2]. */
export interface AlignmentGuides {
  vertical: { x: number; y1: number; y2: number; kind?: GuideKind }[];
  horizontal: { y: number; x1: number; x2: number; kind?: GuideKind }[];
}

export interface HelperLineResult {
  /** Snapped x for the dragged node, if a vertical guide was hit. */
  x?: number;
  /** Snapped y for the dragged node, if a horizontal guide was hit. */
  y?: number;
  guides: AlignmentGuides;
}

/** How far a guide runs past the outermost aligned node, in flow units. */
const GUIDE_OVERSHOOT = 16;
/** Anchors closer than this are treated as sharing the snapped line. */
const SAME_LINE_EPS = 0.5;

interface AxisHit {
  diff: number;
  /** Snapped top-left coordinate for the dragged node on this axis. */
  snapped: number;
  /** Flow coordinate of the guide line. */
  line: number;
  kind: GuideKind;
}

function sharesLine(box: NodeBox, axis: 'x' | 'y', line: number): boolean {
  if (axis === 'x') {
    return (
      Math.abs(box.left - line) < SAME_LINE_EPS ||
      Math.abs(box.cx - line) < SAME_LINE_EPS ||
      Math.abs(box.right - line) < SAME_LINE_EPS
    );
  }
  return (
    Math.abs(box.top - line) < SAME_LINE_EPS ||
    Math.abs(box.cy - line) < SAME_LINE_EPS ||
    Math.abs(box.bottom - line) < SAME_LINE_EPS
  );
}

/**
 * Compute snapped position + guide segments for a dragging position change.
 * `nodes` is the full node list (the dragged node included); only unlocked,
 * visible, non-self nodes are used as snap targets.
 */
export function getHelperLines(
  change: NodePositionChange,
  nodes: PanelFlowNode[],
  distance = 5,
): HelperLineResult {
  const result: HelperLineResult = { guides: { vertical: [], horizontal: [] } };
  const pos = change.position;
  if (!pos) return result;
  const dragged = nodes.find((n) => n.id === change.id);
  if (!dragged) return result;

  const d = nodeBox(dragged, pos);
  const targets = nodes
    .filter((n) => n.id !== change.id && !n.data?.locked && !n.hidden)
    .map((n) => nodeBox(n));

  let hitX: AxisHit | null = null;
  let hitY: AxisHit | null = null;
  let bestX = distance;
  let bestY = distance;

  // Scalar comparisons (no per-target tuple arrays) — this runs per pointermove.
  const tryX = (da: number, ta: number, snapped: number, kind: GuideKind) => {
    const diff = Math.abs(da - ta);
    if (diff < bestX) {
      bestX = diff;
      hitX = { diff, snapped, line: ta, kind };
    }
  };
  const tryY = (da: number, ta: number, snapped: number, kind: GuideKind) => {
    const diff = Math.abs(da - ta);
    if (diff < bestY) {
      bestY = diff;
      hitY = { diff, snapped, line: ta, kind };
    }
  };

  for (const t of targets) {
    tryX(d.left, t.left, t.left, 'edge');
    tryX(d.left, t.right, t.right, 'edge');
    tryX(d.cx, t.cx, t.cx - d.w / 2, 'center');
    tryX(d.right, t.right, t.right - d.w, 'edge');
    tryX(d.right, t.left, t.left - d.w, 'edge');

    tryY(d.top, t.top, t.top, 'edge');
    tryY(d.top, t.bottom, t.bottom, 'edge');
    tryY(d.cy, t.cy, t.cy - d.h / 2, 'center');
    tryY(d.bottom, t.bottom, t.bottom - d.h, 'edge');
    tryY(d.bottom, t.top, t.top - d.h, 'edge');
  }

  const vx = hitX as AxisHit | null;
  const hy = hitY as AxisHit | null;
  const snappedBox = nodeBox(dragged, { x: vx?.snapped ?? pos.x, y: hy?.snapped ?? pos.y });

  if (vx) {
    result.x = vx.snapped;
    let minY = snappedBox.top;
    let maxY = snappedBox.bottom;
    for (const t of targets) {
      if (sharesLine(t, 'x', vx.line)) {
        if (t.top < minY) minY = t.top;
        if (t.bottom > maxY) maxY = t.bottom;
      }
    }
    result.guides.vertical = [
      {
        x: vx.line,
        y1: minY - GUIDE_OVERSHOOT,
        y2: maxY + GUIDE_OVERSHOOT,
        kind: vx.kind,
      },
    ];
  }
  if (hy) {
    result.y = hy.snapped;
    let minX = snappedBox.left;
    let maxX = snappedBox.right;
    for (const t of targets) {
      if (sharesLine(t, 'y', hy.line)) {
        if (t.left < minX) minX = t.left;
        if (t.right > maxX) maxX = t.right;
      }
    }
    result.guides.horizontal = [
      {
        y: hy.line,
        x1: minX - GUIDE_OVERSHOOT,
        x2: maxX + GUIDE_OVERSHOOT,
        kind: hy.kind,
      },
    ];
  }

  return result;
}
