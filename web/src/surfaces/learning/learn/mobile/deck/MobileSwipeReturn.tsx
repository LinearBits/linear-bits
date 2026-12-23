import { categoryIdFromBrowseTopic } from '@/content/taxonomy';
import { cn } from '@/lib/utils/cn';
import { CellPhoneIcon } from '@/shell/chrome/CellPhoneIcon';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';
import { loadMobileSession } from '../mobileSession';

/** Compact return control in the book footer on phone-sized viewports. */
export function MobileSwipeReturn({ className }: { className?: string }) {
  const { isMobile } = useWorkspaceChrome();
  const { enterMobile } = useWorkspaceNavigation();
  const mobileEnabled = useFeatureFlag('mobile');
  if (!isMobile || !mobileEnabled) return null;

  const session = loadMobileSession();
  const categoryId = session?.topicId ? categoryIdFromBrowseTopic(session.topicId) : undefined;
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() => enterMobile(categoryId)}
      aria-label="Swipe mode — return to swipe practice"
      className={cn(
        'problem-book-footer__swipe inline-flex items-center gap-1.5 rounded-full border border-edge bg-[var(--surface-glass)] px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-ink transition hover:border-accent/40 md:hidden',
        className,
      )}
    >
      <span className="grid h-5 w-5 place-items-center rounded-full bg-accent text-[var(--accent-contrast)]">
        <CellPhoneIcon className="h-3 w-3" />
      </span>
      Swipe mode
    </button>
  );
}
