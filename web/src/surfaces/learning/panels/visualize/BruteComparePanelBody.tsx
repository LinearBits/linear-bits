import { LightbulbIcon, Columns2Icon } from 'lucide-react';
import { patternsForTags } from '@/content/patterns';
import { cn } from '@/lib/utils/cn';
import { useWorkspaceCanvasAdd, useWorkspaceChrome } from '@/store/workspace';
import {
  useCanvasStatic,
  Banner,
  EmptyState,
  Section,
  nodeText,
} from '@/surfaces/collaboration/canvas';

/**
 * Brute-force vs optimal tips: the pattern tradeoffs recorded for this item's
 * tags, plus a jump into the Compare panel to watch the two run side by side.
 */
export function BruteComparePanelBody() {
  const { item } = useCanvasStatic();
  const { setSidePanelTab } = useWorkspaceChrome();
  const canvasAdd = useWorkspaceCanvasAdd();
  const cards = patternsForTags(item.tags);
  const withTradeoff = cards.filter((c) => c.tradeoff);

  // `canvasAdd` is absent in learn mode, where there is no canvas to add a lane
  // to — the button was a no-op there rather than being withheld.
  const canCompare = !!canvasAdd?.onAddKind;
  const openCompare = () => {
    if (!canvasAdd?.onAddKind) return;
    canvasAdd.onAddKind('compare');
    setSidePanelTab('compare');
  };

  if (withTradeoff.length === 0 && cards.length === 0) {
    return (
      <EmptyState
        icon={<LightbulbIcon className="h-5 w-5" />}
        title="No interview tips yet"
        // Was "Tag this problem with a pattern that has a brute-force
        // tradeoff." — an authoring instruction the learner cannot act on.
        hint="We haven't written a brute-force comparison for this problem yet."
      />
    );
  }

  return (
    <div className="reference-panel reference-panel--bruteforce flex flex-col gap-2">
      {canCompare ? (
        <button
          tabIndex={0}
          type="button"
          onClick={openCompare}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-full border border-accent/40 bg-accentbg/40 px-2 py-1.5 text-accent transition hover:bg-accentbg',
            nodeText.sm,
          )}
        >
          <Columns2Icon className="h-3.5 w-3.5" />
          Open dual compare lanes
        </button>
      ) : null}

      {(withTradeoff.length ? withTradeoff : cards).map((c) => (
        <Section key={c.id} title={c.title} collapsible defaultOpen>
          {/* A tradeoff is one authored sentence that names both sides in its own
              order ("Greedy … vs DP's …", "Brute force … Two pointers …"). Cutting
              it at "vs" printed the whole sentence under Naive AND Optimal for every
              card without a "vs", and filed Greedy — the cheap side — as naive. */}
          {c.tradeoff ? (
            <Banner tone="accent" label="Brute force vs optimal">
              <p className={cn('leading-snug text-ink2', nodeText.xs)}>{c.tradeoff}</p>
            </Banner>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <Banner tone="bad" label="Naive approach">
                <p className={cn('leading-snug text-ink2', nodeText.xs)}>
                  Start from the obvious enumeration before applying this pattern.
                </p>
              </Banner>
              <Banner tone="good" label="Optimal">
                <p className={cn('leading-snug text-ink2', nodeText.xs)}>{c.idea}</p>
              </Banner>
            </div>
          )}
          {c.interviewTip && (
            <div className="mt-2">
              <Banner tone="accent" label="Interview tip">
                <p className={cn('leading-snug', nodeText.xs)}>{c.interviewTip}</p>
              </Banner>
            </div>
          )}
        </Section>
      ))}
    </div>
  );
}
