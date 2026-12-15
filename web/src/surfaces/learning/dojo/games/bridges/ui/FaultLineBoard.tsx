import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { classifyEdges, edgeKey, stackEdges } from '../engine/faultline';
import { useFaultLineBoard } from '../FaultLineGameProvider';
import { NODE_R, VIEW_H, VIEW_W, ringPoint } from './ringLayout';

export const FaultLineBoard = memo(function FaultLineBoard() {
  const { level, state, node, next, pending, complete } = useFaultLineBoard();
  const points = useMemo(
    () => Array.from({ length: level.nodes }, (_, index) => ringPoint(index, level.nodes)),
    [level.nodes],
  );
  const kinds = classifyEdges(level, state);
  const onStack = stackEdges(state);
  const pendingKey = pending ? edgeKey(pending.parent, pending.child) : null;

  return (
    <div className="faultline-board">
      <p className="faultline-board__line">
        {complete ? (
          'survey settled'
        ) : pending ? (
          <>
            <span className="faultline-board__chip">verdict</span> tunnel {pending.parent} →{' '}
            {pending.child}
            <span className="faultline-board__aside"> · ↵ fault line, - safe</span>
          </>
        ) : (
          <>
            <span className="faultline-board__chip">cavern {node}</span>
            {next === null ? (
              <span className="faultline-board__aside"> · every tunnel checked</span>
            ) : (
              <span className="faultline-board__aside"> · next tunnel → cavern {next}</span>
            )}
          </>
        )}
      </p>
      <svg
        data-dojo-shake
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full min-w-0 max-w-[34rem] max-h-[50vh] select-none"
        role="group"
        aria-label={`Cave network for ${level.title}`}
      >
        {level.edges.map(([a, b], index) => {
          const key = edgeKey(a, b);
          const kind = kinds[index]!;
          const from = points[a]!;
          const to = points[b]!;
          return (
            <line
              key={key}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className={cn(
                'faultline-board__edge',
                kind !== 'idle' && `faultline-board__edge--${kind}`,
                onStack.has(key) && 'faultline-board__edge--stack',
                pendingKey === key && 'faultline-board__edge--pending',
              )}
              strokeLinecap="round"
            />
          );
        })}
        {points.map((point, index) => {
          const arrival = state.disc[index]!;
          const seen = arrival > 0;
          const stamp = seen ? `${arrival}/${state.low[index]}` : '·';
          return (
            <g
              key={index}
              aria-label={
                seen
                  ? `Cavern ${index}, arrival ${arrival}, low-link ${state.low[index]}`
                  : `Cavern ${index}, never entered`
              }
            >
              <circle
                cx={point.x}
                cy={point.y}
                r={NODE_R}
                className={cn(
                  'faultline-board__node',
                  seen && 'faultline-board__node--seen',
                  !complete && index === node && 'faultline-board__node--here',
                  pending?.child === index && 'faultline-board__node--judged',
                )}
              />
              <text
                x={point.x}
                y={point.y - 3}
                textAnchor="middle"
                dominantBaseline="middle"
                className="faultline-board__id"
              >
                {index}
              </text>
              <text
                x={point.x}
                y={point.y + 10}
                textAnchor="middle"
                dominantBaseline="middle"
                className="faultline-board__stamp"
              >
                {stamp}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
});
