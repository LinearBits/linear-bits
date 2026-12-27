import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import type { Frame, Player, ProblemPlugin } from '@/core';
import type { Item } from '@/content/types';
import { buildFrameContextValue, useInputFrameCounts } from '@/lib/canvas';
import { CanvasCollabProvider } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { LiveStageMicroPill } from '@/surfaces/collaboration/collab/LiveStageMicroPill';
import { CanvasFrameProvider, CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { CodeStudioProvider } from '@/surfaces/learning/learn/studio/CodeStudio';
import { useProblemSourceStatus } from '@/surfaces/learning/learn/studio/hooks/useProblemSourceStatus';
import { studioSpineIds } from '@/lib/canvas/studioTabs';
import { setCarriedStage } from '@/store/study/studioStageCarry';
import {
  completeStudioStage,
  loadStudioJourney,
} from '@/surfaces/learning/learn/studio/studioJourney';
import { ProblemRecallDojoProvider } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
import { ensurePanelNodeRegistered } from '@/surfaces/learning/panels/registerPanelNode';
import {
  seedStudioStage,
  studioStageFromShare,
  writeStudioStageShare,
} from '@/surfaces/learning/learn/studio/canvas/studioProblemCanvasModel';
import { StudioCanvasInner } from '@/surfaces/learning/learn/studio/canvas/StudioCanvasInner';
import { pluginAvailability } from '@/surfaces/learning/learn/studio/canvas/studioProblemCanvasLayout';

export { preloadRunPanel } from '@/surfaces/learning/panels/PanelNodeBody';

/** Problem workflow canvas — problem node header owns pager + Fit / Reset / Unlock. */
interface StudioProblemCanvasProps {
  plugin: ProblemPlugin<any, any>;
  item: Item;
  inputId: string;
  setInputId: (id: string) => void;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  frames: Frame<any>[];
  player: Player;
  frame: Frame<any>;
  embedded?: boolean;
  /** Fired once the mosaic has nodes, so a statement-first cover can step aside. */
  onLayoutReady?: () => void;
  /**
   * Stage that asked the canvas to mount (Understand → Run). Wins over the URL
   * seed for that first mount so a click is not lost if the share write no-ops.
   */
  initialStage?: string;
  /** Live stage, so Understand can take the page back when the canvas leaves Run. */
  onStageChange?: (stage: string) => void;
}

export function StudioProblemCanvas(props: StudioProblemCanvasProps) {
  const runtime = useAppRuntime();
  ensurePanelNodeRegistered(runtime);
  const {
    plugin,
    item,
    inputId,
    setInputId,
    customInput,
    setCustomInput,
    frames,
    player,
    frame,
    embedded = false,
    onLayoutReady,
    initialStage,
    onStageChange,
  } = props;
  const { canMark, accountBlocked, accountId, accountScope, needsSignIn } =
    usePersonalizationAccess();
  const savePersonalization = canMark && !accountBlocked;
  const journeyOwner = needsSignIn ? null : accountId;
  const readCompleted = () =>
    new Set(
      accountBlocked
        ? []
        : loadStudioJourney(item.id, savePersonalization, journeyOwner, runtime).completed,
    );
  const inputFrameCounts = useInputFrameCounts(plugin, inputId);
  const [selectedNode, setSelectedNode] = useState<number | null>(null);
  const [completedNodeIds, setCompletedNodeIds] = useState<ReadonlySet<string>>(readCompleted);
  const [selectedPatternLessonId, setSelectedPatternLessonId] = useState<string | null>(null);
  // The initializer owns the first mount (`initialStage` may not be in the URL
  // yet); a problem change reseeds below.
  const [activeStage, setActiveStage] = useState<string>(() => initialStage ?? seedStudioStage());

  // Reset per-problem state during render, not in an effect: the next problem's
  // keyed inner canvas would otherwise mount (and paint) with this one's stages.
  // That includes the stage itself — reseeded in an effect, the new problem
  // mounted on the old stage first and the URL mirror below wrote that stale
  // `?tab=` onto the new problem's link.
  const [stateFor, setStateFor] = useState({
    pluginId: plugin.meta.id,
    itemId: item.id,
    accountScope,
    accountBlocked,
    savePersonalization,
  });
  if (
    stateFor.pluginId !== plugin.meta.id ||
    stateFor.itemId !== item.id ||
    stateFor.accountScope !== accountScope ||
    stateFor.accountBlocked !== accountBlocked ||
    stateFor.savePersonalization !== savePersonalization
  ) {
    setStateFor({
      pluginId: plugin.meta.id,
      itemId: item.id,
      accountScope,
      accountBlocked,
      savePersonalization,
    });
    if (stateFor.pluginId !== plugin.meta.id || stateFor.itemId !== item.id) setSelectedNode(null);
    setCompletedNodeIds(readCompleted());
    if (stateFor.itemId !== item.id) {
      setSelectedPatternLessonId(null);
      setActiveStage(seedStudioStage(runtime));
    }
  }

  useEffect(() => {
    setCarriedStage(null, runtime);
  }, [runtime]);
  const sourceStatus = useProblemSourceStatus(item.pluginId?.trim() || item.id);
  const availability = useMemo(
    () => pluginAvailability(plugin, sourceStatus !== 'unavailable'),
    [plugin, sourceStatus],
  );
  // Item-keyed rather than inherited: this canvas also mounts outside
  // CatalogItemGate (saved boards, deep links), where the ambient practice
  // context defaults to open.
  const access = useCatalogItemAccess(item.id);
  // Access shapes the stage BODY, not the spine: a locked viewer still sees
  // Run and still lands on it from `?tab=run`, and finds the drill locked
  // there. Nothing below depends on entitlements resolving.
  const presentSpineIds = useMemo(() => studioSpineIds(availability), [availability]);
  const completeStage = useCallback(
    (stageId: string) => {
      if (accountBlocked) return;
      const next = completeStudioStage(
        item.id,
        stageId,
        savePersonalization,
        journeyOwner,
        runtime,
      );
      setCompletedNodeIds(new Set(next.completed));
    },
    [accountBlocked, item.id, journeyOwner, runtime, savePersonalization],
  );

  // Fall back to Overview when the stage isn't on this problem's spine — the
  // plugin can't support it, which for Run means the problem has no source.
  // Derive first so the inner canvas never renders an absent stage, then
  // normalize the stored intent and the `?tab=` it came from.
  const effectiveStage = presentSpineIds.has(activeStage) ? activeStage : 'overview';
  useEffect(() => {
    if (presentSpineIds.has(activeStage)) return;
    setActiveStage('overview');
    writeStudioStageShare('overview', { replace: true });
  }, [presentSpineIds, activeStage]);

  // A stage carried by the pager arrives without a `?tab=` of its own — mirror
  // the live stage into the URL so a copied link and Back both resolve to what
  // is on screen. Replace, never push: this is a correction, not a navigation.
  useEffect(() => {
    if (studioStageFromShare() !== effectiveStage) {
      writeStudioStageShare(effectiveStage, { replace: true });
    }
  }, [effectiveStage]);
  useEffect(() => {
    onStageChange?.(effectiveStage);
  }, [effectiveStage, onStageChange]);

  // Browser Back/Forward restores the spine stage from `?tab=`.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const fromUrl = studioStageFromShare();
      if (presentSpineIds.has(fromUrl)) setActiveStage(fromUrl);
    };
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [presentSpineIds]);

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
      inputFrameCounts,
      selectedNode,
      selectedPatternLessonId,
    ],
  );
  const frameValue = useMemo(
    () => buildFrameContextValue(frames, player, frame),
    [frames, player, frame],
  );

  return (
    <PracticeAccessContext.Provider value={access}>
      <CanvasCollabProvider>
        <CanvasStaticProvider value={staticValue}>
          <CanvasFrameProvider value={frameValue}>
            <CodeStudioProvider keepPage>
              <ProblemRecallDojoProvider>
                <ReactFlowProvider>
                  <StudioCanvasInner
                    key={item.id}
                    presentSpineIds={presentSpineIds}
                    activeStage={effectiveStage}
                    setActiveStage={setActiveStage}
                    completedNodeIds={completedNodeIds}
                    onCompleteStage={completeStage}
                    setSelectedPatternLessonId={setSelectedPatternLessonId}
                    embedded={embedded}
                    {...(onLayoutReady ? { onLayoutReady } : {})}
                  />
                </ReactFlowProvider>
                <LiveStageMicroPill />
              </ProblemRecallDojoProvider>
            </CodeStudioProvider>
          </CanvasFrameProvider>
        </CanvasStaticProvider>
      </CanvasCollabProvider>
    </PracticeAccessContext.Provider>
  );
}
