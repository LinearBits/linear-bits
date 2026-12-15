import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { ProblemOverviewBody } from './ProblemOverviewBody';

/**
 * Canvas-node wrapper for the composite Overview surface. It relies on the
 * outer CodeStudioProvider from StudioProblemCanvas — nested providers were
 * remounting code-variant state.
 */

/** Overview node — includes its own wall for standalone/saved-board mounts. */
export function OverviewCanvasBody() {
  const { item } = useCanvasStatic();
  const access = useCatalogItemAccess(item.id);
  /**
   * Overview is the READING surface: the statement, the narrative and the
   * pattern name, all of which the server serves at the read tier. So a read
   * denial renders the body with its paid slots marked locked, and only a HARD
   * lock — an authored paywall row, or a stale hint with no read access —
   * replaces the panel.
   *
   * The context is provided on every path, including `open`. Descendants gate
   * their own drills off it, and a read-tier viewer reaching this body through
   * a saved board would otherwise inherit the default-open context and be
   * offered practice the server will refuse.
   */
  const readable = access.state === 'open' || (access.state === 'locked' && access.read === true);
  return (
    <PracticeAccessContext.Provider value={access}>
      {readable ? (
        <ProblemOverviewBody />
      ) : (
        <LockedDrillStage
          drill="This problem"
          shape="card"
          className="studio-canvas-locked flex"
          testId="overview-canvas-locked"
        />
      )}
    </PracticeAccessContext.Provider>
  );
}
