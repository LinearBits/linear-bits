import { memo, useMemo } from 'react';

import type { MiniFlowSpec } from '@/domain/learn/mapTypes';

export type { MiniFlowSpec };

const NODE_W = 92;
const NODE_H = 36;

/**
 * STATELESS SVG preview inside map cards. A full React Flow instance per card
 * was the map's main paint cost; this draws the same spec with no observers.
 */
export const MiniFlowPreview = memo(function MiniFlowPreview({ spec }: { spec: MiniFlowSpec }) {
  const { width, height, nodes, edges } = useMemo(() => {
    const xs = spec.nodes.map((n) => n.x);
    const ys = spec.nodes.map((n) => n.y);
    const minX = Math.min(0, ...xs);
    const minY = Math.min(0, ...ys);
    const maxX = Math.max(NODE_W, ...xs.map((x) => x + NODE_W));
    const maxY = Math.max(NODE_H, ...ys.map((y) => y + NODE_H));
    const byId = new Map(spec.nodes.map((n) => [n.id, n]));
    return {
      width: Math.max(1, maxX - minX + 16),
      height: Math.max(1, maxY - minY + 16),
      nodes: spec.nodes.map((n) => ({
        ...n,
        x: n.x - minX + 8,
        y: n.y - minY + 8,
      })),
      edges: spec.edges.flatMap(([source, target]) => {
        const from = byId.get(source);
        const to = byId.get(target);
        if (!from || !to) return [];
        return [
          {
            id: `${source}->${target}`,
            x1: from.x - minX + 8 + NODE_W,
            y1: from.y - minY + 8 + NODE_H / 2,
            x2: to.x - minX + 8,
            y2: to.y - minY + 8 + NODE_H / 2,
          },
        ];
      }),
    };
  }, [spec]);

  return (
    <div className="mini-flow-preview nodrag nowheel" aria-hidden="true">
      <svg
        className="mini-flow-preview__svg"
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height="100%"
      >
        {edges.map((edge) => (
          <line
            key={edge.id}
            x1={edge.x1}
            y1={edge.y1}
            x2={edge.x2}
            y2={edge.y2}
            className="mini-flow-preview__edge"
          />
        ))}
        {nodes.map((node) => (
          <g key={node.id} className={`mini-flow-preview__node is-${node.accent}`}>
            <rect x={node.x} y={node.y} width={NODE_W} height={NODE_H} rx={8} />
            <text x={node.x + 8} y={node.y + 15}>
              {node.label}
            </text>
            {node.meta ? (
              <text x={node.x + 8} y={node.y + 27} className="mini-flow-preview__meta">
                {node.meta}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </div>
  );
});
