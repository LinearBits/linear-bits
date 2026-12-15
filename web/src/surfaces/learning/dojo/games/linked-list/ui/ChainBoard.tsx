import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { nextPointers } from '../engine/chain';
import { useChainBoard } from '../ChainGameProvider';

/** Pointer badges under a node, so "where is prev?" is never a guess. */
function Pointers({ labels }: { labels: string[] }) {
  return <span className="chain-node__pointers">{labels.length ? labels.join(' ') : ' '}</span>;
}

export const ChainBoard = memo(function ChainBoard() {
  const { level, state, complete } = useChainBoard();
  const live = state.mode === 'reverse' ? state.next : nextPointers(level);

  return (
    <div
      data-dojo-shake
      className="chain-board"
      role="group"
      aria-label={
        level.mode === 'reverse' ? 'Linked list being reversed' : 'Linked list being chased'
      }
    >
      <div className="chain-board__row" role="list">
        {level.values.map((value, index) => {
          const labels: string[] = [];
          if (state.mode === 'reverse') {
            if (state.prev === index) labels.push('prev');
            if (state.curr === index) labels.push('curr');
            if (state.saved === index) labels.push('next');
          } else {
            if (state.slow === index) labels.push('slow');
            if (state.fast === index) labels.push('fast');
          }
          const target = live[index] ?? null;
          const backwards = target !== null && target < index;
          return (
            <div key={index} role="listitem" className="chain-node">
              <span
                className={cn(
                  'chain-node__cell',
                  labels.includes('curr') && 'chain-node__cell--curr',
                  labels.includes('prev') && 'chain-node__cell--prev',
                  labels.includes('slow') && 'chain-node__cell--prev',
                  labels.includes('fast') && 'chain-node__cell--curr',
                )}
                aria-label={`${value}${labels.length ? `, ${labels.join(' and ')}` : ''}`}
              >
                {value}
              </span>
              <Pointers labels={labels} />
              <span
                className={cn(
                  'chain-node__link',
                  target === null && 'chain-node__link--null',
                  backwards && 'chain-node__link--back',
                )}
                aria-label={
                  target === null
                    ? 'points at null'
                    : `points at ${level.values[target]}${backwards ? ', backwards' : ''}`
                }
              >
                {target === null ? '⌀' : backwards ? '←' : '→'}
              </span>
            </div>
          );
        })}
      </div>
      {state.mode === 'cycle' && level.cycleAt != null ? (
        <p className="chain-board__loop">
          the tail links back into the chain — that is what the pointers are hunting
        </p>
      ) : null}
      {state.mode === 'reverse' && !complete ? (
        <p className="chain-board__loop">
          prev {state.prev === null ? '⌀' : level.values[state.prev]} · curr{' '}
          {state.curr === null ? '⌀' : level.values[state.curr]} · saved{' '}
          {state.saved === null ? '—' : level.values[state.saved]}
        </p>
      ) : null}
    </div>
  );
});
