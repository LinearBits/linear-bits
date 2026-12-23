/**
 * Runs the short tour of whichever screen the learner is on.
 *
 * Two ways in. Automatically, the first time a signed-in learner lands on a
 * screen that has a tour — but only once that screen has painted its opening
 * anchor, and never over a modal, the first-run walkthrough, or a browser that
 * turned page tours off. And on request, from Help → Tour this page, which
 * ignores all of that.
 *
 * A page tour never changes screen. Leaving the screen ends it.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuthOptional } from '@/platform/session/authContext';
import { useToast } from '@/shell/ToastProvider';
import { useWorkspaceNavigation } from '@/store/workspace';
import { pageTourFor } from './pageTours';
import { TourOverlay } from './TourOverlay';
import { findTourAnchor } from './tourAnchors';
import type { PageTour, TourStep } from './tourScript';
import { hasSeenPageTour, markPageTourSeen, mutePageTours, pageToursMuted } from './tourState';
import {
  claimPageTourRequest,
  useFirstRunTourActive,
  usePageTourRequests,
  useWelcomeDockActive,
} from './tourStore';
import { tourSurfaceOf } from './tourSurface';
import { useTourRun, type TourEndReason } from './useTourRun';

/** How often, and for how long, an auto-start looks for the opening anchor. */
const ARRIVAL_POLL_MS = 250;
const ARRIVAL_BUDGET_MS = 12_000;
/** Lets the screen finish its first layout before the dim lands on it. */
const SETTLE_MS = 600;
/**
 * A request from Help comes from a screen that has already painted, so its
 * opening anchor is there or it is not — this only covers a late section.
 */
const REQUEST_BUDGET_MS = 2_500;

const NO_STEPS: readonly TourStep[] = [];

/** An open modal owns the learner's attention; a tour can wait for it to close. */
function modalOpen(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

export function PageTourHost() {
  const runtime = useAppRuntime();
  const { route, hubPage, problemFocused } = useWorkspaceNavigation();
  const surface = tourSurfaceOf({ route, hubPage, problemFocused });
  const auth = useAuthOptional();
  const { push: pushToast } = useToast();
  const firstRunActive = useFirstRunTourActive();
  const welcomeDockActive = useWelcomeDockActive();
  const requests = usePageTourRequests();

  const [tour, setTour] = useState<PageTour | null>(null);
  const [auto, setAuto] = useState(false);

  const onEnd = useCallback(
    (reason: TourEndReason) => {
      // "Never found its screen" is not a tour the learner saw.
      if (tour && reason !== 'unavailable') markPageTourSeen(tour.surface);
    },
    [tour],
  );

  const run = useTourRun({
    steps: tour?.steps ?? NO_STEPS,
    route: surface,
    navigate: null,
    onEnd,
  });
  const { running, step, tracking, start, skipTo, back, stop } = run;

  const begin = useCallback(
    (candidate: PageTour, automatic: boolean) => {
      setTour(candidate);
      setAuto(automatic);
      start();
    },
    [start],
  );

  /** Same predicate as the walkthrough: a signed-in learner, past the auth check. */
  const signedIn =
    auth == null ||
    (!auth.loading && (!auth.configured || auth.authUnavailable || !auth.isAnonymous));

  // One automatic attempt per visit to a screen. Without it, a tour that ended
  // because its anchor vanished would re-arm the moment `running` fell.
  const visit = useRef<{ surface: string; tried: boolean }>({ surface: '', tried: false });

  useEffect(() => {
    if (visit.current.surface !== surface) visit.current = { surface, tried: false };
    if (visit.current.tried || running || firstRunActive || welcomeDockActive || !signedIn) return;
    const candidate = pageTourFor(surface);
    const opening = candidate?.steps[0]?.anchor;
    if (candidate == null || opening == null) return;
    if (pageToursMuted() || hasSeenPageTour(candidate.surface)) return;
    visit.current.tried = true;

    let outcome: 'waiting' | 'started' | 'gave-up' = 'waiting';
    let elapsed = 0;
    let settle: number | undefined;
    const poll = window.setInterval(() => {
      elapsed += ARRIVAL_POLL_MS;
      if (settle !== undefined) return;
      if (findTourAnchor(opening) && !modalOpen()) {
        settle = window.setTimeout(() => {
          settle = undefined;
          if (pageToursMuted() || hasSeenPageTour(candidate.surface)) {
            window.clearInterval(poll);
            outcome = 'gave-up';
            return;
          }
          if (modalOpen() || !findTourAnchor(opening)) return;
          window.clearInterval(poll);
          outcome = 'started';
          begin(candidate, true);
        }, SETTLE_MS);
      } else if (elapsed >= ARRIVAL_BUDGET_MS) {
        window.clearInterval(poll);
        outcome = 'gave-up';
      }
    }, ARRIVAL_POLL_MS);
    return () => {
      window.clearInterval(poll);
      if (settle !== undefined) window.clearTimeout(settle);
      // Interrupted before it could start — a modal, the walkthrough, a sign-out
      // flicker: this visit may try again once that clears.
      if (outcome === 'waiting') visit.current.tried = false;
    };
  }, [surface, running, firstRunActive, welcomeDockActive, signedIn, begin]);

  // A request is claimed once, into state, and then waited on separately. Doing
  // both in one effect lost the request whenever that effect re-ran before the
  // anchor turned up (StrictMode's mount, or any dependency changing): the
  // cleanup cancelled the wait, and the re-run could not claim it again.
  const [requestedOn, setRequestedOn] = useState<string | null>(null);

  // Claimed against the screen it was asked on. A claim only succeeds once per
  // request, so re-running on a screen change claims nothing new.
  useEffect(() => {
    if (claimPageTourRequest(requests, runtime)) setRequestedOn(surface);
  }, [requests, runtime, surface]);

  useEffect(() => {
    if (requestedOn == null) return;
    // Help is behind the dim while the walkthrough runs, and a request made on
    // a screen the learner has since left is not one for this screen.
    const candidate = requestedOn === surface && !firstRunActive ? pageTourFor(surface) : null;
    const opening = candidate?.steps[0]?.anchor;
    if (candidate == null || opening == null) {
      setRequestedOn(null);
      return;
    }
    // Starting blind would dim the page around a floating card for the whole
    // arrival budget when this view has nothing to point at — a locked page, a
    // guest preview, a problem parked on Run. Say so instead.
    let elapsed = 0;
    const poll = window.setInterval(() => {
      elapsed += ARRIVAL_POLL_MS;
      if (findTourAnchor(opening)) {
        window.clearInterval(poll);
        setRequestedOn(null);
        begin(candidate, false);
      } else if (elapsed >= REQUEST_BUDGET_MS) {
        window.clearInterval(poll);
        setRequestedOn(null);
        pushToast(`The ${candidate.name} tour isn’t available on this view.`, 'info');
      }
    }, ARRIVAL_POLL_MS);
    return () => window.clearInterval(poll);
  }, [requestedOn, surface, firstRunActive, begin, pushToast]);

  // The walkthrough outranks a page tour (a replay from Help, say), and the
  // welcome dock outranks an automatic one — a tour the learner asked for from
  // Help stays.
  useEffect(() => {
    if (running && (firstRunActive || (auto && welcomeDockActive))) stop();
  }, [running, firstRunActive, auto, welcomeDockActive, stop]);

  const mute = useCallback(() => {
    mutePageTours();
    stop();
  }, [stop]);

  if (!running || step == null || tour == null) return null;

  const onAnchor = tracking.anchor === step.anchor;

  // A screen shows only part of itself at a time — one Profile tab, an empty
  // room list, a collapsed rail. Next goes to the next step that is actually
  // on screen, and the card says Done when nothing is, so the tour never ends
  // on a floating card that points at nothing.
  const upcoming = tour.steps.findIndex(
    (later, at) => at > run.index && later.anchor != null && findTourAnchor(later.anchor) != null,
  );
  const shown =
    upcoming === -1 && step.primaryLabel == null ? { ...step, primaryLabel: 'Done' } : step;
  const onNext = () => skipTo(upcoming === -1 ? tour.steps.length : upcoming);

  return (
    <TourOverlay
      step={shown}
      index={run.index}
      total={run.total}
      rect={onAnchor ? tracking.rect : null}
      onNext={onNext}
      onBack={back}
      onStop={stop}
      onMute={auto && run.index === 0 ? mute : undefined}
    />
  );
}
