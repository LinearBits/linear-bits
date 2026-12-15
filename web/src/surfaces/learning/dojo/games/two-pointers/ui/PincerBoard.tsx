import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { DojoBannerStepper } from '@/surfaces/learning/dojo/ui/DojoBannerStepper';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { usePincerBoard } from '../PincerGameProvider';

function EquationBanner() {
  const {
    level,
    state,
    sum,
    crossed,
    complete,
    foundPair,
    historyIndex,
    canUndo,
    canRedo,
    undo,
    redo,
    resetLevel,
  } = usePincerBoard();
  const vals = level.values;

  const showPair = !crossed;
  const onTarget = showPair && sum === level.target;
  const isTooSmall = showPair && sum < level.target;
  const isTooLarge = showPair && sum > level.target;

  return (
    <div
      data-dojo-shake
      role="status"
      aria-live="polite"
      className={cn(
        'pincer-banner',
        (onTarget || (complete && !foundPair)) && 'pincer-banner--found',
        isTooSmall && 'pincer-banner--too-small',
        isTooLarge && 'pincer-banner--too-large',
      )}
    >
      <DojoBannerStepper
        currentStep={historyIndex + 1}
        totalSteps={level.par}
        canUndo={canUndo && !complete}
        canRedo={canRedo && !complete}
        onUndo={undo}
        onRedo={redo}
        onRestart={resetLevel}
      />
      {showPair ? (
        <>
          <span className="pincer-banner__tag">
            arr[{state.l}] + arr[{state.r}]
          </span>
          <span className="pincer-banner__sum">
            {vals[state.l]} + {vals[state.r]} = {sum}
          </span>
          <span aria-hidden className="opacity-80">
            {sum < level.target ? '<' : sum > level.target ? '>' : '='}
          </span>
          <span className="pincer-banner__target">target {level.target}</span>
        </>
      ) : complete ? (
        <span>Pointers met — no pair sums to {level.target}. Proven in one pass.</span>
      ) : (
        <span>L and R have met — every element is ruled out. Press x.</span>
      )}
    </div>
  );
}

export const PincerBoard = memo(function PincerBoard() {
  const { level, state, complete, foundPair, sum, crossed, movePointer, claimPair, declareNoPair } =
    usePincerBoard();
  const n = level.values.length;
  const cellSize = dojoColumnShare(n, 82, 5.5);

  const showPair = !crossed;
  const onTarget = showPair && sum === level.target;
  const isTooSmall = showPair && sum < level.target;
  const isTooLarge = showPair && sum > level.target;

  let activeAnchorIndex = -1;
  if (!complete) {
    if (crossed) {
      activeAnchorIndex = Math.min(state.l, n - 1);
    } else if (isTooSmall) {
      activeAnchorIndex = state.l;
    } else if (isTooLarge) {
      activeAnchorIndex = state.r;
    } else if (onTarget) {
      activeAnchorIndex = state.r;
    }
  }

  return (
    <div className="pincer-board">
      <EquationBanner />
      <div
        role="grid"
        aria-label={`Sorted array of ${n} values, target ${level.target}`}
        className="pincer-grid"
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {level.values.map((v, i) => {
          const isL = i === state.l;
          const isR = i === state.r;
          const isBoth = isL && isR;
          const discarded = i < state.l || i > state.r;
          const claimed = complete && foundPair && (isL || isR);
          const isAnchor = i === activeAnchorIndex;

          return (
            <div
              key={i}
              role="gridcell"
              aria-label={`arr[${i}] = ${v}${isL ? ', L pointer' : ''}${isR ? ', R pointer' : ''}${discarded ? ', ruled out' : ''}`}
              className={cn(
                'pincer-cell',
                discarded && 'pincer-cell--discarded',
                !discarded && 'pincer-cell--active',
                isL && !isBoth && !claimed && !discarded && 'pincer-cell--left',
                isR && !isBoth && !claimed && !discarded && 'pincer-cell--right',
                isBoth && !claimed && !discarded && 'pincer-cell--both',
                claimed && 'pincer-cell--found',
                isAnchor && 'pincer-cell--anchor',
              )}
              style={{
                height: cellSize,
                fontSize: `calc(${cellSize} * 0.42)`,
              }}
            >
              {isAnchor ? (
                <DojoCellActionTab
                  action={
                    crossed
                      ? 'Declare no pair'
                      : onTarget
                        ? 'Claim pair'
                        : isTooSmall
                          ? 'Walk L right'
                          : 'Walk R left'
                  }
                  actionKey={crossed ? 'x' : onTarget ? 'Enter' : isTooSmall ? 'l' : 'h'}
                  icon={crossed ? '✕' : onTarget ? '✓' : isTooSmall ? '▶' : '◀'}
                  onClick={
                    crossed
                      ? declareNoPair
                      : onTarget
                        ? claimPair
                        : isTooSmall
                          ? () => movePointer('l')
                          : () => movePointer('h')
                  }
                  variant="array"
                />
              ) : null}
              {v}
            </div>
          );
        })}
      </div>

      <div
        className="pincer-pointer-track"
        style={{ gridTemplateColumns: `repeat(${n}, ${cellSize})` }}
      >
        {level.values.map((_, i) => {
          const isL = i === state.l;
          const isR = i === state.r;
          const isBoth = isL && isR;

          return (
            <div key={`ptr-${i}`} aria-hidden className="pincer-pointer-slot">
              {isBoth ? (
                <div
                  className={cn(
                    'pincer-indicator',
                    complete && foundPair ? 'pincer-indicator--found' : 'pincer-indicator--both',
                  )}
                >
                  <span>▲</span>
                  <span>L·R</span>
                </div>
              ) : isL ? (
                <div
                  className={cn(
                    'pincer-indicator',
                    complete && foundPair ? 'pincer-indicator--found' : 'pincer-indicator--left',
                  )}
                >
                  <span>▲</span>
                  <span>L</span>
                </div>
              ) : isR ? (
                <div
                  className={cn(
                    'pincer-indicator',
                    complete && foundPair ? 'pincer-indicator--found' : 'pincer-indicator--right',
                  )}
                >
                  <span>▲</span>
                  <span>R</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
});
