import { memo, useCallback, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { closeDojo } from '@/store/dojo/dojoDialogStore';
import { containDojoModalKey } from './dojoModalKeyboard';

const DEFAULT_ALLOW_GAME_KEYS: readonly string[] = Object.freeze(['r']);

export const DojoOutcomeOverlay = memo(function DojoOutcomeOverlay({
  children,
  ariaLabel,
  labelledBy,
  className,
  onEscape = closeDojo,
  restoreFocusRef,
  allowGameKeys = DEFAULT_ALLOW_GAME_KEYS,
}: {
  children: ReactNode;
  ariaLabel?: string;
  labelledBy?: string;
  className?: string;
  onEscape?: () => void;
  restoreFocusRef?: RefObject<HTMLElement | null>;
  allowGameKeys?: readonly string[];
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const trapOpts = useMemo(
    () => ({
      onEscape,
      initialFocusSelector: '.vim-overlay-cta',
      ...(restoreFocusRef ? { restoreFocusRef } : {}),
      restoreFocusSelector: '[data-dojo-scroll-region]',
    }),
    [onEscape, restoreFocusRef],
  );
  useFocusTrap(true, cardRef, trapOpts);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      containDojoModalKey(event, { allowGameKeys });
    },
    [allowGameKeys],
  );

  return (
    <div className="vim-overlay" onKeyDown={handleKeyDown}>
      <div
        ref={cardRef}
        className={cn('vim-overlay-card vim-overlay-card--complete', className)}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
      >
        {children}
      </div>
    </div>
  );
});
