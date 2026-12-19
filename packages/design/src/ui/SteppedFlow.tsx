import type { ReactNode } from 'react';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { Btn } from './formControls';

export interface SteppedFlowStep {
  readonly id: string;
  readonly label: string;
}

export interface SteppedFlowFinalAction {
  readonly label: string;
  readonly onClick?: (() => void) | undefined;
  readonly loading?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly form?: string | undefined;
  readonly type?: 'button' | 'submit' | undefined;
}

export function SteppedFlowHeader({
  title,
  description,
  actions,
  children,
}: {
  readonly title: string;
  readonly description?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly children?: ReactNode | undefined;
}) {
  return (
    <header className="flex flex-col gap-1 border-b border-border-default px-5 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-lg font-medium text-ink">{title}</h2>
          {description && <p className={cn(chromeText.sm, 'text-ink2')}>{description}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export interface SteppedFlowProps {
  readonly steps: readonly SteppedFlowStep[];
  readonly currentStep: string;
  readonly onStepChange: (stepId: string) => void;
  readonly nextDisabled?: boolean | undefined;
  readonly nextLabel?: string | undefined;
  readonly backLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly onNext?: (() => void) | undefined;
  readonly nextLoading?: boolean | undefined;
  readonly navigationDisabled?: boolean | undefined;
  readonly onCancel?: (() => void) | undefined;
  readonly finalAction?: SteppedFlowFinalAction | undefined;
  readonly maxWidthClass?: string | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/**
 * SteppedFlow — focused multi-step wizard frame with progress status, Back/Cancel,
 * Next validation gating, and final submit action footer.
 *
 * Adapted from Supabase Studio
 * `apps/studio/components/ui/SteppedFlow/SteppedFlow.tsx` (Apache-2.0).
 */
export function SteppedFlow({
  steps,
  currentStep,
  onStepChange,
  nextDisabled = false,
  nextLabel = 'Next',
  backLabel = 'Back',
  cancelLabel = 'Cancel',
  onNext,
  nextLoading = false,
  navigationDisabled = false,
  onCancel,
  finalAction,
  maxWidthClass = 'max-w-[760px]',
  className,
  children,
}: SteppedFlowProps) {
  if (steps.length === 0) return null;

  const foundIdx = steps.findIndex((step) => step.id === currentStep);
  const currentIndex = foundIdx >= 0 ? foundIdx : 0;
  const stepCount = steps.length;
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === stepCount - 1;
  const stepLabel = steps[currentIndex]?.label;
  const prevStep = steps[currentIndex - 1];
  const nextStep = steps[currentIndex + 1];
  const showCancel = isFirst && Boolean(onCancel);

  const handleNext = () => {
    if (onNext) {
      onNext();
      return;
    }
    if (nextStep) onStepChange(nextStep.id);
  };

  return (
    <div className={cn('mx-auto w-full px-4 py-6', maxWidthClass, className)}>
      <p role="status" className={cn(chromeText.xs, 'mb-3 text-ink3 tabular-nums')}>
        Step {currentIndex + 1} of {stepCount}
        {stepLabel ? ` · ${stepLabel}` : ''}
      </p>
      <div
        key={currentStep}
        className="overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-100"
      >
        {children}
        <footer
          className={cn(
            'flex items-center gap-2 border-t border-border-default bg-surface-75 px-5 py-3',
            !isFirst || showCancel ? 'justify-between' : 'justify-end',
          )}
        >
          {!isFirst && prevStep ? (
            <Btn
              type="button"
              size="sm"
              variant="quiet"
              disabled={navigationDisabled}
              onClick={() => onStepChange(prevStep.id)}
            >
              {backLabel}
            </Btn>
          ) : showCancel ? (
            <Btn
              type="button"
              size="sm"
              variant="quiet"
              disabled={navigationDisabled}
              onClick={onCancel}
            >
              {cancelLabel}
            </Btn>
          ) : null}

          <div className="flex items-center gap-2">
            {isLast && finalAction ? (
              <Btn
                type={finalAction.type ?? (finalAction.form ? 'submit' : 'button')}
                form={finalAction.form}
                size="sm"
                variant="primary"
                loading={finalAction.loading}
                disabled={navigationDisabled || finalAction.disabled}
                onClick={finalAction.onClick}
              >
                {finalAction.label}
              </Btn>
            ) : (
              <Btn
                type="button"
                size="sm"
                variant="primary"
                loading={nextLoading}
                disabled={navigationDisabled || nextDisabled || !nextStep}
                onClick={handleNext}
              >
                {nextLabel}
              </Btn>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
