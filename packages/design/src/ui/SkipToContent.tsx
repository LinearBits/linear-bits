import type { MouseEventHandler, ReactNode } from 'react';
import { chromeText } from './chromeTypography';
import { cx } from './cx';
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
 * Tab, clearing drop shadows so nothing peeks above the viewport edge. Activating
 * it moves focus to the hash target (made programmatically focusable if needed),
 * so the next Tab continues from the main content instead of the page top.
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
  const handleClick: MouseEventHandler<HTMLAnchorElement> = (event) => {
    onClick?.(event);
    if (event.defaultPrevented || !href.startsWith('#') || typeof document === 'undefined') return;
    const target = document.getElementById(decodeURIComponent(href.slice(1)));
    if (!target) return;
    event.preventDefault();
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus();
    target.scrollIntoView?.({ block: 'start' });
  };

  return (
    <a
      href={href}
      tabIndex={0}
      onClick={handleClick}
      className={cx(
        focusRing,
        chromeText.xs,
        'fixed start-2.5 top-0 z-[var(--z-toast,200)] inline-flex min-h-11 -translate-y-[calc(100%+10px)] items-center rounded-[var(--radius)] border border-border-control bg-overlay px-3 py-1.5 font-medium text-ink shadow-theme-md transition-transform duration-150 ease-out focus:translate-y-2.5 motion-reduce:transition-none sm:min-h-0 pointer-coarse:min-h-11',
        className,
      )}
    >
      {children}
    </a>
  );
}
