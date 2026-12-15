import { useMemo } from 'react';
import { studioTabAfter, studioTabBefore } from '@/surfaces/learning/learn/studio/studioArcNav';
import { useStudioSpineApi } from '@/store/study/studioSpineStore';
import { SPINE_ORDER, STUDIO_TABS, spineNodeId } from '@/lib/canvas/studioTabs';

/**
 * Adjacent learning-stage step controls for book / stage footers.
 * Selects via the spine API (same as the stage timeline / ↑ ↓ keys).
 */
export function useStudioSpineStageStep() {
  const spine = useStudioSpineApi();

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
  const prev = studioTabBefore(order, fromTabId);
  const next = studioTabAfter(order, fromTabId);
  // Prefer Run; fall back to the next present spine stage after Understand.
  const advance =
    order.find((t) => t.id === 'run') ?? studioTabAfter(order, 'overview') ?? undefined;

  return {
    prevId: prev?.id,
    prevLabel: prev?.label,
    onPrev: prev && spine ? () => spine.onSelect(spineNodeId(prev.id)) : undefined,
    nextLabel: next?.label,
    onNext: next && spine ? () => spine.onSelect(spineNodeId(next.id)) : undefined,
    advanceLabel: advance?.label,
    onAdvance: advance && spine ? () => spine.onSelect(spineNodeId(advance.id)) : undefined,
    /** Jump to Understand (problem statement) — used by Run title link. */
    onOpenStatement: spine?.presentNodeIds.has(spineNodeId('overview'))
      ? () => spine.onSelect(spineNodeId('overview'))
      : undefined,
  };
}
