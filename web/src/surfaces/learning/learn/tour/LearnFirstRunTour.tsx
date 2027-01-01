/**
 * Composition root for the first-run walkthrough: decides whether it should be
 * running at all, and hands the run to the overlay.
 *
 * Everything expensive lives behind this module — `App.tsx` mounts it lazily
 * and only on the two routes the tour visits, so a landing-page visitor never
 * downloads the overlay.
 */

import { useCallback, useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { parseMemoryRoomsHash, writeMemoryRoomsHash } from '@/lib/navigation/memoryRoomsRoute';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useAuthOptional } from '@/platform/session/authContext';
import { useActivity } from '@/store/persistence/activity';
import { useLearningHydratedFor } from '@/store/persistence/sync/learningHydration';
import { useProgressStats } from '@/store/persistence/progress';
import { useReadings } from '@/store/persistence/reading';
import { useWorkspaceNavigation } from '@/store/workspace';
import { isFirstRunLearner } from '@/store/learn/firstRunLearner';
import {
  learnFirstRunTourPending,
  learnInterviewSetupActive,
} from '@/store/learn/firstVisitDialogs';
import { TourOverlay } from './TourOverlay';
import { isTourRoute, LEARN_FIRST_RUN_TOUR } from './tourScript';
import { hasSeenLearnTour, markLearnTourSeen } from './tourState';
import {
  claimLearnTourReplay,
  setFirstRunTourActive,
  useLearnTourReplayRequests,
} from './tourStore';
import type { TourSurface } from './tourSurface';
import { useTourRun } from './useTourRun';

export function LearnFirstRunTour() {
  const runtime = useAppRuntime();
  const { config: siteConfig } = useSiteConfig();
  const { route, enterLearn, enterMemoryRooms } = useWorkspaceNavigation();
  const auth = useAuthOptional();
  const stats = useProgressStats();
  const readings = useReadings();
  const activity = useActivity();
  const replayRequests = useLearnTourReplayRequests();
  const interviewSetupActive = learnInterviewSetupActive.use();

  // Follows the run between its two screens, and only between them: a learner
  // who wandered anywhere else has left, and the run ends.
  const navigate = useCallback(
    (to: TourSurface, from: TourSurface) => {
      if (!isTourRoute(from)) return false;
      if (to === 'learn') enterLearn();
      else enterMemoryRooms();
      return true;
    },
    [enterLearn, enterMemoryRooms],
  );

  // Every ending is remembered — finished, skipped, closed or walked away from.
  const run = useTourRun({
    steps: LEARN_FIRST_RUN_TOUR,
    route,
    navigate,
    onEnd: markLearnTourSeen,
  });
  const { running, step, tracking, start, next, back, stop } = run;

  // Page tours wait while this runs, so two overlays never stack.
  useEffect(() => {
    setFirstRunTourActive(running);
  }, [running]);
  useEffect(
    () => () => {
      setFirstRunTourActive(false);
      learnFirstRunTourPending.set(false);
    },
    [],
  );

  /**
   * The same predicate `LearnDashboard` uses to decide whether it is showing the
   * console at all. Opening a walkthrough of My Learning on top of the sign-in
   * wall would point at four widgets that are not on the screen.
   */
  const dashboardReady =
    auth == null ||
    (!auth.loading && (!auth.configured || auth.authUnavailable || !auth.isAnonymous));

  /**
   * "First run" is read off stores that seed from localStorage and fill in from
   * the server a round trip later. On a device the learner has never used, those
   * two states are indistinguishable — an empty deck — so auto-starting on the
   * first one opens the walkthrough over a returning learner's dashboard AND
   * burns the one-shot flag that a genuinely new learner needs. Wait for the
   * account's own history to land; a guest has no server copy to wait for.
   */
  const hydratedFor = useLearningHydratedFor();
  const signedInUserId = auth != null && !auth.isAnonymous ? auth.userId : null;
  const historyReady = signedInUserId == null || hydratedFor === signedInUserId;

  // One auto-start per mount. The ref — rather than the seen flag alone — is
  // what stops a re-run when the learner's first solve flips `isFirstRunLearner`
  // to false mid-tour and then back on a remount.
  const autoStarted = useRef(false);

  const begin = useCallback(() => {
    autoStarted.current = true;
    learnFirstRunTourPending.set(false);
    setFirstRunTourActive(true);
    start();
  }, [start]);

  useEffect(() => {
    if (running || autoStarted.current || interviewSetupActive || learnInterviewSetupActive.get()) {
      learnFirstRunTourPending.set(false);
      return;
    }
    // Always opens on My Learning, never mid-way through the second screen.
    if (route !== 'learn' || !dashboardReady || !historyReady) return;
    if (hasSeenLearnTour() || !isFirstRunLearner({ stats }, activity.days, readings)) {
      learnFirstRunTourPending.set(false);
      return;
    }
    begin();
  }, [
    running,
    interviewSetupActive,
    route,
    dashboardReady,
    historyReady,
    stats,
    activity.days,
    readings,
    begin,
  ]);

  useEffect(() => {
    if (interviewSetupActive || learnInterviewSetupActive.get()) return;
    // Claimed module-wide, not per mount: the Help entry bumps the counter and
    // navigates, so a fresh mount must still see a pending request, but a
    // remount after /admin must not replay one already run.
    if (!claimLearnTourReplay(replayRequests, runtime)) return;
    // A replay is an explicit ask, so it ignores both the seen flag and the
    // first-run predicate — and claims the auto-start slot so the two cannot
    // fight over the same mount.
    begin();
  }, [replayRequests, interviewSetupActive, begin, runtime]);

  // The foyer is a bare visit. Workspace steps need a real door so their
  // anchors (stage, key, house, walk) exist. writeMemoryRoomsHash no-ops off
  // this route, so tour tests that never enter `/learn/memory/rooms` stay put.
  useEffect(() => {
    if (!running || step == null || route !== 'learn-memory') return;
    const parsed = parseMemoryRoomsHash(location.hash, location.pathname);
    if (step.id === 'foyer') {
      if (parsed?.problemId || parsed?.due || parsed?.scope) {
        writeMemoryRoomsHash({ view: 'room' }, { replace: true });
      }
      return;
    }
    if (step.id === 'done') return;
    if (parsed?.problemId) return;
    const first = (siteConfig.freeAccess?.itemIds ?? FREE_PRACTICE_ITEM_IDS)[0];
    if (first) writeMemoryRoomsHash({ problemId: first, view: 'room' }, { replace: true });
  }, [running, step, route, siteConfig.freeAccess?.itemIds]);

  if (!running || step == null) return null;

  // The tracking can still describe the previous step for one commit, so the
  // rect is only trusted when it is this step's own reading.
  const onAnchor = tracking.anchor === step.anchor;

  return (
    <TourOverlay
      step={step}
      index={run.index}
      total={run.total}
      rect={onAnchor ? tracking.rect : null}
      onNext={next}
      onBack={back}
      onStop={stop}
    />
  );
}
