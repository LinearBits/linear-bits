import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
export { chromeText };
export { ChromeLabel } from '@linearbits/design/ui/ChromeLabel';

interface ChromeTextProps {
  children: ReactNode;
  className?: string;
  mono?: boolean;
  'aria-live'?: 'off' | 'polite' | 'assertive';
  'aria-hidden'?: boolean | 'true' | 'false';
}

/** Muted helper / hint copy for shell chrome. */
export function ChromeHint({
  children,
  className,
  mono,
  'aria-live': ariaLive,
  'aria-hidden': ariaHidden,
}: ChromeTextProps) {
  return (
    <span
      className={cn(
        chromeText.sm,
        'chrome-hint text-ink3',
        mono && 'font-mono tabular-nums',
        className,
      )}
      {...(ariaLive !== undefined ? { 'aria-live': ariaLive } : {})}
      {...(ariaHidden !== undefined ? { 'aria-hidden': ariaHidden } : {})}
    >
      {children}
    </span>
  );
}

/** Keyboard shortcut or hint badge for command palette / menus. */
export function ChromeKbd({ children, className, mono = true }: ChromeTextProps) {
  return (
    <kbd
      className={cn(
        chromeText.xs,
        'chrome-kbd inline-flex shrink-0 items-center rounded border border-edge bg-panel2 px-1 py-px text-ink3',
        mono && 'font-mono tabular-nums',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** Uppercase token badge (action, panel, problem, ...). */
export function ChromeToken({ children, className }: Omit<ChromeTextProps, 'mono'>) {
  return (
    <span
      className={cn(
        chromeText.xs,
        'chrome-token inline-flex shrink-0 items-center rounded border border-edge bg-panel2 px-1 py-px font-medium uppercase tracking-wide text-ink3',
        className,
      )}
    >
      {children}
    </span>
  );
}
