import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { depthOf, type TiersNode } from '../engine/tiers';
import { useLevelOrderBoard } from '../LevelOrderGameProvider';

const NODE_R = 16;
const GAP_X = 52;
const GAP_Y = 62;
const PAD = 30;

interface Point {
  x: number;
  y: number;
}

/**
 * Binary trees sit on their inorder column, so a lone right child leans right;
 * n-ary trees centre every parent over the span of its leaves.
 */
function layout(
  nodes: readonly TiersNode[],
  arity: 'binary' | 'nary',
): { points: Point[]; width: number; height: number; depths: number[] } {
  const column = new Array<number>(nodes.length).fill(0);
  let next = 0;
  if (arity === 'binary') {
    const walk = (index: number | null | undefined): void => {
      if (index === null || index === undefined) return;
      walk(nodes[index]!.children[0]);
      column[index] = next;
      next += 1;
      walk(nodes[index]!.children[1]);
    };
    walk(nodes.length ? 0 : null);
  } else {
    const walk = (index: number): number => {
      const kids = nodes[index]!.children.filter((child): child is number => child !== null);
      if (kids.length === 0) {
        column[index] = next;
        next += 1;
        return column[index]!;
      }
      const spans = kids.map(walk);
      column[index] = (spans[0]! + spans[spans.length - 1]!) / 2;
      return column[index]!;
    };
    if (nodes.length) walk(0);
  }
  const depths = nodes.map((_, index) => depthOf(nodes, index));
  const points = nodes.map((_, index) => ({
    x: PAD + column[index]! * GAP_X,
    y: PAD + depths[index]! * GAP_Y,
  }));
  const width = PAD * 2 + Math.max(0, next - 1) * GAP_X;
  const height = PAD * 2 + Math.max(0, ...depths) * GAP_Y;
  return { points, width, height, depths };
}

export const LevelOrderBoard = memo(function LevelOrderBoard() {
  const { level, state, tiers, owed, complete } = useLevelOrderBoard();
  const { points, width, height, depths } = useMemo(
    () => layout(level.nodes, level.arity),
    [level.nodes, level.arity],
  );
  const queued = useMemo(() => new Set(state.queue), [state.queue]);
  const openTier = tiers[state.level] ?? [];
  const poppedThisLevel = useMemo(
    () => new Set((tiers[state.level] ?? []).slice(0, state.popped)),
    [tiers, state.level, state.popped],
  );
  const owedSet = useMemo(() => new Set(owed), [owed]);
  const lastOfLevel = openTier[openTier.length - 1];
  const bandY = PAD + Math.min(state.level, Math.max(0, tiers.length - 1)) * GAP_Y;
  const thisLevelLeft = Math.max(0, state.sz - state.popped);

  return (
    <div
      data-dojo-shake
      className="tiers-board"
      role="group"
      aria-label="Tree, FIFO queue and level rows"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full min-w-0 max-w-[40rem] max-h-[40vh] select-none"
        role="img"
        aria-label={`${level.arity === 'nary' ? 'N-ary' : 'Binary'} tree of ${countLabel(level.nodes.length, 'node')} across ${countLabel(tiers.length, 'level')}`}
      >
        {!complete ? (
          <rect
            x={0}
            y={bandY - NODE_R - 6}
            width={width}
            height={NODE_R * 2 + 12}
            rx={10}
            className="tiers-board__band"
          />
        ) : null}
        {level.nodes.map((node, index) =>
          node.children.map((child, slot) => {
            if (child === null) return null;
            const from = points[index]!;
            const to = points[child]!;
            return (
              <line
                key={`${index}-${slot}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                className={cn('tiers-board__edge', owedSet.has(child) && 'tiers-board__edge--owed')}
                strokeLinecap="round"
              />
            );
          }),
        )}
        {level.nodes.map((node, index) => {
          const point = points[index]!;
          const settled = depths[index]! < state.level || complete;
          const popped = poppedThisLevel.has(index);
          const isCurrent = index === state.current;
          const inQueue = queued.has(index);
          const isOwed = owedSet.has(index);
          const recorded =
            level.mode === 'sideview' &&
            ((popped && state.recorded && index === lastOfLevel) ||
              (settled && tiers[depths[index]!]?.[tiers[depths[index]!]!.length - 1] === index));
          return (
            <g
              key={index}
              data-dojo-state={settled ? 'settled' : isCurrent ? 'root' : 'member'}
              aria-label={`${node.value}${isCurrent ? ', just popped' : popped ? ', popped' : inQueue ? ', in the queue' : ''}${recorded ? ', appended' : ''}`}
            >
              {isOwed ? (
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={NODE_R + 6}
                  className="tiers-board__owed"
                  fill="none"
                  strokeDasharray="4 3"
                />
              ) : null}
              <circle
                cx={point.x}
                cy={point.y}
                r={NODE_R}
                className={cn(
                  'tiers-board__node transition-all duration-300',
                  settled && 'tiers-board__node--settled',
                  popped && !settled && 'tiers-board__node--popped',
                  inQueue && 'tiers-board__node--queued',
                  isCurrent && 'tiers-board__node--current',
                  recorded && 'tiers-board__node--recorded',
                )}
              />
              <text
                x={point.x}
                y={point.y + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                className="tiers-board__value tabular-nums"
              >
                {node.value}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="tiers-board__strip">
        <p className="tiers-board__strip-label">
          queue · head first · sz = {state.sz}, popped {state.popped}
          {state.current !== null ? ` · ${countLabel(owed.length, 'child')} owed` : ''}
        </p>
        {state.queue.length === 0 ? (
          <p className="tiers-board__empty">
            {complete ? 'drained' : state.current !== null ? 'push the children' : 'empty'}
          </p>
        ) : (
          <div className="tiers-board__cells" role="list" aria-label="FIFO queue">
            {state.queue.map((index, position) => (
              <span key={`${index}-${position}`} className="tiers-board__cellwrap" role="listitem">
                {position === thisLevelLeft && thisLevelLeft > 0 ? (
                  <span className="tiers-board__divider" aria-label="next level starts">
                    |
                  </span>
                ) : null}
                <span
                  className={cn(
                    'tiers-cell',
                    position === 0 && 'tiers-cell--head',
                    position >= thisLevelLeft && 'tiers-cell--next',
                  )}
                >
                  {level.nodes[index]!.value}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="tiers-board__strip">
        <p className="tiers-board__strip-label">
          {level.mode === 'sideview'
            ? 'right side view · one value per level'
            : level.mode === 'zigzag'
              ? `rows · this level fills ${state.leftToRight ? 'left → right (index i)' : 'right → left (index sz-1-i)'}`
              : 'rows · one per closed level'}
        </p>
        <div className="tiers-board__rows">
          {state.rows.map((row, index) => (
            <div key={index} className="tiers-board__row">
              <span className="tiers-board__rowtag">L{index}</span>
              {/* Only the cells are the list: the L-tag and the note are labels, not items. */}
              <div className="tiers-board__cells" role="list" aria-label={`level ${index}, closed`}>
                {row.map((value, slot) => (
                  <span key={slot} role="listitem" className="tiers-cell tiers-cell--closed">
                    {value}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {!complete && state.sz > 0 ? (
            <div className="tiers-board__row tiers-board__row--open">
              <span className="tiers-board__rowtag tiers-board__rowtag--open">L{state.level}</span>
              <div
                className="tiers-board__cells"
                role="list"
                aria-label={`level ${state.level}, open`}
              >
                {state.row.map((value, slot) => (
                  <span
                    key={slot}
                    role="listitem"
                    className={cn(
                      'tiers-cell',
                      value === null && 'tiers-cell--slot',
                      level.mode === 'sideview' &&
                        slot === state.sz - 1 &&
                        (state.recorded ? 'tiers-cell--recorded' : 'tiers-cell--last'),
                    )}
                    aria-label={
                      value === null
                        ? `slot ${slot}, empty`
                        : `slot ${slot}, ${value}${level.mode === 'sideview' && slot === state.sz - 1 ? ', i = sz-1' : ''}`
                    }
                  >
                    {value === null ? '·' : value}
                  </span>
                ))}
              </div>
              {level.mode === 'sideview' ? (
                <span className="tiers-board__note">
                  {state.recorded ? 'appended' : 'r on pop sz-1'}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
});
