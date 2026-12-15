// @vitest-environment happy-dom

import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageTour } from './tourScript';

/** Reactive like the real navigation: leaving the screen has to re-render the host. */
const navListeners = new Set<() => void>();
let currentNav = { route: 'scratch', hubPage: 'dashboard', problemFocused: false };
const getNav = () => currentNav;
const subscribeNav = (fn: () => void) => {
  navListeners.add(fn);
  return () => {
    navListeners.delete(fn);
  };
};
function goTo(route: string): void {
  currentNav = { ...currentNav, route };
  for (const fn of [...navListeners]) fn();
}

vi.mock('@/store/workspace', async () => {
  const { useSyncExternalStore } = await import('react');
  return { useWorkspaceNavigation: () => useSyncExternalStore(subscribeNav, getNav, getNav) };
});
const auth = { value: null as null | Record<string, unknown> };
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.value }));
const pushToast = vi.fn();
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => ({ push: pushToast }) }));

/** A stand-in tour, so these cases test the host rather than any screen's copy. */
const SCRATCH: PageTour = {
  surface: 'scratch',
  name: 'My Scratch',
  steps: [
    {
      id: 'fake-one',
      route: 'scratch',
      anchor: 'learn.identity',
      side: 'bottom',
      kicker: 'My Scratch',
      title: 'First stop',
      body: ['One.'],
    },
    {
      id: 'fake-two',
      route: 'scratch',
      anchor: 'learn.readings',
      side: 'bottom',
      kicker: 'My Scratch',
      title: 'Second stop',
      body: ['Two.'],
    },
    {
      id: 'fake-three',
      route: 'scratch',
      anchor: 'learn.today',
      side: 'bottom',
      kicker: 'My Scratch',
      title: 'Third stop',
      body: ['Three.'],
      primaryLabel: 'Done',
    },
  ],
};
const ALL = ['learn.identity', 'learn.readings', 'learn.today'];
vi.mock('./pageTours', () => ({
  pageTourFor: (surface: string) => (surface === 'scratch' ? SCRATCH : null),
}));

const { PageTourHost } = await import('./PageTourHost');
const { hasSeenPageTour, markPageTourSeen, mutePageTours, pageToursMuted } =
  await import('./tourState');
const {
  requestPageTour,
  resetLearnTourReplayForTests,
  setFirstRunTourActive,
  setWelcomeDockActive,
} = await import('./tourStore');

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

/** Past the arrival poll and the settle delay. */
function arrive(): void {
  act(() => {
    vi.advanceTimersByTime(1_000);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  resetLearnTourReplayForTests();
  currentNav = { route: 'scratch', hubPage: 'dashboard', problemFocused: false };
  auth.value = null;
  pushToast.mockClear();
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('PageTourHost auto-start', () => {
  it('opens once the screen has painted its opening anchor', () => {
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();

    mountAnchors(...ALL);
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();
  });

  it('stays shut on a screen this browser has already toured', () => {
    markPageTourSeen('scratch');
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays shut once page tours are turned off', () => {
    mutePageTours();
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays shut for a guest', () => {
    auth.value = { loading: false, configured: true, authUnavailable: false, isAnonymous: true };
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('waits for an open modal to close', () => {
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByText('First stop')).toBeNull();

    modal.remove();
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();
  });

  it('waits for a modal opened during the arrival delay', () => {
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    act(() => {
      vi.advanceTimersByTime(300);
    });

    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    arrive();
    expect(screen.queryByText('First stop')).toBeNull();

    modal.remove();
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();
  });

  it('holds off while the first-run walkthrough is on screen', () => {
    act(() => setFirstRunTourActive(true));
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => setFirstRunTourActive(false));
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();
  });

  it('holds off while the welcome dock is up, and stays shut once it marked the screen seen', () => {
    act(() => setWelcomeDockActive(true));
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();

    // The dock marks the page it explains as toured when it opens.
    markPageTourSeen('scratch');
    act(() => setWelcomeDockActive(false));
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('steps an automatic tour aside when the welcome dock opens over it', () => {
    mountAnchors(...ALL);
    render(<PageTourHost />);
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();

    act(() => setWelcomeDockActive(true));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenPageTour('scratch')).toBe(true);
  });

  it('does not start a tour the welcome dock marked seen while it waited to settle', () => {
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    markPageTourSeen('scratch');
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does nothing on a screen without a tour', () => {
    currentNav = { ...currentNav, route: 'home' };
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('PageTourHost endings', () => {
  it('remembers a tour walked to the end', () => {
    mountAnchors(...ALL);
    render(<PageTourHost />);
    arrive();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenPageTour('scratch')).toBe(true);
  });

  it('steps over a part of the screen that is not showing', () => {
    mountAnchors('learn.identity', 'learn.today');
    render(<PageTourHost />);
    arrive();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Third stop')).toBeTruthy();
  });

  it('steps back over a part of the screen that is no longer showing', () => {
    const anchors = mountAnchors(...ALL);
    render(<PageTourHost />);
    arrive();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Third stop')).toBeTruthy();

    act(() => anchors.querySelector('[data-tour="learn.readings"]')?.remove());
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('First stop')).toBeTruthy();
  });

  it('says Done, rather than Next, when nothing after this step is on screen', () => {
    mountAnchors('learn.identity');
    render(<PageTourHost />);
    arrive();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenPageTour('scratch')).toBe(true);
  });

  it('ends, and remembers, when the learner leaves the screen', () => {
    mountAnchors(...ALL);
    render(<PageTourHost />);
    arrive();
    act(() => goTo('analytics'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasSeenPageTour('scratch')).toBe(true);
  });

  it('offers "Don\'t show page tours" on the first automatic card only, and honours it', () => {
    mountAnchors(...ALL);
    render(<PageTourHost />);
    arrive();
    const mute = screen.getByRole('button', { name: /show page tours/i });
    fireEvent.click(mute);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pageToursMuted()).toBe(true);
  });
});

describe('PageTourHost on request', () => {
  it('runs from Help even after the screen was toured, without the mute offer', () => {
    markPageTourSeen('scratch');
    mountAnchors(...ALL);
    render(<PageTourHost />);
    act(() => requestPageTour());
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /show page tours/i })).toBeNull();
  });

  it('says why, instead of dimming the page, when the view has nothing to tour', () => {
    render(<PageTourHost />);
    act(() => requestPageTour());
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pushToast).toHaveBeenCalledWith(expect.stringContaining('My Scratch'), 'info');
    expect(hasSeenPageTour('scratch')).toBe(false);
  });

  it('keeps a request through StrictMode re-running its effects', () => {
    mountAnchors(...ALL);
    markPageTourSeen('scratch');
    requestPageTour();
    render(
      <StrictMode>
        <PageTourHost />
      </StrictMode>,
    );
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();
  });

  it('drops a request once the learner has left the screen it was made on', () => {
    mountAnchors(...ALL);
    markPageTourSeen('scratch');
    render(<PageTourHost />);
    act(() => {
      requestPageTour();
      goTo('analytics');
    });
    act(() => goTo('scratch'));
    arrive();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('picks up a request made before the host mounted', () => {
    mountAnchors(...ALL);
    requestPageTour();
    markPageTourSeen('scratch');
    render(<PageTourHost />);
    arrive();
    expect(screen.getByText('First stop')).toBeTruthy();
  });
});
