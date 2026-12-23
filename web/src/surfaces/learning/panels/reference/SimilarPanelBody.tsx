import { ArrowUpRightIcon, WaypointsIcon } from 'lucide-react';
import { useSimilarProblems } from '@/content/similarProblems';
import { useWorkspaceNavigation } from '@/store/workspace';
import { cn } from '@/lib/utils/cn';
import { useCanvasStatic, Chip, EmptyState, nodeTextWrap } from '@/surfaces/collaboration/canvas';

/**
 * Similar problems — "you solved this, now do that".
 *
 * Reads the bundled, generated kinship index, so it works offline, for signed-out
 * learners, and with no backend. Rows navigate in-app through
 * `useWorkspaceNavigation().openProblem`, the same seam the learning-path panel
 * uses, rather than a link that would drop the studio session.
 */
export function SimilarPanelBody() {
  const { item } = useCanvasStatic();
  const { openProblem } = useWorkspaceNavigation();
  const neighbours = useSimilarProblems(item);

  // The list is also empty for a problem the bundled index has never seen (an
  // API- or DB-authored one), so the hint below does not claim the whole catalog
  // was searched and came back with nothing.
  if (neighbours.length === 0) {
    return (
      <EmptyState
        icon={<WaypointsIcon className="h-5 w-5" />}
        title="No related problems yet"
        hint="Nothing in this catalog is linked to this problem by pattern, tags or solution shape."
      />
    );
  }

  return (
    <section className="reference-panel reference-panel--similar similar-panel nodrag flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <p className="similar-panel__lead">
        Offline kinship from the catalog — same pattern, technique or family, shared code shape, or
        next door in the path. (Embedding-based neighbors live on Learn next when available.)
      </p>
      <ul className="similar-panel__list nowheel min-h-0 flex-1 overflow-y-auto">
        {neighbours.map((neighbour) => (
          <li key={neighbour.itemId}>
            <button
              tabIndex={0}
              type="button"
              className="similar-panel__row"
              onClick={() => openProblem(neighbour.itemId)}
              aria-label={neighbour.title}
            >
              <span className="similar-panel__meta">
                <span className={cn('similar-panel__title min-w-0 flex-1', nodeTextWrap)}>
                  {neighbour.title}
                </span>
                <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
              </span>
              <span className="similar-panel__chips">
                <Chip>{neighbour.relationLabel}</Chip>
                {neighbour.difficulty && <Chip mono>{neighbour.difficulty}</Chip>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
