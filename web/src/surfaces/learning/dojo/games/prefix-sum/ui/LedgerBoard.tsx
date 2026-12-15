import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { answerFor } from '../engine/ledger';
import { useLedgerBoard } from '../LedgerGameProvider';

export const LedgerBoard = memo(function LedgerBoard() {
  const { level, state, phase, query, complete } = useLedgerBoard();
  const n = level.values.length;
  /** Highest P index already written on the page. */
  const built = state.prefix.length - 1;

  return (
    <div className="ledger-board" role="group" aria-label="Prefix ledger">
      <div data-dojo-shake className="ledger-board__sheet">
        <div className="ledger-board__row" aria-label="Values">
          <span className="ledger-board__row-label">values</span>
          {level.values.map((value, index) => {
            const entry = index + 1;
            const inRange = query != null && entry >= query.l && entry <= query.r;
            return (
              <span
                key={entry}
                className={cn('ledger-board__cell', inRange && 'ledger-board__cell--range')}
                aria-label={`value ${entry} is ${value}${inRange ? ', in range' : ''}`}
              >
                <span className="ledger-board__figure">{value}</span>
                <span className="ledger-board__index">{entry}</span>
              </span>
            );
          })}
        </div>
        <div className="ledger-board__row" aria-label="Ledger entries">
          <span className="ledger-board__row-label">ledger</span>
          {Array.from({ length: n + 1 }, (_, index) => {
            const written = index <= built;
            const isCursor = index === state.cursor && !complete;
            return (
              <span
                key={index}
                className={cn(
                  'ledger-board__entry',
                  index === 0 && 'ledger-board__entry--sentinel',
                  !written && 'ledger-board__entry--empty',
                  index === state.pickedRight && 'ledger-board__entry--picked',
                  isCursor && 'ledger-board__entry--cursor',
                )}
                aria-label={written ? `P${index} = ${state.prefix[index]}` : `P${index}, not built`}
              >
                <span className="ledger-board__figure">{written ? state.prefix[index] : '·'}</span>
                <span className="ledger-board__index">P{index}</span>
              </span>
            );
          })}
        </div>
      </div>
      <p className="ledger-board__marquee">
        {complete ? (
          'page settled — every range answered'
        ) : phase === 'build' ? (
          <>
            <span className="ledger-board__marquee-kind">pass</span> P[{built + 1}] = P[{built}] +{' '}
            {level.values[built]}
          </>
        ) : query ? (
          <>
            <span className="ledger-board__marquee-kind">
              sum({query.l}..{query.r})
            </span>{' '}
            ={' '}
            <span
              className={cn(
                'ledger-board__slot',
                state.pickedRight != null && 'ledger-board__slot--filled',
              )}
            >
              {state.pickedRight != null ? state.prefix[query.r] : 'P[r]'}
            </span>{' '}
            − <span className="ledger-board__slot">P[l−1]</span>
          </>
        ) : null}
      </p>
      {state.queryAt > 0 ? (
        <div className="ledger-board__answers" aria-label="Settled ranges">
          {level.queries.slice(0, state.queryAt).map((settled, index) => (
            <span key={index} className="ledger-board__answer">
              {settled.l}..{settled.r} → {state.prefix[settled.r]} − {state.prefix[settled.l - 1]} ={' '}
              {answerFor(level, state, index)}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
});
