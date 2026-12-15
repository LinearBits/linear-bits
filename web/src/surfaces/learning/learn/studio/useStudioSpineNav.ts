import { useMemo } from 'react';
import { useCanvasActionsOptional } from '@/surfaces/collaboration/canvas';
import { studioTabAfter } from '@/surfaces/learning/learn/studio/studioArcNav';
import { useStudioSpineApi } from '@/store/study/studioSpineStore';
import { useProblemRecallDojo } from '@/surfaces/learning/learn/problems/ProblemRecallDojoContext';
import { SPINE_ORDER, STUDIO_TABS, spineNodeId } from '@/lib/canvas/studioTabs';

/** Spine Next / Next-all for the active Learn Studio stage. */
export function useStudioSpineNav() {
  const spine = useStudioSpineApi();
  const actions = useCanvasActionsOptional();
  const { game } = useProblemRecallDojo();

  const order = useMemo(
    () =>
      STUDIO_TABS.filter(
        (t) =>
          (SPINE_ORDER as readonly string[]).includes(t.id) &&
          spine?.presentNodeIds.has(spineNodeId(t.id)),
      ),
    [spine],
  );

  const activeNodeId = spine?.activeNodeId ?? 'overview';
  const fromTabId = activeNodeId === 'viz' ? 'overview' : activeNodeId;

  const next = studioTabAfter(order, fromTabId);
  const advancePractice = actions?.advancePractice;

  if (next && advancePractice) {
    return {
      nextLabel: next.label,
      onNext: () => advancePractice(fromTabId),
    };
  }

  // Terminal spine stage hands off to the problem's hands-on game.
  if (game?.canPlay) {
    return {
      nextLabel: 'Game Dojo',
      onNext: () => {
        advancePractice?.(fromTabId);
        game.openGame();
      },
    };
  }

  return {
    nextLabel: undefined,
    onNext: undefined,
  };
}
