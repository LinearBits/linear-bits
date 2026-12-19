import type { MouseEventHandler, ReactNode } from 'react';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { focusRing } from './typography';

export interface SkipToContentProps {
  /** Hash href targeting the main content landmark, e.g. `#main-content`. */
  readonly href: string;
  readonly onClick?: MouseEventHandler<HTMLAnchorElement> | undefined;
  readonly children?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * SkipToContent — keyboard-only skip link parked off-screen until focused via
 * Tab, clearing drop shadows so nothing peeks above the viewport edge.
 *
 * Adapted from Supabase `packages/ui-patterns/src/SkipToContent/SkipToContent.tsx`
 * (Apache-2.0).
 */
export function SkipToContent({
  href,
  onClick,
  children = 'Skip to content',
  className,
}: SkipToContentProps) {
  return (
    <a
      href={href}
      tabIndex={0}
      onClick={onClick}
      className={cn(
        focusRing,
        chromeText.xs,
        'fixed start-2.5 top-0 z-[100] inline-flex -translate-y-[calc(100%+10px)] items-center rounded-[var(--radius)] border border-border-control bg-overlay px-3 py-1.5 font-medium text-ink shadow-theme-md transition-transform duration-150 ease-out focus:translate-y-2.5 motion-reduce:transition-none',
        className,
      )}
    >
      {children}
    </a>
  );
}
