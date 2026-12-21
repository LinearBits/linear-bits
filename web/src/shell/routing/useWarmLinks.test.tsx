// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWarmLinks } from './useWarmLinks';

const mocks = vi.hoisted(() => ({
  preloadRoute: vi.fn(async () => undefined),
  prefetchJobsRoute: vi.fn(async () => undefined),
  availability: 'available',
}));

vi.mock('./routes', () => ({
  ROUTES: {},
  preloadRoute: mocks.preloadRoute,
  routeFeatureAvailability: () => mocks.availability,
}));
vi.mock('./jobsChunks', () => ({ prefetchJobsRoute: mocks.prefetchJobsRoute }));
vi.mock('./prefetchLearnChunks', () => ({ prefetchErpRoute: vi.fn(async () => undefined) }));

function Links() {
  useWarmLinks();
  return (
    <nav>
      <a href="/learn/map">Courses</a>
      <a href="/jobs/search">Jobs</a>
      <a href="https://example.com/learn/map">Elsewhere</a>
    </nav>
  );
}

describe('useWarmLinks', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/learn');
    mocks.availability = 'available';
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('warms the page a resting pointer is about to open, not one it passes over', () => {
    render(<Links />);
    fireEvent.pointerOver(screen.getByText('Courses'));
    vi.advanceTimersByTime(20);
    fireEvent.pointerOver(screen.getByText('Jobs'));
    vi.advanceTimersByTime(200);
    expect(mocks.preloadRoute).not.toHaveBeenCalled();
    expect(mocks.prefetchJobsRoute).toHaveBeenCalledExactlyOnceWith('/jobs/search');
  });

  it('warms at once on focus and on press', () => {
    render(<Links />);
    fireEvent.focusIn(screen.getByText('Courses'));
    fireEvent.pointerDown(screen.getByText('Courses'));
    expect(mocks.preloadRoute).toHaveBeenCalledTimes(2);
    expect(mocks.preloadRoute).toHaveBeenLastCalledWith('course');
  });

  it('leaves other sites, the current page and switched-off pages alone', () => {
    render(<Links />);
    fireEvent.focusIn(screen.getByText('Elsewhere'));
    mocks.availability = 'disabled';
    fireEvent.focusIn(screen.getByText('Courses'));
    mocks.availability = 'available';
    window.history.replaceState(null, '', '/learn/map');
    fireEvent.focusIn(screen.getByText('Courses'));
    expect(mocks.preloadRoute).not.toHaveBeenCalled();
  });
});
