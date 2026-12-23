import '@/surfaces/learning/learn/orbit/orbit.css';

import { Suspense, useCallback } from 'react';
import { WaypointsIcon } from 'lucide-react';
import { DialogChunkFallback, Tooltip } from '@linearbits/design/components';
import { ensureSimilarProblemsIndex } from '@/content/similarProblems';
import { recordEngagement } from '@/lib/analytics/engagement';
import type { Item } from '@/content/types';
import { closeOverlay, openOverlay, useOverlayClaim } from '@/lib/navigation/overlayRoute';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { cn } from '@/lib/utils/cn';
import { hasProblemSimilarDialog, loadProblemSimilarDialog } from '@/lib/memory/memoryRoomHost';
import { useSimilarProblemsOffered } from './useSimilarDialogNeighbours';

// The dialog walks memory rooms side by side, so it lives in the Memory
// Language suite and routing registers it (`@/lib/memory/memoryRoomHost`); the
// registered loader is memoized, so the hover warm-up and the dialog share one
// import. Waiting for the similarity index alongside the dialog chunk prevents
// opening the modal on an empty or tag-fallback list and refreshing it a
// moment later when the generated index lands.
const ProblemSimilarDialog = preloadableLazy(() =>
  Promise.all([loadProblemSimilarDialog(), ensureSimilarProblemsIndex()]).then(([m]) => m.default),
);

/**
 * Warm what the first open needs — the dialog chunk and the generated
 * similarity index — from hover or focus, so the click that follows paints a
 * full list. Neither is touched merely because a problem page rendered: the
 * index is a six-figure-byte chunk and the kinship pass walks the whole
 * catalog, which every problem open used to pay just to decide whether to
 * show this button.
 */
function warmSimilar(): void {
  void ProblemSimilarDialog.preload();
}

/**
 * The masthead trigger for "problems like this one" — absent when the dialog
 * would have nobody to list — same plate as Comments,
 * opening a dialog that compares this problem with each neighbour as an
 * overview, a code split, or a memory-room split. While the dialog chunk and
 * similarity index stream in, a quiet non-modal status pill holds the place so
 * the modal shell mounts once instead of animating in twice. Open state is
 * `?similar={itemId}`, so a refresh reopens it and Back closes it, and the
 * dialog is unmounted once closed so nothing of it keeps running.
 */
export function ProblemSimilarButton({
  item,
  caption,
  className,
}: Readonly<{
  item: Item;
  /** Visible word beside the icon, for mastheads that label their tools. */
  caption?: string;
  className?: string;
}>) {
  const offered = useSimilarProblemsOffered(item);
  const open = useOverlayClaim('similar', offered ? item.id : null);
  const close = useCallback(() => closeOverlay('similar'), []);
  const label = `Similar problems to ${item.title}`;
  if (!offered || !hasProblemSimilarDialog()) return null;

  return (
    <>
      <Tooltip label="Similar problems" side="bottom" className="shrink-0" disabled={open}>
        <button
          tabIndex={0}
          type="button"
          className={cn(
            'orb-tool',
            'orb-tool--chip',
            caption && 'orb-tool--label',
            open && 'orb-tool--on',
            className,
          )}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-testid="problem-similar-trigger"
          onPointerEnter={warmSimilar}
          onFocus={warmSimilar}
          onClick={(event) => {
            event.stopPropagation();
            warmSimilar();
            openOverlay('similar', item.id);
            recordEngagement('similarity_opened', {
              section: 'problem',
              feature: 'similarity',
              problemId: item.id,
            });
          }}
        >
          <WaypointsIcon aria-hidden />
          {caption ? <span className="orb-tool__caption">{caption}</span> : null}
        </button>
      </Tooltip>
      {open ? (
        <Suspense fallback={<DialogChunkFallback label="Finding similar problems…" />}>
          <ProblemSimilarDialog open onClose={close} item={item} />
        </Suspense>
      ) : null}
    </>
  );
}
