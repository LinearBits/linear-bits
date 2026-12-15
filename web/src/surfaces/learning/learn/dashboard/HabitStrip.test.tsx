// @vitest-environment happy-dom

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import type { RunQuotaView } from '@/surfaces/learning/learn/premium/useRunQuota';

const auth = vi.hoisted(() => ({
  current: {
    loading: false,
    configured: true,
    isAnonymous: false,
    identityEpoch: 1,
    profile: { id: 'acct-1' },
  } as {
    loading: boolean;
    configured: boolean;
    isAnonymous: boolean;
    identityEpoch: number;
    profile: { id: string } | null;
  } | null,
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));
const site = vi.hoisted(() => ({ available: true }));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({
    settled: true,
    config: { learningReminders: { available: site.available } },
  }),
}));
const quota = vi.hoisted(() => ({ current: {} as RunQuotaView }));
vi.mock('@/surfaces/learning/learn/premium/useRunQuota', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/useRunQuota')>()),
  useRunQuota: () => quota.current,
}));
const api = vi.hoisted(() => ({
  streak: vi.fn(),
  getPrefs: vi.fn(),
  putPrefs: vi.fn(),
  activateFreeze: vi.fn(),
}));
vi.mock('@/platform/api/learningActivityApi', () => ({
  fetchLearningStreak: api.streak,
}));
vi.mock('@/platform/api/learningRemindersApi', () => ({
  getLearningReminderPreferences: api.getPrefs,
  putLearningReminderPreferences: api.putPrefs,
}));
vi.mock('@/platform/api/learningMistakeApi', () => ({
  activateStreakFreeze: api.activateFreeze,
}));
const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics/track', () => ({ track }));

const { HabitStrip } = await import('./HabitStrip');

function streakBody(
  streak: number,
  freezes: Partial<{ dates: string[]; tokensAvailable: number }> = {},
) {
  return {
    ok: true,
    status: 200,
    data: {
      timeZone: 'UTC',
      today: '2026-12-15',
      streak,
      bestStreak: Math.max(streak, 5),
      activeToday: streak > 0,
      activeDays30: streak,
      days: [],
      freezes: {
        dates: freezes.dates ?? [],
        monthlyAllowance: 2,
        usedThisMonth: 0,
        tokensAvailable: freezes.tokensAvailable ?? 2,
      },
    },
  };
}

const prefsOff = {
  optedIn: false,
  cadence: 'daily',
  timezone: 'UTC',
  quietHoursStart: '',
  quietHoursEnd: '',
};

describe('HabitStrip', () => {
  afterEach(() => {
    resetAccountSessionForTests();
  });

  beforeEach(() => {
    publishAccountSession({ id: 'acct-1', anonymous: false });
    auth.current = {
      loading: false,
      configured: true,
      isAnonymous: false,
      identityEpoch: 1,
      profile: { id: 'acct-1' },
    };
    site.available = true;
    quota.current = {
      signedIn: true,
      errored: false,
      loading: false,
      ready: true,
      unlimited: false,
      none: false,
      limit: 10,
      remaining: 7,
      period: 'day',
      resetsAt: null,
      exhausted: false,
      debugAllowed: false,
      aiAllowed: false,
      refresh: async () => undefined,
      noteRun: () => undefined,
    };
    api.streak.mockReset();
    api.streak.mockResolvedValue(streakBody(3));
    api.getPrefs.mockReset();
    api.getPrefs.mockResolvedValue({ ok: true, status: 200, data: prefsOff });
    api.putPrefs.mockReset();
    api.activateFreeze.mockReset();
    track.mockReset();
  });

  it("shows the streak, today's runs, and the reminder toggle for a Free member", async () => {
    render(<HabitStrip />);
    expect(await screen.findByText('3-day streak')).toBeTruthy();
    expect(screen.getByTestId('habit-runs').textContent).toContain('7 of 10 runs left today');
    const toggle = await screen.findByRole('button', { name: 'Remind me' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
  });

  it('switches reminders on with one tap and reports the opt-in', async () => {
    api.putPrefs.mockResolvedValue({ ok: true, status: 200, data: { ...prefsOff, optedIn: true } });
    render(<HabitStrip />);
    const toggle = await screen.findByRole('button', { name: 'Remind me' });
    await waitFor(() => expect(toggle.hasAttribute('disabled')).toBe(false));
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(api.putPrefs).toHaveBeenCalledWith(
      expect.objectContaining({ optedIn: true, cadence: 'daily' }),
    );
    expect(await screen.findByRole('button', { name: 'Reminders on' })).toBeTruthy();
    expect(track).toHaveBeenCalledWith('reminder_opt_in', { surface: 'learning_dashboard' });
  });

  it('says a failed reminders save did not stick, until the next try', async () => {
    api.putPrefs.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    render(<HabitStrip />);
    const toggle = await screen.findByRole('button', { name: 'Remind me' });
    await waitFor(() => expect(toggle.hasAttribute('disabled')).toBe(false));
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(screen.getByRole('status').textContent).toBe('Couldn’t save — try again');
    expect(screen.getByRole('button', { name: 'Remind me' })).toBeTruthy();
    expect(track).not.toHaveBeenCalled();

    api.putPrefs.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...prefsOff, optedIn: true },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remind me' }));
    });
    expect(await screen.findByRole('button', { name: 'Reminders on' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says why reminders cannot be set after a failed read, and retries it', async () => {
    api.getPrefs.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    render(<HabitStrip />);
    const retry = await screen.findByRole('button', { name: 'Reminders unavailable — retry' });
    expect(api.putPrefs).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(retry);
    });
    expect(api.getPrefs).toHaveBeenCalledTimes(2);
    const toggle = await screen.findByRole('button', { name: 'Remind me' });
    await waitFor(() => expect(toggle.hasAttribute('disabled')).toBe(false));
  });

  it('never counts runs for an unlimited plan and hides reminders when unavailable', async () => {
    quota.current = { ...quota.current, unlimited: true, limit: 0, remaining: 0 };
    site.available = false;
    render(<HabitStrip />);
    expect(await screen.findByText('3-day streak')).toBeTruthy();
    expect(screen.queryByTestId('habit-runs')).toBeNull();
    expect(screen.queryByRole('button', { name: /remind/i })).toBeNull();
  });

  it('invites a first day when there is no streak yet', async () => {
    api.streak.mockResolvedValue(streakBody(0));
    render(<HabitStrip />);
    expect(await screen.findByText('Start a streak today')).toBeTruthy();
  });

  it('shows the server streak with freezes applied, and re-reads it after a freeze', async () => {
    api.activateFreeze.mockResolvedValue({ ok: true, status: 200, data: {} });
    render(<HabitStrip />);
    const freeze = await screen.findByRole('button', { name: 'Freeze streak (2 left)' });
    await waitFor(() => expect(freeze.hasAttribute('disabled')).toBe(false));

    api.streak.mockResolvedValue(streakBody(4, { dates: ['2026-12-14'], tokensAvailable: 1 }));
    await act(async () => {
      fireEvent.click(freeze);
    });
    expect(api.activateFreeze).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('4-day streak (freeze-protected)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Freeze streak (1 left)' })).toBeTruthy();
  });

  it('says a streak read failed instead of loading forever', async () => {
    api.streak.mockResolvedValue({ ok: false, status: 503, error: 'down' });
    render(<HabitStrip />);
    expect(await screen.findByText('Streak unavailable')).toBeTruthy();
    expect(screen.queryByTestId('habit-freeze')).toBeNull();
  });

  it("drops the last account's streak when the account changes", async () => {
    const { rerender } = render(<HabitStrip />);
    expect(await screen.findByRole('button', { name: 'Freeze streak (2 left)' })).toBeTruthy();

    api.streak.mockReturnValueOnce(new Promise(() => {}));
    auth.current = { ...auth.current!, profile: { id: 'acct-2' } };
    act(() => publishAccountSession({ id: 'acct-2', anonymous: false }));
    rerender(<HabitStrip />);
    expect(screen.queryByTestId('habit-freeze')).toBeNull();
    expect(screen.getByText('Streak loading')).toBeTruthy();
  });

  it('renders nothing for a guest', () => {
    auth.current = { ...auth.current!, isAnonymous: true };
    const { container } = render(<HabitStrip />);
    expect(container.firstChild).toBeNull();
    expect(api.streak).not.toHaveBeenCalled();
  });
});
