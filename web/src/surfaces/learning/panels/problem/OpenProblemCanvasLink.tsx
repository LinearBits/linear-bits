import { useMemo, type MouseEvent } from 'react';
import { NotebookTabsIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { problemStudyCanvasPath } from '@/lib/navigation/problemCanvasUrl';

const CRUMB_CLASS = 'problem-brief-guided__toggle overview-book-crumb-bar__canvas nodrag shrink-0';
const MASTHEAD_CLASS = 'shared-btn shared-btn--ghost shared-btn--sm shrink-0 no-underline';

/** The problem's study canvas (one per learner, built in), in a new tab. */
export function OpenProblemCanvasLink({
  itemId,
  variant = 'crumb',
  showLabel = true,
  className,
  onClick,
}: {
  itemId: string;
  variant?: 'crumb' | 'masthead';
  showLabel?: boolean;
  className?: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const studyCanvasOn = useFeatureFlag('study_canvas');
  // The study canvas sits behind the `canvas` plan wall: a viewer without it is
  // asked here instead of opening a tab onto that wall.
  const canvasPlan = useFeaturePlanPrompt('canvas', 'problem-canvas-link');
  const href = useMemo(() => problemStudyCanvasPath(itemId), [itemId]);
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.stopPropagation();
    onClick?.(event);
    if (canvasPlan.locked) {
      event.preventDefault();
      canvasPlan.prompt();
    }
  };
  if (!studyCanvasOn) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(variant === 'masthead' ? MASTHEAD_CLASS : CRUMB_CLASS, className)}
      aria-label={
        canvasPlan.locked
          ? `Open your study canvas for this problem — comes with ${canvasPlan.planName}${PRO_LOCK_SR_SUFFIX}`
          : 'Open your study canvas for this problem (opens in a new tab)'
      }
      data-plan-locked={canvasPlan.locked ? '' : undefined}
      onClick={handleClick}
    >
      {variant === 'masthead' ? (
        <span className="shared-btn__icon">
          <ProLockGlyph locked={canvasPlan.locked}>
            <NotebookTabsIcon className="h-3.5 w-3.5" aria-hidden />
          </ProLockGlyph>
        </span>
      ) : (
        <ProLockGlyph locked={canvasPlan.locked}>
          <NotebookTabsIcon aria-hidden />
        </ProLockGlyph>
      )}
      {showLabel ? 'Canvas' : null}
    </a>
  );
}
