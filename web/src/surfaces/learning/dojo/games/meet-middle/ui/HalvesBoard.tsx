import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { isSorted } from '../engine/halves';
import { useHalvesBoard } from '../HalvesGameProvider';

const PHASE_LABEL = {
  enumerate: 'enumerate',
  sort: 'sort',
  match: 'match',
  done: 'settled',
} as const;

/** One team's raw readings, with what the walk has decided about each. */
function Readings({
  label,
  values,
  decided,
  at,
}: {
  label: string;
  values: readonly number[];
  /** Left team only: the take/skip verdict already recorded for each reading. */
  decided?: readonly ('take' | 'skip')[];
  /** Left team only: the reading the walk is standing on, or -1. */
  at?: number;
}) {
  return (
    <div className="halves-board__strip">
      <p className="halves-board__strip-label">{label}</p>
      <div className="halves-board__cells" role="list" aria-label={label}>
        {values.map((value, index) => {
          const verdict = decided?.[index];
          return (
            <span
              key={index}
              role="listitem"
              className={cn(
                'halves-cell',
                verdict === 'take' && 'halves-cell--taken',
                verdict === 'skip' && 'halves-cell--skipped',
                index === at && 'halves-cell--live',
              )}
              aria-label={`reading ${value}${verdict ? `, ${verdict}` : ''}`}
            >
              {value}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export const HalvesBoard = memo(function HalvesBoard() {
  const { level, state, left, right, query, wanted, complete } = useHalvesBoard();
  const walking = state.phase === 'enumerate';
  const searching = state.phase === 'match';

  return (
    <div
      data-dojo-shake
      className="halves-board"
      role="group"
      aria-label="Two halves of the valley meeting in the middle"
    >
      <p className="halves-board__head">
        <span className="halves-board__phase">{PHASE_LABEL[state.phase]}</span>
        <span className="halves-board__target">target {level.target}</span>
        {searching && query !== null ? (
          <span className="halves-board__ask">
            {query} + ? = {level.target} · the table is asked for {wanted}
          </span>
        ) : null}
        {complete ? <span className="halves-board__ask">both halves reported in</span> : null}
      </p>

      <div className="halves-board__cols">
        <section className="halves-board__col" aria-label="Left survey team">
          <p className="halves-board__col-label">left team · t takes, s skips</p>
          <Readings
            label="its readings"
            values={left}
            decided={state.path}
            at={walking ? state.path.length : -1}
          />
          <div className="halves-board__strip">
            <p className="halves-board__strip-label">trail</p>
            <div className="halves-board__cells">
              {state.path.length === 0 && state.forced === null ? (
                <span className="halves-board__empty">at the valley mouth</span>
              ) : (
                state.path.map((decision, index) => (
                  <span key={index} className="halves-trail" aria-hidden>
                    {decision === 'take' ? 't' : 's'}
                  </span>
                ))
              )}
              {state.forced !== null && walking ? (
                <span className="halves-trail halves-trail--forced">
                  {state.forced === 'take' ? 't' : 's'} next
                </span>
              ) : null}
            </div>
          </div>
          <div className="halves-board__strip">
            <p className="halves-board__strip-label">
              subset sums logged ({state.leftSums.length} of {2 ** left.length})
            </p>
            <div className="halves-board__cells" role="list" aria-label="Left subset sums">
              {state.leftSums.length === 0 ? (
                <span className="halves-board__empty">nothing walked yet</span>
              ) : (
                state.leftSums.map((sum, index) => (
                  <span
                    key={index}
                    role="listitem"
                    className={cn(
                      'halves-cell halves-cell--sum',
                      searching && sum === query && 'halves-cell--live',
                    )}
                  >
                    {sum}
                  </span>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="halves-board__col" aria-label="Right survey team">
          <p className="halves-board__col-label">right team · w swaps, n steps, m dials</p>
          <Readings label="its readings" values={right} />
          <div className="halves-board__strip">
            <p className="halves-board__strip-label">
              {state.phase !== 'sort'
                ? 'its table'
                : isSorted(state.table)
                  ? 'its table — in order, one pass to prove it'
                  : 'its table — still jumbled'}
            </p>
            <div className="halves-board__cells" role="list" aria-label="Right subset sum table">
              {state.table.map((value, index) => {
                const pair =
                  state.phase === 'sort' && (index === state.cursor || index === state.cursor + 1);
                const outside = searching && (index < state.lo || index >= state.hi);
                return (
                  <span
                    key={index}
                    role="listitem"
                    className={cn(
                      'halves-cell halves-cell--sum',
                      pair && 'halves-cell--pair',
                      outside && 'halves-cell--out',
                      searching && index === state.probe && 'halves-cell--probe',
                    )}
                    aria-label={`${value}${outside ? ', ruled out' : ''}${index === state.probe ? ', probe' : ''}`}
                  >
                    {value}
                  </span>
                );
              })}
            </div>
          </div>
          <div className="halves-board__strip">
            <p className="halves-board__strip-label">pairs that reach the target</p>
            <div className="halves-board__cells" role="list" aria-label="Matching pairs">
              {state.pairs.length === 0 ? (
                <span className="halves-board__empty">
                  {level.phases === 3 ? 'none joined yet' : 'this level stops before the join'}
                </span>
              ) : (
                state.pairs.map((pair, index) => (
                  <span key={index} role="listitem" className="halves-pair">
                    {pair.left} + {pair.right}
                  </span>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
});
