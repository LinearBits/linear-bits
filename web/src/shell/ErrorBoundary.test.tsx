/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { onOpenFeedback, type OpenFeedbackOptions } from '@linearbits/shared/feedback';
import { isFeedbackAvailable } from '@linearbits/shared/feedback/feedbackBus';
import { ErrorBoundary } from './ErrorBoundary';

const reloadOnceForStaleChunk = vi.hoisted(() => vi.fn(() => false));
const isStaleChunkError = vi.hoisted(() => vi.fn(() => false));
vi.mock('@/lib/runtime/staleChunkRecovery', () => ({ reloadOnceForStaleChunk, isStaleChunkError }));

const reportCrash = vi.hoisted(() => vi.fn());
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));

function Boom(): never {
  throw new Error('relax is not a function');
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  // React logs the caught error; silence it so the suite output stays readable.
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  reloadOnceForStaleChunk.mockReset();
  reloadOnceForStaleChunk.mockReturnValue(false);
  isStaleChunkError.mockReset();
  isStaleChunkError.mockReturnValue(false);
  reportCrash.mockReset();
});

afterEach(() => {
  cleanup();
  consoleError.mockRestore();
  vi.restoreAllMocks();
});

describe('ErrorBoundary', () => {
  it('keeps the rest of the app alive and shows the failure', () => {
    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('relax is not a function')).toBeTruthy();
  });

  it('reports the crash: React swallows it, so nothing else can', () => {
    render(
      <ErrorBoundary label="studio">
        <Boom />
      </ErrorBoundary>,
    );

    expect(reportCrash).toHaveBeenCalledTimes(1);
    const [error, context] = reportCrash.mock.calls[0] as [Error, Record<string, unknown>];
    expect(error.message).toBe('relax is not a function');
    expect(context).toMatchObject({ where: 'shell-boundary', tags: { label: 'studio' } });
    expect(String((context.extra as Record<string, string>).componentStack)).toContain('Boom');
  });

  it('hands the caught error straight to a bug report', () => {
    const opened: OpenFeedbackOptions[] = [];
    const unsubscribe = onOpenFeedback((options) => opened.push(options));

    render(
      <ErrorBoundary label="studio">
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('Report this'));
    unsubscribe();

    expect(opened).toHaveLength(1);
    expect(opened[0]?.kind).toBe('bug');
    expect(opened[0]?.message).toContain('relax is not a function');
    expect(opened[0]?.message).toContain('studio');
    // The reporter never sees the stack; triage does.
    expect(opened[0]?.extra?.errorMessage).toBe('relax is not a function');
    expect(String(opened[0]?.extra?.errorStack ?? '')).toContain('Error: relax is not a function');
  });

  it('hides "Report this" when no feedback launcher can deliver the report', () => {
    // `feedback` off means App never mounts FeedbackHost, so the bus has zero
    // listeners: offering the button here is a click that does nothing.
    expect(isFeedbackAvailable()).toBe(false);
    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.queryByText('Report this')).toBeNull();
  });

  it('shows "Report this" once the lazy launcher subscribes after the crash', () => {
    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.queryByText('Report this')).toBeNull();

    // The host is lazy(), so it can register ticks after the boundary rendered.
    let unsubscribe = () => {};
    act(() => {
      unsubscribe = onOpenFeedback(() => {});
    });
    expect(screen.getByText('Report this')).toBeTruthy();

    // ...and an operator turning the flag off unmounts it again.
    act(() => {
      unsubscribe();
    });
    expect(screen.queryByText('Report this')).toBeNull();
  });

  it('recovers on retry', () => {
    function Flaky({ crash }: { crash: boolean }) {
      if (crash) throw new Error('boom');
      return <p>recovered</p>;
    }
    const { rerender } = render(
      <ErrorBoundary label="panel">
        <Flaky crash />
      </ErrorBoundary>,
    );
    rerender(
      <ErrorBoundary label="panel">
        <Flaky crash={false} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('Try again'));
    expect(screen.getByText('recovered')).toBeTruthy();
  });

  it('shows an updating state when a stale chunk reload is scheduled', () => {
    reloadOnceForStaleChunk.mockReturnValue(true);
    render(
      <ErrorBoundary label="route">
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByLabelText('LinearBits is reloading')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(reloadOnceForStaleChunk).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'relax is not a function' }),
    );
    expect(reportCrash).not.toHaveBeenCalled();
  });

  it('offers a plain reload once automatic stale-chunk recovery has given up', () => {
    // planReloadForUrl stops after two attempts; "Try again" would just rethrow
    // the same ChunkLoadError, so the fallback has to reload the page itself.
    isStaleChunkError.mockReturnValue(true);
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    render(
      <ErrorBoundary label="route">
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText('A new version of LinearBits is live.')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    fireEvent.click(screen.getByText('Reload'));
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('keeps "Try again" for a chunk failure while offline', () => {
    isStaleChunkError.mockReturnValue(true);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(
      <ErrorBoundary label="route">
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.queryByText('Reload')).toBeNull();
  });

  it('reloads the application on "Reload Application" click', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('Reload Application'));
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('safely clears corrupted session/workspace keys on "Reset State" without wiping auth credentials', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    localStorage.setItem('linear-pad:auth-signed-in-hint', '1');
    localStorage.setItem('linear-pad:layouts', 'corrupted-layout');
    localStorage.setItem('linear-pad:canvas-prefs', 'corrupted-prefs');
    sessionStorage.setItem('transient-tab-state', 'dead');

    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('Reset State'));

    // Auth hint and credentials preserved
    expect(localStorage.getItem('linear-pad:auth-signed-in-hint')).toBe('1');
    // Corrupted layouts and transient states cleared
    expect(localStorage.getItem('linear-pad:layouts')).toBeNull();
    expect(localStorage.getItem('linear-pad:canvas-prefs')).toBeNull();
    expect(sessionStorage.getItem('transient-tab-state')).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it('keeps the learner\'s code drafts and scratch pads on "Reset State"', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    localStorage.setItem('linear-pad:draft:two-sum:java', 'class Solution {}');
    localStorage.setItem('linear-pad:multi-scratch:guest:store', '[{"id":"pad-1"}]');
    localStorage.setItem('linear-pad:multi-scratch-store', '[{"id":"legacy"}]');
    localStorage.setItem('linear-pad:layouts', 'corrupted-layout');

    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('Reset State'));

    expect(localStorage.getItem('linear-pad:draft:two-sum:java')).toBe('class Solution {}');
    expect(localStorage.getItem('linear-pad:multi-scratch:guest:store')).toBe('[{"id":"pad-1"}]');
    expect(localStorage.getItem('linear-pad:multi-scratch-store')).toBe('[{"id":"legacy"}]');
    expect(localStorage.getItem('linear-pad:layouts')).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('preserves one-time tokens, OAuth/checkout state, and stale-chunk reload guards in sessionStorage', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    sessionStorage.setItem('lp:one-time-token:activate', 'tok');
    sessionStorage.setItem('linear-pad:pending-oauth-method', 'google');
    sessionStorage.setItem('linear-pad:pending-premium-action', '{}');
    sessionStorage.setItem('linear-pad.catalog.checkout-return.v1', '1');
    sessionStorage.setItem('linear-pad:stale-chunk-reload', '1');
    sessionStorage.setItem('transient-tab-state', 'gone');

    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('Reset State'));

    expect(sessionStorage.getItem('lp:one-time-token:activate')).toBe('tok');
    expect(sessionStorage.getItem('linear-pad:pending-oauth-method')).toBe('google');
    expect(sessionStorage.getItem('linear-pad:pending-premium-action')).toBe('{}');
    expect(sessionStorage.getItem('linear-pad.catalog.checkout-return.v1')).toBe('1');
    expect(sessionStorage.getItem('linear-pad:stale-chunk-reload')).toBe('1');
    expect(sessionStorage.getItem('transient-tab-state')).toBeNull();

    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('keeps the interview invite, live-room seats and unsaved drafts on "Reset State"', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const kept = [
      'interview:guest-invite-token',
      'interview:guest-invite-room',
      'interview:host-session:room-1',
      'interview:candidate-joined:room-1',
      'linear-pad:room-pid:room-1',
      'linear_notes_draft_room-1',
      'linear-pad:jobs:employer-job-draft:new',
      'linear-pad:jobs:employer-settings-draft:acme',
      'linear-pad:memory-alphabet:sign-in-draft:v1',
      'linear-pad:pending-plan-purchase',
    ];
    for (const key of kept) sessionStorage.setItem(key, 'kept');
    sessionStorage.setItem('transient-tab-state', 'gone');

    render(
      <ErrorBoundary label="panel">
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByText('Reset State'));

    expect(kept.filter((key) => sessionStorage.getItem(key) !== 'kept')).toEqual([]);
    expect(sessionStorage.getItem('transient-tab-state')).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
    sessionStorage.clear();
  });
});
