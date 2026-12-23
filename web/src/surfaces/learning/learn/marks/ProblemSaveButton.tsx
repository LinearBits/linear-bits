import { type MouseEvent } from 'react';
import { BookmarkIcon, BookmarkCheckIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { toggleBookmark, useIsBookmarked } from '@/store/persistence/bookmarks';
import { problemSaveLabel, useBookmarkAccountPending } from './useProblemMarksAccount';
import { problemMastheadLabeledToolClasses } from './problemMastheadLabeledTool';
import './problem-marks.css';

export type ProblemSaveVariant = 'tool' | 'row' | 'float' | 'rail' | 'masthead';

const VARIANT_CLASS: Record<Exclude<ProblemSaveVariant, 'masthead'>, string> = {
  tool: 'pmk-tool',
  row: 'pmk-row',
  float: 'pmk-float',
  rail: 'tal-run__popover-trigger',
};

const ON_CLASS: Record<Exclude<ProblemSaveVariant, 'masthead'>, string> = {
  tool: 'pmk-tool--on',
  row: 'pmk-row--on',
  float: 'pmk-float--on',
  rail: 'tal-run__popover-trigger--active',
};

/**
 * Compact bookmark toggle for any problem surface. `tool` sits in masthead /
 * header clusters, `row` in dense list rows, `float` overlays a gallery card
 * corner (host needs `pmk-host`), `rail` matches the run study rail triggers,
 * `masthead` matches the Comments labeled chip on problem-book mastheads.
 * Guests write local storage; a later sign-in syncs the mark to the account.
 */
export function ProblemSaveButton({
  itemId,
  variant = 'tool',
  className,
}: {
  itemId: string;
  variant?: ProblemSaveVariant;
  className?: string;
}) {
  const marksOn = useFeatureFlag('problem_marks');
  const accountPending = useBookmarkAccountPending();
  const saved = useIsBookmarked(itemId) && !accountPending;
  const label = accountPending ? 'Sign in to save this problem' : problemSaveLabel(saved);
  const masthead = variant === 'masthead';
  const rail = variant === 'rail';
  if (!marksOn) return null;

  const button = (
    <button
      tabIndex={0}
      type="button"
      className={cn(
        masthead ? problemMastheadLabeledToolClasses(saved) : VARIANT_CLASS[variant],
        'nodrag nowheel',
        !masthead && saved && ON_CLASS[variant],
        className,
      )}
      aria-pressed={saved}
      aria-label={label}
      onClick={(event: MouseEvent) => {
        // Rows and cards navigate on click — saving must not.
        event.stopPropagation();
        if (accountPending) return;
        toggleBookmark(itemId);
      }}
    >
      {saved ? <BookmarkCheckIcon aria-hidden /> : <BookmarkIcon aria-hidden />}
      {masthead ? <span className="orb-tool__caption">Save</span> : null}
      {rail ? (
        <span className="tal-run__dock-label" aria-hidden>
          {saved ? 'Saved' : 'Save'}
        </span>
      ) : null}
    </button>
  );

  // Tooltip wraps in a position:relative span — it would become the absolute
  // float's containing block and pull it out of the card corner. The float
  // keeps its aria-label and skips the bubble, like the scene float beside it.
  if (variant === 'float') return button;
  return (
    <Tooltip label={label} side={rail ? 'left' : 'bottom'} className="shrink-0">
      {button}
    </Tooltip>
  );
}
