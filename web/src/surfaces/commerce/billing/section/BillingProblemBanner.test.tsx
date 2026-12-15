/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillingProblemBanner } from './BillingProblemBanner';

const nav = vi.hoisted(() => ({ enterProfile: vi.fn() }));
const auth = vi.hoisted(() => ({
  profile: null as {
    plan_id?: string;
    subscription_status?: string;
    current_period_end?: string | null;
    email?: string;
    email_verified_at?: string | null;
  } | null,
}));
const billing = vi.hoisted(() => ({
  subscriptionStatus: 'none',
  effectivePlanId: 'free',
  staff: false,
  meError: false,
  meHidden: false,
  includeMe: false,
  me: null as null | Record<string, unknown>,
  refresh: vi.fn(async () => true),
}));

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    subscriptionStatus: billing.subscriptionStatus,
    effectivePlanId: billing.effectivePlanId,
  }),
}));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => billing.staff,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe
      ? {
          meError: billing.meError,
          meHidden: billing.meHidden,
          refresh: billing.refresh,
          me: billing.me,
        }
      : { meError: billing.meError, meHidden: billing.meHidden, refresh: billing.refresh },
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: auth.profile }),
}));
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({
  scrollToBillingAnchor: vi.fn(),
}));

describe('BillingProblemBanner', () => {
  beforeEach(() => {
    nav.enterProfile.mockReset();
    billing.subscriptionStatus = 'none';
    billing.effectivePlanId = 'free';
    billing.staff = false;
    billing.meError = false;
    billing.meHidden = false;
    billing.includeMe = false;
    billing.me = null;
    billing.refresh.mockClear();
    auth.profile = null;
  });

  it('stays quiet while billing is healthy', () => {
    billing.subscriptionStatus = 'active';
    billing.effectivePlanId = 'pro';
    const { container } = render(<BillingProblemBanner />);
    expect(container.textContent).toBe('');
  });

  it('keeps a past-due warning while the plan has not loaded', () => {
    billing.includeMe = true;
    billing.me = null;
    billing.effectivePlanId = 'free';
    billing.subscriptionStatus = 'none';
    auth.profile = {
      plan_id: 'pro',
      subscription_status: 'past_due',
      current_period_end: '2099-01-01T00:00:00Z',
    };
    render(<BillingProblemBanner />);
    expect(screen.getByRole('alert').textContent).toMatch(/last payment failed/i);
  });

  it('warns a past-due subscriber and opens billing', () => {
    billing.subscriptionStatus = 'past_due';
    billing.effectivePlanId = 'pro';
    render(<BillingProblemBanner />);
    expect(screen.getByRole('alert').textContent).toMatch(/last payment failed/i);
    fireEvent.click(screen.getByRole('button', { name: 'Manage billing' }));
    expect(nav.enterProfile).toHaveBeenCalledOnce();
  });

  it('calls a refunded period a refund, not a failed payment', () => {
    billing.subscriptionStatus = 'past_due';
    billing.effectivePlanId = 'free';
    billing.includeMe = true;
    billing.me = { refunded_period_end: '2099-01-01T00:00:00Z', cancel_at_period_end: false };
    render(<BillingProblemBanner />);
    const text = screen.getByRole('alert').textContent ?? '';
    expect(text).toMatch(/refunded/i);
    expect(text).toMatch(/renew/i);
    expect(text).not.toMatch(/payment failed|payment method/i);
  });

  it('does not say access has ended while an unpaid period is still open', () => {
    billing.subscriptionStatus = 'unpaid';
    billing.effectivePlanId = 'pro';
    render(<BillingProblemBanner />);
    expect(screen.getByRole('alert').textContent).toMatch(/retry/i);
    expect(screen.getByRole('alert').textContent).not.toMatch(/switched off/i);
  });

  it('says nothing while the plan is hidden for an admin viewing as this user', () => {
    billing.meHidden = true;
    billing.includeMe = true;
    billing.me = null;
    const { container } = render(<BillingProblemBanner />);
    expect(container.textContent).toBe('');
  });

  it('says the plan could not be loaded and checks again', () => {
    billing.meError = true;
    render(<BillingProblemBanner />);
    expect(screen.getByTestId('billing-plan-unconfirmed').textContent).toMatch(
      /could not load your plan/i,
    );
    expect(screen.queryByRole('button', { name: 'Manage billing' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(billing.refresh).toHaveBeenCalledOnce();
  });

  it('leaves an unconfirmed account to the activation banner', () => {
    billing.meError = true;
    auth.profile = { email: 'new@example.com', email_verified_at: null };
    const { container } = render(<BillingProblemBanner />);
    expect(container.textContent).toBe('');
  });

  it('shows a profile payment problem while billing could not be read', () => {
    billing.meError = true;
    billing.subscriptionStatus = 'none';
    billing.effectivePlanId = 'free';
    auth.profile = {
      plan_id: 'pro',
      subscription_status: 'past_due',
      current_period_end: '2099-01-01T00:00:00.000Z',
    };
    render(<BillingProblemBanner />);
    expect(screen.getByRole('alert').textContent).toMatch(/last payment failed/i);
    expect(screen.queryByTestId('billing-plan-unconfirmed')).toBeNull();
  });

  it('keeps a known payment problem ahead of a failed re-read', () => {
    billing.subscriptionStatus = 'past_due';
    billing.effectivePlanId = 'pro';
    billing.meError = true;
    render(<BillingProblemBanner />);
    expect(screen.getByRole('alert').textContent).toMatch(/last payment failed/i);
    expect(screen.queryByTestId('billing-plan-unconfirmed')).toBeNull();
  });

  it('keeps a billed payment problem when the profile status is none', () => {
    billing.meError = true;
    billing.subscriptionStatus = 'past_due';
    billing.effectivePlanId = 'pro';
    auth.profile = { plan_id: 'free', subscription_status: 'none' };
    render(<BillingProblemBanner />);
    expect(screen.getByRole('alert').textContent).toMatch(/last payment failed/i);
    expect(screen.queryByTestId('billing-plan-unconfirmed')).toBeNull();
  });

  it('stays hidden for staff', () => {
    billing.subscriptionStatus = 'past_due';
    billing.effectivePlanId = 'pro';
    billing.staff = true;
    const { container } = render(<BillingProblemBanner />);
    expect(container.textContent).toBe('');
  });
});
