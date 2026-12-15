import { cn } from '@/lib/utils/cn';
import { memo, useMemo } from 'react';
import { edgeKey, isSettled, type SignalNode } from '../engine/signal';
import { useSignalBoard } from '../SignalGameProvider';

function distLabel(d: number): string {
  return d === Infinity ? '∞' : String(d);
}

export const SignalBoard = memo(function SignalBoard() {
  const { level, state, flash, complete, pathEdges, handleKey } = useSignalBoard();

  const { flashByEdge, flashNodes } = useMemo(() => {
    const byEdge = new Map<string, boolean>();
    const nodes = new Set<number>();
    for (const r of flash?.relaxations ?? []) {
      byEdge.set(edgeKey(r.from, r.to), r.improved);
      if (r.improved) nodes.add(r.to);
    }
    return { flashByEdge: byEdge, flashNodes: nodes };
  }, [flash]);

  const nodeByKey = useMemo(
    () => new Map<number, SignalNode>(level.nodes.map((n) => [n.key, n])),
    [level.nodes],
  );

  return (
    <svg
      viewBox={`0 0 ${level.view.w} ${level.view.h}`}
      preserveAspectRatio="xMidYMid meet"
      className="signal-board"
      role="group"
      aria-label={`Weighted graph for ${level.title}`}
    >
      {/* Edges */}
      {level.edges.map((e) => {
        const a = nodeByKey.get(e.a)!;
        const b = nodeByKey.get(e.b)!;
        const id = edgeKey(e.a, e.b);
        const onPath = complete && pathEdges.has(id);
        const flashing = flashByEdge.get(id);
        const stroke = onPath
          ? 'var(--accent)'
          : flashing === true
            ? 'var(--good)'
            : flashing === false
              ? 'var(--ink3)'
              : 'var(--edge)';
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        return (
          <g key={id} className="transition-all duration-300">
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={stroke}
              strokeWidth={onPath ? 3.5 : flashing != null ? 2.5 : 1.5}
              className={cn(
                'signal-board__edge',
                onPath && 'signal-board__edge--on-path',
                flashing === true && 'signal-board__edge--relaxing',
              )}
            />
            <text
              x={mx}
              y={my - 5}
              textAnchor="middle"
              fontSize={12}
              fontWeight={700}
              fill={onPath ? 'var(--accent)' : flashing === true ? 'var(--good)' : 'var(--ink2)'}
              stroke="var(--bg)"
              strokeWidth={4}
              style={{ paintOrder: 'stroke' }}
              className="signal-board__edge-weight tabular-nums"
            >
              {e.w}
            </text>
          </g>
        );
      })}

      {/* Nodes */}
      {level.nodes.map((node) => {
        const settled = isSettled(state, node.key);
        const d = state.dist[node.key]!;
        const reached = d !== Infinity;
        const onPath =
          complete && state.pred[node.key] != null && pathEdgesHasNode(pathEdges, node.key);
        const justImproved = flashNodes.has(node.key);
        const isSource = node.key === level.source;
        const isTarget = node.key === level.target;

        return (
          <g
            key={node.key}
            data-dojo-shake={node.key}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => handleKey(String(node.key))}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.stopPropagation();
              handleKey(String(node.key));
            }}
            className={cn('dojo-svg-action signal-board__node', !complete && 'cursor-pointer')}
            role="button"
            tabIndex={complete ? -1 : 0}
            aria-disabled={complete}
            data-dojo-state={settled ? 'settled' : justImproved ? 'improved' : 'open'}
            aria-label={`${node.name}, key ${node.key}, distance ${distLabel(d)}${settled ? ', settled' : ''}`}
          >
            <circle cx={node.x} cy={node.y} r={28} fill="transparent" stroke="none" />
            {reached && !settled && (
              <circle
                className="signal-board__node-pulse"
                cx={node.x}
                cy={node.y}
                r={24}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={1.5}
                opacity={0.6}
              />
            )}
            <circle
              className={cn(
                'dojo-svg-action__shape signal-board__node-shape transition-all duration-300',
                settled
                  ? 'signal-board__node-shape--settled'
                  : justImproved
                    ? 'signal-board__node-shape--improved'
                    : reached
                      ? 'signal-board__node-shape--reached'
                      : 'signal-board__node-shape--open',
              )}
              cx={node.x}
              cy={node.y}
              r={24}
              strokeWidth={settled || justImproved || (complete && onPath) ? 2.5 : 1.5}
            />
            {/* Keycap chip */}
            <rect
              x={node.x - 9}
              y={node.y - 19}
              width={18}
              height={13}
              rx={3}
              fill={settled ? 'color-mix(in srgb, white 22%, transparent)' : 'var(--panel2)'}
              stroke={settled ? 'transparent' : 'var(--edge)'}
              strokeWidth={1}
            />
            <text
              x={node.x}
              y={node.y - 9}
              textAnchor="middle"
              fontSize={10}
              fontWeight={700}
              fill={settled ? 'white' : 'var(--ink2)'}
              className="dojo-svg-action__label tabular-nums"
            >
              {node.key}
            </text>
            {/* Tentative / final distance */}
            <text
              x={node.x}
              y={node.y + 14}
              textAnchor="middle"
              fontSize={14}
              fontWeight={800}
              fill={
                settled
                  ? 'white'
                  : justImproved
                    ? 'var(--good)'
                    : reached
                      ? 'var(--ink)'
                      : 'var(--ink3)'
              }
              className="dojo-svg-action__label tabular-nums transition-colors duration-300"
            >
              {distLabel(d)}
            </text>
            {/* Name + role markers */}
            <text
              x={node.x}
              y={node.y + 41}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill={settled ? 'var(--accent)' : 'var(--ink2)'}
              stroke="var(--bg)"
              strokeWidth={3}
              style={{ paintOrder: 'stroke' }}
            >
              {isSource ? '▶ ' : ''}
              {node.name}
            </text>
            {isTarget ? (
              <text
                x={node.x}
                y={node.y - 30}
                textAnchor="middle"
                fontSize={13}
                fill="var(--accent)"
                stroke="var(--bg)"
                strokeWidth={3}
                style={{ paintOrder: 'stroke' }}
                aria-label="target"
              >
                ★
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
});

function pathEdgesHasNode(pathEdges: Set<string>, key: number): boolean {
  for (const id of pathEdges) {
    const [a, b] = id.split('-');
    if (Number(a) === key || Number(b) === key) return true;
  }
  return false;
}
