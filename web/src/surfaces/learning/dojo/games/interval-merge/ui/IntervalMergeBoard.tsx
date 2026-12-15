import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { spanLength, type FuseFate, type FuseInterval } from '../engine/fuse';
import { fmt, useFuseBoard } from '../IntervalMergeGameProvider';

const W = 720;
const PAD_X = 16;
const LABEL_W = 58;
const RULER_TOP = 18;
const LANES_TOP = 34;
const LANE_H = 22;
const LANE_GAP = 6;
const TRAY_GAP = 14;
const PAD_BOTTOM = 8;

type BarTone = 'open' | 'next' | 'pending' | 'consumed' | 'placed' | 'stamped' | 'fresh';

const PHASE_LABEL = { sort: 'sort by start', sweep: 'sweep', done: 'settled' } as const;

/** What the sweep did with a consumed bar — read off the engine, never guessed. */
const FATE_LABEL: Record<FuseFate, string> = {
  opened: 'opener',
  fused: 'fused',
  absorbed: 'absorbed',
  copied: 'copied',
};

const LAW_TEXT = {
  merge: 'fuse when next.start <= open.end · end = max(end, next.end)',
  coverage: 'fuse when next.start <= open.end + 1 · each group adds end - start + 1',
  insert: 'copy before · absorb overlappers (min start, max end) · stamp · copy the rest',
} as const;

function Bar({
  iv,
  y,
  tone,
  xAt,
  badge,
  slot,
}: {
  iv: FuseInterval;
  y: number;
  tone: BarTone;
  xAt: (t: number) => number;
  /** Sort: the number key that places this bar. */
  badge?: number | undefined;
  /** Sort: the slot a placed bar landed in. */
  slot?: number | undefined;
}) {
  const x = xAt(iv.start);
  const width = Math.max(xAt(iv.end) - x, 10);
  const label = iv.start === iv.end ? `${iv.start}` : `${iv.start}–${iv.end}`;
  return (
    <g className={cn('fuse-bar', `fuse-bar--${tone}`)}>
      <title>{`${fmt(iv)}${badge ? ` · key ${badge}` : ''}${slot ? ` · slot ${slot}` : ''}`}</title>
      <rect className="fuse-bar__rect" x={x} y={y + 2} width={width} height={LANE_H - 4} rx={5}>
        {tone === 'next' ? (
          <animate
            attributeName="stroke-opacity"
            values="1;0.3;1"
            dur="1.1s"
            repeatCount="indefinite"
          />
        ) : null}
      </rect>
      <text className="fuse-bar__label" x={x + width + 5} y={y + LANE_H / 2 + 4} fontSize={10.5}>
        {label}
        {slot ? ` · slot ${slot}` : ''}
      </text>
      {badge ? (
        <g className="fuse-badge">
          <circle className="fuse-badge__disc" cx={x - 9} cy={y + LANE_H / 2} r={7} />
          <text
            className="fuse-badge__key"
            x={x - 9}
            y={y + LANE_H / 2 + 3.5}
            textAnchor="middle"
            fontSize={9.5}
            fontWeight={700}
          >
            {badge}
          </text>
        </g>
      ) : null}
    </g>
  );
}

export const IntervalMergeBoard = memo(function IntervalMergeBoard() {
  const { level, state, next, earliest, complete } = useFuseBoard();
  const sorting = state.phase === 'sort';
  const insert = level.mode === 'insert';

  const open = state.current;
  const maxT = useMemo(() => {
    const ends = level.intervals.map((iv) => iv.end);
    if (level.fresh) ends.push(level.fresh.end);
    if (open) ends.push(open.end);
    return Math.max(...ends, 4) + 1;
  }, [level, open]);
  const xAt = (t: number): number => PAD_X + LABEL_W + (t / maxT) * (W - 2 * PAD_X - LABEL_W - 48);

  /** Lane order: the handed-over row while sorting, the sweep order once sorted. */
  const laneOrder = sorting ? level.intervals.map((_, index) => index) : state.row;
  const openTop = LANES_TOP;
  const rowTop = openTop + LANE_H + LANE_GAP;
  const trayTop = rowTop + laneOrder.length * (LANE_H + LANE_GAP) + TRAY_GAP;
  const height = trayTop + LANE_H + PAD_BOTTOM;

  const ticks: number[] = [];
  const stride = maxT > 24 ? 4 : maxT > 12 ? 2 : 1;
  for (let t = 0; t <= maxT; t += stride) ticks.push(t);

  const toneOf = (rowIndex: number, intervalIndex: number): BarTone => {
    if (sorting) return state.placed.includes(intervalIndex) ? 'placed' : 'pending';
    if (rowIndex < state.cursor) return 'consumed';
    if (rowIndex === state.cursor) return 'next';
    return 'pending';
  };
  /**
   * What the sweep did with a consumed bar. The engine records this as each move
   * lands, so a bar that only opened a group never reads as one that fused, and
   * an absorbed bar never reads as copied because its bounds match a tray entry.
   */
  const fateOf = (rowIndex: number): string => {
    if (sorting) return '';
    const fate = state.fates[rowIndex];
    return fate === undefined ? '' : FATE_LABEL[fate];
  };

  return (
    <div
      data-dojo-shake
      className="fuse-board"
      role="group"
      aria-label="A row of intervals on a number line, swept into a tray"
    >
      <p className="fuse-board__head">
        <span className="fuse-board__phase">{PHASE_LABEL[state.phase]}</span>
        <span className="fuse-board__law">{LAW_TEXT[level.mode]}</span>
        {level.mode === 'coverage' ? (
          <span className="fuse-board__total">{countLabel(state.total, 'integer')} counted</span>
        ) : null}
        {sorting && earliest !== null ? (
          <span className="fuse-board__ask">earliest start standing: {earliest}</span>
        ) : null}
        {!sorting && !complete && state.owed ? (
          <span className="fuse-board__ask">
            group {fmt(state.tray[state.tray.length - 1]!)} awaits its tally (s)
          </span>
        ) : null}
        {!sorting && !complete && !state.owed && next ? (
          <span className="fuse-board__ask">
            next bar {fmt(next)} against {state.current ? `open ${fmt(state.current)}` : 'the tray'}
          </span>
        ) : null}
        {complete ? <span className="fuse-board__ask">row consumed, tray complete</span> : null}
      </p>

      <svg
        className="fuse-board__svg"
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${countLabel(level.intervals.length, 'interval')} on a number line from 0 to ${maxT}, ${countLabel(state.tray.length, 'stamped group')}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              className="fuse-board__tick"
              x1={xAt(t)}
              y1={RULER_TOP}
              x2={xAt(t)}
              y2={height - PAD_BOTTOM}
            />
            <text
              className="fuse-board__tick-label"
              x={xAt(t)}
              y={12}
              textAnchor="middle"
              fontSize={10}
            >
              {t}
            </text>
          </g>
        ))}

        <text
          className="fuse-board__lane-label"
          x={PAD_X}
          y={openTop + LANE_H / 2 + 4}
          fontSize={10}
        >
          {insert ? 'NEW' : 'OPEN'}
        </text>
        {state.current ? (
          <Bar iv={state.current} y={openTop} tone={insert ? 'fresh' : 'open'} xAt={xAt} />
        ) : (
          <text
            className="fuse-board__empty"
            x={xAt(0)}
            y={openTop + LANE_H / 2 + 4}
            fontSize={10.5}
          >
            {sorting
              ? 'opens once the row is sorted'
              : insert
                ? 'stamped — copy the rest through'
                : complete
                  ? 'nothing open'
                  : 'stamped'}
          </text>
        )}

        {laneOrder.map((intervalIndex, rowIndex) => {
          const iv = level.intervals[intervalIndex]!;
          const y = rowTop + rowIndex * (LANE_H + LANE_GAP);
          const tone = toneOf(rowIndex, intervalIndex);
          const fate = fateOf(rowIndex);
          const slotIndex = state.placed.indexOf(intervalIndex);
          return (
            <g key={intervalIndex}>
              <text
                className="fuse-board__lane-label"
                x={PAD_X}
                y={y + LANE_H / 2 + 4}
                fontSize={10}
              >
                {sorting
                  ? `bar ${intervalIndex + 1}`
                  : fate || (tone === 'next' ? 'NEXT' : `bar ${rowIndex + 1}`)}
              </text>
              <Bar
                iv={iv}
                y={y}
                tone={tone}
                xAt={xAt}
                badge={sorting && tone === 'pending' ? intervalIndex + 1 : undefined}
                slot={sorting && slotIndex >= 0 ? slotIndex + 1 : undefined}
              />
            </g>
          );
        })}

        <text
          className="fuse-board__lane-label"
          x={PAD_X}
          y={trayTop + LANE_H / 2 + 4}
          fontSize={10}
        >
          TRAY
        </text>
        <rect
          className={cn('fuse-board__tray', complete && 'fuse-board__tray--done')}
          x={xAt(0) - 4}
          y={trayTop}
          width={xAt(maxT) - xAt(0) + 8}
          height={LANE_H}
          rx={7}
        />
        {state.tray.length === 0 ? (
          <text
            className="fuse-board__empty"
            x={xAt(0) + 6}
            y={trayTop + LANE_H / 2 + 4}
            fontSize={10.5}
          >
            {insert ? 'copies and the new interval land here' : 'stamped groups land here'}
          </text>
        ) : (
          state.tray.map((iv, index) => (
            <Bar
              key={`${iv.start}-${iv.end}-${index}`}
              iv={iv}
              y={trayTop}
              tone="stamped"
              xAt={xAt}
            />
          ))
        )}
        {level.mode === 'coverage' && state.tray.length > 0 ? (
          <text
            className="fuse-board__tally"
            x={xAt(maxT) + 8}
            y={trayTop + LANE_H / 2 + 4}
            fontSize={10}
          >
            {state.tray.map(spanLength).join('+')}
          </text>
        ) : null}
      </svg>
    </div>
  );
});
