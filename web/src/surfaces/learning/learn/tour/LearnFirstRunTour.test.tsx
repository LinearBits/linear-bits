// @vitest-environment happy-dom

import type { ReactElement, ReactNode } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOUR_ANCHORS } from './tourAnchors';
import { LEARN_FIRST_RUN_TOUR } from './tourScript';

/**
 * The route has to be reactive, not a field the test pokes: the run navigates
 * mid-tour, and a mock that never re-renders would leave the engine waiting for
 * a hand-off that already happened — which silently passed a leg-skip test that
 * was never reaching the leg.
 */
const routeListeners = new Set<() => void>();
let currentRoute = 'learn';
const getRoute = () => currentRoute;
const subscribeRoute = (fn: () => void) => {
  routeListeners.add(fn);
  return () => {
    routeListeners.delete(fn);
  };
};
function goTo(route: string): void {
  currentRoute = route;
  for (const fn of [...routeListeners]) fn();
}

const nav = {
  enterLearn: vi.fn(() => goTo('learn')),
  enterMemoryRooms: vi.fn(() => goTo('learn-memory')),
};
const learner = {
  progress: { stats: {} as Record<string, unknown>, mistakes: [] },
  readings: { readings: {} as Record<string, unknown> },
  activity: { days: {} as Record<string, number> },
};

vi.mock('@/store/workspace', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useWorkspaceNavigation: () => {
      const route = useSyncExternalStore(subscribeRoute, getRoute, getRoute);
      return { route, enterLearn: nav.enterLearn, enterMemoryRooms: nav.enterMemoryRooms };
    },
  };
});
const auth = { value: null as null | Record<string, unknown> };
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.value }));
vi.mock('@/store/persistence/progress', () => ({
  useProgressStats: () => learner.progress.stats,
}));
vi.mock('@/store/persistence/reading', () => ({ useReadings: () => learner.readings }));
vi.mock('@/store/persistence/activity', () => ({ useActivity: () => learner.activity }));

const { LearnFirstRunTour } = await import('./LearnFirstRunTour');
const { learnInterviewSetupActive } = await import('@/store/learn/firstVisitDialogs');
const { markLearnTourSeen, hasSeenLearnTour } = await import('./tourState');
const { requestLearnTourReplay, resetLearnTourReplayForTests } = await import('./tourStore');
const { markLearningHydrated, clearLearningHydration } =
  await import('@/store/persistence/sync/learningHydration');

/** A resolved, signed-in session — the shape `dashboardReady` reads. */
function signedIn(userId: string): Record<string, unknown> {
  return {
    loading: false,
    configured: true,
    authUnavailable: false,
    isAnonymous: false,
    userId,
  };
}

/** Stand-ins for the real surfaces, so steps have something to point at. */
function mountAnchors(...ids: string[]): HTMLElement {
  const host = document.createElement('div');
  for (const id of ids) {
    const el = document.createElement('div');
    el.setAttribute('data-tour', id);
    host.append(el);
  }
  document.body.append(host);
  return host;
}

const LEARN_ANCHORS = [
  TOUR_ANCHORS.learnIdentity,
  TOUR_ANCHORS.learnReadings,
  TOUR_ANCHORS.learnToday,
  TOUR_ANCHORS.learnReviews,
];

beforeEach(() => {
  testRuntime.dispose();
  testRuntime = createTestRuntime();
  localStorage.clear();
  resetLearnTourReplayForTests(testRuntime);
  currentRoute = 'learn';
  nav.enterLearn.mockClear();
  nav.enterMemoryRooms.mockClear();
  learner.progress = { stats: {}, mistakes: [] };
  learner.readings = { readings: {} };
  learner.activity = { days: {} };
  auth.value = null;
  clearLearningHydration(testRuntime);
});

afterEach(() => {
  cleanup();
  learnInterviewSetupActive.set(false);
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('LearnFirstRunTour auto-start', () => {
  it('opens on My Learning for a learner with no history', async () => {
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    expect(await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title)).toBeTruthy();
  });

  it('waits when interview setup is already open', async () => {
    learnInterviewSetupActive.set(true);
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => learnInterviewSetupActive.set(false));
    expect(await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title)).toBeTruthy();
  });

  it('stays shut for a browser that has already been walked through', () => {
    markLearnTourSeen();
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays shut for a learner who has already done something', () => {
    learner.activity = { days: { '2026-09-01': 3 } };
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("waits for a signed-in learner's own history before deciding they are new", async () => {
    // The stores are empty because the pull has not landed yet, not because the
    // account is new — starting here would burn the one-shot on a returning
    // learner signing in on a fresh device.
    auth.value = signedIn('user-1');
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenLearnTour()).toBe(false);

    act(() => markLearningHydrated('user-1', testRuntime));
    expect(await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title)).toBeTruthy();
  });

  it("stays shut once the account's own history arrives", async () => {
    auth.value = signedIn('user-1');
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);

    act(() => {
      learner.activity = { days: { '2026-09-01': 3 } };
      markLearningHydrated('user-1', testRuntime);
    });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('stays shut on a route the script does not visit', () => {
    currentRoute = 'workspace';
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens on an explicit replay even after it has been seen', async () => {
    markLearnTourSeen();
    learner.activity = { days: { '2026-09-01': 3 } };
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => requestLearnTourReplay());
    expect(await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title)).toBeTruthy();
  });

  it('runs a replay once, not again on every remount after leaving for /admin', async () => {
    markLearnTourSeen();
    learner.activity = { days: { '2026-09-01': 3 } };
    mountAnchors(...LEARN_ANCHORS);
    requestLearnTourReplay();
    const view = render(<LearnFirstRunTour />);
    await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    view.unmount();
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('LearnFirstRunTour run', () => {
  it('walks forward and back through the steps', async () => {
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title);

    fireEvent.click(screen.getByRole('button', { name: LEARN_FIRST_RUN_TOUR[0]!.primaryLabel! }));
    expect(await screen.findByText(LEARN_FIRST_RUN_TOUR[1]!.title)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title)).toBeTruthy();
    // Step one is the start of the run, so it offers no way further back.
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('navigates to the Memory House when the script crosses screens', async () => {
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title);

    const handOff = LEARN_FIRST_RUN_TOUR.findIndex((step) => step.route === 'learn-memory');
    for (let step = 0; step < handOff; step += 1) {
      const label = LEARN_FIRST_RUN_TOUR[step]!.primaryLabel ?? 'Next';
      fireEvent.click(screen.getByRole('button', { name: label }));
      await waitFor(() => expect(screen.queryByText(LEARN_FIRST_RUN_TOUR[step]!.title)).toBeNull());
    }
    await waitFor(() => expect(nav.enterMemoryRooms).toHaveBeenCalled());
  });

  it('skips a step whose surface never appears instead of stalling on it', () => {
    vi.useFakeTimers();
    // Readings is missing: the strip self-hid, or its flag is off.
    mountAnchors(TOUR_ANCHORS.learnIdentity, TOUR_ANCHORS.learnToday, TOUR_ANCHORS.learnReviews);
    render(<LearnFirstRunTour />);
    act(() => {
      vi.advanceTimersByTime(50);
    });
    fireEvent.click(screen.getByRole('button', { name: LEARN_FIRST_RUN_TOUR[0]!.primaryLabel! }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // The readings step is now current and will never resolve.
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(screen.getByRole('dialog').textContent).toContain(LEARN_FIRST_RUN_TOUR[3]!.title);
  });

  it('drops a whole screen at once when the screen itself never arrives', () => {
    vi.useFakeTimers();
    // Only My Learning is on the page: the Memory House never paints, so every
    // step on it would otherwise time out one after another, dimming the page
    // for the sum of their budgets.
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    act(() => {
      vi.advanceTimersByTime(50);
    });
    const handOff = LEARN_FIRST_RUN_TOUR.findIndex((step) => step.route === 'learn-memory');
    for (let step = 0; step < handOff; step += 1) {
      const label = LEARN_FIRST_RUN_TOUR[step]!.primaryLabel ?? 'Next';
      fireEvent.click(screen.getByRole('button', { name: label }));
      act(() => {
        vi.advanceTimersByTime(50);
      });
    }
    // One leg budget, not one per step: the run is over by the time it elapses.
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenLearnTour()).toBe(true);
  });

  it('outlasts a screen that is slow to paint rather than calling it missing', async () => {
    vi.useFakeTimers();
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    act(() => {
      vi.advanceTimersByTime(50);
    });
    const handOff = LEARN_FIRST_RUN_TOUR.findIndex((step) => step.route === 'learn-memory');
    for (let step = 0; step < handOff; step += 1) {
      const label = LEARN_FIRST_RUN_TOUR[step]!.primaryLabel ?? 'Next';
      fireEvent.click(screen.getByRole('button', { name: label }));
      act(() => {
        vi.advanceTimersByTime(50);
      });
    }
    // The Memory House settles entitlements and fetches its content chunk —
    // comfortably longer than an in-place step ever waits.
    act(() => {
      vi.advanceTimersByTime(4_000);
    });
    expect(screen.queryByRole('dialog')).not.toBeNull();
    act(() => {
      mountAnchors(TOUR_ANCHORS.roomsFoyer, TOUR_ANCHORS.roomsStage, TOUR_ANCHORS.roomsKey);
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('dialog').textContent).toContain(LEARN_FIRST_RUN_TOUR[handOff]!.title);
  });
});

describe('LearnFirstRunTour dismissal', () => {
  it('lets the learner leave for another route while the walkthrough is open', async () => {
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title);

    act(() => goTo('plans'));

    expect(currentRoute).toBe('plans');
    expect(nav.enterLearn).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenLearnTour()).toBe(true);
  });

  it('records the walkthrough as seen when it is skipped', async () => {
    mountAnchors(...LEARN_ANCHORS);
    render(<LearnFirstRunTour />);
    await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title);

    fireEvent.click(screen.getByRole('button', { name: 'Skip the walkthrough' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenLearnTour()).toBe(true);
  });

  it('closes on Escape and does not come back on the next mount', async () => {
    mountAnchors(...LEARN_ANCHORS);
    const view = render(<LearnFirstRunTour />);
    await screen.findByText(LEARN_FIRST_RUN_TOUR[0]!.title);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    view.unmount();
    render(<LearnFirstRunTour />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
