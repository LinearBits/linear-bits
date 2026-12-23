/**
 * Pure geometry, viewport, edge routing, and badge resolution helpers for GraphBoard.
 */
export type NodeBadgeTone = 'accent' | 'good' | 'warn' | 'muted' | 'clash' | 'info';

export interface NodeBadgeData {
  text: string | number;
  tone?: NodeBadgeTone;
  tooltip?: string;
}

export type NodeBadgeProp = NodeBadgeData | string | number | null | undefined;

export type GraphEdgeTone = 'active' | 'clash' | 'good' | 'warn';

export interface GraphViewport {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GraphBoardIds {
  arrowId: string;
  arrowHotId: string;
  arrowGoodId: string;
  arrowClashId: string;
  edgeGlowId: string;
  nodeHaloGlowId: string;
  haloAnimName: string;
}

export interface ComputedEdge {
  key: string;
  v: number;
  u: number;
  pathD: string;
  labelPos: { x: number; y: number };
  hot: boolean;
  baseStroke: string;
  markerId: string | undefined;
  labelText: string | number | undefined;
}

/** Character width estimate for edge-label badge bounds calculation. */
export const EDGE_LABEL_CHAR_PX = 8;

const isSameEdge = (e: [number, number], v: number, u: number) =>
  (e[0] === v && e[1] === u) || (e[0] === u && e[1] === v);

function edgeKey(v: number, u: number, directed: boolean): string {
  return directed ? `${v}->${u}` : `${Math.min(u, v)}-${Math.max(u, v)}`;
}

export function createGraphBoardIds(rawUid: string): GraphBoardIds {
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    arrowId: `gb-arrow-${uid}`,
    arrowHotId: `gb-arrow-hot-${uid}`,
    arrowGoodId: `gb-arrow-good-${uid}`,
    arrowClashId: `gb-arrow-clash-${uid}`,
    edgeGlowId: `gb-edge-glow-${uid}`,
    nodeHaloGlowId: `gb-node-halo-glow-${uid}`,
    haloAnimName: `gbHaloBreathe-${uid}`,
  };
}

/**
 * Calculates a viewport bounding box that guarantees nodes, badges, curved arcs,
 * and edge labels are never clipped by the SVG boundary.
 */
export function computeGraphViewport(
  pos: readonly [number, number][],
  width: number,
  height: number,
  nodeRadius: number,
  hasBadges: boolean,
  hasCurves: boolean,
): GraphViewport {
  const margin = nodeRadius + (hasCurves ? 28 : 16);
  const topExtra = hasBadges ? 24 : margin;
  let x0 = 0;
  let y0 = 0;
  let x1 = width;
  let y1 = height;

  for (let i = 0; i < pos.length; i++) {
    const point = pos[i];
    if (!point) continue;
    const x = point[0];
    const y = point[1];
    if (Number.isFinite(x)) {
      const minX = Math.floor(x - margin);
      const maxX = Math.ceil(x + margin + (hasBadges ? 20 : 0));
      if (minX < x0) x0 = minX;
      if (maxX > x1) x1 = maxX;
    }
    if (Number.isFinite(y)) {
      const minY = Math.floor(y - topExtra);
      const maxY = Math.ceil(y + margin);
      if (minY < y0) y0 = minY;
      if (maxY > y1) y1 = maxY;
    }
  }

  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function resolveEdgeStroke(hot: boolean, tone: GraphEdgeTone): string {
  if (!hot) return 'var(--edge, #4b5563)';
  if (tone === 'clash') return 'var(--edge-clash, #f43f5e)';
  if (tone === 'good') return 'var(--good, #10b981)';
  if (tone === 'warn') return 'var(--warn, #f59e0b)';
  return 'var(--accent, #6366f1)';
}

function resolveEdgeMarker(
  hot: boolean,
  tone: GraphEdgeTone,
  directed: boolean,
  ids: GraphBoardIds,
): string | undefined {
  if (!directed) return undefined;
  if (!hot) return `url(#${ids.arrowId})`;
  if (tone === 'clash') return `url(#${ids.arrowClashId})`;
  if (tone === 'good') return `url(#${ids.arrowGoodId})`;
  return `url(#${ids.arrowHotId})`;
}

function buildEdgePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  nodeRadius: number,
  directed: boolean,
  isSelfLoop: boolean,
  shouldCurve: boolean,
): { pathD: string; labelPos: { x: number; y: number } } {
  if (isSelfLoop) {
    // Self-loop: curved petal over the node
    const r = nodeRadius;
    const sx = x1 - r * 0.45;
    const sy = y1 - r * 0.89;
    const ex = x1 + r * 0.45;
    const ey = y1 - r * 0.89;
    const c1x = x1 - r * 1.6;
    const c1y = y1 - r * 2.6;
    const c2x = x1 + r * 1.6;
    const c2y = y1 - r * 2.6;
    return {
      pathD: `M ${sx} ${sy} C ${c1x} ${c1y} ${c2x} ${c2y} ${ex} ${ey}`,
      labelPos: { x: x1, y: y1 - r * 2.1 },
    };
  }

  if (shouldCurve) {
    // Bidirectional pair: outward quadratic Bezier arc
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    // Normal pointing to the right of the direction vector v -> u
    const nx = -uy;
    const ny = ux;
    const bow = Math.min(26, Math.max(16, len * 0.16));
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const cx = mx + nx * bow;
    const cy = my + ny * bow;

    // Start point on node V circle pointing toward control point C
    const dvcX = cx - x1;
    const dvcY = cy - y1;
    const lvc = Math.hypot(dvcX, dvcY) || 1;
    const sx = x1 + (dvcX / lvc) * nodeRadius;
    const sy = y1 + (dvcY / lvc) * nodeRadius;

    // End point on node U circle pointing from control point C
    const dcuX = x2 - cx;
    const dcuY = y2 - cy;
    const lcu = Math.hypot(dcuX, dcuY) || 1;
    const arrowOffset = directed ? nodeRadius + 6 : nodeRadius;
    const ex = x2 - (dcuX / lcu) * arrowOffset;
    const ey = y2 - (dcuY / lcu) * arrowOffset;

    return {
      pathD: `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`,
      // Point on Quadratic Bezier at t=0.5: 0.25*sx + 0.5*cx + 0.25*ex
      labelPos: {
        x: 0.25 * sx + 0.5 * cx + 0.25 * ex,
        y: 0.25 * sy + 0.5 * cy + 0.25 * ey,
      },
    };
  }

  // Straight line
  let sx = x1;
  let sy = y1;
  let ex = x2;
  let ey = y2;
  if (directed) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    sx += ux * nodeRadius;
    sy += uy * nodeRadius;
    ex -= ux * (nodeRadius + 6);
    ey -= uy * (nodeRadius + 6);
  }
  return {
    pathD: `M ${sx} ${sy} L ${ex} ${ey}`,
    labelPos: { x: (sx + ex) / 2, y: (sy + ey) / 2 },
  };
}

export function resolveNodeBadge(badgeRaw: NodeBadgeProp): NodeBadgeData | null {
  if (badgeRaw === null || badgeRaw === undefined) return null;
  if (typeof badgeRaw === 'object' && 'text' in badgeRaw) {
    return badgeRaw;
  }
  return { text: badgeRaw, tone: 'accent' };
}

export function resolveNodeBadgeColor(tone: NodeBadgeTone | undefined): string {
  if (tone === 'good') return 'var(--good, #10b981)';
  if (tone === 'warn') return 'var(--warn, #f59e0b)';
  if (tone === 'clash') return 'var(--edge-clash, #f43f5e)';
  if (tone === 'muted') return 'var(--text-3, #9ca3af)';
  return 'var(--accent, #6366f1)';
}

export function computeGraphEdges({
  adj,
  pos,
  directed,
  curved,
  nodeRadius,
  highlightEdge,
  highlightEdges,
  edgeTone,
  clashEdge,
  edgeLabel,
  nodeBadge,
  ids,
}: {
  adj: number[][];
  pos: [number, number][];
  directed: boolean;
  curved: boolean;
  nodeRadius: number;
  highlightEdge: [number, number] | null;
  highlightEdges: [number, number][];
  edgeTone: GraphEdgeTone;
  clashEdge: [number, number] | null;
  edgeLabel: ((v: number, u: number) => string | number | undefined) | undefined;
  nodeBadge: ((n: number) => NodeBadgeProp) | undefined;
  ids: GraphBoardIds;
}): { edges: ComputedEdge[]; hasCurvedEdges: boolean; hasAnyBadge: boolean } {
  // Pre-index existing directed edges to detect bidirectional pairs (u -> v and v -> u)
  const edgeSet = new Set<string>();
  for (let v = 0; v < adj.length; v++) {
    for (const u of adj[v] ?? []) {
      edgeSet.add(`${v}->${u}`);
    }
  }

  const highlightKeySet = new Set<string>();
  for (let i = 0; i < highlightEdges.length; i++) {
    const e = highlightEdges[i]!;
    highlightKeySet.add(edgeKey(e[0], e[1], directed));
  }
  const highlightSingleKey =
    highlightEdge !== null ? edgeKey(highlightEdge[0], highlightEdge[1], directed) : null;

  const seen = new Set<string>();
  const edges: ComputedEdge[] = [];
  let hasCurvedEdges = false;
  let hasAnyBadge = false;

  for (let v = 0; v < adj.length; v++) {
    if (nodeBadge && nodeBadge(v) != null) {
      hasAnyBadge = true;
    }
    for (const u of adj[v] ?? []) {
      const posV = pos[v];
      const posU = pos[u];
      if (!posV || !posU) continue;

      const key = edgeKey(v, u, directed);
      if (seen.has(key)) continue;
      seen.add(key);

      const isBiPair = directed && edgeSet.has(`${u}->${v}`) && v !== u;
      const isSelfLoop = v === u;
      const shouldCurve = (curved && isBiPair) || isSelfLoop;
      if (shouldCurve) hasCurvedEdges = true;

      const clash =
        clashEdge !== null &&
        (directed ? clashEdge[0] === v && clashEdge[1] === u : isSameEdge(clashEdge, v, u));
      const hot = clash || key === highlightSingleKey || highlightKeySet.has(key);
      const tone = clash ? 'clash' : edgeTone;
      const { pathD, labelPos } = buildEdgePath(
        posV[0],
        posV[1],
        posU[0],
        posU[1],
        nodeRadius,
        directed,
        isSelfLoop,
        shouldCurve,
      );
      const labelText = edgeLabel ? edgeLabel(v, u) : undefined;

      edges.push({
        key,
        v,
        u,
        pathD,
        labelPos,
        hot,
        baseStroke: resolveEdgeStroke(hot, tone),
        markerId: resolveEdgeMarker(hot, tone, directed, ids),
        labelText,
      });
    }
  }

  return { edges, hasCurvedEdges, hasAnyBadge };
}
