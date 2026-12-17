/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getJobsSummary = vi.hoisted(() => vi.fn());
const nav = vi.hoisted(() => ({ navigateToAppUrl: vi.fn() }));
vi.mock('@/platform/api/jobsSummaryApi', () => ({ getJobsSummary }));
vi.mock('@/store/workspace', () => ({ useOptionalWorkspaceNavigation: () => nav }));

import DashboardJobsCard, { resetJobsSummaryCache } from './DashboardJobsCard';

const EMPTY = {
  saved: 0,
  applied: 0,
  interviewing: 0,
  offer: 0,
  appliedLast7: 0,
  unread: 0,
  actionRequired: 0,
  nextInterview: null,
};

describe('DashboardJobsCard', () => {
  beforeEach(() => {
    resetJobsSummaryCache();
    getJobsSummary.mockReset();
    nav.navigateToAppUrl.mockReset();
  });
  afterEach(cleanup);

  it('shows stages, the next interview and unread mail, each linking into Jobs', async () => {
    getJobsSummary.mockResolvedValue({
      ...EMPTY,
      applied: 3,
      interviewing: 1,
      appliedLast7: 2,
      unread: 4,
      actionRequired: 1,
      nextInterview: { title: 'Onsite', startsAt: '2026-11-25T15:00:00Z' },
    });
    render(<DashboardJobsCard accountId="u1" />);
    const tracker = await screen.findByRole('button', { name: /Job search/ });
    expect(tracker.textContent).toContain('1 interviewing');
    expect(tracker.textContent).toContain('+2 this week');
    fireEvent.click(tracker);
    expect(nav.navigateToAppUrl).toHaveBeenLastCalledWith('/jobs/pipeline');
    fireEvent.click(screen.getByRole('button', { name: /Onsite/ }));
    expect(nav.navigateToAppUrl).toHaveBeenLastCalledWith('/jobs/pipeline/interviews');
    fireEvent.click(screen.getByRole('button', { name: /4 unread/ }));
    expect(nav.navigateToAppUrl).toHaveBeenLastCalledWith('/jobs/pipeline/inbox');
  });

  it('asks again on the next mount after a failed read', async () => {
    getJobsSummary.mockRejectedValueOnce(new Error('503')).mockResolvedValue({
      ...EMPTY,
      applied: 2,
    });
    const first = render(<DashboardJobsCard accountId="u3" />);
    expect(await screen.findByText('Could not load your job search summary.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    first.unmount();

    render(<DashboardJobsCard accountId="u3" />);
    expect(await screen.findByRole('button', { name: /Job search/ })).toBeTruthy();
    expect(getJobsSummary).toHaveBeenCalledTimes(2);
  });

  it("never paints the previous account's search while the next one loads", async () => {
    getJobsSummary
      .mockResolvedValueOnce({ ...EMPTY, applied: 5 })
      .mockReturnValueOnce(new Promise(() => {}));
    const { rerender } = render(<DashboardJobsCard accountId="a" />);
    expect(await screen.findByRole('button', { name: /Job search/ })).toBeTruthy();

    rerender(<DashboardJobsCard accountId="b" />);
    expect(screen.queryByRole('button', { name: /Job search/ })).toBeNull();
  });

  it('renders nothing for a learner with no job search, and reads once per account', async () => {
    getJobsSummary.mockResolvedValue(EMPTY);
    const { container, rerender } = render(<DashboardJobsCard accountId="u2" />);
    await Promise.resolve();
    rerender(<DashboardJobsCard accountId="u2" />);
    await Promise.resolve();
    expect(container.innerHTML).toBe('');
    expect(getJobsSummary).toHaveBeenCalledTimes(1);
  });
});
