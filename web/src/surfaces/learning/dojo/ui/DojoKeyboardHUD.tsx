import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { useDojoKeyboardFeedback } from './DojoKeyboardFeedback';

export interface DojoKeyboardHUDProps {
  className?: string;
}

export const DojoKeyboardHUD = memo(function DojoKeyboardHUD({ className }: DojoKeyboardHUDProps) {
  const feedback = useDojoKeyboardFeedback();

  if (!feedback.currentKey) return null;

  return (
    <div
      className={cn('dojo-keyboard-hud', className)}
      role="status"
      aria-live="polite"
      aria-label={`Last key pressed: ${feedback.currentKey}`}
    >
      <span className="dojo-keyboard-hud__label">key</span>
      <kbd
        className={cn(
          'dojo-keyboard-hud__key',
          feedback.pressed && 'dojo-keyboard-hud__key--pressed',
        )}
      >
        {feedback.currentKey}
      </kbd>
    </div>
  );
});
