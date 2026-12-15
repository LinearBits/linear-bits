import { Fragment, useEffect, useRef, useState } from 'react';
import { formatKeyEvent, isEditableTarget, isModifierOnlyKey } from '@/lib/utils/keyboard';
import { cn } from '@/lib/utils/cn';

export type DojoKeyOutcome = 'ok' | 'blocked' | null;

export interface DojoKeyboardFeedbackProps {
  previousKey: string | null;
  currentKey: string | null;
  pressed?: boolean;
  outcome?: DojoKeyOutcome;
  className?: string;
}

function splitCombo(label: string): string[] {
  return label.split('+').filter(Boolean);
}

function KeyCombo({
  label,
  variant,
  pressed,
  outcome,
}: {
  label: string | null;
  variant: 'previous' | 'current';
  pressed?: boolean;
  outcome?: DojoKeyOutcome;
}) {
  if (!label) {
    return (
      <div
        className={cn(
          'dojo-key-feedback__combo',
          `dojo-key-feedback__combo--${variant}`,
          'dojo-key-feedback__combo--empty',
        )}
        aria-hidden
      >
        <kbd className="dojo-key-feedback__cap">·</kbd>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'dojo-key-feedback__combo',
        `dojo-key-feedback__combo--${variant}`,
        pressed && variant === 'current' && 'dojo-key-feedback__combo--pressed',
        variant === 'current' && outcome === 'ok' && 'dojo-key-feedback__combo--ok',
        variant === 'current' && outcome === 'blocked' && 'dojo-key-feedback__combo--blocked',
      )}
      aria-label={variant === 'current' ? `Current key: ${label}` : `Previous key: ${label}`}
    >
      {splitCombo(label).map((part, index) => (
        <Fragment key={`${part}-${index}`}>
          {index > 0 ? (
            <span className="dojo-key-feedback__plus" aria-hidden>
              +
            </span>
          ) : null}
          <kbd className="dojo-key-feedback__cap">{part}</kbd>
        </Fragment>
      ))}
    </div>
  );
}

export function DojoKeyboardFeedback({
  previousKey,
  currentKey,
  pressed = false,
  outcome = null,
  className,
}: DojoKeyboardFeedbackProps) {
  return (
    <div
      className={cn('dojo-key-feedback', className)}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={currentKey ? `Last keyboard input: ${currentKey}` : 'Waiting for keyboard input'}
    >
      <KeyCombo label={previousKey} variant="previous" />
      <span className="dojo-key-feedback__arrow" aria-hidden>
        →
      </span>
      <KeyCombo label={currentKey} variant="current" pressed={pressed} outcome={outcome} />
    </div>
  );
}

export function useDojoKeyboardFeedback() {
  const [previousKey, setPreviousKey] = useState<string | null>(null);
  const [currentKey, setCurrentKey] = useState<string | null>(null);
  const [pressed, setPressed] = useState(false);
  const [pulseToken, setPulseToken] = useState(0);
  const currentKeyRef = useRef<string | null>(null);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const record = (label: string) => {
      if (!label) return;
      setPreviousKey(currentKeyRef.current);
      currentKeyRef.current = label;
      setCurrentKey(label);
      setPressed(true);
      setPulseToken((token) => token + 1);
      if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
      releaseTimerRef.current = setTimeout(() => setPressed(false), 220);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target) || isModifierOnlyKey(event.key)) return;
      record(formatKeyEvent(event));
    };

    const onTouchKeyClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest<HTMLButtonElement>('button[data-dojo-key]');
      record(button?.dataset.dojoKey ?? button?.textContent?.trim().replace(/\s+/g, ' ') ?? '');
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onTouchKeyClick);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onTouchKeyClick);
      if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
    };
  }, []);

  return { previousKey, currentKey, pressed, pulseToken };
}
