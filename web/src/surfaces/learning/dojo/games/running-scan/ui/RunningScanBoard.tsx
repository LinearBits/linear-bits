import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnBudget, dojoGridChromePx } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import type { CarryLevel, CarryState } from '../engine/carry';
import { minText, useRunningScanBoard } from '../RunningScanGameProvider';

const MODE_LABEL = {
  stock: 'max profit · one pass',
  product: 'max product · one pass',
  reach: 'jump game · one pass',
} as const;

/** The recipe the walk follows, so every key can be read against it. */
const RECIPE = {
  stock: 'minP = min(minP, p) · best = max(best, p − minP)',
  product: 'v < 0 ⇒ swap(hi, lo) · hi = max(v, hi·v) · lo = min(v, lo·v)',
  reach: 'while i ≤ reach: reach = max(reach, i + nums[i])',
} as const;

/** What the cursor is called in each loop. */
const CURSOR = { stock: 'day', product: 'v', reach: 'i' } as const;

type BarTone = 'accent' | 'good' | 'muted';

interface Bar {
  from: number;
  to: number;
  label: string;
  tone: BarTone;
}

/**
 * The spans each loop is carrying, drawn under the row: the trade behind best,
 * the runs behind hi, lo and best, or the stretch of the row reach covers.
 */
function barsFor(level: CarryLevel, state: CarryState): Bar[] {
  const n = level.nums.length;
  if (level.mode === 'stock') {
    return state.trade
      ? [
          {
            from: state.trade.buy,
            to: state.trade.sell,
            label: `best +${state.best}`,
            tone: 'good',
          },
        ]
      : [];
  }
  if (level.mode === 'product') {
    // The runs end on the last cell read; mid-swap they have traded places too.
    const end = Math.min(state.i, n) - 1;
    return [
      { from: state.hiFrom, to: end, label: `hi ${state.hi}`, tone: 'accent' },
      { from: state.loFrom, to: end, label: `lo ${state.lo}`, tone: 'muted' },
      { from: state.bestSpan.lo, to: state.bestSpan.hi, label: `best ${state.best}`, tone: 'good' },
    ];
  }
  return [
    {
      from: 0,
      to: Math.min(state.reach, n - 1),
      label: `reach ${state.reach}`,
      tone: 'accent',
    },
  ];
}

interface Register {
  name: string;
  value: string;
  tone?: 'accent' | 'good';
}

function registersFor(level: CarryLevel, state: CarryState): Register[] {
  const under = state.i < level.nums.length && !state.done ? String(level.nums[state.i]) : '—';
  if (level.mode === 'stock') {
    return [
      { name: 'p', value: under },
      { name: 'minP', value: minText(state.minP), tone: 'accent' },
      { name: 'best', value: String(state.best), tone: 'good' },
    ];
  }
  if (level.mode === 'product') {
    return [
      { name: 'v', value: under },
      { name: 'hi', value: String(state.hi), tone: 'accent' },
      { name: 'lo', value: String(state.lo) },
      { name: 'best', value: String(state.best), tone: 'good' },
    ];
  }
  return [
    { name: 'i', value: String(state.i) },
    { name: 'nums[i]', value: under },
    { name: 'reach', value: String(state.reach), tone: 'accent' },
    { name: 'last', value: String(level.nums.length - 1) },
  ];
}

export const RunningScanBoard = memo(function RunningScanBoard() {
  const { level, state, answer, complete } = useRunningScanBoard();
  const n = level.nums.length;
  // The row pays for its own chrome: 4px column gaps, 16px side padding, 3px border.
  // Product rows carry three run bars under the cells, so their cells cap smaller.
  const cellSize = dojoColumnBudget(
    n,
    dojoGridChromePx(n, 4) + 11,
    level.mode === 'product' ? 3 : 3.4,
  );
  const bars = barsFor(level, state).filter((bar) => bar.to >= bar.from);
  const markerRow = 3 + bars.length;
  const stuck = level.mode === 'reach' && !complete && state.i > state.reach;

  return (
    <div
      data-dojo-shake
      className="carry-board"
      role="group"
      aria-label="Row walked once, left to right"
    >
      <p className="carry-board__head">
        <span className="carry-board__mode">{MODE_LABEL[level.mode]}</span>
        <span className="carry-board__recipe">{RECIPE[level.mode]}</span>
      </p>

      <div
        className={cn('carry-board__row', complete && 'carry-board__row--solved')}
        role="grid"
        aria-label={`Row of ${n} cells`}
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {level.nums.map((_, index) => (
          <span
            key={`index-${index}`}
            aria-hidden
            className="carry-board__index"
            style={{ gridRow: 1, gridColumn: index + 1, fontSize: `calc(${cellSize} * 0.24)` }}
          >
            {index}
          </span>
        ))}
        {level.nums.map((value, index) => {
          const cursor = !complete && index === state.i;
          const read = index < state.i;
          const out = level.mode === 'reach' && index > state.reach;
          const trade =
            level.mode === 'stock' &&
            state.trade !== null &&
            (index === state.trade.buy || index === state.trade.sell);
          const best =
            level.mode === 'product' &&
            index >= state.bestSpan.lo &&
            index <= state.bestSpan.hi &&
            index < state.i;
          return (
            <div
              key={index}
              role="gridcell"
              className={cn(
                'carry-cell',
                read && 'carry-cell--read',
                out && 'carry-cell--out',
                level.mode === 'stock' && index === state.minDay && 'carry-cell--min',
                (trade || best) && 'carry-cell--best',
                cursor && !stuck && 'carry-cell--cursor',
                cursor && stuck && 'carry-cell--stuck',
              )}
              style={{
                gridRow: 2,
                gridColumn: index + 1,
                height: cellSize,
                fontSize: `calc(${cellSize} * ${String(value).length > 2 ? 0.34 : 0.42})`,
              }}
              aria-label={`nums[${index}] = ${value}${cursor ? `, ${CURSOR[level.mode]}` : ''}${read ? ', read' : ''}${out ? ', past reach' : ''}`}
            >
              {value}
            </div>
          );
        })}
        {bars.map((bar, row) => (
          <div
            key={`bar-${row}`}
            className={cn('carry-bar', `carry-bar--${bar.tone}`)}
            style={{
              gridRow: 3 + row,
              gridColumn: `${bar.from + 1} / ${bar.to + 2}`,
              fontSize: `calc(${cellSize} * 0.22)`,
            }}
          >
            {bar.label}
          </div>
        ))}
        {level.nums.map((_, index) => {
          const cursor = !complete && index === state.i;
          const min = level.mode === 'stock' && index === state.minDay && !cursor;
          return (
            <div
              key={`marker-${index}`}
              aria-hidden
              className="carry-board__marker-slot"
              style={{ gridRow: markerRow, gridColumn: index + 1 }}
            >
              {cursor ? (
                <span className={cn('carry-marker', stuck && 'carry-marker--stuck')}>
                  <span style={{ fontSize: `calc(${cellSize} * 0.26)` }}>▲</span>
                  <span style={{ fontSize: `calc(${cellSize} * 0.28)` }}>{CURSOR[level.mode]}</span>
                </span>
              ) : min ? (
                <span className="carry-marker carry-marker--min">
                  <span style={{ fontSize: `calc(${cellSize} * 0.24)` }}>minP</span>
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <dl className="carry-board__regs" aria-label="Registers the loop carries">
        {registersFor(level, state).map((register) => (
          <div
            key={register.name}
            className={cn('carry-reg', register.tone && `carry-reg--${register.tone}`)}
          >
            <dt>{register.name}</dt>
            <dd>{register.value}</dd>
          </div>
        ))}
        {level.mode === 'product' && state.swapped ? (
          <div className="carry-reg carry-reg--flag">
            <dt>hi ⇄ lo</dt>
            <dd>swapped</dd>
          </div>
        ) : null}
        {/* What the walk returned: a chip of the strip, so finishing never grows the board. */}
        {complete && answer !== null ? (
          <div className="carry-reg carry-reg--answer" role="status">
            <dt>answer</dt>
            <dd>{String(answer)}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
});
