import { useMemo } from 'react';
import { ArrowRightIcon, BookmarkCheckIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { countLabel } from '@/lib/utils/plural';
import {
  CONFIDENCE_META,
  countNeedsAttention,
  useProblemConfidenceMap,
  type ConfidenceLevel,
} from '@/store/persistence/problemConfidence';

const PRIORITY_LEVELS: readonly ConfidenceLevel[] = ['tricky-edge', 'revisit', 'shaky'];

export interface ConfidenceTriageWidgetProps {
  readonly onOpenProblem: (itemId: string) => void;
}

/**
 * Surfaces the learner's interview confidence flags (Tricky Edge, Revisit, Shaky, Solid)
 * right on the dashboard with a 1-click drill into the next flagged problem.
 */
export function ConfidenceTriageWidget({ onOpenProblem }: ConfidenceTriageWidgetProps) {
  const catalog = useLiveCatalog();
  const entries = useProblemConfidenceMap();
  const counts = useMemo(() => countNeedsAttention(entries), [entries]);

  const nextAttentionItem = useMemo(() => {
    for (const level of PRIORITY_LEVELS) {
      const match = Object.entries(entries)
        .filter(([, entry]) => entry.level === level)
        .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)[0];
      if (match) {
        const item = catalog.getItem(match[0]);
        if (item) return { item, entry: match[1] };
      }
    }
    return null;
  }, [catalog, entries]);

  const totalTagged = counts.totalFlagged + counts.solid;
  if (totalTagged === 0) return null;

  return (
    <section
      data-testid="confidence-triage-widget"
      aria-label="Interview confidence triage"
      className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-100 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookmarkCheckIcon className="size-4 text-accent" aria-hidden="true" />
          <h3 className="m-0 text-sm font-semibold text-ink">Confidence Triage</h3>
        </div>
        <span className="font-mono text-xs tabular-nums text-ink3">
          {countLabel(totalTagged, 'problem')} tagged
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-md border border-bad/25 bg-badbg px-2.5 py-2">
          <span className="block text-xs text-bad">
            {CONFIDENCE_META['tricky-edge'].shortLabel}
          </span>
          <strong className="font-mono text-base tabular-nums text-ink">{counts.trickyEdge}</strong>
        </div>
        <div className="rounded-md border border-accent/25 bg-accent-bg px-2.5 py-2">
          <span className="block text-xs text-accent">{CONFIDENCE_META.revisit.shortLabel}</span>
          <strong className="font-mono text-base tabular-nums text-ink">{counts.revisit}</strong>
        </div>
        <div className="rounded-md border border-warn/25 bg-warnbg px-2.5 py-2">
          <span className="block text-xs text-warn">{CONFIDENCE_META.shaky.shortLabel}</span>
          <strong className="font-mono text-base tabular-nums text-ink">{counts.shaky}</strong>
        </div>
        <div className="rounded-md border border-good/25 bg-goodbg px-2.5 py-2">
          <span className="block text-xs text-good">{CONFIDENCE_META.solid.shortLabel}</span>
          <strong className="font-mono text-base tabular-nums text-ink">{counts.solid}</strong>
        </div>
      </div>

      {nextAttentionItem ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-edge bg-panel2/50 px-3 py-2 text-xs">
          <div className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-ink">
              {nextAttentionItem.item.title}
            </span>
            {nextAttentionItem.entry.gotcha ? (
              <span className="block truncate text-ink2">
                Gotcha: {nextAttentionItem.entry.gotcha}
              </span>
            ) : (
              <span className="block text-ink3">
                Flagged as {CONFIDENCE_META[nextAttentionItem.entry.level].label}
              </span>
            )}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={() => onOpenProblem(nextAttentionItem.item.id)}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-accent/40 bg-accent-bg px-2.5 py-1.5 text-xs font-semibold text-accent transition-[border-color,transform] duration-150 hover:border-accent active:scale-[0.98]"
          >
            <span>Drill now</span>
            <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
