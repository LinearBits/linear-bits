import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { answerValue } from '../engine/pivot';
import { usePivotBoard } from '../PivotGameProvider';

/** The one line that says what the yard is asking right now. */
function Banner() {
  const { level, state, marker, scanned, complete } = usePivotBoard();

  let tone: 'ask' | 'short' | 'long' = 'ask';
  let text: string;
  if (complete) {
    tone = 'short';
    text = `Rank ${level.k} is wagon ${answerValue(level)} — parked without sorting the yard.`;
  } else if (state.phase === 'choose') {
    const rank = (state.pivotIndex ?? 0) + 1;
    text =
      rank === level.k
        ? `Marker parked at rank ${rank}, and rank ${level.k} is what you want.`
        : `Marker parked at rank ${rank}; you want rank ${level.k}, so one end is already dead.`;
  } else if (scanned !== null && marker !== null && state.scan === state.hi) {
    text = `The scan reached the marker ${marker} — every other wagon in the window has been measured.`;
  } else if (scanned !== null && marker !== null) {
    tone = scanned < marker ? 'short' : 'long';
    text = `wagon ${scanned} ${scanned < marker ? '<' : '>'} marker ${marker}`;
  } else {
    text = `Looking for rank ${level.k}.`;
  }

  return (
    <div
      data-dojo-shake
      role="status"
      aria-live="polite"
      className={cn(
        'pivot-board__banner',
        tone === 'short' && 'pivot-board__banner--short',
        tone === 'long' && 'pivot-board__banner--long',
      )}
    >
      {text}
    </div>
  );
}

export const PivotBoard = memo(function PivotBoard() {
  const { level, state, marker, complete } = usePivotBoard();
  const n = state.values.length;
  const cell = dojoColumnShare(n, 84, 4.25);
  const settled = useMemo(() => new Set(state.settled), [state.settled]);
  const windowLabel =
    state.lo === state.hi
      ? `window is slot ${state.lo + 1} alone`
      : `window is slots ${state.lo + 1}–${state.hi + 1}`;

  return (
    <div className="pivot-board">
      <Banner />
      <div
        role="grid"
        aria-label={`Shunting yard of ${countLabel(n, 'wagon')}, searching for rank ${level.k}`}
        className="pivot-board__rail"
        style={{ gridTemplateColumns: `repeat(${n}, ${cell})` }}
      >
        {state.values.map((_, index) => (
          <div
            key={`rank-${index}`}
            aria-hidden
            className={cn('pivot-board__tick', index + 1 === level.k && 'pivot-board__tick--want')}
          >
            {index + 1}
          </div>
        ))}
        {state.values.map((value, index) => {
          const outside = index < state.lo || index > state.hi;
          const isMarker = state.phase === 'scan' && index === state.hi;
          const isScan = state.phase === 'scan' && index === state.scan && !isMarker;
          const isParked = settled.has(index);
          const inShortEnd = state.phase === 'scan' && index >= state.lo && index < state.boundary;

          return (
            <div
              key={`wagon-${index}`}
              role="gridcell"
              aria-label={`slot ${index + 1}, wagon ${value}${isParked ? ', parked for good' : ''}${isMarker ? ', the marker' : ''}${isScan ? ', being measured' : ''}${outside ? ', out of the window' : ''}`}
              className={cn(
                'pivot-board__wagon',
                outside && 'pivot-board__wagon--out',
                inShortEnd && 'pivot-board__wagon--short',
                isMarker && 'pivot-board__wagon--marker',
                isScan && 'pivot-board__wagon--scan',
                isParked && 'pivot-board__wagon--parked',
              )}
              style={{ height: cell, fontSize: `calc(${cell} * 0.36)` }}
            >
              {value}
            </div>
          );
        })}
        {state.values.map((_, index) => {
          const showBoundary = state.phase === 'scan' && index === state.boundary;
          const showScan = state.phase === 'scan' && index === state.scan;
          const label =
            showBoundary && showScan ? 'b▲' : showBoundary ? 'b' : showScan ? '▲' : null;

          return (
            <div
              key={`cursor-${index}`}
              aria-hidden
              className="pivot-board__cursor"
              style={{ height: `calc(${cell} * 0.5)` }}
            >
              {label ? <span className="pivot-board__cursor-flag">{label}</span> : null}
            </div>
          );
        })}
      </div>
      <p className="pivot-board__legend">
        {complete
          ? `${countLabel(state.settled.length, 'slot')} ended up final — every other wagon was left where the last partition dropped it.`
          : state.phase === 'choose'
            ? 'The parked marker never moves again · pick the end that can still hold the rank'
            : `${windowLabel} · marker ${marker} · b is where the short end stops`}
      </p>
    </div>
  );
});
