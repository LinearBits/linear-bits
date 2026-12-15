// @vitest-environment happy-dom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authState = {
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: false,
  profile: { id: 'free-user', plan_id: 'free' } as null | { id: string; plan_id: string },
};
const featureState = { on: true, settled: true };
const billing = { pending: false, meError: false };
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    canMark: authState.profile?.plan_id === 'pro',
    // Saving in this browser is open to every settled viewer.
    canSave: true,
    pending: billing.pending,
  }),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ meError: billing.meError }),
}));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => featureState.on,
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ settled: featureState.settled }),
}));
/** The catalog's answer for `memorization` (Free includes it today). */
const memorizationPlan = { allowed: true, resolved: true };
vi.mock('./premiumFeatures', () => ({
  usePremiumFeature: (feature: string) => {
    if (feature !== 'memorization') throw new Error(`unexpected feature ${feature}`);
    return {
      allowed: memorizationPlan.allowed,
      resolved: memorizationPlan.resolved,
      loading: false,
      minPlan: memorizationPlan.allowed ? 'free' : 'pro',
      sessionExpired: false,
    };
  },
}));

import {
  isMemorizationAllowed,
  resetMemorizationGateForTests,
  setMemorizationAllowed,
} from '@/store/study/memorizationGate';
import { useMemorizationEntitlement } from './useMemorizationEntitlement';

beforeEach(() => {
  resetMemorizationGateForTests();
  authState.configured = true;
  authState.loading = false;
  authState.authUnavailable = false;
  authState.isAnonymous = false;
  authState.profile = { id: 'free-user', plan_id: 'free' };
  featureState.on = true;
  featureState.settled = true;
  billing.pending = false;
  billing.meError = false;
  memorizationPlan.allowed = true;
  memorizationPlan.resolved = true;
});

describe('useMemorizationEntitlement', () => {
  it('opens spaced review for a signed-in Free account; the schedule stays in this browser', () => {
    const { result } = renderHook(() => useMemorizationEntitlement());
    expect(result.current).toEqual({ allowed: true, resolved: true, planUnavailable: false });
  });

  it('does not resolve to "unavailable" while the plan read is loading or failed', () => {
    // A Pro account whose plan has not answered reads as Free; resolving on it
    // showed "Spaced review is unavailable" and emptied the due queue.
    setMemorizationAllowed(true);
    billing.pending = true;
    expect(renderHook(() => useMemorizationEntitlement()).result.current.resolved).toBe(false);
    billing.pending = false;
    billing.meError = true;
    const failed = renderHook(() => useMemorizationEntitlement()).result.current;
    expect(failed.resolved).toBe(false);
    expect(failed.planUnavailable).toBe(true);
    expect(isMemorizationAllowed()).toBe(true);
  });

  it('allows saved review for a Pro account', () => {
    authState.profile = { id: 'pro-user', plan_id: 'pro' };
    const { result } = renderHook(() => useMemorizationEntitlement());
    expect(result.current).toEqual({ allowed: true, resolved: true, planUnavailable: false });
  });

  it('keeps durable review closed for guests and mirrors the answer', () => {
    expect(isMemorizationAllowed()).toBe(false);
    authState.isAnonymous = true;
    authState.profile = null;
    const { result } = renderHook(() => useMemorizationEntitlement());
    expect(result.current).toEqual({ allowed: false, resolved: true, planUnavailable: false });
    expect(isMemorizationAllowed()).toBe(false);
  });

  it('leaves the mirror untouched while identity is unresolved', () => {
    setMemorizationAllowed(true);
    authState.loading = true;
    const { result } = renderHook(() => useMemorizationEntitlement());
    expect(result.current.resolved).toBe(false);
    expect(isMemorizationAllowed()).toBe(true);
  });

  it('honors the memorization release flag for Pro', () => {
    authState.profile = { id: 'pro-user', plan_id: 'pro' };
    featureState.on = false;
    const { result } = renderHook(() => useMemorizationEntitlement());
    expect(result.current).toEqual({ allowed: false, resolved: true, planUnavailable: false });
  });

  it('closes saved review for Pro once the catalog takes memorization off the plan', () => {
    authState.profile = { id: 'pro-user', plan_id: 'pro' };
    memorizationPlan.allowed = false;
    const { result } = renderHook(() => useMemorizationEntitlement());
    expect(result.current).toEqual({ allowed: false, resolved: true, planUnavailable: false });
    expect(isMemorizationAllowed()).toBe(false);
  });

  it('waits on the memorization plan answer before resolving', () => {
    authState.profile = { id: 'pro-user', plan_id: 'pro' };
    setMemorizationAllowed(true);
    memorizationPlan.allowed = false;
    memorizationPlan.resolved = false;
    const { result } = renderHook(() => useMemorizationEntitlement());
    expect(result.current.resolved).toBe(false);
    expect(isMemorizationAllowed()).toBe(true);
  });
});
