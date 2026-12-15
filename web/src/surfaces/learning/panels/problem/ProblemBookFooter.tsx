import { cn } from '@/lib/utils/cn';
import { MobileSwipeReturn } from '@/surfaces/learning/learn/mobile/deck/MobileSwipeReturn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useWorkspaceIsMobile } from '@/store/workspace';

/**
 * Book bottom chrome — mobile hosts Swipe mode return.
 * Stage advance lives on the problem masthead (next to header tools).
 */
export function ProblemBookFooter({ className }: { className?: string }) {
  const isMobile = useWorkspaceIsMobile();

  const mobileEnabled = useFeatureFlag('mobile');
  if (!isMobile || !mobileEnabled) return null;

  return (
    <footer className={cn('problem-book-footer nodrag nowheel', className)}>
      <div className="problem-book-footer__lead">
        <MobileSwipeReturn />
      </div>
    </footer>
  );
}
