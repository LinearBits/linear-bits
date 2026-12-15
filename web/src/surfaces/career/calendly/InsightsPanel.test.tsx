/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockAnalytics } = vi.hoisted(() => ({ mockAnalytics: vi.fn() }));
vi.mock('@/platform/api/calendlyApi', () => ({ getAnalytics: mockAnalytics }));

import { InsightsPanel } from './InsightsPanel';

const ZERO = {
  total: 0,
  confirmed: 0,
  canceled: 0,
  completed: 0,
  noShow: 0,
  upcoming: 0,
  last30: 0,
};

describe('InsightsPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('surfaces a retryable error when the load fails', async () => {
    // getAnalytics resolves null on failure — this must NOT look like an empty account.
    mockAnalytics.mockResolvedValue(null);
    render(<InsightsPanel />);
    expect(await screen.findByText('Couldn’t load insights')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  it('shows the empty state for an account with no bookings', async () => {
    mockAnalytics.mockResolvedValue({ stats: ZERO, daily: [] });
    render(<InsightsPanel />);
    expect(await screen.findByText('No booking insights yet')).toBeTruthy();
  });

  it('renders stat tiles and the computed no-show rate', async () => {
    mockAnalytics.mockResolvedValue({
      stats: {
        ...ZERO,
        total: 10,
        confirmed: 4,
        canceled: 2,
        completed: 3,
        noShow: 1,
        upcoming: 2,
        last30: 6,
      },
      daily: [{ day: '2026-07-16', count: 2 }],
    });
    render(<InsightsPanel />);
    expect(await screen.findByText('Bookings by day')).toBeTruthy();
    expect(screen.getByText('Upcoming')).toBeTruthy();
    // 1 no-show out of 4 attended (3 completed + 1 no-show) = 25%.
    expect(screen.getByText('25%')).toBeTruthy();
    expect(screen.getByText('Executive Performance')).toBeTruthy();
    expect(screen.getByText(/Healthy Attendance/)).toBeTruthy();
    expect(screen.getByText('Peak Booking Distribution')).toBeTruthy();
    expect(screen.getByText('Host Optimization Tips')).toBeTruthy();
  });

  it('claims no attendance health before any meeting has ended', async () => {
    mockAnalytics.mockResolvedValue({
      stats: { ...ZERO, total: 2, confirmed: 2, upcoming: 2, last30: 2 },
      daily: [{ day: '2026-07-16', count: 2 }],
    });
    render(<InsightsPanel />);
    expect(await screen.findByText('Executive Performance')).toBeTruthy();
    expect(screen.queryByText(/Excellent Attendance/)).toBeNull();
  });

  it('renders sample preview and attendance rate when signed out', async () => {
    render(<InsightsPanel canWrite={false} />);
    expect(await screen.findByText('Sign in free to see insights')).toBeTruthy();
    expect(screen.getByText('Sample booking analytics preview')).toBeTruthy();
    expect(screen.getByText('95% Excellent Attendance')).toBeTruthy();
  });
});
