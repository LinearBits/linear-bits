import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import {
  dojoColumnBudget,
  dojoGridChromePxTight,
} from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { mid, rangeEmpty } from '../engine/search';
import { useBisectBoard } from '../BisectGameProvider';
import { countLabel } from '@/lib/utils/plural';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';

function TargetBanner() {
  const { level, state, empty, complete, foundIndex } = useBisectBoard();
  const vals = level.values;
  const probed = state.probedMid;

  return (
    <div
      data-dojo-shake
      role="status"
      aria-live="polite"
      className={cn(
        'bisect-banner',
        complete && 'bisect-banner--found',
        empty && !complete && 'bisect-banner--empty',
      )}
    >
      <span className="bisect-banner__tag">target</span>
      <span className="bisect-banner__target">{level.target}</span>
      <span className="opacity-40">│</span>
      {complete ? (
        <span>
          {foundIndex != null ? `Found at index [${foundIndex}]` : `Absent — proven by empty range`}
        </span>
      ) : empty ? (
        <span>Range empty — press x to declare absent</span>
      ) : probed != null ? (
        <span>
          arr[{probed}] = {vals[probed]}{' '}
          {vals[probed]! < level.target ? '<' : vals[probed]! > level.target ? '>' : '='}{' '}
          {level.target}
        </span>
      ) : (
        <span>
          Candidate range [{state.lo}..{state.hi}] ·{' '}
          {countLabel(state.hi - state.lo + 1, 'element')}
        </span>
      )}
    </div>
  );
}

export const BisectBoard = memo(function BisectBoard() {
  const { level, state, complete, foundIndex, handleKey, guidedAction } = useBisectBoard();
  const n = level.values.length;
  const empty = rangeEmpty(state);
  const midIdx = empty ? -1 : mid(state.lo, state.hi);
  const cellSize = dojoColumnBudget(n, dojoGridChromePxTight(n, 2, 96), 6.5);

  return (
    <div className="bisect-board">
      <TargetBanner />
      <div
        role="grid"
        aria-label={`Row of ${n} face-down sorted cards, target ${level.target}`}
        className="bisect-grid"
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {level.values.map((v, i) => {
          const revealed = state.revealed.includes(i) || (complete && foundIndex === i);
          const inRange = !empty && i >= state.lo && i <= state.hi;
          const isProbed = state.probedMid === i;
          const isCandidate = state.candidate === i && !complete;
          const isFound = complete && foundIndex === i;
          const isLo = !empty && i === state.lo && !complete;
          const isHi = !empty && i === state.hi && !complete;
          const isTargetActionCell =
            Boolean(guidedAction) &&
            !complete &&
            (isProbed ||
              (!state.probedMid &&
                (empty ? i === Math.min(n - 1, Math.max(0, state.lo)) : i === midIdx)));

          return (
            <div
              key={i}
              role="gridcell"
              aria-label={`card ${i}${revealed ? `, value ${v}` : ', face down'}${inRange ? '' : ', discarded'}${isProbed ? ', probed middle' : ''}${isCandidate ? ', candidate' : ''}${isFound ? ', target' : ''}`}
              className={cn(
                'bisect-cell',
                !inRange && !isFound && 'bisect-cell--discarded',
                inRange && 'bisect-cell--in-range',
                isProbed && !isFound && 'bisect-cell--probed',
                isCandidate && !isProbed && 'bisect-cell--candidate',
                isFound && 'bisect-cell--found',
                isTargetActionCell && 'z-20',
              )}
              style={{
                height: `calc(${cellSize} * 1.35)`,
                fontSize: `calc(${cellSize} * ${revealed ? 0.44 : 0.5})`,
              }}
            >
              {isTargetActionCell && guidedAction && (
                <DojoCellActionTab
                  action={guidedAction.action}
                  actionKey={guidedAction.label || guidedAction.key}
                  icon={
                    guidedAction.key === 'm'
                      ? '▲'
                      : guidedAction.key === 'l'
                        ? '◀'
                        : guidedAction.key === 'h'
                          ? '▶'
                          : guidedAction.key === 'x'
                            ? '✕'
                            : '⚡'
                  }
                  onClick={() => handleKey(guidedAction.key)}
                  variant="array"
                />
              )}
              {isLo && (
                <div className="bisect-caliper bisect-caliper--lo" title="Lower Bound (lo)" />
              )}
              {isHi && (
                <div className="bisect-caliper bisect-caliper--hi" title="Upper Bound (hi)" />
              )}
              {revealed ? v : <span className="bisect-cell__mystery">?</span>}
            </div>
          );
        })}
      </div>

      <div
        className="bisect-pointer-track"
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {level.values.map((_, i) => {
          const isMid = i === midIdx && !complete;
          const isCandidate = state.candidate === i;

          return (
            <div key={`mark-${i}`} aria-hidden className="bisect-pointer-slot">
              {isMid ? (
                <div className="bisect-mid-indicator">
                  <span className="bisect-beam-icon">▲</span>
                  <span>MID</span>
                </div>
              ) : isCandidate ? (
                <div className="bisect-mid-indicator text-amber-400">
                  <span className="bisect-beam-icon">▲</span>
                  <span>1st?</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
});
