import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { nextOpenSlot } from '../engine/delve';
import { pathLabels, usePathDfsBoard } from '../PathDfsGameProvider';

const PAD = 14;
const NODE_R = 15;
const GRAPH_UNIT = 66;
const GRID_UNIT = 46;

type EdgeKind = 'idle' | 'stack' | 'tried' | 'next' | 'closed';

export const PathDfsBoard = memo(function PathDfsBoard() {
  const { level, state, here, atTarget, complete } = usePathDfsBoard();
  const grid = level.shape === 'grid';
  const unit = grid ? GRID_UNIT : GRAPH_UNIT;

  const width = Math.max(...level.nodes.map((node) => node.x)) + 1;
  const height = Math.max(...level.nodes.map((node) => node.y)) + 1;
  const cols = grid ? level.grid!.cols : width;
  const rows = grid ? level.grid!.rows : height;
  const viewW = PAD * 2 + cols * unit;
  const viewH = PAD * 2 + rows * unit;
  const center = (x: number, y: number) => ({
    x: PAD + x * unit + unit / 2,
    y: PAD + y * unit + unit / 2,
  });

  const frameOf = useMemo(() => {
    const map = new Map<number, { index: number; tried: number; child: number | null }>();
    state.stack.forEach((frame, index) => {
      map.set(frame.node, {
        index,
        tried: frame.tried,
        child: state.stack[index + 1]?.node ?? null,
      });
    });
    return map;
  }, [state.stack]);

  const nextSlot = nextOpenSlot(level, state);

  const edgeKind = (from: number, slot: number, into: number): EdgeKind => {
    const frame = frameOf.get(from);
    if (!frame) return 'idle';
    if (frame.child === into && slot === frame.tried - 1) return 'stack';
    if (slot < frame.tried) return 'tried';
    if (from !== here || complete) return 'idle';
    if (state.visited[into]) return 'closed';
    if (slot === nextSlot) return 'next';
    return 'idle';
  };

  const nodeClass = (node: number) =>
    cn(
      'delve-board__node',
      state.visited[node] && !frameOf.has(node) && 'delve-board__node--visited',
      frameOf.has(node) && 'delve-board__node--path',
      node === level.source && 'delve-board__node--source',
      level.mode !== 'leaves' && node === level.dest && 'delve-board__node--dest',
      level.mode === 'leaves' && level.adj[node]!.length === 0 && 'delve-board__node--leaf',
      !complete && node === here && 'delve-board__node--here',
    );

  const nodeAria = (node: number) => {
    const bits = [level.nodes[node]!.label];
    if (node === level.source) bits.push('source');
    if (level.mode !== 'leaves' && node === level.dest) bits.push('destination');
    if (level.mode === 'leaves' && level.adj[node]!.length === 0) bits.push('leaf');
    if (frameOf.has(node)) bits.push('on the path');
    else if (state.visited[node]) bits.push('visited');
    if (!complete && node === here) bits.push('current');
    return bits.join(', ');
  };

  const tray = pathLabels(level, state);
  const ledger = state.ledger.map((path) =>
    path.map((node) => level.nodes[node]?.label ?? String(node)).join(' → '),
  );

  const headline = complete
    ? level.mode === 'first'
      ? 'path handed back'
      : 'the source popped — walk over'
    : atTarget
      ? level.mode === 'leaves'
        ? 'on a leaf'
        : 'on the destination'
      : nextSlot === null
        ? 'no open exit left here'
        : `exit ${nextSlot + 1} is next`;

  return (
    <div
      data-dojo-shake
      className="delve-board"
      role="group"
      aria-label={`Path-stack walk for ${level.title}`}
    >
      <p className="delve-board__head">
        <span className="delve-board__chip">
          {here === null ? 'stack empty' : `at ${level.nodes[here]!.label}`}
        </span>
        <span className="delve-board__aside">{headline}</span>
      </p>

      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        preserveAspectRatio="xMidYMid meet"
        className="delve-board__svg"
        role="img"
        aria-label={
          grid
            ? `${rows} by ${cols} room, walls marked`
            : level.shape === 'tree'
              ? 'binary tree'
              : 'directed graph'
        }
      >
        <defs>
          <marker
            id="delve-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" className="delve-board__arrow" />
          </marker>
        </defs>

        {grid
          ? level.grid!.walls.map(([r, c]) => (
              <rect
                key={`wall-${r}-${c}`}
                x={PAD + c * unit + 2}
                y={PAD + r * unit + 2}
                width={unit - 4}
                height={unit - 4}
                rx={6}
                className="delve-board__wall"
                aria-label={`wall at ${r},${c}`}
              />
            ))
          : null}

        {level.adj.map((exits, from) =>
          exits.map((into, slot) => {
            const a = center(level.nodes[from]!.x, level.nodes[from]!.y);
            const b = center(level.nodes[into]!.x, level.nodes[into]!.y);
            const kind = edgeKind(from, slot, into);
            if (grid) return null;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            // Two-way roads bow apart so both arrows stay readable.
            const twoWay = level.adj[into]!.includes(from);
            const bow = twoWay && level.shape === 'graph' ? 7 : 0;
            const nx = -uy * bow;
            const ny = ux * bow;
            const x1 = a.x + ux * NODE_R + nx;
            const y1 = a.y + uy * NODE_R + ny;
            const x2 = b.x - ux * (NODE_R + 2) + nx;
            const y2 = b.y - uy * (NODE_R + 2) + ny;
            return (
              <line
                key={`edge-${from}-${slot}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className={cn('delve-board__edge', kind !== 'idle' && `delve-board__edge--${kind}`)}
                markerEnd={level.shape === 'graph' ? 'url(#delve-arrow)' : undefined}
                strokeLinecap="round"
              />
            );
          }),
        )}

        {level.nodes.map((node, index) => {
          const at = center(node.x, node.y);
          return grid ? (
            <g key={index} aria-label={nodeAria(index)}>
              <rect
                x={PAD + node.x * unit + 2}
                y={PAD + node.y * unit + 2}
                width={unit - 4}
                height={unit - 4}
                rx={6}
                className={cn('delve-board__cell', nodeClass(index))}
              />
              <text
                x={at.x}
                y={at.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="delve-board__label delve-board__label--cell"
              >
                {index === level.source ? 'S' : index === level.dest ? 'D' : node.label}
              </text>
            </g>
          ) : (
            <g key={index} aria-label={nodeAria(index)}>
              <circle cx={at.x} cy={at.y} r={NODE_R} className={nodeClass(index)} />
              <text
                x={at.x}
                y={at.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="delve-board__label"
              >
                {node.label}
              </text>
            </g>
          );
        })}

        {/* The current node's exits, numbered in loop order. */}
        {here !== null && !complete
          ? level.adj[here]!.map((into, slot) => {
              const a = center(level.nodes[here]!.x, level.nodes[here]!.y);
              const b = center(level.nodes[into]!.x, level.nodes[into]!.y);
              const t = grid ? 0.5 : 0.42;
              const kind = edgeKind(here, slot, into);
              const twoWay = !grid && level.shape === 'graph' && level.adj[into]!.includes(here);
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const len = Math.hypot(dx, dy) || 1;
              const bx = twoWay ? (-dy / len) * 7 : 0;
              const by = twoWay ? (dx / len) * 7 : 0;
              const x = a.x + dx * t + bx;
              const y = a.y + dy * t + by;
              return (
                <g
                  key={`slot-${slot}`}
                  aria-label={`exit ${slot + 1} to ${level.nodes[into]!.label}${
                    kind === 'closed'
                      ? ', closed'
                      : kind === 'tried'
                        ? ', walked'
                        : kind === 'stack'
                          ? ', on the path'
                          : ''
                  }`}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={9}
                    className={cn(
                      'delve-board__slot',
                      kind !== 'idle' && `delve-board__slot--${kind}`,
                    )}
                  />
                  <text
                    x={x}
                    y={y + 0.5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="delve-board__slot-text"
                  >
                    {slot + 1}
                  </text>
                </g>
              );
            })
          : null}
      </svg>

      <div className="delve-board__trays">
        <div className="delve-board__tray">
          <p className="delve-board__tray-label">path buffer · bottom to top</p>
          <div className="delve-board__cells" role="list" aria-label="Path buffer">
            {tray.length === 0 ? (
              <span className="delve-board__empty">empty — the source has popped</span>
            ) : (
              tray.map((label, index) => (
                <span
                  key={index}
                  role="listitem"
                  className={cn(
                    'delve-chip',
                    index === tray.length - 1 && !complete && 'delve-chip--top',
                  )}
                >
                  {label}
                </span>
              ))
            )}
          </div>
        </div>
        <div className="delve-board__tray">
          <p className="delve-board__tray-label">
            {level.mode === 'first' ? 'path found' : `paths recorded (${ledger.length})`}
          </p>
          <div className="delve-board__cells" role="list" aria-label="Recorded paths">
            {ledger.length === 0 ? (
              <span className="delve-board__empty">nothing recorded yet</span>
            ) : (
              ledger.map((path, index) => (
                <span key={index} role="listitem" className="delve-path">
                  {path}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
