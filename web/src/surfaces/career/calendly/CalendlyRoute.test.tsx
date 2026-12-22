/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const access = vi.hoisted(() => ({ jobs: false, flag: true, loading: false }));
const navigateToAppUrl = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useJobsAccess', () => ({ useJobsAccess: () => access.jobs }));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ loading: access.loading }),
}));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureGate: () => () => access.flag,
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ navigateToAppUrl }),
}));
vi.mock('./CalendlyPage', () => ({ CalendlyPage: () => <p>standalone scheduling</p> }));

import { CalendlyRoute } from './CalendlyRoute';

beforeEach(() => {
  access.jobs = false;
  access.flag = true;
  access.loading = false;
  navigateToAppUrl.mockReset();
  window.history.replaceState(null, '', '/calendly#bookings/bk-1');
});

afterEach(cleanup);

describe('CalendlyRoute', () => {
  it('keeps the standalone page for viewers without Jobs', () => {
    render(<CalendlyRoute />);
    expect(screen.getByText('standalone scheduling')).toBeTruthy();
    expect(navigateToAppUrl).not.toHaveBeenCalled();
  });

  it('keeps the standalone page while the Jobs module is closed', () => {
    access.jobs = true;
    access.flag = false;
    render(<CalendlyRoute />);
    expect(screen.getByText('standalone scheduling')).toBeTruthy();
    expect(navigateToAppUrl).not.toHaveBeenCalled();
  });

  it('hands Jobs viewers to the Jobs scheduler with the same booking', () => {
    access.jobs = true;
    render(<CalendlyRoute />);
    expect(screen.queryByText('standalone scheduling')).toBeNull();
    expect(navigateToAppUrl).toHaveBeenCalledWith('/jobs/pipeline/scheduler#bookings/bk-1', {
      replace: true,
    });
  });

  it('shows the scheduler inside the Collaboration dialog for Jobs viewers', () => {
    access.jobs = true;
    render(<CalendlyRoute embedded />);
    expect(screen.getByText('standalone scheduling')).toBeTruthy();
    expect(navigateToAppUrl).not.toHaveBeenCalled();
  });

  it('preserves a calendar connect result when handing standalone Scheduling to Jobs', () => {
    access.jobs = true;
    window.history.replaceState(
      null,
      '',
      '/calendly?connection=google&connectionStatus=connected#availability',
    );
    render(<CalendlyRoute />);
    expect(navigateToAppUrl).toHaveBeenCalledWith(
      '/jobs/pipeline/scheduler?connection=google&connectionStatus=connected#calendars',
      { replace: true },
    );
  });

  it('waits for the session before choosing a page', () => {
    access.loading = true;
    render(<CalendlyRoute />);
    expect(screen.queryByText('standalone scheduling')).toBeNull();
    expect(navigateToAppUrl).not.toHaveBeenCalled();
  });
});
