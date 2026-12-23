import { memo, type MouseEvent } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, RotateCcwIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { playDojoClick } from '@/store/dojo/dojoAudio';

export interface DojoBannerStepperProps {
  /** Current step index (1-based for human display). */
  currentStep: number;
  /** Total steps or par if known. */
  totalSteps?: number | undefined;
  /** Can step backwards (undo/prev). */
  canUndo?: boolean | undefined;
  /** Can step forwards (redo/next). */
  canRedo?: boolean | undefined;
  /** Callback when stepping back. */
  onUndo?: (() => void) | undefined;
  /** Callback when stepping forward. */
  onRedo?: (() => void) | undefined;
  /** Optional restart level callback. */
  onRestart?: (() => void) | undefined;
  /** Optional step items for discrete operation sequences (e.g. Hash Map ops). */
  steps?:
    | Array<{
        id: string | number;
        label: string;
        completed?: boolean;
        active?: boolean;
      }>
    | undefined;
  onSelectStep?: ((index: number) => void) | undefined;
  className?: string;
}

export const DojoBannerStepper = memo(function DojoBannerStepper({
  currentStep,
  totalSteps,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onRestart,
  steps,
  onSelectStep,
  className,
}: DojoBannerStepperProps) {
  // A mouse-clicked control keeps focus and would take the game's next Enter or
  // Space — a claim would step back again instead.
  const release = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail > 0) event.currentTarget.blur();
  };

  const handleUndo = (event: MouseEvent<HTMLButtonElement>) => {
    release(event);
    if (!canUndo || !onUndo) return;
    playDojoClick();
    onUndo();
  };

  const handleRedo = (event: MouseEvent<HTMLButtonElement>) => {
    release(event);
    if (!canRedo || !onRedo) return;
    playDojoClick();
    onRedo();
  };

  const handleRestart = (event: MouseEvent<HTMLButtonElement>) => {
    release(event);
    if (!onRestart) return;
    playDojoClick();
    onRestart();
  };

  return (
    <div
      className={cn('dojo-banner-stepper', className)}
      role="toolbar"
      aria-label="Step navigation and history"
    >
      <div className="dojo-banner-stepper__controls">
        <button
          tabIndex={!canUndo ? -1 : 0}
          type="button"
          onClick={handleUndo}
          disabled={!canUndo}
          className="dojo-banner-stepper__btn dojo-banner-stepper__btn--prev"
          aria-label="Step back (ArrowLeft)"
          title="Step back (ArrowLeft)"
        >
          <ChevronLeftIcon className="h-3.5 w-3.5" aria-hidden />
          <kbd className="dojo-banner-stepper__kbd">←</kbd>
        </button>

        {steps && steps.length > 0 ? (
          <div className="dojo-banner-stepper__dots" role="tablist" aria-label="Step phases">
            {steps.map((st, idx) => (
              <button
                tabIndex={!onSelectStep ? -1 : 0}
                key={st.id}
                type="button"
                role="tab"
                aria-selected={st.active}
                disabled={!onSelectStep}
                onClick={() => onSelectStep?.(idx)}
                className={cn(
                  'dojo-banner-stepper__dot',
                  st.active && 'dojo-banner-stepper__dot--active',
                  st.completed && 'dojo-banner-stepper__dot--completed',
                )}
                title={st.label}
              >
                <span className="sr-only">{st.label}</span>
                <span className="dojo-banner-stepper__dot-index">{idx + 1}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="dojo-banner-stepper__badge" aria-live="polite">
            <span className="dojo-banner-stepper__badge-label">Step</span>
            <span className="dojo-banner-stepper__badge-num">
              {currentStep}
              {totalSteps !== undefined && totalSteps > 0 ? (
                <span className="dojo-banner-stepper__badge-total">/{totalSteps}</span>
              ) : null}
            </span>
          </div>
        )}

        <button
          tabIndex={!canRedo ? -1 : 0}
          type="button"
          onClick={handleRedo}
          disabled={!canRedo}
          className="dojo-banner-stepper__btn dojo-banner-stepper__btn--next"
          aria-label="Step forward (ArrowRight)"
          title="Step forward (ArrowRight)"
        >
          <kbd className="dojo-banner-stepper__kbd">→</kbd>
          <ChevronRightIcon className="h-3.5 w-3.5" aria-hidden />
        </button>

        {onRestart ? (
          <button
            tabIndex={0}
            type="button"
            onClick={handleRestart}
            className="dojo-banner-stepper__btn dojo-banner-stepper__btn--restart"
            aria-label="Reset level (R)"
            title="Reset level (R)"
          >
            <RotateCcwIcon className="h-3 w-3" aria-hidden />
            <kbd className="dojo-banner-stepper__kbd">R</kbd>
          </button>
        ) : null}
      </div>
    </div>
  );
});
