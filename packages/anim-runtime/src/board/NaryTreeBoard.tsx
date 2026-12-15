import type { CSSProperties, ReactElement } from 'react';

export interface NaryNode {
  label: string;
  children: number[];
}

export interface NaryTreeBoardProps {
  /** Flat node list; node 0 is the root. children are indices into this array. */
  nodes: NaryNode[];
  nodeClass: (i: number) => string;
  activeNode?: number | null;
  /** Highlight a node's incoming edge (by node index). */
  highlightNode?: number | null;
  nodeRadius?: number;
  gapX?: number;
  gapY?: number;
  style?: CSSProperties;
}

/**
 * General N-ary tree board (arbitrary children per node). Lays leaves out left
 * to right and centers each parent over its children; depth sets the y. Used by
 * the trie; works for any rooted tree given as a flat node list.
 */
export function NaryTreeBoard({
  nodes,
  nodeClass,
  activeNode = null,
  highlightNode = null,
  nodeRadius = 16,
  gapX = 46,
  gapY = 62,
  style,
}: NaryTreeBoardProps) {
  const n = nodes.length;
  const x = new Array<number>(n).fill(0);
  const depth = new Array<number>(n).fill(0);
  const visited = new Set<number>();
  let leafCursor = 0;

  const place = (i: number, d: number) => {
    if (i < 0 || i >= n || visited.has(i)) return;
    visited.add(i);
    depth[i] = d;
    const kids = nodes[i]?.children ?? [];
    if (kids.length === 0) {
      x[i] = leafCursor++;
      return;
    }
    for (const c of kids) place(c, d + 1);
    const firstKid = kids[0];
    const lastKid = kids[kids.length - 1];
    if (firstKid === undefined || lastKid === undefined) return;
    x[i] = ((x[firstKid] ?? 0) + (x[lastKid] ?? 0)) / 2;
  };
  if (n > 0) place(0, 0);

  const pad = nodeRadius + 10;
  let maxDepth = 0;
  for (let i = 0; i < depth.length; i++) {
    const d = depth[i] ?? 0;
    if (d > maxDepth) maxDepth = d;
  }
  const width = Math.max(1, leafCursor) * gapX + pad * 2 - gapX + 2 * nodeRadius;
  const height = (maxDepth + 1) * gapY + pad;
  const px = (i: number) => pad + (x[i] ?? 0) * gapX;
  const py = (i: number) => pad + (depth[i] ?? 0) * gapY;

  const edges: ReactElement[] = [];
  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    if (!node) continue;
    for (const c of node.children) {
      const hot = highlightNode === c;
      edges.push(
        <line
          key={`${i}-${c}`}
          x1={px(i)}
          y1={py(i)}
          x2={px(c)}
          y2={py(c)}
          stroke={hot ? 'var(--edge-active)' : 'var(--edge)'}
          strokeWidth={hot ? 4 : 2}
          strokeLinecap="round"
        />,
      );
    }
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label="trie board"
      style={style}
    >
      {edges}
      {nodes.map((nd, i) => {
        const ring: CSSProperties =
          activeNode === i ? { stroke: 'var(--ring)', strokeWidth: 4 } : {};
        return (
          <g key={i} className={`${nodeClass(i)} nodrag`}>
            <circle cx={px(i)} cy={py(i)} r={nodeRadius} style={ring} />
            <text
              x={px(i)}
              y={py(i) + 4}
              textAnchor="middle"
              className="node-label"
              style={{ fontSize: 'var(--node-fs-xs, 12px)' }}
            >
              {nd.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
