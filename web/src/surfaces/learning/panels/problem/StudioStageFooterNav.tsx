import { ChevronLeft, ChevronRight, Gamepad2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useProblemRecallDojo } from '@/surfaces/learning/learn/problems/ProblemRecallDojoContext';
import { useStudioSpineStageStep } from '@/surfaces/learning/learn/studio/useStudioSpineStageStep';

/** Prev / next stage controls, ending in the problem's Game Dojo. */
export function StudioStageAdjacentNav({ className }: { className?: string }) {
  const { prevId, prevLabel, onPrev, nextLabel, onNext } = useStudioSpineStageStep();
  const { game } = useProblemRecallDojo();
  // Understand is reached from the Run title link, not a footer Previous control.
  const showPrev = !!onPrev && prevId !== 'overview';
  const showGameNext = !onNext && game?.canPlay === true;
  if (!showPrev && !onNext && !showGameNext) return null;

  return (
    <nav
      aria-label="Stage navigation"
      className={cn('studio-stage-footer-nav studio-stage-footer-nav--adjacent', className)}
    >
      {showPrev ? (
        <button
          type="button"
          onClick={onPrev}
          aria-label={prevLabel ? `Previous: ${prevLabel} (↑)` : 'Previous stage (↑)'}
          className="studio-stage-footer-nav__btn"
        >
          <ChevronLeft className="studio-stage-footer-nav__icon" aria-hidden />
          <span>{prevLabel ?? 'Previous'}</span>
        </button>
      ) : null}
      {onNext ? (
        <button
          type="button"
          onClick={onNext}
          aria-label={nextLabel ? `Next: ${nextLabel} (↓)` : 'Next stage (↓)'}
          className="studio-stage-footer-nav__btn studio-stage-footer-nav__btn--next"
        >
          <span>{nextLabel ?? 'Next'}</span>
          <ChevronRight className="studio-stage-footer-nav__icon" aria-hidden />
        </button>
      ) : null}
      {showGameNext && game ? (
        <button
          type="button"
          onClick={game.openGame}
          aria-label="Open Game Dojo"
          className="studio-stage-footer-nav__btn studio-stage-footer-nav__btn--next"
        >
          <span>Game Dojo</span>
          <Gamepad2 className="studio-stage-footer-nav__icon" aria-hidden />
        </button>
      ) : null}
    </nav>
  );
}

/** Footer shell that omits itself when there is no adjacent stage to step to. */
export function StudioStageAdjacentFooter({ className }: { className?: string }) {
  const { prevId, onPrev, onNext } = useStudioSpineStageStep();
  const { game } = useProblemRecallDojo();
  const showPrev = !!onPrev && prevId !== 'overview';
  const showGameNext = !onNext && game?.canPlay === true;
  if (!showPrev && !onNext && !showGameNext) return null;

  return (
    <footer className={cn('studio-stage-footer nodrag nowheel', className)}>
      <StudioStageAdjacentNav />
    </footer>
  );
}
