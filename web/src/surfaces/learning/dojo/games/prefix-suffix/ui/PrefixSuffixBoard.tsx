import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnBudget, dojoGridChromePx } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { usePrefixSuffixBoard } from '../PrefixSuffixGameProvider';
import { cellStage, leftProduct, times } from '../engine/sides';

/**
 * The state of the cell under the cursor — not the key that answers it. The
 * player still reads the slot against the register to know what the loop owes.
 */
const PHASE_LABEL = {
  write: 'slot not written',
  fold: 'slot written',
  turn: 'off the right end',
  done: 'both sides in',
} as const;

const STAGE_LABEL = {
  blank: 'blank',
  left: 'left product',
  final: 'final',
} as const;

interface Readout {
  slot: string;
  left: string;
  right: string;
  /** The slot's final product, once pass 2 has written it. */
  result: string | null;
  note: string | null;
}

/** Which values a register has folded in so far. */
function spanLabel(lo: number, hi: number): string {
  if (lo > hi) return 'nothing yet';
  return lo === hi ? `nums[${lo}]` : `nums[${lo}..${hi}]`;
}

export const PrefixSuffixBoard = memo(function PrefixSuffixBoard() {
  const { level, state, phase, complete } = usePrefixSuffixBoard();
  const nums = level.nums;
  const n = nums.length;
  // A row label column on the left and an end slot on the right (pass 1's
  // turn-around point, i = n) frame the n cells; all three pay for 4px gaps,
  // 16px side padding and a 3px border.
  const columns = n + 2;
  const cellSize = dojoColumnBudget(columns, dojoGridChromePx(columns, 4) + 11, 2.8);
  const live = !complete;
  const cursor = live ? state.i : null;
  const goingRight = state.pass === 1;
  const arrow = goingRight ? '→' : '←';
  const atEnd = live && phase === 'turn';

  /** The current cell's product so far, as the algorithm knows it at this beat. */
  const readout: Readout = complete
    ? { slot: 'out[i]', left: 'left', right: 'right', result: null, note: 'for every i' }
    : atEnd
      ? {
          slot: 'out[k]',
          left: 'left',
          right: '?',
          result: null,
          note: 'the right side comes on the way back',
        }
      : state.pass === 1
        ? { slot: `out[${state.i}]`, left: String(state.pre), right: '?', result: null, note: null }
        : {
            slot: `out[${state.i}]`,
            left: String(leftProduct(nums, state.i)),
            right: String(state.suf),
            result: state.wrote ? String(times(leftProduct(nums, state.i), state.suf)) : null,
            note: null,
          };

  return (
    <div
      data-dojo-shake
      className="xs-board"
      role="group"
      aria-label="Two passes filling out with left and right products"
    >
      <p className="xs-board__head">
        <span className="xs-board__phase">{PHASE_LABEL[phase]}</span>
        <span className="xs-board__pass">
          {complete
            ? 'two passes done'
            : goingRight
              ? `pass 1 ${arrow} left products`
              : `pass 2 ${arrow} right products`}
        </span>
        {live ? <span className="xs-board__ask">i = {state.i}</span> : null}
      </p>

      <div
        className={cn('xs-board__grid', complete && 'xs-board__grid--solved')}
        role="grid"
        aria-label={`Row of ${n} values and their out slots`}
        style={{ gridTemplateColumns: `repeat(${columns}, ${cellSize})` }}
      >
        <span className="xs-board__label" style={{ fontSize: `calc(${cellSize} * 0.26)` }}>
          nums
        </span>
        {nums.map((value, index) => (
          <div
            key={`num-${index}`}
            role="gridcell"
            className={cn('xs-num', index === cursor && 'xs-num--live')}
            style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.4)` }}
            aria-label={`nums[${index}] = ${value}${index === cursor ? ', i' : ''}`}
          >
            {value}
          </div>
        ))}
        <span aria-hidden />

        <span className="xs-board__label" style={{ fontSize: `calc(${cellSize} * 0.26)` }}>
          out
        </span>
        {state.out.map((slot, index) => {
          const stage = cellStage(state, index);
          return (
            <div
              key={`out-${index}`}
              role="gridcell"
              className={cn(
                'xs-out',
                `xs-out--${stage}`,
                index === cursor && 'xs-out--live',
                index === cursor && state.wrote && 'xs-out--written',
              )}
              style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.36)` }}
              aria-label={`out[${index}] = ${slot ?? 'blank'}, ${STAGE_LABEL[stage]}${index === cursor ? ', i' : ''}`}
            >
              {slot ?? '·'}
            </div>
          );
        })}
        <div
          aria-hidden
          className={cn('xs-board__end', atEnd && 'xs-board__end--live')}
          style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.26)` }}
        >
          end
        </div>

        <span aria-hidden />
        {Array.from({ length: n + 1 }, (_, index) => {
          const here = cursor === index && (index < n || atEnd);
          return (
            <div
              key={`marker-${index}`}
              aria-hidden
              className="xs-board__marker-slot"
              style={{ height: `calc(${cellSize} * 0.42)` }}
            >
              {here ? (
                <span className={cn('xs-marker', atEnd && 'xs-marker--end')}>
                  <span style={{ fontSize: `calc(${cellSize} * 0.26)` }}>▲</span>
                  <span style={{ fontSize: `calc(${cellSize} * 0.3)` }}>
                    {goingRight ? `i ${arrow}` : `${arrow} i`}
                  </span>
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="xs-board__regs" aria-label="Running products">
        <span
          className={cn(
            'xs-reg',
            live && state.pass === 1 && 'xs-reg--active',
            state.pass === 2 && 'xs-reg--spent',
          )}
        >
          <span className="xs-reg__name">pre</span>
          <span className="xs-reg__value">{state.pre}</span>
          <span className="xs-reg__note">
            {state.pass === 1 ? spanLabel(0, state.i - 1) : 'pass 1 done'}
          </span>
        </span>
        <span
          className={cn(
            'xs-reg',
            live && state.pass === 2 && 'xs-reg--active',
            state.pass === 1 && 'xs-reg--idle',
          )}
        >
          <span className="xs-reg__name">suf</span>
          <span className="xs-reg__value">{state.suf}</span>
          <span className="xs-reg__note">
            {state.pass === 1 ? 'waits for pass 2' : spanLabel(state.i + 1, n - 1)}
          </span>
        </span>
      </div>

      <p className="xs-board__readout" aria-live="polite">
        <span className="xs-board__readout-slot">{readout.slot}</span>
        <span>=</span>
        <span className={cn('xs-term', readout.left !== '?' && 'xs-term--known')}>
          {readout.left}
        </span>
        <span>×</span>
        <span className={cn('xs-term', readout.right !== '?' && 'xs-term--known')}>
          {readout.right}
        </span>
        {readout.result !== null ? (
          <>
            <span>=</span>
            <span className="xs-term xs-term--final">{readout.result}</span>
          </>
        ) : null}
        {readout.note ? <span className="xs-board__readout-note">{readout.note}</span> : null}
      </p>
    </div>
  );
});
