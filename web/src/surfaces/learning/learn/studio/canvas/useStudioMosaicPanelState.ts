import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { collapsedIdForStage, problemBriefHostsChrome, showSideSlot } from './studioSideSlot';
import { STUDIO_WIDGET_ID_SET } from './studioWidgetNodes';

export interface StudioCellDragState {
  draggedId: string;
  startCellId: string | null;
  cells: import('./studioCells').StudioCell[];
  hoverId: string | null;
  hoverOccupied: boolean;
}

export interface UseStudioMosaicPanelStateOptions {
  activeStage: string;
  sideSlotId: string;
  setSelectedPatternLessonId: (id: string | null) => void;
  cellDragRef: React.MutableRefObject<StudioCellDragState | null>;
  setCellDrag: Dispatch<SetStateAction<StudioCellDragState | null>>;
  dragStartRectRef: React.MutableRefObject<import('./studioBento').BentoRect | null>;
  setGuides: Dispatch<
    SetStateAction<import('@/surfaces/collaboration/canvas').AlignmentGuides | null>
  >;
}

export function useStudioMosaicPanelState({
  activeStage,
  sideSlotId,
  setSelectedPatternLessonId,
  cellDragRef,
  setCellDrag,
  dragStartRectRef,
  setGuides,
}: UseStudioMosaicPanelStateOptions) {
  const [layoutUnlocked, setLayoutUnlocked] = useState(false);
  const [maximizedId, setMaximizedId] = useState<string | null>(null);
  const [collapsedId, setCollapsedId] = useState<string | null>(() =>
    collapsedIdForStage(activeStage),
  );
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(() => new Set());
  const [layoutGen, setLayoutGen] = useState(0);

  const onFit = useCallback(() => {
    setMaximizedId(null);
    setCollapsedId(null);
    setLayoutGen((gen) => gen + 1);
  }, []);

  const onResetLayout = useCallback(() => {
    setMaximizedId(null);
    setCollapsedId(null);
    setHiddenIds(new Set());
    setLayoutUnlocked(false);
    setLayoutGen((gen) => gen + 1);
  }, []);

  const hidePanel = useCallback(
    (id: string) => {
      if (id === 'workspace') return;
      setMaximizedId((current) => (current === id ? null : current));
      setCollapsedId((current) => (current === id ? null : current));
      if (cellDragRef.current?.draggedId === id) {
        cellDragRef.current = null;
        dragStartRectRef.current = null;
        setCellDrag(null);
        setGuides(null);
      }
      setHiddenIds((previous) => {
        if (previous.has(id)) return previous;
        const next = new Set(previous);
        next.add(id);
        return next;
      });
    },
    [cellDragRef, dragStartRectRef, setCellDrag, setGuides],
  );

  const onToggleLayout = useCallback(() => {
    setLayoutUnlocked((value) => {
      const next = !value;
      if (!next) {
        setMaximizedId(null);
        setCollapsedId(null);
        setLayoutGen((gen) => gen + 1);
      }
      return next;
    });
  }, []);

  const onToggleMaximizePanel = useCallback((id: string) => {
    setCollapsedId(null);
    setMaximizedId((current) => (current === id ? null : id));
  }, []);

  const onMaximizePanel = useCallback((id: string) => {
    setCollapsedId(null);
    setMaximizedId(id);
  }, []);

  const onRestoreMaximizedPanel = useCallback(() => {
    setMaximizedId(null);
  }, []);

  const onToggleCollapsePanel = useCallback((id: string) => {
    if (STUDIO_WIDGET_ID_SET.has(id)) return;
    setMaximizedId(null);
    setCollapsedId((current) => (current === id ? null : id));
  }, []);

  const openPatternLesson = useCallback(
    (patternId: string | null) => {
      const next = patternId?.trim() ? patternId.trim() : null;
      setSelectedPatternLessonId(next);
      setHiddenIds((previous) => {
        if (!next || !previous.has('pattern-lesson')) return previous;
        const nextIds = new Set(previous);
        nextIds.delete('pattern-lesson');
        return nextIds;
      });
      setMaximizedId(null);
      setCollapsedId(null);
    },
    [setSelectedPatternLessonId],
  );

  const problemHostsChrome = useMemo(
    () =>
      problemBriefHostsChrome({
        activeStage,
        hiddenIds,
        collapsedId,
        maximizedId,
      }),
    [activeStage, collapsedId, hiddenIds, maximizedId],
  );

  const restorableIds = useMemo(() => {
    return [...hiddenIds].filter(
      (id) => (id === sideSlotId && showSideSlot(activeStage)) || STUDIO_WIDGET_ID_SET.has(id),
    );
  }, [activeStage, hiddenIds, sideSlotId]);

  const restorePanels = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setHiddenIds((previous) => {
      if (!ids.some((id) => previous.has(id))) return previous;
      const next = new Set(previous);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    setLayoutGen((gen) => gen + 1);
  }, []);

  return {
    layoutUnlocked,
    maximizedId,
    setMaximizedId,
    collapsedId,
    setCollapsedId,
    hiddenIds,
    layoutGen,
    setLayoutGen,
    onFit,
    onResetLayout,
    hidePanel,
    onToggleLayout,
    onToggleMaximizePanel,
    onMaximizePanel,
    onRestoreMaximizedPanel,
    onToggleCollapsePanel,
    openPatternLesson,
    problemHostsChrome,
    restorableIds,
    restorePanels,
  };
}
