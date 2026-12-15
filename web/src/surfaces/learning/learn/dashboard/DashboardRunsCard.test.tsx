// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunQuotaView } from '@/surfaces/learning/learn/premium/useRunQuota';

const flags = vi.hoisted(() => ({ billing: true }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => (key === 'billing' ? flags.billing : false),
}));
const staff = vi.hoisted(() => ({ value: false }));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => staff.value,
}));
const quota = vi.hoisted(() => ({ current: {} as RunQuotaView }));
vi.mock('@/surfaces/learning/learn/premium/useRunQuota', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/useRunQuota')>()),
  useRunQuota: () => quota.current,
}));
const access = vi.hoisted(() => ({ planName: 'Pro', requestRun: vi.fn(() => false) }));
vi.mock('@/surfaces/learning/learn/premium/useCodeRunAccess', () => ({
  useCodeRunAccess: () => access,
}));

const { DashboardRunsCard } = await import('./DashboardRunsCard');

function quotaView(overrides: Partial<RunQuotaView>): RunQuotaView {
  return {
    errored: false,
    signedIn: true,
    loading: false,
    ready: true,
    unlimited: false,
    none: false,
    limit: 10,
    remaining: 7,
    period: 'day',
    resetsAt: new Date(Date.now() + 2 * 3600_000),
    exhausted: false,
    debugAllowed: false,
    aiAllowed: false,
    refresh: async () => undefined,
    noteRun: () => undefined,
    ...overrides,
  };
}

describe('DashboardRunsCard', () => {
  beforeEach(() => {
    flags.billing = true;
    staff.value = false;
    access.requestRun.mockReset();
    quota.current = quotaView({});
  });

  it('counts a configured Free allowance and names the upgrade from the catalog', () => {
    render(<DashboardRunsCard />);

    expect(screen.getByRole('region', { name: 'Sandbox runs today' })).toBeTruthy();
    expect(screen.getByText('7 of 10 left')).toBeTruthy();
    expect(
      screen.getByText(
        /Your plan includes 10 sandbox runs a day, refilling in 2 hours\. Pro includes 100 hosted runs and 200 debug traces a day\./,
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'About Pro' })).toBeTruthy();
  });

  it('sells the plan once the day is spent', () => {
    quota.current = quotaView({ remaining: 0, exhausted: true });
    render(<DashboardRunsCard />);

    expect(screen.getByText('0 of 10 left')).toBeTruthy();
    expect(
      screen.getByText(/Today's 10 sandbox runs are used; they refill in 2 hours/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Get Pro' }));
    expect(access.requestRun).toHaveBeenCalledTimes(1);
  });

  it('names a weekly allowance by its own period, never "today" or "a day"', () => {
    quota.current = quotaView({ period: 'week', remaining: 0, exhausted: true });
    render(<DashboardRunsCard />);

    expect(screen.getByRole('region', { name: 'Sandbox runs this week' })).toBeTruthy();
    expect(
      screen.getByText(/This week's 10 sandbox runs are used; they refill in 2 hours/),
    ).toBeTruthy();
    expect(screen.queryByText(/today/i)).toBeNull();
  });

  it('counts a weekly allowance for a member with runs left', () => {
    quota.current = quotaView({ period: 'week' });
    render(<DashboardRunsCard />);

    expect(screen.getByText(/10 sandbox runs a week, refilling in 2 hours/)).toBeTruthy();
  });

  it.each([
    ['a guest', { signedIn: false, ready: false }],
    ['an unlimited plan', { unlimited: true }],
    ['a plan with no allowance', { none: true, limit: 0 }],
    ['an unanswered read', { ready: false, loading: true }],
  ])('leaves the dashboard for %s', (_label, overrides) => {
    quota.current = quotaView(overrides as Partial<RunQuotaView>);
    const { container } = render(<DashboardRunsCard />);
    expect(container.firstChild).toBeNull();
  });

  it('does not offer Get Pro when a Pro allowance is already spent', () => {
    quota.current = quotaView({ remaining: 0, exhausted: true, isPro: true, limit: 500 });
    render(<DashboardRunsCard />);

    expect(screen.getByText('0 of 500 left')).toBeTruthy();
    expect(screen.getByText(/they refill in 2 hours/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Get Pro|About Pro/ })).toBeNull();
    expect(screen.queryByText(/raises it to 500/)).toBeNull();
  });

  it('leaves the dashboard for staff and when billing is off', () => {
    staff.value = true;
    expect(render(<DashboardRunsCard />).container.firstChild).toBeNull();
    staff.value = false;
    flags.billing = false;
    expect(render(<DashboardRunsCard />).container.firstChild).toBeNull();
  });
});
