import { useId, type CSSProperties, type ReactElement } from 'react';

export type NodeBadgeTone = 'accent' | 'good' | 'warn' | 'muted' | 'clash' | 'info';

export interface NodeBadgeData {
  text: string | number;
  tone?: NodeBadgeTone;
  tooltip?: string;
}

export type NodeBadgeProp = NodeBadgeData | string | number | null | undefined;

export interface GraphBoardProps {
  adj: number[][];
  pos: [number, number][];
  nodeClass: (n: number) => string;
  label?: (n: number) => string | number;
  /** Contextual dynamic badge rendered on the node (e.g. dist, in-degree, low-link, clone copy). */
  nodeBadge?: (n: number) => NodeBadgeProp;
  /** Secondary subtitle beneath the node. */
  nodeSubtitle?: (n: number) => string | null | undefined;
  activeNode?: number | null;
  inspectNode?: number | null;
  highlightEdge?: [number, number] | null;
  /** Extra edges lit at once (e.g. a finished shortest path). */
  highlightEdges?: [number, number][];
  edgeTone?: 'active' | 'clash' | 'good' | 'warn';
  /**
   * One edge drawn in the clash colour on its own, beside lit edges in their
   * own tone — e.g. an edge rejected for closing a cycle next to the tree so far.
   */
  clashEdge?: [number, number] | null;
  /** Optional weight/label drawn at each edge midpoint. */
  edgeLabel?: (v: number, u: number) => string | number | undefined;
  /** Draw directed edges (arrowheads, no reverse-dedup). Default false. */
  directed?: boolean;
  /** Enable curved Bezier arcs for bidirectional pairs or general curved edges. Default true. */
  curved?: boolean;
  width?: number;
  height?: number;
  nodeRadius?: number;
  pickedNode?: number | null;
  onNodeClick?: (node: number) => void;
  style?: CSSProperties;
  className?: string;
}

const isSameEdge = (e: [number, number], v: number, u: number) =>
  (e[0] === v && e[1] === u) || (e[0] === u && e[1] === v);

/** Character width estimate for text bounds calculation. */
const CHAR_PX = 8;

/**
 * Calculates a viewport bounding box that guarantees nodes, badges, curved arcs,
 * and edge labels are never clipped by the SVG boundary.
 */
function computeGraphViewport(
  pos: readonly [number, number][],
  width: number,
  height: number,
  nodeRadius: number,
  hasBadges: boolean,
  hasCurves: boolean,
): { x: number; y: number; w: number; h: number } {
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

export function GraphBoard({
  adj,
  pos,
  nodeClass,
  label,
  nodeBadge,
  nodeSubtitle,
  activeNode = null,
  inspectNode = null,
  highlightEdge = null,
  highlightEdges = [],
  edgeTone = 'active',
  clashEdge = null,
  edgeLabel,
  directed = false,
  curved = true,
  width = 300,
  height = 220,
  nodeRadius = 20,
  pickedNode = null,
  onNodeClick,
  style,
  className = '',
}: GraphBoardProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const arrowId = `gb-arrow-${uid}`;
  const arrowHotId = `gb-arrow-hot-${uid}`;
  const arrowGoodId = `gb-arrow-good-${uid}`;
  const arrowClashId = `gb-arrow-clash-${uid}`;
  const edgeGlowId = `gb-edge-glow-${uid}`;
  const nodeHaloGlowId = `gb-node-halo-glow-${uid}`;
  const haloAnimName = `gbHaloBreathe-${uid}`;
  // Pre-index existing directed edges to detect bidirectional pairs (u -> v and v -> u)
  const edgeSet = new Set<string>();
  for (let v = 0; v < adj.length; v++) {
    for (const u of adj[v] ?? []) {
      edgeSet.add(`${v}->${u}`);
    }
  }

  const seen = new Set<string>();
  const edgeElements: ReactElement[] = [];
  const labelElements: ReactElement[] = [];

  let hasCurvedEdges = false;
  let hasAnyBadge = false;

  const highlightKeySet = new Set<string>();
  for (let i = 0; i < highlightEdges.length; i++) {
    const e = highlightEdges[i]!;
    highlightKeySet.add(
      directed ? `${e[0]}->${e[1]}` : `${Math.min(e[0], e[1])}-${Math.max(e[0], e[1])}`,
    );
  }
  const highlightSingleKey =
    highlightEdge !== null
      ? directed
        ? `${highlightEdge[0]}->${highlightEdge[1]}`
        : `${Math.min(highlightEdge[0], highlightEdge[1])}-${Math.max(highlightEdge[0], highlightEdge[1])}`
      : null;

  for (let v = 0; v < adj.length; v++) {
    if (nodeBadge && nodeBadge(v) != null) {
      hasAnyBadge = true;
    }
    for (const u of adj[v] ?? []) {
      const posV = pos[v];
      const posU = pos[u];
      if (!posV || !posU) continue;

      const key = directed ? `${v}->${u}` : `${Math.min(u, v)}-${Math.max(u, v)}`;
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

      const baseStroke = hot
        ? tone === 'clash'
          ? 'var(--edge-clash, #f43f5e)'
          : tone === 'good'
            ? 'var(--good, #10b981)'
            : tone === 'warn'
              ? 'var(--warn, #f59e0b)'
              : 'var(--accent, #6366f1)'
        : 'var(--edge, #4b5563)';

      const markerId = directed
        ? hot
          ? tone === 'clash'
            ? `url(#${arrowClashId})`
            : tone === 'good'
              ? `url(#${arrowGoodId})`
              : `url(#${arrowHotId})`
          : `url(#${arrowId})`
        : undefined;

      // Coordinate calculations
      const [x1, y1] = posV;
      const [x2, y2] = posU;

      let pathD = '';
      let labelPos = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };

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
        pathD = `M ${sx} ${sy} C ${c1x} ${c1y} ${c2x} ${c2y} ${ex} ${ey}`;
        labelPos = { x: x1, y: y1 - r * 2.1 };
      } else if (shouldCurve) {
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

        pathD = `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;
        // Point on Quadratic Bezier at t=0.5: 0.25*sx + 0.5*cx + 0.25*ex
        labelPos = {
          x: 0.25 * sx + 0.5 * cx + 0.25 * ex,
          y: 0.25 * sy + 0.5 * cy + 0.25 * ey,
        };
      } else {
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
        pathD = `M ${sx} ${sy} L ${ex} ${ey}`;
        labelPos = { x: (sx + ex) / 2, y: (sy + ey) / 2 };
      }

      edgeElements.push(
        <g key={key} className="graph-edge-group">
          {/* Base Edge Path */}
          <path
            d={pathD}
            stroke={baseStroke}
            strokeWidth={hot ? 2.75 : 1.35}
            strokeOpacity={hot ? 1 : 0.45}
            strokeLinecap="round"
            fill="none"
            markerEnd={markerId}
            style={{
              transition: 'stroke 0.25s ease, stroke-width 0.25s ease, stroke-opacity 0.25s ease',
              filter: hot ? `url(#${edgeGlowId})` : undefined,
            }}
          />
          {/* Animated Energy Pulse Stream when Hot */}
          {hot && (
            <path
              d={pathD}
              stroke={baseStroke}
              strokeWidth={3}
              strokeLinecap="round"
              fill="none"
              className="graph-edge-pulse"
              style={{
                strokeDasharray: '6 14',
                opacity: 0.9,
              }}
            />
          )}
        </g>,
      );

      // Edge weight or label badge
      if (edgeLabel) {
        const w = edgeLabel(v, u);
        if (w !== undefined && w !== '') {
          const textStr = String(w);
          const badgeWidth = Math.max(20, textStr.length * CHAR_PX + 10);
          const badgeHeight = 18;
          labelElements.push(
            <g key={`l-${key}`} className="graph-edge-label-group">
              <rect
                x={labelPos.x - badgeWidth / 2}
                y={labelPos.y - badgeHeight / 2}
                width={badgeWidth}
                height={badgeHeight}
                rx={5}
                fill="var(--surface, #181c24)"
                stroke={hot ? baseStroke : 'var(--border, rgba(255,255,255,0.15))'}
                strokeWidth={1}
                className="graph-edge-label-box"
              />
              <text
                x={labelPos.x}
                y={labelPos.y + 4}
                textAnchor="middle"
                className="node-label node-label--edge"
                style={{
                  fill: hot ? 'var(--text-1, #f9fafb)' : 'var(--text-2, #9ca3af)',
                  fontWeight: 600,
                  fontSize: 10,
                  fontFamily: 'var(--mono, ui-monospace, monospace)',
                }}
              >
                {w}
              </text>
            </g>,
          );
        }
      }
    }
  }

  const ringTone = edgeTone === 'clash' ? 'var(--edge-clash, #f43f5e)' : 'var(--accent, #6366f1)';
  const box = computeGraphViewport(pos, width, height, nodeRadius, hasAnyBadge, hasCurvedEdges);

  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      width={box.w}
      height={box.h}
      role={onNodeClick ? 'group' : 'img'}
      aria-label="graph board"
      style={style}
      className={`graph-board-canvas ${className}`}
    >
      <defs>
        {/* Aerodynamic Arrowhead Markers */}
        <marker
          id={arrowId}
          viewBox="0 0 10 10"
          refX="7.5"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--edge, #6b7280)" />
        </marker>
        <marker
          id={arrowHotId}
          viewBox="0 0 10 10"
          refX="7.5"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--accent, #6366f1)" />
        </marker>
        <marker
          id={arrowGoodId}
          viewBox="0 0 10 10"
          refX="7.5"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--good, #10b981)" />
        </marker>
        <marker
          id={arrowClashId}
          viewBox="0 0 10 10"
          refX="7.5"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--edge-clash, #f43f5e)" />
        </marker>

        {/* Glow Filters for Neon Aesthetic */}
        <filter id={edgeGlowId} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={nodeHaloGlowId} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.5" result="haloBlur" />
          <feMerge>
            <feMergeNode in="haloBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Built-in Keyframe & Style Rules */}
        <style>{`
          @keyframes gbPulseStream {
            0% { stroke-dashoffset: 40; }
            100% { stroke-dashoffset: 0; }
          }
          @keyframes ${haloAnimName} {
            0%, 100% { r: ${nodeRadius + 4}px; opacity: 0.85; stroke-width: 2.5px; }
            50% { r: ${nodeRadius + 7}px; opacity: 0.35; stroke-width: 1.5px; }
          }
          .graph-edge-pulse {
            animation: gbPulseStream 0.75s linear infinite;
            pointer-events: none;
          }
          .graph-node-halo {
            pointer-events: none;
          }
          @media (prefers-reduced-motion: reduce) {
            .graph-edge-pulse, .graph-node-halo {
              animation: none !important;
            }
          }
          .graph-node-group {
            transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
          }
          .graph-node-group:hover circle:first-of-type {
            filter: brightness(1.15);
          }
        `}</style>
      </defs>

      {/* Render Edges */}
      {edgeElements}

      {/* Render Edge Labels */}
      {labelElements}

      {/* Render Nodes and In-Graph Badges */}
      {pos.map((p, n) => {
        if (!p) return null;
        const isActive = activeNode === n;
        const isInspect = inspectNode === n;
        const isPicked = pickedNode === n;

        const haloStroke = isActive
          ? ringTone
          : isPicked
            ? 'var(--accent, #6366f1)'
            : isInspect
              ? 'var(--accent, #6366f1)'
              : null;

        const ringStyle: CSSProperties = isActive
          ? { stroke: ringTone, strokeWidth: 3.5 }
          : isPicked
            ? { stroke: 'var(--accent, #6366f1)', strokeWidth: 3.5 }
            : isInspect
              ? { stroke: 'var(--accent, #6366f1)', strokeWidth: 2.5, strokeDasharray: '3 3' }
              : {};

        // Parse optional contextual node badge
        const badgeRaw = nodeBadge ? nodeBadge(n) : null;
        let badgeData: NodeBadgeData | null = null;
        if (badgeRaw !== null && badgeRaw !== undefined) {
          if (typeof badgeRaw === 'object' && 'text' in badgeRaw) {
            badgeData = badgeRaw;
          } else {
            badgeData = { text: badgeRaw, tone: 'accent' };
          }
        }

        const subtitle = nodeSubtitle ? nodeSubtitle(n) : null;

        return (
          <g
            key={n}
            className={`graph-node-group ${nodeClass(n)} nodrag`}
            role={onNodeClick ? 'button' : undefined}
            tabIndex={onNodeClick ? 0 : undefined}
            aria-label={onNodeClick ? `Node ${label ? label(n) : n}` : undefined}
            onClick={onNodeClick ? () => onNodeClick(n) : undefined}
            onKeyDown={
              onNodeClick
                ? (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onNodeClick(n);
                    }
                  }
                : undefined
            }
            style={onNodeClick ? { cursor: 'pointer', outline: 'none' } : undefined}
          >
            {/* Outer Pulsing Halo on Active / Inspected Nodes */}
            {haloStroke && (
              <circle
                cx={p[0]}
                cy={p[1]}
                r={nodeRadius + 4}
                className="graph-node-halo"
                style={{ animation: `${haloAnimName} 1.8s ease-in-out infinite` }}
                fill="none"
                stroke={haloStroke}
                filter={`url(#${nodeHaloGlowId})`}
              />
            )}

            {/* Main Node Circle */}
            <circle
              cx={p[0]}
              cy={p[1]}
              r={nodeRadius}
              style={{
                ...ringStyle,
                transition: 'fill 0.2s ease, stroke 0.2s ease, stroke-width 0.2s ease',
              }}
            />

            {/* Primary Node Label */}
            <text
              x={p[0]}
              y={p[1] + (subtitle ? 3 : 5)}
              textAnchor="middle"
              className="node-label"
              style={{
                userSelect: 'none',
                pointerEvents: 'none',
              }}
            >
              {label ? label(n) : n}
            </text>

            {/* Optional Subtitle beneath the node */}
            {subtitle && (
              <text
                x={p[0]}
                y={p[1] + nodeRadius + 13}
                textAnchor="middle"
                className="node-subtitle"
                style={{
                  fontSize: 10,
                  fill: 'var(--text-3, #9ca3af)',
                  fontFamily: 'var(--sans, system-ui, sans-serif)',
                  userSelect: 'none',
                  pointerEvents: 'none',
                }}
              >
                {subtitle}
              </text>
            )}

            {/* First-class In-Graph Node Badge (e.g. dist / in-degree / low-link) */}
            {badgeData && (
              <g
                className="graph-node-badge"
                transform={`translate(${p[0] + nodeRadius * 0.58}, ${p[1] - nodeRadius * 0.95})`}
              >
                {(() => {
                  const bText = String(badgeData.text);
                  const bw = Math.max(18, bText.length * 6.5 + 8);
                  const bh = 15;
                  const bTone = badgeData.tone ?? 'accent';
                  const bColor =
                    bTone === 'good'
                      ? 'var(--good, #10b981)'
                      : bTone === 'warn'
                        ? 'var(--warn, #f59e0b)'
                        : bTone === 'clash'
                          ? 'var(--edge-clash, #f43f5e)'
                          : bTone === 'muted'
                            ? 'var(--text-3, #9ca3af)'
                            : 'var(--accent, #6366f1)';
                  return (
                    <>
                      <rect
                        x={-bw / 2}
                        y={-bh / 2}
                        width={bw}
                        height={bh}
                        rx={bh / 2}
                        fill="var(--surface, #1e222b)"
                        stroke={bColor}
                        strokeWidth={1.25}
                        style={{
                          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.35))',
                        }}
                      />
                      <text
                        x={0}
                        y={3.5}
                        textAnchor="middle"
                        style={{
                          fill: bColor,
                          fontSize: 9,
                          fontWeight: 700,
                          fontFamily: 'var(--mono, ui-monospace, monospace)',
                          userSelect: 'none',
                          pointerEvents: 'none',
                        }}
                      >
                        {bText}
                      </text>
                    </>
                  );
                })()}
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
