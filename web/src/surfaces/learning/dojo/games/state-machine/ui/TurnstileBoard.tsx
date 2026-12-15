import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { gateTarget } from '../engine/turnstile';
import { useTurnstileBoard } from '../TurnstileGameProvider';

interface Beat {
  step: number;
  symbol: string;
}

export const TurnstileBoard = memo(function TurnstileBoard() {
  const { level, state, symbol, gate, occupied, total, complete } = useTurnstileBoard();

  // The marquee is the whole run: every step appends each symbol once, so the
  // stream is the alphabet repeated, grouped one bundle per character appended.
  const stream = useMemo<Beat[]>(() => {
    const beats: Beat[] = [];
    for (let step = 0; step < level.steps; step += 1) {
      for (const mark of level.symbols) beats.push({ step, symbol: mark });
    }
    return beats;
  }, [level.steps, level.symbols]);
  const at = state.phase === 'resolve' ? state.step * level.symbols.length + state.pass : Infinity;
  const building = state.next.reduce((sum, count) => sum + count, 0);
  const resolved = useMemo(
    () => new Set(occupied.slice(0, state.cursor)),
    [occupied, state.cursor],
  );

  return (
    <div className="turnstile-board" role="group" aria-label="Turnstile station">
      <div className="turnstile-board__stream" role="group" aria-label="Symbol stream">
        {stream.map((beat, index) => (
          <span
            key={index}
            className={cn(
              'turnstile-board__mark',
              index === at && 'turnstile-board__mark--current',
              index < at && 'turnstile-board__mark--spent',
              index > 0 && beat.step !== stream[index - 1]!.step && 'turnstile-board__mark--break',
            )}
            aria-current={index === at ? 'step' : undefined}
          >
            {beat.symbol}
          </span>
        ))}
      </div>

      <div data-dojo-shake className="turnstile-board__gates" role="group" aria-label="Gates">
        {level.states.map((model, index) => {
          const count = state.counts[index] ?? 0;
          const target = gateTarget(level, index, symbol);
          const bricked = symbol !== null && target === null;
          return (
            <div
              key={model.id}
              className={cn(
                'turnstile-board__gate',
                count === 0 && 'turnstile-board__gate--empty',
                index === gate && 'turnstile-board__gate--active',
                resolved.has(index) && 'turnstile-board__gate--done',
              )}
              aria-label={`${model.label}, ${count} standing${
                symbol === null
                  ? ''
                  : bricked
                    ? `, no gate on ${symbol}`
                    : `, ${symbol} leads to ${level.states[target!]!.label}`
              }`}
            >
              <span className="turnstile-board__gate-label">{model.label}</span>
              <span className="turnstile-board__gate-count">{count}</span>
              <span
                className={cn(
                  'turnstile-board__gate-arrow',
                  bricked && 'turnstile-board__gate-arrow--blocked',
                )}
              >
                {symbol === null
                  ? '—'
                  : bricked
                    ? '✕ no gate'
                    : `→ ${level.states[target!]!.label}`}
              </span>
              <span className="turnstile-board__gate-next">
                building <b>{state.next[index] ?? 0}</b>
              </span>
            </div>
          );
        })}
      </div>

      <p className="turnstile-board__marquee">
        {complete ? (
          'station settled'
        ) : state.phase === 'answer' ? (
          <>
            <span className="turnstile-board__marquee-kind">total</span> add every gate, then type
            it lowest digit first ·{' '}
            <span className="turnstile-board__answer">
              {state.digits.length ? state.digits.join(' ') : '·'}
            </span>
          </>
        ) : (
          <>
            <span className="turnstile-board__marquee-kind">
              step {state.step + 1}/{level.steps}
            </span>{' '}
            appending “{symbol}” · gate {state.cursor + 1} of {occupied.length}
          </>
        )}
      </p>

      <p className="turnstile-board__tally">
        standing now <b>{total}</b>
        {state.phase === 'resolve' ? (
          <>
            {' '}
            · building for the next step <b>{building}</b>
          </>
        ) : null}
      </p>
    </div>
  );
});
