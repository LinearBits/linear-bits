import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { nodeDepth, nodeRange, towerLabel } from '../engine/sentinel';
import { useSentinelBoard } from '../SentinelGameProvider';

interface Tower {
  node: number;
  depth: number;
  from: number;
  to: number;
}

/**
 * One bar per tower, laid out as rows of nested spans. A tower's width IS the
 * stretch of villages it guards, so "wholly inside the range" is something the
 * eye can check before the rule is understood.
 */
function layout(n: number): { towers: Tower[]; depth: number } {
  const towers: Tower[] = [];
  let depth = 0;
  for (let node = 1; node < 2 * n; node += 1) {
    const [from, to] = nodeRange(n, node);
    const d = nodeDepth(node);
    towers.push({ node, depth: d, from, to });
    depth = Math.max(depth, d);
  }
  return { towers, depth };
}

const COL = 56;
const ROW = 54;
const BAR_H = 30;
const PAD = 26;
const VALUE_GAP = 20;
const VALUE_H = 46;
/** A four-village row must not be blown up until one bar fills the stage. */
const MIN_W = 380;
const MIN_H = 240;

export const SentinelBoard = memo(function SentinelBoard() {
  const { level, state, op, cursor, pick, stale, complete } = useSentinelBoard();
  const { towers, depth } = useMemo(() => layout(state.n), [state.n]);
  // A level that ends on a query keeps its answer on the board: it is the one
  // number the whole level was asked for, and the root's total is not it.
  const lastOp = level.ops[level.ops.length - 1];
  const settledQuery = complete && lastOp?.kind === 'query' ? lastOp : null;

  const contentW = state.n * COL;
  const width = Math.max(MIN_W, PAD * 2 + contentW);
  const originX = (width - contentW) / 2;
  const valueTop = PAD + depth * ROW + BAR_H + VALUE_GAP;
  const height = Math.max(MIN_H, valueTop + VALUE_H + PAD);

  const barX = (from: number) => originX + from * COL + 4;
  const barW = (from: number, to: number) => (to - from + 1) * COL - 8;
  const barY = (d: number) => PAD + d * ROW;
  const centerX = (from: number, to: number) => originX + ((from + to + 1) / 2) * COL;
  // The ring follows whatever the next key acts on: the walk cursor, or the
  // tower the merge ring is aimed at while anything is still stale.
  const focus = cursor ?? (stale > 0 ? pick : null);

  return (
    <div className="sentinel-board">
      <p className="sentinel-board__op">
        {complete || !op ? (
          <>
            watch settled
            {settledQuery ? (
              <span className="sentinel-board__answer">
                villages {settledQuery.l}–{settledQuery.r} answered {state.answer}
              </span>
            ) : null}
          </>
        ) : (
          <>
            <span className="sentinel-board__op-kind">{op.kind}</span>{' '}
            {op.kind === 'query' ? (
              <>
                villages {op.l}–{op.r}
                <span className="sentinel-board__answer">answer {state.answer}</span>
              </>
            ) : op.kind === 'update' ? (
              <>
                village {op.index} now {op.value}
                <span className="sentinel-board__op-note">
                  {' '}
                  · {countLabel(stale, 'tower')} above it to repair
                </span>
              </>
            ) : (
              <>
                bottom-up
                <span className="sentinel-board__op-note">
                  {' '}
                  · {countLabel(stale, 'tower')} still to raise
                </span>
              </>
            )}
          </>
        )}
      </p>
      <svg
        data-dojo-shake
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full min-w-0 max-w-[46rem] max-h-[48vh] select-none"
        role="group"
        aria-label="Segment tree over the village row"
      >
        {op?.kind === 'query' ? (
          <rect
            x={originX + op.l * COL}
            y={PAD - 10}
            width={(op.r - op.l + 1) * COL}
            height={valueTop + 30 - (PAD - 10)}
            rx={8}
            className="sentinel-board__ask"
          />
        ) : null}
        {towers.map((tower) =>
          tower.node === 1 ? null : (
            <line
              key={`link-${tower.node}`}
              x1={centerX(...nodeRange(state.n, Math.floor(tower.node / 2)))}
              y1={barY(tower.depth - 1) + BAR_H}
              x2={centerX(tower.from, tower.to)}
              y2={barY(tower.depth)}
              className="sentinel-board__link"
              strokeLinecap="round"
            />
          ),
        )}
        {towers.map((tower) => {
          const built = state.built[tower.node] !== false;
          const w = barW(tower.from, tower.to);
          const x = barX(tower.from);
          const y = barY(tower.depth);
          const taken = state.taken.includes(tower.node);
          // Everything behind the cursor is work the walk still holds; drawing
          // it is what makes the ring's next jump readable in advance.
          const queued = state.pending.indexOf(tower.node) > 0;
          const label = towerLabel(state.n, tower.node);
          const note = taken
            ? ', taken whole'
            : queued
              ? ', queued for the walk'
              : built
                ? ''
                : ', waiting to be raised';
          return (
            <g
              key={tower.node}
              aria-label={`tower ${label}, total ${built ? state.sums[tower.node] : 'not raised yet'}${note}`}
            >
              <rect
                x={x}
                y={y}
                width={w}
                height={BAR_H}
                rx={7}
                className={cn(
                  'sentinel-board__tower',
                  queued && 'sentinel-board__tower--queued',
                  taken && 'sentinel-board__tower--taken',
                  !built && 'sentinel-board__tower--stale',
                  tower.node === focus && 'sentinel-board__tower--focus',
                )}
              />
              {w >= 92 ? (
                <text
                  x={x + 9}
                  y={y + BAR_H / 2 + 1}
                  dominantBaseline="middle"
                  className="sentinel-board__range"
                >
                  {label}
                </text>
              ) : null}
              <text
                x={x + w / 2}
                y={y + BAR_H / 2 + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                className="sentinel-board__sum"
              >
                {built ? state.sums[tower.node] : '—'}
              </text>
            </g>
          );
        })}
        {state.values.map((value, index) => (
          <g key={`village-${index}`} aria-label={`village ${index}, ${value}`}>
            <rect
              x={originX + index * COL + 8}
              y={valueTop}
              width={COL - 16}
              height={26}
              rx={6}
              className={cn(
                'sentinel-board__village',
                state.changed === index && 'sentinel-board__village--changed',
              )}
            />
            <text
              x={originX + index * COL + COL / 2}
              y={valueTop + 14}
              textAnchor="middle"
              dominantBaseline="middle"
              className="sentinel-board__value"
            >
              {value}
            </text>
            <text
              x={originX + index * COL + COL / 2}
              y={valueTop + 38}
              textAnchor="middle"
              dominantBaseline="middle"
              className="sentinel-board__index"
            >
              {index}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
});
