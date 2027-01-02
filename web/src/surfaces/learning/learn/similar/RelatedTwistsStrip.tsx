import { ArrowRightIcon, WaypointsIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { useSimilarDialogNeighbours } from './useSimilarDialogNeighbours';

export interface RelatedTwistsStripProps {
  readonly item: Item;
  readonly onOpenProblem?: ((itemId: string) => void) | undefined;
}

const DIFF_TONE: Record<string, string> = {
  Easy: 'border-good/30 bg-goodbg text-good',
  Medium: 'border-warn/30 bg-warnbg text-warn',
  Hard: 'border-bad/30 bg-badbg text-bad',
};

/**
 * Compact post-pass strip recommending 2–3 closely related interview follow-up twists
 * so learners immediately train pattern transfer while the mental model is warm.
 */
export function RelatedTwistsStrip({ item, onOpenProblem }: RelatedTwistsStripProps) {
  const nav = useOptionalWorkspaceNavigation();
  const safeItem = Array.isArray(item.tags) ? item : { ...item, tags: [] };
  const neighbours = useSimilarDialogNeighbours(safeItem).slice(0, 3);
  const open = onOpenProblem ?? nav?.openProblem;

  if (neighbours.length === 0 || !open) return null;

  return (
    <section
      data-testid="related-twists-strip"
      aria-label="Interview follow-up twists"
      className="rounded-lg border border-edge bg-surface-100 p-3"
    >
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
        <WaypointsIcon className="size-3.5 text-accent" aria-hidden="true" />
        <span>Practice the interviewer’s follow-up twist</span>
      </div>
      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
        {neighbours.map((neighbour) => (
          <li key={neighbour.itemId}>
            <button
              tabIndex={0}
              type="button"
              onClick={() => open(neighbour.itemId)}
              className="flex w-full items-center justify-between gap-2 rounded-md border border-edge bg-bg px-2.5 py-2 text-left text-xs transition-[border-color,transform] duration-150 hover:border-accent/50 active:scale-[0.98]"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink">{neighbour.title}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-ink3">
                  <span className="truncate">{neighbour.relationLabel}</span>
                  {neighbour.difficulty ? (
                    <span
                      className={cn(
                        'rounded border px-1 py-0 text-xs font-medium',
                        DIFF_TONE[neighbour.difficulty] ?? 'border-edge text-ink3',
                      )}
                    >
                      {neighbour.difficulty}
                    </span>
                  ) : null}
                </span>
              </span>
              <ArrowRightIcon className="size-3.5 shrink-0 text-ink3" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
