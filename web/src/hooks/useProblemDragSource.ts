import { useCallback, type DragEvent } from 'react';

// Deep path, not the `@/surfaces/collaboration/canvas` barrel: problemDnD is a MIME constant and
// two string helpers with no dependencies, but the barrel re-exports
// `@/surfaces/collaboration/collab` (Yjs) and the xyflow canvas graph. Reaching this hook through
// the barrel put ~500 KiB raw of canvas/collab on the Learn library, which
// renders no canvas at all — it only makes its cards draggable.
import { PROBLEM_DND_KEY, encodeProblemDrag } from '@/lib/dnd/problemDnD';

/** Drag source props for catalog problem cards → canvas drop. */
export function useProblemDragSource(itemId: string) {
  const onDragStart = useCallback(
    (e: DragEvent) => {
      e.dataTransfer.setData(PROBLEM_DND_KEY, encodeProblemDrag(itemId));
      e.dataTransfer.effectAllowed = 'copy';
      const el = e.currentTarget;
      if (el instanceof HTMLElement) {
        e.dataTransfer.setDragImage(el, el.offsetWidth / 2, 24);
      }
    },
    [itemId],
  );

  return {
    draggable: true,
    onDragStart,
  } as const;
}
