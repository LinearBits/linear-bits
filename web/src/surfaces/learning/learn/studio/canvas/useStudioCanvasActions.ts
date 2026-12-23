import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
  type CanvasActions,
} from '@/surfaces/collaboration/canvas';
import { DND_KEY } from '@/surfaces/collaboration/canvas/hooks/useCanvasDnD';
import type { CanvasAddPanel } from '@/store/workspace';
import { SPINE_ORDER, STUDIO_TABS, spineNodeId } from '@/lib/canvas/studioTabs';
import { releaseStudioSpineApi, setStudioSpineApi } from '@/store/study/studioSpineStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { registerStudioStageNav, unregisterStudioStageNav } from '../studioStageNav';
import { collapsedIdForStage } from './studioSideSlot';
import { canonicalStudioStage, writeStudioStageShare } from './studioProblemCanvasModel';
import { setStudioCanvasToolsApi } from '../chrome/studioCanvasToolsStore';
import { kindForTab, STAGE_KINDS } from './studioProblemCanvasLayout';

export interface UseStudioCanvasActionsOptions {
  presentSpineIds: Set<string>;
  activeStage: string;
  setActiveStage: (stage: string) => void;
  completedNodeIds: ReadonlySet<string>;
  onCompleteStage: (stageId: string) => void;
  setSelectedPatternLessonId: (id: string | null) => void;
  setMaximizedId: Dispatch<SetStateAction<string | null>>;
  setCollapsedId: Dispatch<SetStateAction<string | null>>;
  setCanvasAdd: (value: CanvasAddPanel | null) => void;
  layoutUnlocked: boolean;
  onToggleLayout: () => void;
  onResetLayout: () => void;
  onFit: () => void;
  problemHostsChrome: boolean;
  hidePanel: (id: string) => void;
  openPatternLesson: (patternId: string | null) => void;
  onToggleMaximizePanel: (id: string) => void;
  onMaximizePanel: (id: string) => void;
  onRestoreMaximizedPanel: () => void;
  onToggleCollapsePanel: (id: string) => void;
}

/**
 * Stage navigation, practice advance, canvas-add registration, and the
 * CanvasActions / spine / tools store bridges for Problem Studio.
 */
export function useStudioCanvasActions({
  presentSpineIds,
  activeStage,
  setActiveStage,
  completedNodeIds,
  onCompleteStage,
  setSelectedPatternLessonId,
  setMaximizedId,
  setCollapsedId,
  setCanvasAdd,
  layoutUnlocked,
  onToggleLayout,
  onResetLayout,
  onFit,
  problemHostsChrome,
  hidePanel,
  openPatternLesson,
  onToggleMaximizePanel,
  onMaximizePanel,
  onRestoreMaximizedPanel,
  onToggleCollapsePanel,
}: UseStudioCanvasActionsOptions): { actions: CanvasActions } {
  const rf = useReactFlow();

  const runtime = useAppRuntime();
  const showStage = useCallback(
    (rawId: string) => {
      const stage = canonicalStudioStage(spineNodeId(rawId));
      if (STAGE_KINDS.has(stage) && presentSpineIds.has(stage)) {
        setMaximizedId(null);
        setCollapsedId(collapsedIdForStage(stage));
        setSelectedPatternLessonId(null);
        setActiveStage(stage);
        writeStudioStageShare(stage);
      }
    },
    [presentSpineIds, setActiveStage, setCollapsedId, setMaximizedId, setSelectedPatternLessonId],
  );

  useEffect(() => {
    registerStudioStageNav(runtime, showStage);
    return () => unregisterStudioStageNav(runtime, showStage);
  }, [runtime, showStage]);

  const focusPanel = useCallback(
    (id: string) => {
      const stage = spineNodeId(id);
      if (STAGE_KINDS.has(stage)) {
        showStage(stage);
        return;
      }
      rf.setNodes((current) =>
        current.map((node) => {
          const want = node.id === id;
          return !!node.selected === want ? node : { ...node, selected: want };
        }),
      );
    },
    [rf, showStage],
  );

  const advancePractice = useCallback(
    (fromId: string) => {
      const order = SPINE_ORDER.map(spineNodeId).filter((id) => presentSpineIds.has(id));
      const from = spineNodeId(fromId);
      const index = order.indexOf(from);
      onCompleteStage(from);
      // Non-spine beats (e.g. notebook quiz modal) only record completion.
      if (index < 0) return;
      const next = order[index + 1];
      if (next) showStage(next);
    },
    [onCompleteStage, presentSpineIds, showStage],
  );

  const advancePracticeAll = useCallback(() => {
    const last = [...SPINE_ORDER]
      .reverse()
      .map(spineNodeId)
      .find((id) => presentSpineIds.has(id));
    if (last) showStage(last);
  }, [presentSpineIds, showStage]);

  const addKind = useCallback(
    (kind: string) => {
      if (STAGE_KINDS.has(kind) && presentSpineIds.has(spineNodeId(kind))) showStage(kind);
    },
    [presentSpineIds, showStage],
  );

  const addableStages = useMemo(
    () =>
      [...SPINE_ORDER]
        .map((id) => STUDIO_TABS.find((tab) => tab.id === id))
        .filter(
          (tab): tab is (typeof STUDIO_TABS)[number] =>
            !!tab && presentSpineIds.has(spineNodeId(tab.id)),
        ),
    [presentSpineIds],
  );

  useEffect(() => {
    setCanvasAdd({
      addableKinds: addableStages.map((tab) => ({ id: kindForTab(tab), title: tab.label })),
      dndKey: DND_KEY,
      onAddKind: addKind,
    });
    return () => setCanvasAdd(null);
  }, [addKind, addableStages, setCanvasAdd]);

  const actions = useMemo<CanvasActions>(
    () => ({
      focusPanel,
      advancePractice,
      advancePracticeAll,
      spawnConnectedPanel: addKind,
      layoutVisualizeOptions: DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
      toggleMaximizePanel: onToggleMaximizePanel,
      maximizePanel: onMaximizePanel,
      restoreMaximizedPanel: onRestoreMaximizedPanel,
      toggleCollapsePanel: onToggleCollapsePanel,
      toggleLayoutLock: onToggleLayout,
      hidePanel,
      openPatternLesson,
    }),
    [
      addKind,
      advancePractice,
      advancePracticeAll,
      focusPanel,
      hidePanel,
      openPatternLesson,
      onMaximizePanel,
      onRestoreMaximizedPanel,
      onToggleCollapsePanel,
      onToggleLayout,
      onToggleMaximizePanel,
    ],
  );

  const recommendedNodeId = useMemo(
    () => SPINE_ORDER.find((id) => presentSpineIds.has(id) && !completedNodeIds.has(id)),
    [presentSpineIds, completedNodeIds],
  );

  useLayoutEffect(() => {
    setStudioSpineApi({
      presentNodeIds: presentSpineIds,
      activeNodeId: activeStage,
      completedNodeIds,
      recommendedNodeId,
      onSelect: focusPanel,
    });
    return () => releaseStudioSpineApi(focusPanel);
  }, [activeStage, completedNodeIds, focusPanel, presentSpineIds, recommendedNodeId]);

  useEffect(() => {
    setStudioCanvasToolsApi({
      layoutUnlocked,
      onToggleLayout,
      onResetLayout,
      onFit,
      // Same visibility gate as the Brief spine host — when false, shell falls back.
      hostsChrome: problemHostsChrome,
    });
    return () => setStudioCanvasToolsApi(null);
  }, [layoutUnlocked, onFit, onResetLayout, onToggleLayout, problemHostsChrome]);

  return { actions };
}
