import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnBudget, dojoGridChromePx } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { useNextPermutationBoard } from '../NextPermutationGameProvider';
import type { PermuteState } from '../engine/permute';

/**
 * The scan the board is on — not the key that answers it. Whether i stands on
 * a rise, or j on a value bigger than the dip, is for the player to read off
 * the tiles; the refusals and the intro card teach the keys.
 */
const PHASE_LABEL = {
  dip: 'find the dip',
  successor: 'find its successor',
  flip: 'flip the tail',
  done: 'settled',
} as const;

/** The cursor line under the phase chip: the values the next decision compares. */
function askLine(state: PermuteState, noDip: boolean): string {
  const { row, i, j, lo, hi } = state;
  if (state.phase === 'dip') return `i = ${i} · ${row[i]} vs ${row[i + 1]}`;
  if (state.phase === 'successor') return `dip ${row[i]} at i = ${i} · j = ${j} holds ${row[j]}`;
  if (state.phase === 'flip') return `${noDip ? 'no dip · ' : ''}lo = ${lo} · hi = ${hi}`;
  return noDip ? 'wrapped to the first arrangement' : 'next permutation';
}

/** The bracket under the tail: what the stretch right of i is at this point of the run. */
function tailLabel(state: PermuteState, noDip: boolean, span: number): string {
  if (state.phase === 'done') return 'ascending';
  if (state.phase === 'flip') {
    if (noDip) return span >= 4 ? 'whole row — flip to ascending' : 'whole row';
    return span >= 3 ? 'flip to ascending' : 'flip';
  }
  return span >= 3 ? 'non-increasing tail' : 'tail';
}

export const NextPermutationBoard = memo(function NextPermutationBoard() {
  const { state, phase, tail, noDip, goal, complete } = useNextPermutationBoard();
  const { row, i, j, lo, hi } = state;
  const n = row.length;
  // The row pays for its own chrome: 4px column gaps, 16px side padding, 3px border.
  const cellSize = dojoColumnBudget(n, dojoGridChromePx(n, 4) + 11, 3.4);
  const span = tail.hi - tail.lo + 1;
  const scanning = phase === 'dip' || phase === 'successor';

  /**
   * A tile is settled once the algorithm is done with it for good. Nothing is
   * while i still looks for the dip; after that, everything left of the dip
   * never moves; once the dip has its successor, the dip is settled too, and
   * so is every tail tile the flip markers have already closed over.
   */
  const settledAt = (index: number): boolean => {
    if (complete) return true;
    if (phase === 'successor') return index < i;
    if (phase === 'flip') return index <= i || index < lo || index > hi;
    return false;
  };

  const markerAt = (index: number): { label: string; tone: 'live' | 'pinned' | 'met' } | null => {
    if (complete) return null;
    if (phase === 'dip') return index === i ? { label: 'i', tone: 'live' } : null;
    if (phase === 'successor') {
      if (index === j) return { label: 'j', tone: 'live' };
      return index === i ? { label: 'i', tone: 'pinned' } : null;
    }
    const met = lo >= hi;
    if (index === lo && index === hi) return { label: 'lo·hi', tone: 'met' };
    if (index === lo) return { label: 'lo', tone: met ? 'met' : 'live' };
    if (index === hi) return { label: 'hi', tone: met ? 'met' : 'live' };
    return index === i ? { label: 'i', tone: 'pinned' } : null;
  };

  return (
    <div
      data-dojo-shake
      className="perm-board"
      role="group"
      aria-label="Row being rearranged into its next permutation"
    >
      <p className="perm-board__head">
        <span className="perm-board__phase">
          {phase === 'flip' && noDip ? 'flip the whole row' : PHASE_LABEL[phase]}
        </span>
        <span className="perm-board__ask">{askLine(state, noDip)}</span>
      </p>

      <div
        className={cn('perm-board__row', complete && 'perm-board__row--solved')}
        role="grid"
        aria-label={`Row of ${n} values`}
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {row.map((value, index) => {
          const inTail = index >= tail.lo && index <= tail.hi;
          const settled = settledAt(index);
          const cursor = scanning && index === (phase === 'dip' ? i : j);
          const flipping = phase === 'flip' && lo < hi && (index === lo || index === hi);
          const marker = markerAt(index);
          return (
            <div
              key={index}
              role="gridcell"
              className={cn(
                'perm-tile',
                scanning && inTail && 'perm-tile--tail',
                // Values j has already walked past: none of them can replace the dip.
                phase === 'successor' && index > j && 'perm-tile--passed',
                settled && 'perm-tile--settled',
                phase === 'successor' && index === i && 'perm-tile--dip',
                cursor && 'perm-tile--cursor',
                flipping && 'perm-tile--flip',
                phase === 'flip' && lo === hi && index === lo && 'perm-tile--met',
              )}
              style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.42)` }}
              aria-label={`nums[${index}] = ${value}${marker ? `, ${marker.label}` : ''}${scanning && inTail ? ', in the tail' : ''}${settled ? ', settled' : ''}`}
            >
              {value}
            </div>
          );
        })}
        {row.map((_, index) => {
          const marker = markerAt(index);
          return (
            <div
              key={`marker-${index}`}
              aria-hidden
              className="perm-board__marker-slot"
              style={{ height: `calc(${cellSize} * 0.62)` }}
            >
              {marker ? (
                <span className={cn('perm-marker', `perm-marker--${marker.tone}`)}>
                  <span style={{ fontSize: `calc(${cellSize} * 0.26)` }}>▲</span>
                  <span style={{ fontSize: `calc(${cellSize} * 0.3)` }}>{marker.label}</span>
                </span>
              ) : null}
            </div>
          );
        })}
        <div
          aria-hidden
          className={cn(
            'perm-board__tail',
            phase === 'flip' && 'perm-board__tail--flip',
            complete && 'perm-board__tail--done',
          )}
          style={{ gridRow: 3, gridColumn: `${tail.lo + 1} / ${tail.hi + 2}` }}
        >
          <span>{tailLabel(state, noDip, span)}</span>
        </div>
      </div>

      <div className="perm-board__goal">
        <span className="perm-board__goal-label">goal</span>
        <div className="perm-board__goal-cells" aria-label="The next permutation of the row">
          {goal.map((value, index) => (
            <span
              key={index}
              className={cn(
                'perm-goal-cell',
                settledAt(index) && row[index] === value && 'perm-goal-cell--hit',
              )}
            >
              {value}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
});
