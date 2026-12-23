// @vitest-environment happy-dom

import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';

const billing = vi.hoisted(() => ({
  mounted: false,
  isAdmin: false,
  meError: false,
  effectivePlanId: undefined as string | undefined,
  includeMe: false,
  me: null as { is_admin: boolean } | null,
}));

const mocks = vi.hoisted(() => ({
  auth: {
    impersonating: false,
    isAnonymous: false,
    loading: false,
    profile: { id: 'profile-1', is_admin: false, plan_id: 'pro' } as {
      id: string;
      is_admin: boolean;
      plan_id: string;
      subscription_status?: string;
      current_period_end?: string | null;
    } | null,
    userId: 'auth-user-id',
  },
  setIdentity: vi.fn(),
  setSurface: vi.fn(),
  track: vi.fn(),
}));

vi.mock('@/lib/analytics/posthogClient', () => ({
  setAnalyticsIdentity: mocks.setIdentity,
  setAnalyticsSurface: mocks.setSurface,
}));

vi.mock('@/lib/analytics/track', () => ({ track: mocks.track }));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => mocks.auth,
  useAuthOptional: () => mocks.auth,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.mounted
      ? {
          isAdmin: billing.isAdmin,
          meError: billing.meError,
          effectivePlanId: billing.effectivePlanId,
          me: billing.includeMe ? billing.me : { is_admin: billing.isAdmin },
        }
      : undefined,
}));
vi.mock('@/surfaces/marketing/pages/useCmsPageSlug', () => ({ useCmsPageSlug: () => null }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ hubPage: 'dashboard', route: 'learn' }),
}));

import { ProductAnalyticsBridge } from './ProductAnalyticsBridge';

describe('ProductAnalyticsBridge', () => {
  beforeEach(() => {
    delete (window as unknown as Record<string, unknown>).__lpConsent;
    resetConsentForTests();
    vi.clearAllMocks();
    mocks.auth.impersonating = false;
    mocks.auth.isAnonymous = false;
    mocks.auth.loading = false;
    mocks.auth.profile = { id: 'profile-1', is_admin: false, plan_id: 'pro' };
    mocks.auth.userId = 'auth-user-id';
    billing.mounted = false;
    billing.isAdmin = false;
    billing.meError = false;
    billing.effectivePlanId = undefined;
    billing.includeMe = false;
    billing.me = null;
  });

  it('uses only the stable profile id and emits a semantic screen view', async () => {
    setConsent(true);
    mocks.auth.profile = {
      id: 'profile-1',
      is_admin: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    render(<ProductAnalyticsBridge />);

    expect(mocks.setSurface).toHaveBeenCalledWith('learning_dashboard', true, expect.anything());
    expect(mocks.setIdentity).toHaveBeenCalledWith(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: false,
        plan: 'pro',
        profileId: 'profile-1',
      },
      expect.anything(),
    );
    await waitFor(() =>
      expect(mocks.track).toHaveBeenCalledWith(
        'screen_view',
        {
          surface: 'learning_dashboard',
        },
        expect.anything(),
      ),
    );
  });

  it('never substitutes the auth user id when the profile id is unavailable', () => {
    mocks.auth.profile = null;
    render(<ProductAnalyticsBridge />);

    expect(mocks.setIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ profileId: null }),
      expect.anything(),
    );
    expect(mocks.setIdentity).not.toHaveBeenCalledWith(
      expect.objectContaining({ profileId: 'auth-user-id' }),
      expect.anything(),
    );
  });

  it('labels a comp from billing when the profile is still free', () => {
    mocks.auth.profile = { id: 'profile-1', is_admin: false, plan_id: 'free' };
    billing.mounted = true;
    billing.effectivePlanId = 'pro';
    render(<ProductAnalyticsBridge />);
    expect(mocks.setIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ accountType: 'learner', plan: 'pro' }),
      expect.anything(),
    );
  });

  it('keeps the profile plan while billing has not loaded', () => {
    billing.mounted = true;
    billing.includeMe = true;
    billing.me = null;
    billing.effectivePlanId = 'free';
    mocks.auth.profile = {
      id: 'profile-1',
      is_admin: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    render(<ProductAnalyticsBridge />);
    expect(mocks.setIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ plan: 'pro' }),
      expect.anything(),
    );
  });

  it('keeps the profile plan when billing could not be read', () => {
    billing.mounted = true;
    billing.meError = true;
    billing.effectivePlanId = 'free';
    mocks.auth.profile = {
      id: 'profile-1',
      is_admin: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    render(<ProductAnalyticsBridge />);
    expect(mocks.setIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ plan: 'pro' }),
      expect.anything(),
    );
  });

  it('marks a billing-known admin without calling the free plan Pro', () => {
    mocks.auth.profile = { id: 'profile-1', is_admin: false, plan_id: 'free' };
    billing.mounted = true;
    billing.isAdmin = true;
    billing.effectivePlanId = 'free';
    render(<ProductAnalyticsBridge />);
    expect(mocks.setIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ accountType: 'admin', plan: 'free' }),
      expect.anything(),
    );
  });
});
