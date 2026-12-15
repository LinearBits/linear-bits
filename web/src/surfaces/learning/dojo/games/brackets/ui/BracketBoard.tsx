import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { useBracketBoard } from '../BracketGameProvider';

export const BracketBoard = memo(function BracketBoard() {
  const { level, state, complete } = useBracketBoard();
  const width = dojoColumnShare(level.tokens.length, 44, 3);
  const closedBy = useMemo(
    () => new Map(Object.entries(state.matched).map(([open, close]) => [Number(open), close])),
    [state.matched],
  );
  const closers = useMemo(() => new Set(closedBy.values()), [closedBy]);
  const onStack = useMemo(() => new Set(state.stack), [state.stack]);

  return (
    <div
      data-dojo-shake
      className="bracket-board"
      role="group"
      aria-label="Bracket string and the matching stack"
    >
      <div className="bracket-board__row" role="list" aria-label="Incoming string">
        {level.tokens.map((token, index) => {
          const matched = closedBy.has(index) || closers.has(index);
          const waiting = onStack.has(index);
          const live = index === state.next && !complete;
          return (
            <span
              key={index}
              role="listitem"
              style={{ width, minWidth: '2.1rem' }}
              className={cn(
                'bracket-cell',
                matched && 'bracket-cell--matched',
                waiting && 'bracket-cell--waiting',
                live && 'bracket-cell--live',
                index > state.next && 'bracket-cell--pending',
              )}
              aria-label={`${token}${live ? ', incoming' : matched ? ', matched' : waiting ? ', waiting to close' : ''}`}
            >
              {token}
            </span>
          );
        })}
      </div>
      <div className="bracket-stack" aria-label="Stack of unmatched openers, top is last">
        <p className="bracket-stack__label">stack</p>
        <div className="bracket-stack__body">
          {state.stack.map((index, position) => (
            <span
              key={index}
              className={cn(
                'bracket-stack__chip',
                position === state.stack.length - 1 && 'bracket-stack__chip--top',
              )}
            >
              {level.tokens[index]}
            </span>
          ))}
          {state.stack.length === 0 ? (
            <span className="bracket-stack__empty">{complete ? 'clear' : 'empty'}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
});
