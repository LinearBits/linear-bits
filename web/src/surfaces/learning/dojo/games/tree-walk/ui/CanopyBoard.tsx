import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { depthOf, traversalSequence } from '../engine/canopy';
import { useCanopyBoard } from '../CanopyGameProvider';

const NODE_R = 17;
const GAP_X = 62;
const GAP_Y = 68;
const PAD = 34;

interface Point {
  x: number;
  y: number;
}

/** Classic tree drawing: x follows the inorder position, y follows depth. */
function layout(nodes: Parameters<typeof depthOf>[0]): {
  points: Point[];
  width: number;
  height: number;
} {
  const inorder = traversalSequence(nodes, 'inorder');
  const column = new Map(inorder.map((index, position) => [index, position]));
  const points = nodes.map((_, index) => ({
    x: PAD + (column.get(index) ?? 0) * GAP_X,
    y: PAD + depthOf(nodes, index) * GAP_Y,
  }));
  const width = PAD * 2 + Math.max(0, inorder.length - 1) * GAP_X;
  const height = PAD * 2 + Math.max(...points.map((point) => point.y - PAD), 0);
  return { points, width, height };
}

export const CanopyBoard = memo(function CanopyBoard() {
  const { level, state, target, complete, handleKey } = useCanopyBoard();
  const { points, width, height } = useMemo(() => layout(level.nodes), [level.nodes]);
  const visitOrder = useMemo(
    () => new Map(state.visited.map((index, position) => [index, position + 1])),
    [state.visited],
  );

  return (
    <svg
      data-dojo-shake
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className="canopy-board w-full min-w-0 max-w-[46rem] max-h-[54vh] select-none"
      role="group"
      aria-label={`Binary tree of ${countLabel(level.nodes.length, 'node')}, walked in ${level.order}`}
    >
      {level.nodes.map((node, index) =>
        [node.left, node.right].map((child, side) => {
          if (child === null) return null;
          const from = points[index]!;
          const to = points[child]!;
          return (
            <line
              key={`${index}-${side}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className="canopy-board__edge"
              strokeLinecap="round"
            />
          );
        }),
      )}
      {level.nodes.map((node, index) => {
        const point = points[index]!;
        const visited = visitOrder.get(index);
        const isCursor = index === state.cursor;
        const isTarget = !complete && index === target;
        return (
          <g
            key={index}
            onClick={() => {
              // Tapping a node walks or visits only through the same rules the
              // keys use: a tap on the cursor is a visit, anything else is
              // ignored so a stray tap can never skip the traversal.
              if (isCursor) handleKey('Enter');
            }}
            className={cn('dojo-svg-action', isCursor && !complete && 'cursor-pointer')}
            role={isCursor ? 'button' : undefined}
            tabIndex={isCursor && !complete ? 0 : -1}
            onKeyDown={(event) => {
              if (!isCursor || (event.key !== 'Enter' && event.key !== ' ')) return;
              event.preventDefault();
              event.stopPropagation();
              handleKey('Enter');
            }}
            data-dojo-state={visited ? 'settled' : isCursor ? 'root' : 'member'}
            aria-label={`${node.value}${visited ? `, visited ${visited}` : ''}${isCursor ? ', cursor' : ''}${isTarget ? ', next in order' : ''}`}
          >
            {isTarget ? (
              <circle
                cx={point.x}
                cy={point.y}
                r={NODE_R + 7}
                className="canopy-board__target"
                fill="none"
                strokeDasharray="4 3"
              />
            ) : null}
            <circle
              cx={point.x}
              cy={point.y}
              r={NODE_R}
              className={cn(
                'dojo-svg-action__shape canopy-board__node transition-all duration-300',
                visited && 'canopy-board__node--visited',
                isCursor && 'canopy-board__node--cursor',
              )}
            />
            <text
              x={point.x}
              y={point.y + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              className="dojo-svg-action__label canopy-board__value tabular-nums"
            >
              {node.value}
            </text>
            {visited ? (
              <text
                x={point.x + NODE_R + 2}
                y={point.y - NODE_R + 4}
                textAnchor="middle"
                dominantBaseline="middle"
                className="canopy-board__stamp tabular-nums"
              >
                {visited}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
});
