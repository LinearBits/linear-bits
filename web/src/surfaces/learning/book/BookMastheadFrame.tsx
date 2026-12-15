import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

export type BookMastheadFrameProps = {
  left: ReactNode;
  right: ReactNode;
  /** Optional seam content (e.g. catalog pager on the binding). */
  center?: ReactNode;
  className?: string;
  /** Optional wrapper around leaf slots (e.g. lesson topbar inner). */
  innerClassName?: string;
  leftClassName?: string;
  rightClassName?: string;
  centerClassName?: string;
  ariaLabel?: string;
};

/**
 * Shared two-leaf masthead geometry. Surfaces keep their own BEM roots and
 * domain content; this only owns left/right leaf slots plus an optional
 * center seam for controls that sit between facing pages.
 */
export function BookMastheadFrame({
  left,
  right,
  center,
  className,
  innerClassName,
  leftClassName,
  rightClassName,
  centerClassName,
  ariaLabel,
}: BookMastheadFrameProps) {
  const leaves = (
    <>
      <div className={leftClassName}>{left}</div>
      {center != null ? <div className={centerClassName}>{center}</div> : null}
      <div className={rightClassName}>{right}</div>
    </>
  );

  return (
    <header className={cn(className)} {...(ariaLabel ? { 'aria-label': ariaLabel } : {})}>
      {innerClassName ? <div className={innerClassName}>{leaves}</div> : leaves}
    </header>
  );
}
