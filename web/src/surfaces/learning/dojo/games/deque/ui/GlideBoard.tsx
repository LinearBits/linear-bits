import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import type { GlideMoveKind } from '../engine/glide';
import { useGlideBoard } from '../GlideGameProvider';

const HINTS: Record<GlideMoveKind, string> = {
  pop: 'the back is not above this one — drop it with p',
  admit: 'admit this index with i',
  expire: 'the front slid out — expire it with e',
  report: 'window full — report the front with ↵',
};

export const GlideBoard = memo(function GlideBoard() {
  const { level, state, hint, complete } = useGlideBoard();
  const { values, width } = level;
  const at = state.at;
  const start = at - width + 1;
  const held = useMemo(() => new Set(state.deque), [state.deque]);
  const windows = values.length - width + 1;

  return (
    <div className="glide-board">
      <p className="glide-board__head">
        {complete || !hint ? (
          'runway swept'
        ) : (
          <>
            <span className="glide-board__phase">{state.phase}</span> index {at} · value{' '}
            {values[at]}
            <span className="glide-board__hint"> · {HINTS[hint]}</span>
          </>
        )}
      </p>
      <div data-dojo-shake className="glide-board__strip" role="group" aria-label="Glider runway">
        {values.map((value, index) => {
          const inWindow = !complete && index >= Math.max(start, 0) && index <= at;
          return (
            <span
              key={index}
              className={cn(
                'glide-board__cell',
                inWindow && 'glide-board__cell--window',
                !complete && index === at && 'glide-board__cell--incoming',
                held.has(index) && 'glide-board__cell--held',
                index < at && !held.has(index) && 'glide-board__cell--past',
              )}
              aria-label={`index ${index}, value ${value}${held.has(index) ? ', still a candidate' : ''}`}
            >
              <span className="glide-board__index">{index}</span>
              <span className="glide-board__value">{value}</span>
            </span>
          );
        })}
      </div>
      <div className="glide-board__row">
        <span className="glide-board__label">deque</span>
        <div className="glide-board__deque" role="group" aria-label="Candidates, front first">
          {state.left?.reason === 'expired' ? (
            <span className="glide-board__chip glide-board__chip--ghost">
              <span className="glide-board__index">{state.left.index}</span>
              <span className="glide-board__value">{values[state.left.index]}</span>
            </span>
          ) : null}
          {state.deque.map((index, slot) => (
            <span
              key={index}
              className={cn('glide-board__chip', slot === 0 && 'glide-board__chip--front')}
              aria-label={`${slot === 0 ? 'front' : 'behind'}: index ${index}, value ${values[index]}`}
            >
              <span className="glide-board__index">{index}</span>
              <span className="glide-board__value">{values[index]}</span>
            </span>
          ))}
          {state.left?.reason === 'popped' ? (
            <span className="glide-board__chip glide-board__chip--ghost">
              <span className="glide-board__index">{state.left.index}</span>
              <span className="glide-board__value">{values[state.left.index]}</span>
            </span>
          ) : null}
          {state.deque.length === 0 ? (
            <span className="glide-board__empty">empty — nobody is in the running</span>
          ) : null}
        </div>
      </div>
      <div className="glide-board__row">
        <span className="glide-board__label">maxima</span>
        <div className="glide-board__answers" role="group" aria-label="Window maxima">
          {Array.from({ length: windows }, (_, slot) => {
            const answer = state.answers[slot];
            return (
              <span
                key={slot}
                className={cn(
                  'glide-board__answer',
                  answer !== undefined && 'glide-board__answer--filled',
                )}
                aria-label={`window ${slot}–${slot + width - 1}: ${answer ?? 'not reported yet'}`}
              >
                {answer ?? '·'}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
});
