/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAdminUserLearning,
  type AdminUserLearning,
} from '@linearbits/shared/api/adminUsersApi';
import { UserLearningPanel } from './UserLearningPanel';

vi.mock('@linearbits/shared/api/adminUsersApi', () => ({
  fetchAdminUserLearning: vi.fn(),
}));

function learning(): AdminUserLearning {
  return {
    profileId: 'u1',
    progress: {
      available: true,
      attempted: 12,
      solved: 7,
      lastActivityAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      xpTotal: 940,
      streakDays: 3,
      activeDays30: 11,
    },
    enrollments: {
      available: true,
      items: [
        {
          courseId: 'arrays-101',
          status: 'active',
          progress: 0.4,
          enrolledAt: '2026-09-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
      ],
    },
    reviews: { available: true, due: 2, scheduled: 9 },
    counts: { notes: 4, bookmarks: 1, tags: 0, prepPlans: 2, credentials: 1, submissions: 30 },
    mail: {
      available: true,
      reminders: { enabled: true, hour: 9 },
      drip: { enabled: false },
      notifications: [
        {
          event: 'review_due',
          channel: 'email',
          cadence: 'daily',
          enabled: true,
          timezone: null,
          quietHoursStart: null,
          quietHoursEnd: null,
          updatedAt: null,
        },
      ],
      recentLifecycle: [{ kind: 'welcome', sentAt: '2026-09-01T00:00:00Z', status: 'sent' }],
    },
    terms: {
      available: true,
      version: '2026-03',
      acceptedAt: '2026-09-01T00:00:00Z',
      surface: 'signup',
      profileVersion: null,
    },
    identities: {
      available: true,
      items: [
        { provider: 'google', verified: true, createdAt: '2026-09-01T00:00:00Z', lastUsedAt: null },
      ],
    },
    referral: { available: true, code: 'ADA42', claims: 2, rewardsGranted: 1 },
    usage: {
      available: true,
      effectivePlan: 'pro',
      meters: [
        {
          meter: 'ai_requests',
          used: 3,
          limit: 20,
          remaining: 17,
          period: 'day',
          resetsAt: '2026-10-21T00:00:00Z',
          unlimited: false,
        },
        {
          meter: 'board_guests',
          used: 1,
          limit: null,
          remaining: null,
          period: 'month',
          resetsAt: null,
          unlimited: true,
        },
      ],
    },
  };
}

describe('UserLearningPanel', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminUserLearning).mockResolvedValue(learning());
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders every block from the learning endpoint', async () => {
    render(<UserLearningPanel userId="u1" />);

    const progress = await screen.findByRole('region', { name: 'Progress' });
    expect(within(progress).getByText('12')).toBeTruthy();
    expect(within(progress).getByText('940')).toBeTruthy();
    expect(within(progress).getByText(/Last activity: 3h ago/)).toBeTruthy();
    expect(fetchAdminUserLearning).toHaveBeenCalledWith('u1');

    expect(
      within(screen.getByRole('region', { name: 'Usage meters' })).getByText('pro'),
    ).toBeTruthy();
    const meters = screen.getByRole('table', { name: 'Usage meters' });
    expect(within(meters).getByText('ai_requests')).toBeTruthy();
    expect(within(meters).getByText('17')).toBeTruthy();
    expect(within(meters).getByText('3 / 20')).toBeTruthy();
    expect(within(meters).getByText('1 / ∞')).toBeTruthy();

    const reviews = screen.getByRole('region', { name: 'Reviews' });
    expect(within(reviews).getByText('9')).toBeTruthy();

    const enrollments = screen.getByRole('table', { name: 'Enrollments' });
    expect(within(enrollments).getByText('arrays-101')).toBeTruthy();
    expect(within(enrollments).getByText('active')).toBeTruthy();
    expect(within(enrollments).getByText('40%')).toBeTruthy();

    const saved = screen.getByRole('region', { name: 'Saved' });
    expect(within(saved).getByText('Submissions')).toBeTruthy();
    expect(within(saved).getByText('30')).toBeTruthy();

    const reminders = screen.getByLabelText('Reminders preferences');
    expect(within(reminders).getByText('enabled')).toBeTruthy();
    expect(within(reminders).getByText('On')).toBeTruthy();
    expect(within(reminders).getByText('9')).toBeTruthy();
    const drip = screen.getByLabelText('Drip preferences');
    expect(within(drip).getByText('Off')).toBeTruthy();
    const notifications = screen.getByRole('table', { name: 'Notification preferences' });
    expect(within(notifications).getByText('review_due')).toBeTruthy();
    expect(within(notifications).getByText('On')).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'Recent lifecycle mail' })).getByText('welcome'),
    ).toBeTruthy();

    const terms = screen.getByRole('region', { name: 'Terms' });
    expect(within(terms).getByText('2026-03')).toBeTruthy();
    expect(within(terms).getByText(/accepted .* via signup/)).toBeTruthy();

    const providers = screen.getByRole('list', { name: 'Linked sign-in providers' });
    expect(within(providers).getByText('google')).toBeTruthy();
    expect(within(providers).getByText('Verified')).toBeTruthy();

    const referral = screen.getByRole('region', { name: 'Referral' });
    expect(within(referral).getByText('ADA42')).toBeTruthy();
    expect(within(referral).getByText('Rewards granted')).toBeTruthy();
    expect(screen.queryByText('Unavailable')).toBeNull();
  });

  it('marks unavailable blocks and null counts without crashing', async () => {
    const partial = learning();
    partial.progress = { ...partial.progress, available: false };
    partial.usage = { available: false, effectivePlan: null, meters: [] };
    partial.mail = { ...partial.mail, drip: null, notifications: null };
    partial.terms = {
      available: true,
      version: null,
      acceptedAt: null,
      surface: null,
      profileVersion: null,
    };
    partial.counts = { ...partial.counts, prepPlans: null };
    partial.referral = { available: false, code: null, claims: null, rewardsGranted: null };
    vi.mocked(fetchAdminUserLearning).mockResolvedValue(partial);

    render(<UserLearningPanel userId="u1" />);

    const progress = await screen.findByRole('region', { name: 'Progress' });
    expect(within(progress).getByText('Unavailable')).toBeTruthy();
    expect(within(progress).queryByText('Attempted')).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Usage meters' })).getByText('Unavailable'),
    ).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Usage meters' })).toBeNull();
    expect(screen.queryByLabelText('Drip preferences')).toBeNull();
    expect(screen.queryByRole('table', { name: 'Notification preferences' })).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Email' })).getAllByText('Unavailable'),
    ).toHaveLength(2);
    expect(
      within(screen.getByRole('region', { name: 'Terms' })).getByText('Not accepted'),
    ).toBeTruthy();
    const saved = screen.getByRole('region', { name: 'Saved' });
    expect(within(saved).getByText('Unavailable')).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Referral' })).getByText('Unavailable'),
    ).toBeTruthy();
  });

  it('shows the load failure with Retry, then refreshes on demand', async () => {
    vi.mocked(fetchAdminUserLearning)
      .mockRejectedValueOnce(new Error('learning unavailable'))
      .mockResolvedValueOnce(learning())
      .mockResolvedValueOnce({ ...learning(), reviews: { available: true, due: 5, scheduled: 0 } });

    render(<UserLearningPanel userId="u1" />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('learning unavailable');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('region', { name: 'Progress' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh learning' }));
    await waitFor(() => expect(fetchAdminUserLearning).toHaveBeenCalledTimes(3));
    const reviews = await screen.findByRole('region', { name: 'Reviews' });
    await waitFor(() => expect(within(reviews).getByText('5')).toBeTruthy());
  });
});
