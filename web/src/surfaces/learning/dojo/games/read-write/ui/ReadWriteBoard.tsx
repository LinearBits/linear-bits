import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnBudget, dojoGridChromePx } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { answerOf } from '../engine/compact';
import { useReadWriteBoard } from '../ReadWriteGameProvider';

/**
 * The state of the slot under r — not the key that answers it. The player
 * still has to read nums[r] (against nums[r − 1] on a sorted row) to know
 * whether it is a keeper; the refusals and the intro card teach the keys.
 */
const PHASE_LABEL = {
  scan: 'reading',
  fill: 'filling zeros',
  answer: 'scan over',
  done: 'compacted',
} as const;

const MODE_LABEL = {
  zeros: 'move zeroes in place',
  dedupe: 'remove duplicates in place',
} as const;

/** The end column, where a pointer stands once it has walked off the row, is this much of a slot. */
const END_SHARE = 0.6;

type SlotRole = 'kept' | 'filled' | 'fill' | 'passed' | 'reading' | 'unread' | 'loose';

const ROLE_LABEL: Record<SlotRole, string> = {
  kept: 'kept',
  filled: 'zero written',
  fill: 'to fill with 0',
  passed: 'read, free to overwrite',
  reading: 'under r',
  unread: 'not read yet',
  loose: "doesn't matter",
};

function span(lo: number, hi: number): string {
  return lo === hi ? `${lo}` : `${lo}..${hi}`;
}

export const ReadWriteBoard = memo(function ReadWriteBoard() {
  const { level, state, phase, keepers, complete } = useReadWriteBoard();
  const n = state.row.length;
  const zeros = level.mode === 'zeros';
  const scanning = phase === 'scan';
  // n slots and a narrow end column pay for their own chrome: 4px column gaps,
  // 16px side padding, 3px border.
  const cellSize = dojoColumnBudget(n + END_SHARE, dojoGridChromePx(n + 1, 4) + 11, 3.4);
  const endSize = `calc(${cellSize} * ${END_SHARE})`;

  /**
   * Where a slot stands in the pass. Move zeroes' prefix is the keepers until
   * the fill starts, then keepers and written zeros; remove duplicates' prefix
   * is [0, w), and once the scan is over everything from w on is loose.
   */
  const roleOf = (index: number): SlotRole => {
    if (zeros && !scanning) {
      if (index < keepers) return 'kept';
      return index < state.w ? 'filled' : 'fill';
    }
    if (index < state.w) return 'kept';
    if (!scanning) return 'loose';
    if (index < state.r) return 'passed';
    return index === state.r ? 'reading' : 'unread';
  };

  const k = zeros ? keepers : (state.k ?? state.w);
  const readout = complete
    ? zeros
      ? `non-zeros in ${span(0, k - 1)}, zeros in ${span(k, n - 1)} — returns nothing`
      : `nums[0..${k - 1}] = ${answerOf(level, state).join(' ')}${k < n ? ` · ${span(k, n - 1)} don't matter` : ''}`
    : phase === 'scan'
      ? `${state.w} ${zeros ? 'kept' : 'distinct'} so far · ${n - state.r} unread`
      : phase === 'fill'
        ? `${n - state.w} ${n - state.w === 1 ? 'zero' : 'zeros'} left to write from w = ${state.w}`
        : `the scan is over — w = ${state.w} is the answer`;

  return (
    <div
      data-dojo-shake
      className="rw-board"
      role="group"
      aria-label="Row compacted in place with a read and a write pointer"
    >
      <p className="rw-board__head">
        <span className="rw-board__phase">{PHASE_LABEL[phase]}</span>
        <span className="rw-board__mode">{MODE_LABEL[level.mode]}</span>
        <span className="rw-board__ask">
          r = {state.r} · w = {state.w}
          {scanning && !zeros ? ` · nums[r] vs nums[r − 1]` : ''}
        </span>
      </p>

      <div
        className={cn('rw-board__row', complete && 'rw-board__row--solved')}
        role="grid"
        aria-label={`Row of ${n} slots`}
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize}) ${endSize}` }}
      >
        {Array.from({ length: n + 1 }, (_, index) => {
          const here = !complete && index === state.w;
          return (
            <div
              key={`w-${index}`}
              aria-hidden
              className="rw-board__rail-slot"
              style={{ height: `calc(${cellSize} * 0.62)` }}
            >
              {here ? (
                <span className="rw-marker rw-marker--w">
                  <span style={{ fontSize: `calc(${cellSize} * 0.32)` }}>w</span>
                  <span style={{ fontSize: `calc(${cellSize} * 0.26)` }}>▼</span>
                </span>
              ) : null}
            </div>
          );
        })}

        {state.row.map((value, index) => {
          const role = roleOf(index);
          const isW = !complete && index === state.w;
          const isPrev = scanning && !zeros && index === state.r - 1;
          return (
            <div
              key={index}
              role="gridcell"
              className={cn(
                'rw-tile',
                `rw-tile--${role}`,
                isW && scanning && 'rw-tile--target',
                isPrev && 'rw-tile--prev',
              )}
              style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.4)` }}
              aria-label={`nums[${index}] = ${value}, ${ROLE_LABEL[role]}${isW ? ', w' : ''}${isPrev ? ', r − 1' : ''}`}
            >
              <span>{value}</span>
              <span className="rw-tile__index" style={{ fontSize: `calc(${cellSize} * 0.2)` }}>
                {index}
              </span>
            </div>
          );
        })}
        <div
          aria-hidden
          className="rw-board__end"
          style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.22)` }}
        >
          end
        </div>

        {Array.from({ length: n + 1 }, (_, index) => {
          const here = !complete && index === state.r;
          const prev = scanning && !zeros && index === state.r - 1;
          return (
            <div
              key={`r-${index}`}
              aria-hidden
              className="rw-board__rail-slot"
              style={{ height: `calc(${cellSize} * 0.62)` }}
            >
              {here ? (
                <span className="rw-marker rw-marker--r">
                  <span style={{ fontSize: `calc(${cellSize} * 0.26)` }}>▲</span>
                  <span style={{ fontSize: `calc(${cellSize} * 0.32)` }}>r</span>
                </span>
              ) : prev ? (
                <span className="rw-marker rw-marker--prev">
                  <span style={{ fontSize: `calc(${cellSize} * 0.26)` }}>△</span>
                  <span style={{ fontSize: `calc(${cellSize} * 0.24)` }}>r−1</span>
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <p
        className={cn('rw-board__readout', complete && 'rw-board__readout--done')}
        aria-live="polite"
      >
        <span className="rw-board__k">k = {complete ? k : '…'}</span>
        <span className="rw-board__note">{readout}</span>
      </p>
    </div>
  );
});
