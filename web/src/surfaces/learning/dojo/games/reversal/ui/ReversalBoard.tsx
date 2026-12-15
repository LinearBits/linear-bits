import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnBudget, dojoGridChromePx } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { useReversalBoard } from '../ReversalGameProvider';

/**
 * The state of the pair under the markers — not the key that answers it. The
 * player still has to read i against j to know what the loop owes next; the
 * refusal messages and the intro card are where the keys are taught.
 */
const PHASE_LABEL = {
  swap: 'pair unswapped',
  close: 'pair swapped',
  seal: 'segment mirrored',
  done: 'settled',
} as const;

const MODE_LABEL = {
  reverse: 'reverse in place',
  rotate: 'rotate = three reversals',
  words: 'reverse words in place',
} as const;

function tileText(tile: string): string {
  return tile === ' ' ? '␣' : tile;
}

export const ReversalBoard = memo(function ReversalBoard() {
  const { level, state, segments, segment, goal, phase, complete } = useReversalBoard();
  const n = state.row.length;
  // The row pays for its own chrome: 4px column gaps, 16px side padding, 3px border.
  const cellSize = dojoColumnBudget(n, dojoGridChromePx(n, 4) + 11, 3.4);

  /**
   * A tile is settled once the algorithm is finished with it: it has to be
   * behind the markers of the live segment AND belong to no segment still
   * ahead on the ladder. On the whole-row mirror of a rotation the second test
   * is what matters — every tile there is reversed again by a later segment.
   */
  const settledAt = (index: number): boolean => {
    if (complete) return true;
    const ahead = segments.some(
      (entry, at) => at > state.seg && index >= entry.lo && index <= entry.hi,
    );
    if (ahead) return false;
    const inSegment = index >= segment.lo && index <= segment.hi;
    return inSegment ? index < state.i || index > state.j : true;
  };

  return (
    <div
      data-dojo-shake
      className="flip-board"
      role="group"
      aria-label="Row of tiles being reversed in place"
    >
      <p className="flip-board__head">
        <span className="flip-board__phase">{PHASE_LABEL[phase]}</span>
        <span className="flip-board__mode">{MODE_LABEL[level.mode]}</span>
        {!complete ? (
          <span className="flip-board__ask">
            i = {state.i} · j = {state.j} · {segment.label}
          </span>
        ) : (
          <span className="flip-board__ask">every segment sealed</span>
        )}
      </p>

      <div
        className={cn('flip-board__row', complete && 'flip-board__row--solved')}
        role="grid"
        aria-label={`Row of ${n} tiles`}
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {state.row.map((tile, index) => {
          const inSegment = !complete && index >= segment.lo && index <= segment.hi;
          // Idle: a segment that still lies ahead will come back for this tile.
          const ahead =
            !complete &&
            segments.some((entry, at) => at > state.seg && index >= entry.lo && index <= entry.hi);
          const settled = settledAt(index);
          const isI = !complete && index === state.i;
          const isJ = !complete && index === state.j;
          const live = isI || isJ;
          return (
            <div
              key={index}
              role="gridcell"
              className={cn(
                'flip-tile',
                !inSegment && !complete && ahead && 'flip-tile--idle',
                settled && 'flip-tile--settled',
                live && inSegment && state.i < state.j && !state.swapped && 'flip-tile--live',
                live && inSegment && state.i < state.j && state.swapped && 'flip-tile--swapped',
                // Only the odd middle tile is its own mirror; crossed markers
                // stand on two tiles that are settled, not met.
                live && inSegment && state.i === state.j && 'flip-tile--met',
              )}
              style={{ height: cellSize, fontSize: `calc(${cellSize} * 0.42)` }}
              aria-label={`row[${index}] = ${tileText(tile)}${isI ? ', i' : ''}${isJ ? ', j' : ''}${settled ? ', settled' : ''}`}
            >
              {tileText(tile)}
            </div>
          );
        })}
        {state.row.map((_, index) => {
          const isI = !complete && index === state.i;
          const isJ = !complete && index === state.j;
          const label = isI && isJ ? 'i·j' : isI ? 'i' : isJ ? 'j' : null;
          return (
            <div
              key={`marker-${index}`}
              aria-hidden
              className="flip-board__marker-slot"
              style={{ height: `calc(${cellSize} * 0.62)` }}
            >
              {label ? (
                <span
                  className={cn(
                    'flip-marker',
                    state.i >= state.j && 'flip-marker--met',
                    state.swapped && state.i < state.j && 'flip-marker--swapped',
                  )}
                >
                  <span style={{ fontSize: `calc(${cellSize} * 0.26)` }}>▲</span>
                  <span style={{ fontSize: `calc(${cellSize} * 0.32)` }}>{label}</span>
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      {segments.length > 1 ? (
        <ol className="flip-board__ladder" aria-label="Segments to reverse, in order">
          {segments.map((entry, index) => {
            const done = complete || index < state.seg;
            const active = !complete && index === state.seg;
            return (
              <li
                key={index}
                className={cn('flip-seg', done && 'flip-seg--done', active && 'flip-seg--active')}
                aria-current={active ? 'step' : undefined}
              >
                <span className="flip-seg__num">{index + 1}</span>
                <span>{entry.label}</span>
                {entry.lo >= entry.hi ? <span className="flip-seg__note">one tile</span> : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      <div className="flip-board__goal">
        <span className="flip-board__goal-label">goal</span>
        <div className="flip-board__goal-cells" aria-label="The row this level ends on">
          {goal.map((tile, index) => (
            <span
              key={index}
              className={cn(
                'flip-goal-cell',
                settledAt(index) && state.row[index] === tile && 'flip-goal-cell--hit',
              )}
            >
              {tileText(tile)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
});
