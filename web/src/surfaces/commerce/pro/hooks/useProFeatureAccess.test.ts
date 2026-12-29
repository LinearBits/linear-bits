/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proFeature, type ProFeatureId } from '@/lib/billing/proFeatures';
import type { ProAccess } from './proAccess';
import type { ProViewer } from './useProViewer';

const FREE = ['canvas', 'learn'];
const PRO = [...FREE, 'personalization', 'code_execution', 'debug_trace', 'games', 'auto_apply'];
const catalogOf = (free: string[], pro: string[], proRequests = 20) => ({
  plans: [
    {
      id: 'free',
      features: free,
      allowances: {
        sandbox_runs: { limit: 3, period: 'day' },
        ai_requests: { limit: 0, period: 'day' },
      },
    },
    {
      id: 'pro',
      features: pro,
      allowances: {
        sandbox_runs: { limit: 100, period: 'day' },
        ai_requests: { limit: proRequests, period: 'day' },
      },
    },
  ],
});

const state = vi.hoisted(() => ({
  auth: null as Record<string, unknown> | null,
  billing: {} as Record<string, unknown>,
  integrity: {} as Record<string, unknown>,
  staff: false,
  off: [] as string[],
}));
const ensureCatalog = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => state.auth }));
vi.mock('@/store/billing/staffAccess', () => ({ useStaffAccess: () => state.staff }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => state.billing,
}));
vi.mock('@/hooks/sessionIntegrity', () => ({
  useSessionIntegrity: () => state.integrity,
}));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => state.integrity,
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ settled: true }),
}));
vi.mock('@/platform/config/useSiteConfigFeatures', () => {
  const gate = (flags: string[]) => flags.every((flag) => !state.off.includes(flag));
  return { useFeatureGate: () => gate };
});

import { useProFeatureAccess } from './useProFeatureAccess';
import { useProViewer } from './useProViewer';

interface Account {
  plan?: 'free' | 'starter' | 'pro';
  flags?: string[];
  limits?: Record<string, number>;
}

function signIn({ plan = 'free', flags, limits = {} }: Account = {}) {
  const held = flags ?? (plan === 'pro' ? PRO : FREE);
  const catalog = catalogOf(FREE, PRO);
  state.auth = { loading: false, isAnonymous: false, profile: { id: 'u1', plan_id: plan } };
  state.integrity = { freshness: 'fresh', trusted: true };
  state.billing = {
    me: { plan_id: plan, limits },
    meError: false,
    meHidden: false,
    planId: plan,
    effectivePlanId: plan,
    fullCatalog: catalog,
    catalog: catalog.plans,
    can: (key: string) => held.includes(key),
    minPlan: () => 'pro',
    ensureCatalog,
  };
}

const viewer = (): ProViewer => renderHook(() => useProViewer()).result.current;
const access = (id: ProFeatureId): ProAccess =>
  renderHook(() => useProFeatureAccess()).result.current(proFeature(id));

beforeEach(() => {
  state.staff = false;
  state.off = [];
  ensureCatalog.mockClear();
  signIn();
});

describe('who the Pro pages think is looking', () => {
  it('calls only a Pro account a member', () => {
    expect(viewer()).toBe('free');
    signIn({ plan: 'pro' });
    expect(viewer()).toBe('member');
    signIn({ plan: 'starter', flags: [...FREE, 'personalization'] });
    expect(viewer()).toBe('free');
    signIn({ flags: [...FREE, 'personalization'] });
    expect(viewer()).toBe('free');
  });

  it('waits for the plan even when Free includes account sync', () => {
    signIn({ plan: 'pro' });
    const catalog = catalogOf([...FREE, 'personalization'], PRO);
    Object.assign(state.billing, { fullCatalog: catalog, catalog: catalog.plans, me: null });
    state.integrity = { freshness: 'unknown', trusted: false };
    expect(viewer()).toBe('checking');
    expect(access('ai-coach')).toBe('checking');
  });

  it('keeps a lapsed session, a failed read and an admin view apart', () => {
    signIn({ plan: 'pro' });
    state.integrity = { freshness: 'expired', trusted: false, sessionExpired: true };
    expect(viewer()).toBe('session-expired');
    state.integrity = { freshness: 'expired', trusted: false };
    expect(viewer()).toBe('unconfirmed');
    expect(access('debug-trace')).toBe('unconfirmed');

    Object.assign(state.billing, { me: null, meError: true });
    state.integrity = { freshness: 'unknown', trusted: false };
    expect(viewer()).toBe('unconfirmed');

    Object.assign(state.billing, { meError: false, meHidden: true });
    expect(viewer()).toBe('withheld');
  });

  it('knows a guest from a session that is still loading', () => {
    state.auth = { loading: true, isAnonymous: true, profile: null };
    expect(viewer()).toBe('checking');
    state.auth = { loading: false, isAnonymous: true, profile: null };
    expect(viewer()).toBe('guest');
    state.staff = true;
    expect(viewer()).toBe('staff');
  });
});

describe('useProFeatureAccess', () => {
  it('opens the free share of hosted runs and locks the rest', () => {
    signIn({ limits: { sandbox_runs: 3, ai_requests: 0 } });
    expect(access('hosted-runs')).toBe('limited');
    expect(access('debug-trace')).toBe('locked');
    expect(access('ai-coach')).toBe('locked');
  });

  it('does not offer Pro to a member whose plan lost a feature', () => {
    signIn({ plan: 'pro', flags: [...FREE, 'personalization'], limits: { ai_requests: 0 } });
    const catalog = catalogOf(FREE, [...FREE, 'personalization'], 0);
    Object.assign(state.billing, { fullCatalog: catalog, catalog: catalog.plans });
    expect(access('game-dojos')).toBe('unavailable');
    expect(access('ai-coach')).toBe('unavailable');

    signIn();
    Object.assign(state.billing, { fullCatalog: catalog, catalog: catalog.plans });
    expect(access('game-dojos')).toBe('unavailable');
    expect(access('ai-coach')).toBe('unavailable');
    expect(access('account-sync')).toBe('locked');
  });

  it('closes a feature whose own release flag is off', () => {
    signIn({ plan: 'pro' });
    expect(access('debug-trace')).toBe('included');
    state.off = ['code_runner'];
    expect(access('debug-trace')).toBe('unavailable');
    expect(access('hosted-runs')).toBe('unavailable');
    expect(access('account-sync')).toBe('included');
  });

  it('opens a customer rollout to admins first', () => {
    signIn({ plan: 'pro' });
    state.off = ['jobs_customers'];
    expect(access('ai-apply')).toBe('unavailable');
    state.auth = { ...state.auth, profile: { id: 'u1', plan_id: 'pro', is_admin: true } };
    expect(access('ai-apply')).toBe('included');
    state.auth = { ...state.auth, impersonating: true };
    expect(access('ai-apply')).toBe('unavailable');
  });

  it('asks for the catalog only when it did not come with the plan', () => {
    access('ai-coach');
    expect(ensureCatalog).not.toHaveBeenCalled();
    Object.assign(state.billing, { fullCatalog: null });
    access('ai-coach');
    expect(ensureCatalog).toHaveBeenCalledTimes(1);
  });
});
