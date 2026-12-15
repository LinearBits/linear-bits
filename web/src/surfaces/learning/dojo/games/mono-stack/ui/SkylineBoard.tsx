import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { answerLabel, useSkylineBoard } from '../SkylineGameProvider';

const CHART_H = 148;
const MIN_BAR_H = 12;

export const SkylineBoard = memo(function SkylineBoard() {
  const { level, state, complete, sweeping } = useSkylineBoard();
  const heights = level.heights;
  const n = heights.length;
  const maxH = Math.max(...heights);
  const onStack = useMemo(() => new Set(state.stack), [state.stack]);
  const barW = dojoColumnShare(n, 52, 3.5);
  const days = level.theme === 'days';

  return (
    <div className="skyline-board">
      {/* Skyline chart: input bars processed left → right */}
      <div
        data-dojo-shake
        role="grid"
        aria-label={`Skyline of ${n} bars, processed left to right`}
        className={cn('skyline-board__chart', complete && 'vim-maze-board--complete')}
        style={{ gridTemplateColumns: `repeat(${n}, ${barW})` }}
      >
        {heights.map((h, i) => {
          const answer = state.answers[i]!;
          const incoming = i === state.next && !complete && !sweeping;
          const waiting = onStack.has(i);
          const pending = i > state.next;
          const resolved = answer !== null;
          const barH = MIN_BAR_H + (h / maxH) * (CHART_H - MIN_BAR_H);

          return (
            <div
              key={i}
              role="gridcell"
              aria-label={`Bar ${i + 1}, height ${h}${
                incoming
                  ? ', incoming'
                  : waiting
                    ? ', waiting on the stack'
                    : resolved
                      ? `, resolved: ${answerLabel(level, i, answer)}`
                      : ''
              }`}
              className="skyline-board__cell"
              style={{ height: CHART_H + 32 }}
            >
              <span
                className={cn(
                  'skyline-board__marker',
                  resolved &&
                    (answer === 'none' && !days
                      ? 'skyline-board__marker--muted'
                      : 'skyline-board__marker--good'),
                  !resolved && incoming && 'skyline-board__marker--live',
                  !resolved && !incoming && 'skyline-board__marker--idle',
                )}
              >
                {resolved ? answerLabel(level, i, answer) : incoming ? '▼' : '·'}
              </span>
              <div
                className={cn(
                  'skyline-bar',
                  incoming && 'skyline-bar--incoming',
                  waiting && 'skyline-bar--waiting',
                  pending && !incoming && 'skyline-bar--pending',
                  resolved && 'skyline-bar--resolved',
                )}
                style={{ height: barH, fontSize: `calc(${barW} * 0.36)` }}
              >
                <span className="skyline-bar__value">{h}</span>
              </div>
              <span className="skyline-board__index">{days ? `d${i + 1}` : i + 1}</span>
            </div>
          );
        })}
      </div>

      {/* The monotonic stack: waiting bars as chips, bottom = oldest */}
      <div
        aria-label="Stack of waiting bars, bottom is oldest"
        className="skyline-stack"
        style={{ height: CHART_H + 32 }}
      >
        <p className="skyline-stack__label">stack</p>
        <div className="skyline-stack__body">
          {state.stack.map((idx, pos) => (
            <div
              key={idx}
              className={cn(
                'skyline-stack__chip',
                pos === state.stack.length - 1 && 'skyline-stack__chip--top',
              )}
              style={{ width: `${Math.round(36 + (heights[idx]! / maxH) * 64)}%` }}
              title={`Bar ${idx + 1} (height ${heights[idx]}) waiting for its next greater`}
            >
              {heights[idx]}
            </div>
          ))}
          {state.stack.length === 0 ? (
            <span className="skyline-stack__empty">{complete ? 'drained' : 'empty'}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
});
