import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { Frame, Player, ProblemPlugin } from '@/core';
import type { Item } from '@/content/types';
import { useInputFrameCounts, buildFrameContextValue } from '@/lib/canvas';
import type { CanvasActions } from '@/lib/canvas';
import { useAppHeader } from '@/shell/AppHeaderContext';
import {
  CanvasFrameProvider,
  CanvasStaticProvider,
  CanvasActionsProvider,
  DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
} from '@/surfaces/collaboration/canvas';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { normalizePatternLessonId } from '@/content/patternLessons';
import { getStudioSpineApi } from '@/store/study/studioSpineStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { completeStudioStage } from '@/surfaces/learning/learn/studio/studioJourney';
import { SPINE_ORDER, spineNodeId } from '@/lib/canvas/studioTabs';

const ProblemPageHeader = lazy(() =>
  import('./ProblemPageHeader').then((m) => ({ default: m.ProblemPageHeader })),
);
const ProblemPageShell = lazy(() =>
  import('./ProblemPageShell').then((m) => ({ default: m.ProblemPageShell })),
);
const CodeStudioProvider = lazy(() =>
  import('@/surfaces/learning/learn/studio/CodeStudio').then((m) => ({
    default: m.CodeStudioProvider,
  })),
);

export interface ProblemPageProps {
  plugin: ProblemPlugin<any, any>;
  item: Item;
  inputId: string;
  setInputId: (id: string) => void;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  frames: Frame<any>[];
  player: Player;
  frame: Frame<any>;
}

export function ProblemPage({
  plugin,
  item,
  inputId,
  setInputId,
  customInput,
  setCustomInput,
  frames,
  player,
  frame,
}: ProblemPageProps) {
  useAppHeader({ title: item.title, variant: 'compact' });
  const { canSave: savePersonalization } = usePersonalizationAccess();
  const [selectedNode, setSelectedNode] = useState<number | null>(null);
  const runtime = useAppRuntime();
  const [selectedPatternLessonId, setSelectedPatternLessonId] = useState<string | null>(null);
  const inputFrameCounts = useInputFrameCounts(plugin, inputId);
  const openPatternLesson = useCallback((patternId: string | null) => {
    const next = patternId?.trim() ? normalizePatternLessonId(patternId) : null;
    setSelectedPatternLessonId(next);
  }, []);
  // No mosaic/RF on this surface — maximize/focus stay no-ops. When a spine is
  // registered (hub canvas), advancePractice / focusPanel mirror StudioProblemCanvas.
  const canvasActions: CanvasActions = useMemo(
    () => ({
      focusPanel: (id: string) => {
        getStudioSpineApi()?.onSelect(spineNodeId(id));
      },
      advancePractice: (fromId: string) => {
        const from = spineNodeId(fromId);
        completeStudioStage(item.id, from, savePersonalization, null, runtime);
        const spine = getStudioSpineApi();
        if (!spine) return;
        const order = SPINE_ORDER.map(spineNodeId).filter((id) => spine.presentNodeIds.has(id));
        const index = order.indexOf(from);
        if (index < 0) return;
        const next = order[index + 1];
        if (next) spine.onSelect(next);
      },
      layoutVisualizeOptions: DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
      spawnConnectedPanel: () => {},
      openPatternLesson,
      toggleMaximizePanel: () => {},
      maximizePanel: () => {},
      restoreMaximizedPanel: () => {},
      toggleCollapsePanel: () => {},
      toggleLayoutLock: () => {},
      hidePanel: () => {},
    }),
    [item.id, openPatternLesson, runtime, savePersonalization],
  );
  // Kept mounted across a prefetched problem switch, so a board node picked on
  // one problem would open highlighted on the next (CanvasStage and
  // StudioProblemCanvas already reset it).
  useEffect(() => {
    setSelectedPatternLessonId(null);
    setSelectedNode(null);
  }, [item.id, plugin.meta.id]);
  const staticValue = useMemo(
    () => ({
      plugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode,
      setSelectedNode,
    }),
    [
      plugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode,
    ],
  );
  const frameValue = useMemo(
    () => buildFrameContextValue(frames, player, frame),
    [frames, player, frame],
  );

  return (
    <CanvasStaticProvider value={staticValue}>
      <CanvasFrameProvider value={frameValue}>
        <CanvasActionsProvider value={canvasActions}>
          <div className="flex h-full w-full flex-col bg-bg">
            <Suspense fallback={null}>
              <ProblemPageHeader />
            </Suspense>
            <Suspense
              fallback={
                <div role="status" className="p-4 text-ink3">
                  Loading problem…
                </div>
              }
            >
              <CodeStudioProvider>
                <ProblemPageShell hasAnimation={(frames?.length ?? 0) > 1} />
              </CodeStudioProvider>
            </Suspense>
          </div>
        </CanvasActionsProvider>
      </CanvasFrameProvider>
    </CanvasStaticProvider>
  );
}
