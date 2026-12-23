/**
 * SVG rendering layers for GraphBoard: defs/markers/styles, edges, edge labels,
 * and nodes with halos, subtitles, and contextual badges.
 */
import type { CSSProperties } from 'react';
import {
  EDGE_LABEL_CHAR_PX,
  resolveNodeBadge,
  resolveNodeBadgeColor,
  type ComputedEdge,
  type GraphBoardIds,
  type NodeBadgeProp,
} from './graphBoardGeometry';

export function GraphBoardDefs({ ids, nodeRadius }: { ids: GraphBoardIds; nodeRadius: number }) {
  return (
    <defs>
      {/* Aerodynamic Arrowhead Markers */}
      <marker
        id={ids.arrowId}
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
        id={ids.arrowHotId}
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
        id={ids.arrowGoodId}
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
        id={ids.arrowClashId}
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
      <filter id={ids.edgeGlowId} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="2.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id={ids.nodeHaloGlowId} x="-30%" y="-30%" width="160%" height="160%">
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
          @keyframes ${ids.haloAnimName} {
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
  );
}

export function GraphEdgeLayer({
  edges,
  edgeGlowId,
}: {
  edges: ComputedEdge[];
  edgeGlowId: string;
}) {
  return (
    <>
      {edges.map((edge) => (
        <g key={edge.key} className="graph-edge-group">
          {/* Base Edge Path */}
          <path
            d={edge.pathD}
            stroke={edge.baseStroke}
            strokeWidth={edge.hot ? 2.75 : 1.35}
            strokeOpacity={edge.hot ? 1 : 0.45}
            strokeLinecap="round"
            fill="none"
            markerEnd={edge.markerId}
            style={{
              transition: 'stroke 0.25s ease, stroke-width 0.25s ease, stroke-opacity 0.25s ease',
              filter: edge.hot ? `url(#${edgeGlowId})` : undefined,
            }}
          />
          {/* Animated Energy Pulse Stream when Hot */}
          {edge.hot && (
            <path
              d={edge.pathD}
              stroke={edge.baseStroke}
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
        </g>
      ))}
    </>
  );
}

export function GraphEdgeLabelLayer({ edges }: { edges: ComputedEdge[] }) {
  return (
    <>
      {edges.map((edge) => {
        if (edge.labelText === undefined || edge.labelText === '') return null;
        const textStr = String(edge.labelText);
        const badgeWidth = Math.max(20, textStr.length * EDGE_LABEL_CHAR_PX + 10);
        const badgeHeight = 18;
        return (
          <g key={`l-${edge.key}`} className="graph-edge-label-group">
            <rect
              x={edge.labelPos.x - badgeWidth / 2}
              y={edge.labelPos.y - badgeHeight / 2}
              width={badgeWidth}
              height={badgeHeight}
              rx={5}
              fill="var(--surface, #181c24)"
              stroke={edge.hot ? edge.baseStroke : 'var(--border, rgba(255,255,255,0.15))'}
              strokeWidth={1}
              className="graph-edge-label-box"
            />
            <text
              x={edge.labelPos.x}
              y={edge.labelPos.y + 4}
              textAnchor="middle"
              className="node-label node-label--edge"
              style={{
                fill: edge.hot ? 'var(--text-1, #f9fafb)' : 'var(--text-2, #9ca3af)',
                fontWeight: 600,
                fontSize: 10,
                fontFamily: 'var(--mono, ui-monospace, monospace)',
              }}
            >
              {edge.labelText}
            </text>
          </g>
        );
      })}
    </>
  );
}

export function GraphNodeLayer({
  pos,
  nodeClass,
  label,
  nodeBadge,
  nodeSubtitle,
  activeNode,
  inspectNode,
  pickedNode,
  nodeRadius,
  ringTone,
  haloAnimName,
  nodeHaloGlowId,
  onNodeClick,
}: {
  pos: [number, number][];
  nodeClass: (n: number) => string;
  label: ((n: number) => string | number) | undefined;
  nodeBadge: ((n: number) => NodeBadgeProp) | undefined;
  nodeSubtitle: ((n: number) => string | null | undefined) | undefined;
  activeNode: number | null;
  inspectNode: number | null;
  pickedNode: number | null;
  nodeRadius: number;
  ringTone: string;
  haloAnimName: string;
  nodeHaloGlowId: string;
  onNodeClick: ((node: number) => void) | undefined;
}) {
  return (
    <>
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

        const badgeData = nodeBadge ? resolveNodeBadge(nodeBadge(n)) : null;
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
                  const bColor = resolveNodeBadgeColor(badgeData.tone);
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
    </>
  );
}
