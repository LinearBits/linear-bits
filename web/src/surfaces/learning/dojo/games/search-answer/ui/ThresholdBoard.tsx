import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { checkSummary, dialUnit, requirementLabel, windowWidth } from '../engine/threshold';
import { useThresholdBoard } from '../ThresholdGameProvider';

/**
 * The dial is a discrete number line, so each value owns one slot of the track
 * and the markers sit at slot centres — a window of two values reads as two
 * halves, not as two hairlines at the ends.
 */
function slotPercent(level: { lo: number; hi: number }, value: number, offset = 0.5): number {
  const span = level.hi - level.lo + 1;
  return ((value - level.lo + offset) / span) * 100;
}

export const ThresholdBoard = memo(function ThresholdBoard() {
  const { level, state, nextMid, complete } = useThresholdBoard();
  const { probe } = state;
  const live = windowWidth(state);
  const marked = probe?.mid ?? (complete ? state.answer : nextMid);
  const unitLabel = level.mode === 'capacity' ? 'package' : 'ribbon';

  return (
    <div data-dojo-shake className="threshold-board">
      <p className="threshold-board__mission">
        <span className="threshold-board__mode">{dialUnit(level.mode)}</span>{' '}
        {requirementLabel(level)}
        <span className="threshold-board__window">
          {' '}
          · window {state.lo}–{state.hi} ({countLabel(live, 'value')})
        </span>
      </p>

      <div
        className="threshold-board__dial"
        role="group"
        aria-label={`Dial from ${level.lo} to ${level.hi}, window ${state.lo} to ${state.hi}`}
      >
        <div className="threshold-board__track">
          <span
            className="threshold-board__ruled"
            style={{ left: 0, width: `${slotPercent(level, state.lo, 0)}%` }}
            aria-hidden
          />
          <span
            className="threshold-board__ruled"
            style={{
              left: `${slotPercent(level, state.hi, 1)}%`,
              width: `${100 - slotPercent(level, state.hi, 1)}%`,
            }}
            aria-hidden
          />
          <span
            className="threshold-board__live"
            style={{
              left: `${slotPercent(level, state.lo, 0)}%`,
              width: `${slotPercent(level, state.hi, 1) - slotPercent(level, state.lo, 0)}%`,
            }}
            aria-hidden
          />
          {state.history.map((past) => (
            <span
              key={past.mid}
              className={cn(
                'threshold-board__past',
                past.feasible ? 'threshold-board__past--yes' : 'threshold-board__past--no',
              )}
              style={{ left: `${slotPercent(level, past.mid)}%` }}
              aria-hidden
            />
          ))}
          {marked !== null ? (
            <span
              className={cn(
                'threshold-board__mid',
                probe &&
                  (probe.feasible ? 'threshold-board__mid--yes' : 'threshold-board__mid--no'),
                complete && 'threshold-board__mid--settled',
              )}
              style={{ left: `${slotPercent(level, marked)}%` }}
              aria-hidden
            />
          ) : null}
        </div>
        <div className="threshold-board__scale">
          <span>{level.lo}</span>
          <span className="threshold-board__scale-mid">
            {marked === null
              ? 'dial idle'
              : `${complete ? 'answer' : probe ? 'checked' : 'midpoint'} ${marked}`}
          </span>
          <span>{level.hi}</span>
        </div>
      </div>

      <p
        className={cn(
          'threshold-board__verdict',
          probe &&
            (probe.feasible ? 'threshold-board__verdict--yes' : 'threshold-board__verdict--no'),
          complete && 'threshold-board__verdict--settled',
        )}
      >
        {complete
          ? `settled on ${state.answer}`
          : probe
            ? `${probe.mid}: ${checkSummary(level, probe)} — ${probe.feasible ? 'works' : 'fails'}`
            : 'press m to run the check on the midpoint'}
      </p>

      <div className="threshold-board__values" aria-label={`${unitLabel} list`}>
        <span className="threshold-board__values-label">
          {countLabel(level.values.length, unitLabel)}
        </span>
        {level.values.map((value, index) => (
          <span className="threshold-board__value" key={`${index}-${value}`}>
            {value}
          </span>
        ))}
      </div>
    </div>
  );
});
