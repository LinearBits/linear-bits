import { UnlockIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/**
 * Non-interactive "this one is free" marker — the counterpart to
 * {@link import('./ContentLockChip').ContentLockChip}.
 *
 * It exists because the free tier stopped being positional. "The first problem
 * of each chapter" was something a learner could infer from the list; "every
 * Easy problem, the whole System Design chapter, and the language
 * micro-courses" is not, and an unmarked free problem is indistinguishable
 * from one behind the wall until you click it.
 *
 * Shown only to viewers who are not already entitled: a subscriber sees the
 * whole library, so a free badge on every card would be noise, not news.
 */
export function ContentFreeChip({
  className,
  label = 'Free',
  ...rest
}: {
  className?: string;
  label?: string;
} & { 'data-testid'?: string }) {
  return (
    <span
      // Hidden from AT for the same reason the lock chip is: hosts append the
      // fact to the row/card's own accessible name via `freeAriaSuffix`.
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border border-good/40 bg-good/10 px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-wide text-good [-webkit-backdrop-filter:blur(4px)] backdrop-blur-sm transition-all duration-150',
        className,
      )}
      {...rest}
    >
      <UnlockIcon className="h-3 w-3" aria-hidden />
      {label}
    </span>
  );
}

/** Screen-reader suffix for a row/card label carrying the free chip. */
export function freeAriaSuffix(free: boolean): string {
  return free ? ', free to everyone' : '';
}
