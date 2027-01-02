import { useMemo } from 'react';
import { ArrowRightIcon, BookmarkCheckIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { countLabel } from '@/lib/utils/plural';
import {
  CONFIDENCE_META,
  useProblemConfidenceMap,
  type ConfidenceLevel,
} from '@/store/persistence/problemConfidence';

export interface PlanConfidenceSummaryBarProps {
  readonly itemIds: readonly string[];
  readonly unreachableIds: ReadonlySet<string>;
  readonly onOpenProblem: (itemId: string) => void;
}

const PRIORITY_ATTENTION: readonly ConfidenceLevel[] = ['tricky-edge', 'revisit', 'shaky'];

/**
 * Shows the Easy/Medium/Hard mix plus confidence triage counts for the active
 * practice plan, with a 1-click CTA to drill the next shaky/flagged problem.
 */
export function PlanConfidenceSummaryBar({
  itemIds,
  unreachableIds,
  onOpenProblem,
}: PlanConfidenceSummaryBarProps) {
  const catalog = useLiveCatalog();
  const confidenceMap = useProblemConfidenceMap();

  const summary = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let hard = 0;
    let flaggedCount = 0;
    let solidCount = 0;
    let nextFlaggedId: string | null = null;
    let nextFlaggedTitle = '';
    let nextFlaggedLevel: ConfidenceLevel | null = null;

    for (const id of itemIds) {
      const item = catalog.getItem(id);
      if (item?.difficulty === 'Easy') easy++;
      else if (item?.difficulty === 'Medium') medium++;
      else if (item?.difficulty === 'Hard') hard++;

      const entry = confidenceMap[id];
      if (!entry) continue;
      if (entry.level === 'solid') {
        solidCount++;
      } else {
        flaggedCount++;
      }
    }

    for (const level of PRIORITY_ATTENTION) {
      const foundId = itemIds.find(
        (id) => !unreachableIds.has(id) && confidenceMap[id]?.level === level,
      );
      if (foundId) {
        const item = catalog.getItem(foundId);
        nextFlaggedId = foundId;
        nextFlaggedTitle = item?.title ?? foundId;
        nextFlaggedLevel = level;
        break;
      }
    }

    return {
      easy,
      medium,
      hard,
      flaggedCount,
      solidCount,
      nextFlaggedId,
      nextFlaggedTitle,
      nextFlaggedLevel,
    };
  }, [catalog, confidenceMap, itemIds, unreachableIds]);

  if (itemIds.length === 0) return null;

  return (
    <div
      data-testid="plan-confidence-summary"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-surface-100 px-3 py-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink2">Mix:</span>
        <span className="rounded border border-good/25 bg-goodbg px-1.5 py-0.5 font-mono tabular-nums text-good">
          {summary.easy} Easy
        </span>
        <span className="rounded border border-warn/25 bg-warnbg px-1.5 py-0.5 font-mono tabular-nums text-warn">
          {summary.medium} Med
        </span>
        <span className="rounded border border-bad/25 bg-badbg px-1.5 py-0.5 font-mono tabular-nums text-bad">
          {summary.hard} Hard
        </span>
        {summary.solidCount > 0 || summary.flaggedCount > 0 ? (
          <span className="inline-flex items-center gap-1 text-ink3">
            <BookmarkCheckIcon className="size-3.5 text-accent" aria-hidden="true" />
            <span>
              {summary.solidCount} solid · {countLabel(summary.flaggedCount, 'flagged')}
            </span>
          </span>
        ) : null}
      </div>

      {summary.nextFlaggedId && summary.nextFlaggedLevel ? (
        <button
          tabIndex={0}
          type="button"
          data-testid="plan-drill-flagged-btn"
          onClick={() => onOpenProblem(summary.nextFlaggedId!)}
          className="inline-flex items-center gap-1 rounded-md border border-warn/40 bg-warnbg px-2.5 py-1 text-xs font-semibold text-warn transition-transform active:scale-[0.98]"
        >
          <span>
            Drill {CONFIDENCE_META[summary.nextFlaggedLevel].shortLabel}: {summary.nextFlaggedTitle}
          </span>
          <ArrowRightIcon className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
