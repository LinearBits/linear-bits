/**
 * The replay signal, split out of the overlay for the same reason
 * `shortcutsHelpStore` is split out of `ShortcutsOverlay`: cold-boot chrome (the
 * Help menu) has to be able to ask for the walkthrough without a static import
 * edge into its UI chunk, which would pull the overlay into the landing bundle.
 *
 * The store carries a counter rather than a boolean so a second request while
 * the tour is already running restarts it from step one instead of doing
 * nothing.
 */

import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createMemoryStore } from '@/store/createSyncStore';
import { learnFirstRunTourActive } from '@/store/learn/firstVisitDialogs';

interface TourClaimState {
  claimedReplay: number;
  claimedPageTour: number;
}

const TOUR_CLAIM_TOKEN = createRuntimeToken<TourClaimState>('learning/tourClaimState');

function claimState(runtime: AppRuntime): TourClaimState {
  return runtime.get(TOUR_CLAIM_TOKEN, (rt) => {
    const state: TourClaimState = { claimedReplay: 0, claimedPageTour: 0 };
    rt.onAccountReset(() => {
      state.claimedReplay = 0;
      state.claimedPageTour = 0;
    });
    return state;
  });
}

const replayRequests = createMemoryStore(0);

/**
 * Ask for the walkthrough. The caller is responsible for landing the learner on
 * a route the tour can start from — the Help entry pairs this with `enterLearn`.
 */
export function requestLearnTourReplay(): void {
  replayRequests.set(replayRequests.get() + 1);
}

export function useLearnTourReplayRequests(): number {
  return replayRequests.use();
}

/**
 * True exactly once per request. The tour's gate unmounts on /admin, so a
 * per-mount "last seen" would replay the same request on every return.
 */
export function claimLearnTourReplay(requests: number, runtime: AppRuntime): boolean {
  const state = claimState(runtime);
  if (requests <= state.claimedReplay) return false;
  state.claimedReplay = requests;
  return true;
}

const pageTourRequests = createMemoryStore(0);

/**
 * Ask for the current screen's page tour (Help → Tour this page). The caller
 * only offers it on a screen that has one — see `hasPageTour`.
 */
export function requestPageTour(): void {
  pageTourRequests.set(pageTourRequests.get() + 1);
}

export function usePageTourRequests(): number {
  return pageTourRequests.use();
}

/** True exactly once per request, for the same reason as `claimLearnTourReplay`. */
export function claimPageTourRequest(requests: number, runtime: AppRuntime): boolean {
  const state = claimState(runtime);
  if (requests <= state.claimedPageTour) return false;
  state.claimedPageTour = requests;
  return true;
}

/**
 * Whether the first-run walkthrough is on screen. Page tours hold off while it
 * is, so a learner never has two dims stacked over one page.
 */
export function setFirstRunTourActive(active: boolean): void {
  if (learnFirstRunTourActive.get() !== active) learnFirstRunTourActive.set(active);
}

export function useFirstRunTourActive(): boolean {
  return learnFirstRunTourActive.use();
}

/**
 * Whether the welcome dock is walking the learner through the free room. It
 * explains the problem page itself, so an automatic page tour holds off while
 * it is up, and one that reached the screen first steps aside.
 */
const welcomeDockActive = createMemoryStore(false);

export function setWelcomeDockActive(active: boolean): void {
  if (welcomeDockActive.get() !== active) welcomeDockActive.set(active);
}

export function useWelcomeDockActive(): boolean {
  return welcomeDockActive.use();
}

/** Test-only: drop the counters so cases do not leak a pending request. */
export function resetLearnTourReplayForTests(runtime?: AppRuntime): void {
  replayRequests.set(0);
  pageTourRequests.set(0);
  if (runtime) {
    const state = claimState(runtime);
    state.claimedReplay = 0;
    state.claimedPageTour = 0;
  }
  learnFirstRunTourActive.set(false);
  welcomeDockActive.set(false);
}
