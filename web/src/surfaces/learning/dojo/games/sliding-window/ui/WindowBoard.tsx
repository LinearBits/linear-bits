import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnBudget } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { chipLabel } from '../engine/window';
import { useWindowBoard } from '../WindowGameProvider';
import { countLabel } from '@/lib/utils/plural';

function MeterBanner() {
  const { level, meter, valid, complete } = useWindowBoard();
  const isSum = level.mode !== 'max-distinct';
  const reading = isSum ? `sum ${meter}` : `${countLabel(meter, 'kind')}`;
  const cmp =
    level.mode === 'fixed-max-sum' ? 'in' : isSum ? (valid ? '≥' : '<') : valid ? '≤' : '>';
  const goal =
    level.mode === 'fixed-max-sum'
      ? `window of ${level.target}`
      : isSum
        ? `target ${level.target}`
        : `limit ${level.target}`;

  return (
    <div
      data-dojo-shake
      role="status"
      aria-live="polite"
      className={cn('window-banner', valid ? 'window-banner--valid' : 'window-banner--invalid')}
    >
      <span className="window-banner__tag">{complete ? 'final' : valid ? 'valid' : 'invalid'}</span>
      <span className="window-banner__reading">{reading}</span>
      <span aria-hidden className="opacity-80">
        {cmp}
      </span>
      <span className="window-banner__goal">{goal}</span>
    </div>
  );
}

function BestBanner() {
  const { level, state } = useWindowBoard();
  const wants = level.mode === 'min-sum' ? 'shortest' : 'longest';

  return (
    <div className={cn('window-best-banner', state.best && 'window-best-banner--active')}>
      {state.best
        ? level.mode === 'fixed-max-sum'
          ? `Best so far: sum ${state.best.sum} (chips ${state.best.l}–${state.best.r})`
          : `Best so far: length ${state.best.len} (chips ${state.best.l}–${state.best.r})`
        : `No qualifying window yet — hunting the ${wants} one`}
    </div>
  );
}

export const WindowBoard = memo(function WindowBoard() {
  const { level, state, complete } = useWindowBoard();
  const n = level.values.length;
  const chromePx = (n - 1) * 6 + 26;
  const cellSize = dojoColumnBudget(n, chromePx, 5.5);
  const empty = state.l > state.r;

  return (
    <div className="window-board">
      <MeterBanner />
      <div
        role="grid"
        aria-label={`Row of ${n} chips, ${level.mode === 'fixed-max-sum' ? `maximum sum of ${level.target} consecutive chips` : level.mode === 'min-sum' ? `target sum ${level.target}` : `at most ${level.target} kinds`}`}
        className="window-grid"
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {level.values.map((v, i) => {
          const inWindow = !empty && i >= state.l && i <= state.r;
          const inBest = complete && state.best != null && i >= state.best.l && i <= state.best.r;
          const spent = i < state.l;
          const isL = inWindow && i === state.l;
          const isR = inWindow && i === state.r;

          return (
            <div
              key={i}
              role="gridcell"
              aria-label={`chip ${i} = ${chipLabel(level, v)}${inWindow ? ', in window' : ''}${spent ? ', behind the window' : ''}`}
              className={cn(
                'window-cell',
                spent && !inBest && 'window-cell--spent',
                inWindow && !inBest && 'window-cell--active',
                isL && !inBest && 'window-cell--left',
                isR && !inBest && 'window-cell--right',
                inBest && 'window-cell--best',
              )}
              style={{
                height: cellSize,
                fontSize: `calc(${cellSize} * ${level.fruits ? 0.5 : 0.42})`,
              }}
            >
              {chipLabel(level, v)}
            </div>
          );
        })}
      </div>

      <div
        className="window-pointer-track"
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {level.values.map((_, i) => {
          const isL = i === state.l && state.l < n;
          const isR = i === state.r && !empty;
          const label = isL && isR ? 'L·R' : isL ? 'L' : isR ? 'R' : null;

          return (
            <div key={`ptr-${i}`} aria-hidden className="window-pointer-slot">
              {label ? (
                <div className={cn('window-indicator', complete && 'window-indicator--complete')}>
                  <span>▲</span>
                  <span>{label}</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <BestBanner />
    </div>
  );
});
