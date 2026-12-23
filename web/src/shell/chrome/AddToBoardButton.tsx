/**
 * "Add to board" for app surfaces (problem, lesson, article, scene, plan…):
 * puts the entity on the viewer's Ideas board as a native card. Imports only
 * the dependency-free inbox, so a page that shows this button never carries
 * the board itself. Styled with the shared send-to-board look.
 */
import { LayoutDashboardIcon } from 'lucide-react';
import { addToIdeaBoard, type IdeaBoardEntityRef } from '@/lib/navigation/ideaBoardInbox';
import { cn } from '@/lib/utils/cn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useToast } from '@/shell/ToastProvider';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
} from '@linearbits/design/components/ProLockBadge';
import './sendToBoard.css';

export function AddToBoardButton({
  entity,
  className,
  label = 'Add to board',
  compact = false,
}: {
  entity: IdeaBoardEntityRef;
  className?: string | undefined;
  label?: string | undefined;
  /** Icon only (the label becomes the accessible name and tooltip). */
  compact?: boolean | undefined;
}) {
  const toast = useToast();
  // The board's own route needs `interview` too; this flag's dependencies include it.
  const boardOn = useFeatureFlag('interview_canvas');
  // Boards are the `canvas` plan feature: a viewer without it is asked here
  // rather than sent to a board that would only show the wall.
  const boardPlan = useFeaturePlanPrompt('canvas', 'add-to-board');
  if (!boardOn) return null;
  const locked = boardPlan.locked;
  return (
    <button
      tabIndex={0}
      type="button"
      className={cn(
        'add-to-board send-to-board__btn',
        compact && 'send-to-board__btn--icon',
        locked && PRO_LOCK_HOST,
        className,
      )}
      data-testid="add-to-board"
      data-plan-locked={locked ? '' : undefined}
      aria-label={compact ? `${label}${locked ? PRO_LOCK_SR_SUFFIX : ''}` : undefined}
      title={
        locked
          ? `Boards come with ${boardPlan.planName}`
          : compact
            ? label
            : 'Put this on your Ideas board as a live card'
      }
      onClick={() => {
        if (locked) {
          boardPlan.prompt();
          return;
        }
        const result = addToIdeaBoard(entity);
        if (result === 'placed') toast.push('Added to your board', 'good');
        else if (result === 'opening') toast.push('Opening your board…');
        else toast.push('Could not reach your board — check that storage is allowed', 'error');
      }}
    >
      <LayoutDashboardIcon size={15} aria-hidden />
      {compact ? null : <span>{label}</span>}
      {!compact && locked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
      {locked ? <ProLockBadge /> : null}
    </button>
  );
}
