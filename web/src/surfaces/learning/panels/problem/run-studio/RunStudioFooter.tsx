import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { StudioStageAdjacentNav } from '../StudioStageFooterNav';

/**
 * Command dock under the Run console: the console toggle (and, while the
 * console is folded away, its verdict) on the left, the spine's previous/next
 * stage controls on the right.
 *
 * Lives inside `RunIoSection` so the one strip that never collapses is the one
 * that brings the testcases back. Shortcut hints do not live here: the keys
 * already sit on the Run button and its menu rows.
 */
export function RunStudioFooter({
  children,
  leading,
  className,
}: {
  children?: ReactNode;
  leading?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('tal-run__io-head nodrag nowheel', className)}>
      {leading}
      {children}
      <StudioStageAdjacentNav className="tal-run__footer-nav" />
    </div>
  );
}
