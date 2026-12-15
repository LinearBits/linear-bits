import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { ancestorPath, depthOf, type ForkNode, type ForkVerdict } from '../engine/fork';
import { useForkBoard } from '../LcaGameProvider';

const NODE_R = 17;
const GAP_X = 58;
const GAP_Y = 68;
const PAD = 36;

interface Point {
  x: number;
  y: number;
}

/**
 * Leaves take consecutive columns left to right; every parent sits centred over
 * its children, so a wide n-ary node reads as one fan instead of a pile.
 */
function layout(nodes: readonly ForkNode[]): { points: Point[]; width: number; height: number } {
  const columns = new Map<number, number>();
  let nextColumn = 0;
  const place = (index: number): number => {
    const children = nodes[index]!.children;
    if (!children.length) {
      columns.set(index, nextColumn);
      nextColumn += 1;
      return columns.get(index)!;
    }
    const spread = children.map(place);
    const centre = (spread[0]! + spread[spread.length - 1]!) / 2;
    columns.set(index, centre);
    return centre;
  };
  if (nodes.length) place(0);
  const points = nodes.map((_, index) => ({
    x: PAD + (columns.get(index) ?? 0) * GAP_X,
    y: PAD + depthOf(nodes, index) * GAP_Y,
  }));
  const width = PAD * 2 + Math.max(0, nextColumn - 1) * GAP_X;
  const height = PAD * 2 + Math.max(...points.map((point) => point.y - PAD), 0);
  return { points, width, height };
}

/**
 * What a settled node hands back, stamped beside it. No digit: 1-9 walk to a
 * child, so a '1' here would read as a key that does something else. Every glyph
 * is one the app's font stack actually carries.
 */
const STAMP: Record<ForkVerdict, string> = { nil: '∅', hit: '•', fork: '★' };

export const LcaBoard = memo(function LcaBoard() {
  const { level, state, target, complete, handleKey } = useForkBoard();
  const { points, width, height } = useMemo(() => layout(level.nodes), [level.nodes]);
  const [p, q] = level.targets;
  const legs = state.phase !== 'fold' && state.lca !== null;
  // Edges below the fork on the way to a marked node: the legs the distance adds up.
  const legEdges = useMemo(() => {
    const set = new Set<string>();
    if (!legs) return set;
    for (const slot of [0, 1] as const) {
      if (state.legLengths[slot] === null) continue;
      const path = ancestorPath(level.nodes, level.targets[slot]);
      const from = path.indexOf(state.lca!);
      for (let i = from + 1; i < path.length; i += 1) set.add(`${path[i - 1]}-${path[i]}`);
    }
    return set;
  }, [legs, level, state.lca, state.legLengths]);

  return (
    <svg
      data-dojo-shake
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className="fork-board w-full min-w-0 max-w-[46rem] max-h-[54vh] select-none"
      role="group"
      aria-label={`Rooted tree of ${countLabel(level.nodes.length, 'node')} with two marked nodes, ${level.nodes[p]!.value} and ${level.nodes[q]!.value}`}
    >
      {level.nodes.map((node, index) =>
        node.children.map((child) => {
          const from = points[index]!;
          const to = points[child]!;
          return (
            <line
              key={`${index}-${child}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className={cn(
                'fork-board__edge',
                legEdges.has(`${index}-${child}`) && 'fork-board__edge--leg',
              )}
              strokeLinecap="round"
            />
          );
        }),
      )}
      {level.nodes.map((node, index) => {
        const point = points[index]!;
        const verdict = state.verdicts[index];
        const isCursor = index === state.cursor;
        const isNext = !complete && state.phase === 'fold' && index === target;
        const mark = index === p ? 'p' : index === q ? 'q' : null;
        const isFork = state.lca === index;
        const slot = level.targets.indexOf(index);
        const sealed = slot === -1 ? null : (state.legLengths[slot] ?? null);
        return (
          <g
            key={index}
            onClick={() => {
              // A tap on the cursor seals a leg; declarations stay on the keys,
              // so a stray tap can never guess a verdict.
              if (isCursor && state.phase === 'legs') handleKey('Enter');
            }}
            className={cn(
              'dojo-svg-action',
              isCursor && state.phase === 'legs' && !complete && 'cursor-pointer',
            )}
            role={isCursor && state.phase === 'legs' ? 'button' : undefined}
            tabIndex={isCursor && state.phase === 'legs' && !complete ? 0 : -1}
            onKeyDown={(event) => {
              if (!isCursor || state.phase !== 'legs') return;
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.stopPropagation();
              handleKey('Enter');
            }}
            data-dojo-state={verdict ? 'settled' : isCursor ? 'root' : 'member'}
            aria-label={`${node.value}${mark ? `, marked ${mark}` : ''}${verdict ? `, returned ${verdict}` : ''}${isFork ? ', the fork' : ''}${isCursor ? ', cursor' : ''}${isNext ? ', next to report' : ''}${sealed !== null ? `, leg of ${countLabel(sealed, 'edge')}` : ''}`}
          >
            {isNext ? (
              <circle
                cx={point.x}
                cy={point.y}
                r={NODE_R + 7}
                className="fork-board__next"
                fill="none"
                strokeDasharray="4 3"
              />
            ) : null}
            <circle
              cx={point.x}
              cy={point.y}
              r={NODE_R}
              className={cn(
                'dojo-svg-action__shape fork-board__node transition-all duration-300',
                mark && 'fork-board__node--marked',
                verdict === 'nil' && 'fork-board__node--nil',
                verdict === 'hit' && 'fork-board__node--hit',
                isFork && 'fork-board__node--fork',
                isCursor && 'fork-board__node--cursor',
              )}
            />
            <text
              x={point.x}
              y={point.y + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              className="dojo-svg-action__label fork-board__value tabular-nums"
            >
              {node.value}
            </text>
            {mark ? (
              <text
                x={point.x - NODE_R - 2}
                y={point.y - NODE_R + 4}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fork-board__mark"
              >
                {mark}
              </text>
            ) : null}
            {verdict ? (
              <text
                x={point.x + NODE_R + 3}
                y={point.y - NODE_R + 4}
                textAnchor="middle"
                dominantBaseline="middle"
                className={cn(
                  'fork-board__stamp',
                  verdict === 'nil' && 'fork-board__stamp--nil',
                  verdict === 'fork' && 'fork-board__stamp--fork',
                )}
              >
                {STAMP[verdict]}
              </text>
            ) : null}
            {sealed !== null ? (
              <text
                x={point.x}
                y={point.y + NODE_R + 11}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fork-board__leg tabular-nums"
              >
                {countLabel(sealed, 'edge')}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
});
