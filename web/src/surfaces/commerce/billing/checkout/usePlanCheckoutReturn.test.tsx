// @vitest-environment happy-dom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storePendingPlanPurchaseAnalytics } from '@/store/billing/pendingPurchaseAnalytics';
import { usePlanCheckoutReturn } from './usePlanCheckoutReturn';

const mocks = vi.hoisted(() => ({
  auth: {
    profile: { id: 'user-a', plan_id: 'free', subscription_status: 'none' },
    loading: false,
    refreshProfile: vi.fn(async () => {}),
  },
  entitlements: { effectivePlanId: 'free', subscriptionStatus: 'none' },
  shared: {
    me: null as { current_period_end?: string | null } | null,
    meError: false,
    refresh: vi.fn(async () => {}),
  },
  track: vi.fn(),
  refreshTokens: vi.fn(async () => {}),
}));

vi.mock('@/shell/auth', () => ({
  useAuth: () => mocks.auth,
  useEntitlements: () => mocks.entitlements,
  invalidateBillingPlansCache: vi.fn(),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => mocks.shared,
}));
vi.mock('@linearbits/shared/billing/helpers', () => ({ planPayloadUnread: () => false }));
vi.mock('@/platform', () => ({
  effectivePlanId: (planId: string | null) => planId ?? 'free',
  planHeldDuringOutage: (unread: boolean, plan: string, profilePlan: string) =>
    unread ? profilePlan : plan,
}));
vi.mock('@/lib/navigation/appRoute', () => ({
  replaceAppUrl: (path: string) => window.history.replaceState(null, '', path),
}));
vi.mock('@/lib/analytics/track', () => ({ track: mocks.track }));
vi.mock('@/store/billing/tokensStore', () => ({ refreshTokens: mocks.refreshTokens }));

describe('usePlanCheckoutReturn', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/subscribed?billing=success');
    mocks.auth.profile = { id: 'user-a', plan_id: 'free', subscription_status: 'none' };
    mocks.auth.loading = false;
    mocks.entitlements.effectivePlanId = 'free';
    mocks.entitlements.subscriptionStatus = 'none';
    mocks.shared.me = null;
    mocks.shared.meError = false;
  });

  afterEach(() => cleanup());

  it('ignores a checkout marker belonging to a different signed-in account', async () => {
    storePendingPlanPurchaseAnalytics('pro', 'month', 'standard', 'usd', 'user-a');
    mocks.auth.profile = { id: 'user-b', plan_id: 'pro', subscription_status: 'active' };
    mocks.entitlements.effectivePlanId = 'pro';
    mocks.entitlements.subscriptionStatus = 'active';

    const { result } = renderHook(() => usePlanCheckoutReturn('subscribed'));

    await waitFor(() => expect(window.location.search).toBe(''));
    expect(result.current).toBe('idle');
    expect(mocks.auth.refreshProfile).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('stops purchase confirmation when the account changes during the return poll', async () => {
    storePendingPlanPurchaseAnalytics('pro', 'month', 'standard', 'usd', 'user-a');
    const { result, rerender } = renderHook(() => usePlanCheckoutReturn('subscribed'));
    await waitFor(() => expect(mocks.auth.refreshProfile).toHaveBeenCalledOnce());
    await act(async () => {});
    expect(result.current).toBe('checking');

    mocks.auth.profile = { id: 'user-b', plan_id: 'pro', subscription_status: 'active' };
    mocks.entitlements.effectivePlanId = 'pro';
    mocks.entitlements.subscriptionStatus = 'active';
    rerender();

    await waitFor(() => expect(result.current).toBe('idle'));
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('does not confirm another account from a typed success URL', async () => {
    const { result, rerender } = renderHook(() => usePlanCheckoutReturn('subscribed'));
    await waitFor(() => expect(mocks.auth.refreshProfile).toHaveBeenCalledOnce());
    await act(async () => {});
    expect(result.current).toBe('checking');

    mocks.auth.profile = { id: 'user-b', plan_id: 'pro', subscription_status: 'active' };
    mocks.entitlements.effectivePlanId = 'pro';
    mocks.entitlements.subscriptionStatus = 'active';
    rerender();

    await waitFor(() => expect(result.current).toBe('idle'));
    expect(mocks.track).not.toHaveBeenCalled();
  });
});
