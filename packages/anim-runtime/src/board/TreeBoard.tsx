import { useEffect, useId, useRef, type CSSProperties, type ReactElement } from 'react';
import { flipKeys } from './flipKeys';

/**
 * Nodes carry their value's identity, so a swap on an unchanged shape (heap
 * sift, a recovered BST pair) slides each value to its new slot. When the
 * shape itself changes the edges re-draw instantly, so the nodes snap with
 * them rather than gliding away from their own lines.
 */
const NODE_GLIDE = 'transform 0.24s var(--viz-ease, cubic-bezier(0.2, 0.7, 0.3, 1))';

export interface TreeBoardProps {
  /** Level-order array; null marks an absent slot. Children of i are 2i+1, 2i+2. */
  tree: (number | string | null)[];
  nodeClass: (i: number) => string;
  activeNode?: number | null;
  /** Highlight an edge parent→child by the child index. */
  highlightChild?: number | null;
  nodeRadius?: number;
  gapX?: number;
  gapY?: number;
  onNodeClick?: (i: number) => void;
  pickedNode?: number | null;
  style?: CSSProperties;
}

const depthOf = (i: number) => Math.floor(Math.log2(i + 1));
/** Rough width of one node-label character (600 weight, 12px sans) in board units. */
const NODE_LABEL_CHAR_PX = 7.2;

/**
 * Binary-tree board. Lays nodes out by in-order x position and depth y, so any
 * tree given in level order (with null holes) renders cleanly. Shared by tree
 * traversals, heaps, and tries.
 */
export function TreeBoard({
  tree,
  nodeClass,
  activeNode = null,
  highlightChild = null,
  nodeRadius = 18,
  gapX = 46,
  gapY = 62,
  onNodeClick,
  pickedNode = null,
  style,
}: TreeBoardProps) {
  const n = tree.length;
  // A tree built bottom-up holds children before their parent is placed. Walk
  // every slot with a node at or below it, so those children still get columns
  // and the empty ancestor keeps its own column for when it is filled.
  const occupied = new Array<boolean>(n).fill(false);
  for (let i = n - 1; i >= 0; i--) {
    occupied[i] = tree[i] != null || occupied[2 * i + 1] === true || occupied[2 * i + 2] === true;
  }
  const xIndex = new Array<number>(n).fill(-1);
  let counter = 0;
  const inorder = (i: number) => {
    if (i >= n || !occupied[i]) return;
    inorder(2 * i + 1);
    xIndex[i] = counter++;
    inorder(2 * i + 2);
  };
  inorder(0);

  // A label wider than its node (a 9-digit sum) widens the spacing so
  // neighbours do not collide, and the edge padding so the outer ones are not
  // cut off by the board.
  let labelPx = 0;
  for (const v of tree) {
    if (v != null) labelPx = Math.max(labelPx, Array.from(String(v)).length * NODE_LABEL_CHAR_PX);
  }
  const stepX = Math.max(gapX, labelPx + 8);
  const pad = Math.max(nodeRadius + 8, labelPx / 2 + 6);
  let maxDepth = 0;
  for (let i = 0; i < n; i++) if (tree[i] != null) maxDepth = Math.max(maxDepth, depthOf(i));
  const width = (Math.max(1, counter) - 1) * stepX + pad * 2;
  const height = (maxDepth + 1) * gapY + pad;

  const xy = (i: number): [number, number] => [
    pad + (xIndex[i] ?? 0) * stepX,
    pad + depthOf(i) * gapY,
  ];

  const fid = useId();
  const present: number[] = [];
  for (let i = 0; i < n; i++) if (tree[i] != null) present.push(i);
  const keys = flipKeys(
    present.map((i) => tree[i] as number | string),
    fid,
  );
  const keyOf = new Map(present.map((i, k) => [i, keys[k]!] as const));
  const shape = present.map((i) => `${i}:${xy(i).join(',')}`).join(' ');
  const lastShape = useRef<string | null>(null);
  const glide = lastShape.current === shape;
  // A passive effect is enough (React flushes it before the next render), and
  // unlike a layout effect it stays quiet when boards are rendered on a server.
  useEffect(() => {
    lastShape.current = shape;
  });

  const edges: ReactElement[] = [];
  for (let i = 0; i < n; i++) {
    if (tree[i] == null) continue;
    for (const c of [2 * i + 1, 2 * i + 2]) {
      if (c < n && tree[c] != null) {
        const [x1, y1] = xy(i);
        const [x2, y2] = xy(c);
        const hot = highlightChild === c;
        edges.push(
          <line
            key={`${i}-${c}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={hot ? 'var(--edge-active)' : 'var(--edge)'}
            strokeWidth={hot ? 4 : 2}
            strokeLinecap="round"
          />,
        );
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role={onNodeClick ? 'group' : 'img'}
      aria-label="tree board"
      style={style}
    >
      {edges}
      {/* Drawn in identity order, not slot order: a swap then only changes each
          node's transform, and no node is moved in the DOM (a move would cancel
          its glide). */}
      {[...present]
        .sort((a, b) => (keyOf.get(a)! < keyOf.get(b)! ? -1 : 1))
        .map((i) => {
          const v = tree[i];
          const [cx, cy] = xy(i);
          const ring: CSSProperties =
            activeNode === i
              ? { stroke: 'var(--ring)', strokeWidth: 4 }
              : pickedNode === i
                ? { stroke: 'var(--accent)', strokeWidth: 4 }
                : {};
          return (
            <g
              key={keyOf.get(i)}
              className={`${nodeClass(i)} nodrag`}
              role={onNodeClick ? 'button' : undefined}
              tabIndex={onNodeClick ? 0 : undefined}
              aria-label={onNodeClick ? `Tree node ${String(v)}` : undefined}
              onClick={onNodeClick ? () => onNodeClick(i) : undefined}
              onKeyDown={
                onNodeClick
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onNodeClick(i);
                      }
                    }
                  : undefined
              }
              style={{
                transform: `translate(${cx}px, ${cy}px)`,
                ...(glide ? { transition: NODE_GLIDE } : {}),
                ...(onNodeClick ? { cursor: 'pointer' } : {}),
              }}
            >
              <circle cx={0} cy={0} r={nodeRadius} style={ring} />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                className="node-label"
                style={{ fontSize: 'var(--node-fs-xs, 12px)' }}
              >
                {v}
              </text>
            </g>
          );
        })}
    </svg>
  );
}
