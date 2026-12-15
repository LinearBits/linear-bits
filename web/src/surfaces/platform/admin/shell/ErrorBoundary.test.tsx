/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  reloadOnceForStaleChunk: vi.fn(() => false),
  isRecoverableBootError: vi.fn(() => false),
  reportCrash: vi.fn(),
}));

vi.mock('@/lib/runtime/staleChunkRecovery', () => ({
  reloadOnceForStaleChunk: mocks.reloadOnceForStaleChunk,
  isRecoverableBootError: mocks.isRecoverableBootError,
}));

vi.mock('@/lib/telemetry/crashReporter', () => ({
  reportCrash: mocks.reportCrash,
}));

import { ErrorBoundary } from './ErrorBoundary';

function Boom({ message }: { message: string }): never {
  throw new Error(message);
}

describe('admin ErrorBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.reloadOnceForStaleChunk.mockReturnValue(false);
    mocks.isRecoverableBootError.mockReturnValue(false);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('reports the crash and offers a route back to the module launcher', () => {
    render(
      <ErrorBoundary>
        <Boom message="panel exploded" />
      </ErrorBoundary>,
    );

    expect(screen.getByText('panel exploded')).toBeTruthy();
    expect(mocks.reportCrash).toHaveBeenCalledTimes(1);
    // `getAdminUrl()` lands on the launcher; the dashboard is `/overview`, which
    // support and editor cannot open at all.
    expect(screen.getByRole('link', { name: 'Back to all modules' })).toBeTruthy();
  });

  // Every module is a `React.lazy` import and React caches a rejected lazy
  // promise for good, so after a deploy "Try again" rethrew the same fetch
  // error on the very next render — forever.
  it('reloads out of a dead module graph instead of re-rendering it', () => {
    mocks.reloadOnceForStaleChunk.mockReturnValue(true);
    render(
      <ErrorBoundary>
        <Boom message="Failed to fetch dynamically imported module" />
      </ErrorBoundary>,
    );

    expect(mocks.reloadOnceForStaleChunk).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toContain('Updating the console…');
  });

  it('acknowledges a Try again that hands recovery to a reload', () => {
    render(
      <ErrorBoundary>
        <Boom message="Failed to fetch dynamically imported module" />
      </ErrorBoundary>,
    );

    mocks.reloadOnceForStaleChunk.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    // Not a cleared state into an identical rethrow, and not a silent click
    // either — the same acknowledgement the automatic path renders.
    expect(mocks.reloadOnceForStaleChunk).toHaveBeenLastCalledWith(expect.any(Error));
    expect(screen.getByRole('status').textContent).toContain('Updating the console…');
  });

  // The reload budget is one attempt per 30s, so inside that window Try again
  // cleared state, React rethrew the cached lazy rejection, and the screen never
  // changed — the operator clicked into a void.
  it('says the reload was already spent instead of re-rendering the same error', () => {
    render(
      <ErrorBoundary>
        <Boom message="Failed to fetch dynamically imported module" />
      </ErrorBoundary>,
    );

    mocks.isRecoverableBootError.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByRole('status').textContent).toContain('A reload was already attempted');
    expect(screen.getByText('Failed to fetch dynamically imported module')).toBeTruthy();
  });
});
