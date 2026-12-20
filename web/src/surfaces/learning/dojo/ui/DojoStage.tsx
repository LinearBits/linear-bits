import { createContext, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

export interface DojoGuidedAction {
  key: string;
  label: string;
  action: string;
}

export interface DojoGuidedActionContextValue {
  guidedAction?: DojoGuidedAction | null | undefined;
  onExecuteGuidedAction?: ((key: string) => void) | undefined;
}

export const DojoGuidedActionContext = createContext<DojoGuidedActionContextValue>({});

/** Standard feedback line for a game's stage message slot — reserves height so
 *  the board never shifts when text appears/disappears. */
export function DojoMessage({
  children,
  tone = 'neutral',
  className,
}: {
  children?: ReactNode;
  tone?: 'neutral' | 'good' | 'bad' | 'accent';
  className?: string;
}) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        'flex min-h-[1.75rem] w-full max-w-[var(--dojo-board-max,50rem)] items-center justify-center px-3 text-center text-xs sm:text-sm leading-snug',
        tone === 'bad' && 'text-bad',
        tone === 'good' && 'text-good',
        tone === 'accent' && 'text-accent',
        tone === 'neutral' && 'text-ink2',
        className,
      )}
    >
      {children ?? ''}
    </p>
  );
}

export type { DojoStep } from './DojoControlDock';
