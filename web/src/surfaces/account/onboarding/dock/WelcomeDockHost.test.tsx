// @vitest-environment happy-dom
import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authDialogRequest, resetAuthDialogForTests } from '@/platform/session/authDialogStore';
import { hasSeenPageTour } from '@/surfaces/learning/learn/tour/tourState';
import {
  resetLearnTourReplayForTests,
  useWelcomeDockActive,
} from '@/surfaces/learning/learn/tour/tourStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import {
  FREE_ROOM_HREF,
  FREE_ROOM_ITEM_ID,
  hasWelcomeDockRequest,
  requestWelcomeDock,
  startFreeRoom,
} from '../freeRoom';
import { readWelcomeDockState, writeWelcomeDockState, welcomeDockWanted } from './welcomeDockState';

/* ── seams ─────────────────────────────────────────────────────────── */

/** Reactive like the real navigation: leaving the page has to re-render the host. */
const navListeners = new Set<() => void>();
const actions = { enterCourseMap: vi.fn(), navigateToAppUrl: vi.fn() };
const TWO_SUM = {
  route: 'workspace',
  hubPage: 'problem',
  problemFocused: true,
  activeItemId: FREE_ROOM_ITEM_ID,
};
let currentNav = { ...TWO_SUM, ...actions };
const getNav = () => currentNav;
function setNav(patch: Partial<typeof TWO_SUM>): void {
  currentNav = { ...currentNav, ...patch };
  act(() => {
    for (const fn of [...navListeners]) fn();
  });
}
vi.mock('@/store/workspace', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (fn: () => void) => {
    navListeners.add(fn);
    return () => {
      navListeners.delete(fn);
    };
  };
  return { useWorkspaceNavigation: () => useSyncExternalStore(subscribe, getNav, getNav) };
});

const authState = {
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: true,
  profile: null as null | { id: string },
  providers: { signup: { enabled: true } },
  clearAuthCallbackError: vi.fn(),
};
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState }));
const personalization = { canMark: false };
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));
const track = vi.fn();
vi.mock('@/lib/analytics/track', () => ({ track: (...args: unknown[]) => track(...args) }));
const pingActivity = vi.fn(async (_kind: unknown) => ({ ok: true, status: 204, data: null }));
vi.mock('@/platform/api/learningActivityApi', () => ({
  pingActivity: (kind: unknown) => pingActivity(kind),
}));
const saveLearnProfile = vi.fn();
const profileStore = {
  value: { profile: { dailyMinutes: 30 } as Record<string, unknown>, weeklyGoal: 5 },
  listeners: new Set<() => void>(),
};
vi.mock('@/store/persistence/learnProfile', async () => {
  const { useSyncExternalStore } = await import('react');
  const getProfile = () => profileStore.value;
  const subscribe = (notify: () => void) => {
    profileStore.listeners.add(notify);
    return () => profileStore.listeners.delete(notify);
  };
  return {
    saveLearnProfile: (profile: Record<string, unknown>, persist: boolean) => {
      saveLearnProfile(profile, persist);
      profileStore.value = { ...profileStore.value, profile };
      for (const notify of profileStore.listeners) notify();
    },
    learnProfileSnapshot: getProfile,
    useLearnProfile: () => useSyncExternalStore(subscribe, getProfile, getProfile),
  };
});

const { WelcomeDockHost } = await import('./WelcomeDockHost');

/* ── helpers ───────────────────────────────────────────────────────── */

function dock(): HTMLElement | null {
  return document.querySelector('.wdock');
}

function title(): string {
  return screen.getByRole('heading', { level: 2 }).textContent ?? '';
}

function click(name: string | RegExp): void {
  fireEvent.click(screen.getByRole('button', { name }));
}

/** Next until the step titled `heading` is up. */
function advanceTo(heading: string): void {
  for (let i = 0; i < 10 && title() !== heading; i += 1) {
    click(title() === 'Your free room: Two Sum' ? 'Show me around' : /^(Next|Skip)$/);
  }
  expect(title()).toBe(heading);
}

function stepViews(): unknown[] {
  return track.mock.calls
    .filter(([event]) => event === 'onboarding_step_view')
    .map(([, params]) => (params as { step: string }).step);
}

function DockActiveProbe() {
  return <span data-testid="dock-active">{String(useWelcomeDockActive())}</span>;
}

let runtime: AppRuntime;
function renderDock(ui: ReactNode) {
  return render(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
    ),
  });
}

beforeEach(() => {
  runtime = createTestRuntime();
  localStorage.clear();
  sessionStorage.clear();
  resetAuthDialogForTests();
  resetLearnTourReplayForTests();
  currentNav = { ...TWO_SUM, ...actions };
  actions.enterCourseMap.mockReset();
  actions.navigateToAppUrl.mockReset();
  track.mockReset();
  pingActivity.mockClear();
  saveLearnProfile.mockReset();
  authState.isAnonymous = true;
  authState.profile = null;
  authState.loading = false;
  authState.configured = true;
  personalization.canMark = false;
  profileStore.value = { profile: { dailyMinutes: 30 }, weeklyGoal: 5 };
});

afterEach(() => {
  cleanup();
  runtime.dispose();
  document.body.replaceChildren();
});

/* ── when it shows ─────────────────────────────────────────────────── */

describe('WelcomeDockHost: when it shows', () => {
  it('opens on Two Sum for a request, as a non-modal dialog that takes the request', () => {
    requestWelcomeDock(runtime);
    renderDock(
      <>
        <WelcomeDockHost />
        <DockActiveProbe />
      </>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('false');
    expect(title()).toBe('Your free room: Two Sum');
    expect(screen.getByRole('button', { name: 'Close the tour' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I’ll explore' })).toBeTruthy();
    expect(hasWelcomeDockRequest(runtime)).toBe(false);
    expect(readWelcomeDockState(runtime)).toEqual({
      step: 'welcome',
      status: 'open',
      recall: null,
      reported: ['room'],
    });
    // The problem page tour stands down and is not owed later.
    expect(hasSeenPageTour('problem')).toBe(true);
    expect(screen.getByTestId('dock-active').textContent).toBe('true');
    expect(stepViews()).toEqual(['room']);
  });

  it('stays away on another problem, and leaves the request for Two Sum', () => {
    requestWelcomeDock(runtime);
    currentNav = { ...currentNav, activeItemId: 'prep-arrays-contains-duplicate' };
    renderDock(<WelcomeDockHost />);
    expect(dock()).toBeNull();
    expect(hasWelcomeDockRequest(runtime)).toBe(true);

    setNav({ activeItemId: FREE_ROOM_ITEM_ID });
    expect(title()).toBe('Your free room: Two Sum');
    expect(hasWelcomeDockRequest(runtime)).toBe(false);
  });

  it('stays away on Two Sum without a request or a run in progress', () => {
    renderDock(<WelcomeDockHost />);
    expect(dock()).toBeNull();
    expect(welcomeDockWanted(runtime, FREE_ROOM_ITEM_ID)).toBe(false);
  });

  it('hides off the problem page, keeps the run, and comes back where it was', () => {
    requestWelcomeDock(runtime);
    renderDock(
      <>
        <WelcomeDockHost />
        <DockActiveProbe />
      </>,
    );
    advanceTo('Press Animate to watch it move');

    setNav({ hubPage: 'gallery', problemFocused: false });
    expect(dock()).toBeNull();
    expect(screen.getByTestId('dock-active').textContent).toBe('false');
    expect(readWelcomeDockState(runtime)?.step).toBe('watch');

    setNav({ hubPage: 'problem', problemFocused: true });
    expect(title()).toBe('Press Animate to watch it move');
  });

  it('carries on after a reload when a run was left mid-way', () => {
    writeWelcomeDockState(runtime, { step: 'remember', status: 'open', recall: null });
    expect(welcomeDockWanted(runtime, FREE_ROOM_ITEM_ID)).toBe(true);
    renderDock(<WelcomeDockHost />);
    expect(title()).toBe('Keep it as a picture');
    expect(screen.getByRole('img', { name: /Scene Book picture for Two Sum/ })).toBeTruthy();
  });

  it('does not report a funnel screen again after a reload or a step Back', () => {
    requestWelcomeDock(runtime);
    const first = renderDock(<WelcomeDockHost />);
    click('Show me around');
    advanceTo('When is your interview?');
    click('Back');
    advanceTo('When is your interview?');
    expect(stepViews()).toEqual(['room', 'when']);

    // A reload mounts a fresh host on the saved run.
    first.unmount();
    renderDock(<WelcomeDockHost />);
    expect(title()).toBe('When is your interview?');
    expect(stepViews()).toEqual(['room', 'when']);
    advanceTo('Keep what you just did');
    expect(stepViews()).toEqual(['room', 'when', 'done']);
  });

  it('takes a request once under StrictMode', () => {
    requestWelcomeDock(runtime);
    renderDock(
      <StrictMode>
        <WelcomeDockHost />
      </StrictMode>,
    );
    expect(title()).toBe('Your free room: Two Sum');
    expect(hasWelcomeDockRequest(runtime)).toBe(false);
  });
});

/* ── walking it ────────────────────────────────────────────────────── */

describe('WelcomeDockHost: the steps', () => {
  it('walks Next and Back through every step, with dots and a count', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    expect(document.querySelectorAll('.wdock__dot')).toHaveLength(7);
    expect(screen.getByText('1 / 7')).toBeTruthy();

    const step = screen.getByRole('region', { name: title() });
    step.scrollTop = 119;
    click('Show me around');
    expect(title()).toBe('Start with the brief');
    expect(screen.getByRole('region', { name: title() }).scrollTop).toBe(0);
    expect(document.querySelectorAll('.wdock__dot--done')).toHaveLength(1);
    click('Next');
    expect(title()).toBe('Press Animate to watch it move');
    click('Back');
    expect(title()).toBe('Start with the brief');
    advanceTo('Notes away: one question');
    advanceTo('When is your interview?');
    advanceTo('Keep what you just did');
    expect(screen.getByText('7 / 7')).toBeTruthy();
    expect(readWelcomeDockState(runtime)?.step).toBe('finish');
    // One view per funnel screen, not per dock step.
    expect(stepViews()).toEqual(['room', 'when', 'done']);
  });

  it('rings the part of the page a step talks about, and reads fine without it', () => {
    const brief = document.createElement('div');
    brief.setAttribute('data-tour', 'problem.brief');
    brief.getBoundingClientRect = () =>
      ({ left: 40, top: 80, width: 400, height: 300, right: 440, bottom: 380 }) as DOMRect;
    document.body.append(brief);
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    expect(document.querySelector('.wdock-ring')).toBeNull();

    click('Show me around');
    const ring = document.querySelector<HTMLElement>('.wdock-ring');
    expect(ring?.dataset.anchor).toBe('problem.brief');
    expect(ring?.style.width).toBe('412px');

    // No Animate controls on this page: the watch step still reads, without a ring.
    click('Next');
    expect(title()).toBe('Press Animate to watch it move');
    expect(document.querySelector('.wdock-ring')).toBeNull();
  });

  it('checks the recall answer with the reason, once', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('Notes away: one question');

    click('The running sum so far');
    expect(screen.getByRole('status').textContent).toMatch(
      /^Not quite: it stores each number’s index/,
    );
    expect((screen.getByRole('button', { name: 'Its index' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(track).toHaveBeenCalledWith('onboarding_room_complete', {
      pattern: 'hash-map',
      outcome: 'wrong',
      surface: 'onboarding',
    });
    expect(readWelcomeDockState(runtime)?.recall).toBe(2);
    expect(pingActivity).not.toHaveBeenCalled();
  });

  it('confirms a right answer and pings activation for a signed-in learner', () => {
    authState.isAnonymous = false;
    authState.profile = { id: 'u1' };
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('Notes away: one question');
    click('Its index');
    expect(screen.getByRole('status').textContent).toMatch(/^Right\./);
    expect(track).toHaveBeenCalledWith('onboarding_room_complete', {
      pattern: 'hash-map',
      outcome: 'correct',
      surface: 'onboarding',
    });
    expect(pingActivity).toHaveBeenCalledWith('onboarding_room');
  });

  it('saves the interview date as a daily budget, and lets it be skipped', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('When is your interview?');
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'About a month' }));
    expect(screen.getByRole('radio', { name: 'About a month' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(saveLearnProfile).toHaveBeenCalledTimes(1);
    const [profile, persist] = saveLearnProfile.mock.calls[0] as [Record<string, unknown>, boolean];
    expect(profile).toMatchObject({ prepWindow: 'month', dailyMinutes: 35, goal: 'loop' });
    expect(persist).toBe(false);
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
  });
});

/* ── closing and finishing ─────────────────────────────────────────── */

describe('WelcomeDockHost: closing and finishing', () => {
  it('"I’ll explore" closes it for good and reports a skip', () => {
    requestWelcomeDock(runtime);
    const view = renderDock(<WelcomeDockHost />);
    click('I’ll explore');
    expect(dock()).toBeNull();
    expect(readWelcomeDockState(runtime)?.status).toBe('closed');
    expect(track).toHaveBeenCalledWith('onboarding_skip', { step: 'room', surface: 'onboarding' });

    view.unmount();
    renderDock(<WelcomeDockHost />);
    expect(dock()).toBeNull();
    expect(welcomeDockWanted(runtime, FREE_ROOM_ITEM_ID)).toBe(false);
  });

  it('closes from the X mid-way and does not come back on return', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('When is your interview?');
    click('Close the tour');
    expect(dock()).toBeNull();
    expect(track).toHaveBeenCalledWith('onboarding_skip', { step: 'when', surface: 'onboarding' });

    setNav({ hubPage: 'gallery', problemFocused: false });
    setNav({ hubPage: 'problem', problemFocused: true });
    expect(dock()).toBeNull();
  });

  it('closes on Escape from inside the dock', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Show me around' }), { key: 'Escape' });
    expect(dock()).toBeNull();
    expect(readWelcomeDockState(runtime)?.status).toBe('closed');
  });

  it('starts over at step one on a new request, even after a close', () => {
    writeWelcomeDockState(runtime, { step: 'pace', status: 'closed', recall: 1 });
    renderDock(<WelcomeDockHost />);
    expect(dock()).toBeNull();

    // A "Try free room" CTA while Two Sum is already open only writes the URL.
    requestWelcomeDock(runtime);
    act(() => {
      history.pushState(null, '', `/learn/studio?item=${FREE_ROOM_ITEM_ID}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(title()).toBe('Your free room: Two Sum');
    expect(readWelcomeDockState(runtime)).toEqual({
      step: 'welcome',
      status: 'open',
      recall: null,
      reported: ['room'],
    });
  });

  it('opens on a new request even when the Two Sum URL is already identical', () => {
    history.replaceState(null, '', FREE_ROOM_HREF);
    writeWelcomeDockState(runtime, { step: 'pace', status: 'closed', recall: 1 });
    renderDock(<WelcomeDockHost />);
    expect(dock()).toBeNull();

    act(() => startFreeRoom(runtime, pushAppUrl));

    expect(title()).toBe('Your free room: Two Sum');
    expect(hasWelcomeDockRequest(runtime)).toBe(false);
  });

  it('can open, advance and close during a visit without local storage', () => {
    vi.stubGlobal('localStorage', undefined);
    try {
      requestWelcomeDock(runtime);
      renderDock(
        <StrictMode>
          <WelcomeDockHost />
        </StrictMode>,
      );
      expect(title()).toBe('Your free room: Two Sum');
      click('Show me around');
      expect(readWelcomeDockState(runtime)?.step).toBe('read');
      fireEvent.keyDown(screen.getByRole('heading', { level: 2 }), { key: 'Escape' });
      expect(dock()).toBeNull();
      expect(readWelcomeDockState(runtime)?.status).toBe('closed');
    } finally {
      vi.unstubAllGlobals();
      writeWelcomeDockState(runtime, { step: 'welcome', status: 'closed', recall: null });
    }
  });

  it('closes an open dock when another tab closes the same walkthrough', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    expect(dock()).toBeTruthy();

    act(() => {
      writeWelcomeDockState(runtime, { step: 'welcome', status: 'closed', recall: null });
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.WELCOME_DOCK_STATE }));
    });

    expect(dock()).toBeNull();
  });

  it('does not overwrite a closed walkthrough with a click waiting in another tab', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    writeWelcomeDockState(runtime, { step: 'welcome', status: 'closed', recall: null });

    click('Show me around');

    expect(dock()).toBeNull();
    expect(readWelcomeDockState(runtime)?.status).toBe('closed');
  });

  it('displays the current profile’s pace instead of the previous profile’s selection', () => {
    personalization.canMark = true;
    authState.isAnonymous = false;
    authState.profile = { id: 'first-learner' };
    profileStore.value = { profile: { prepWindow: 'month', dailyMinutes: 35 }, weeklyGoal: 5 };
    requestWelcomeDock(runtime);
    const surface = renderDock(<WelcomeDockHost />);
    advanceTo('When is your interview?');
    expect(screen.getByRole('radio', { name: 'About a month' }).getAttribute('aria-checked')).toBe(
      'true',
    );

    authState.profile = { id: 'other-learner' };
    profileStore.value = { profile: { prepWindow: 'quarter', dailyMinutes: 20 }, weeklyGoal: 5 };
    surface.rerender(<WelcomeDockHost />);

    expect(screen.getByRole('radio', { checked: true }).textContent).toBe('2–3 months');
    expect(saveLearnProfile).not.toHaveBeenCalled();
  });

  it('continues a landing answer after reload and opens the map with the room result', () => {
    requestWelcomeDock(runtime, 'wrong');
    const surface = renderDock(<WelcomeDockHost />);
    expect(readWelcomeDockState(runtime)?.step).toBe('recall');
    surface.unmount();
    renderDock(<WelcomeDockHost />);
    expect(screen.getByText(/Check the matching number/)).toBeTruthy();
    click('Its index');
    click('Open learning map');
    expect(actions.navigateToAppUrl).toHaveBeenCalledWith(
      '/learn/map?recall=prep-arrays-two-sum&recallResult=correct',
    );
    expect(readWelcomeDockState(runtime)?.status).toBe('finished');
  });

  it('finishes for a guest with sign-in and the map, and dismisses the welcome card', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('Keep what you just did');
    expect(localStorage.getItem(STORAGE_KEYS.LEARN_WELCOME_DISMISSED)).toBe('1');

    click('Sign in free');
    expect(authDialogRequest()).toMatchObject({ tab: 'signup', source: 'welcome-dock' });
    expect(dock()).not.toBeNull();

    click('Open learning map');
    expect(actions.enterCourseMap).toHaveBeenCalledTimes(1);
    expect(dock()).toBeNull();
    expect(readWelcomeDockState(runtime)?.status).toBe('finished');
    expect(track).not.toHaveBeenCalledWith('onboarding_skip', expect.anything());
  });

  it('persists the original completion when the learner gains saving access on Finish', () => {
    requestWelcomeDock(runtime);
    const surface = renderDock(<WelcomeDockHost />);
    advanceTo('Keep what you just did');
    const guestState = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.LEARN_ONBOARDING) ?? '{}');
    expect(guestState.completedAt).toBeGreaterThan(0);
    expect(localStorage.getItem(STORAGE_KEYS.LEARN_ONBOARDING)).toBeNull();

    authState.profile = { id: 'subscribed-learner' };
    authState.isAnonymous = false;
    personalization.canMark = true;
    surface.rerender(<WelcomeDockHost />);

    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARN_ONBOARDING) ?? '{}').completedAt,
    ).toBe(guestState.completedAt);
    expect(sessionStorage.getItem(STORAGE_KEYS.LEARN_ONBOARDING)).toBeNull();
  });

  it('opens the map for signed-in learners', () => {
    authState.isAnonymous = false;
    authState.profile = { id: 'u1' };
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('You’re set');
    expect(screen.queryByRole('button', { name: 'Sign in free' })).toBeNull();
    click('Open learning map');
    expect(actions.enterCourseMap).toHaveBeenCalledTimes(1);
    expect(readWelcomeDockState(runtime)?.status).toBe('finished');
  });

  it('offers no sign-in while accounts are unreachable', () => {
    authState.configured = false;
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('That’s the tour');
    expect(screen.queryByRole('button', { name: 'Sign in free' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open learning map' })).toBeTruthy();
  });

  it('treats the X on the last step as finishing, not skipping', () => {
    requestWelcomeDock(runtime);
    renderDock(<WelcomeDockHost />);
    advanceTo('Keep what you just did');
    click('Close the tour');
    expect(readWelcomeDockState(runtime)?.status).toBe('finished');
    expect(track).not.toHaveBeenCalledWith('onboarding_skip', expect.anything());
  });
});
