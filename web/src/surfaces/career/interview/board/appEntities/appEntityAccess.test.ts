/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const state = vi.hoisted(() => ({
  auth: null as null | {
    loading: boolean;
    isAnonymous: boolean;
    authUnavailable: boolean;
    impersonating: boolean;
    profile: { id: string; email: string; admin_role: string };
  },
  premium: { allowed: false, resolved: true },
  verdict: { locked: true, read: false, reason: 'plan' } as {
    locked: boolean;
    read: boolean;
    reason?: string;
  },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => state.auth }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => () => state.verdict,
}));
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PREMIUM_CONTENT: 'premium_content',
  usePremiumFeature: () => state.premium,
}));

const { lockedLine, useAppEntityAccess } = await import('./appEntityAccess');

afterEach(() => {
  state.auth = null;
  state.premium = { allowed: false, resolved: true };
  state.verdict = { locked: true, read: false, reason: 'plan' };
});

describe('app entity access', () => {
  it('says the plan is being checked, not "part of Pro", while entitlements load', () => {
    state.premium = { allowed: false, resolved: false };
    const catalog = renderHook(() => useAppEntityAccess({ type: 'catalog', itemId: 'p1' }));
    expect(catalog.result.current).toMatchObject({ read: false, pending: true });
    const fixed = renderHook(() => useAppEntityAccess({ type: 'fixed', reason: 'plan' }));
    expect(fixed.result.current).toMatchObject({ read: false, pending: true });
    expect(lockedLine('plan', 'Problem', true)).toBe('Checking access to this problem…');
  });

  it('locks with its reason once the plan is known, and keeps the read tier open', () => {
    const locked = renderHook(() => useAppEntityAccess({ type: 'catalog', itemId: 'p1' }));
    expect(locked.result.current).toEqual({ read: false, reason: 'plan' });
    expect(lockedLine('plan', 'Problem')).toBe('This problem is part of Pro.');
    state.premium = { allowed: false, resolved: false };
    state.verdict = { locked: true, read: true, reason: 'plan' };
    const reading = renderHook(() => useAppEntityAccess({ type: 'catalog', itemId: 'p1' }));
    expect(reading.result.current).toEqual({ read: true, reason: 'plan' });
  });

  it('shows article card details only to owner and admin roles', () => {
    const visitor = renderHook(() => useAppEntityAccess({ type: 'admin' }));
    expect(visitor.result.current).toEqual({ read: false, reason: 'admin' });
    expect(lockedLine('admin', 'Article')).toBe('This article is in admin preview.');
    state.auth = {
      loading: false,
      isAnonymous: false,
      authUnavailable: false,
      impersonating: false,
      profile: { id: 'admin', email: 'ops@linearbits.com', admin_role: 'admin' },
    };
    visitor.rerender();
    expect(visitor.result.current).toEqual({ read: true, reason: null });
    state.auth.impersonating = true;
    visitor.rerender();
    expect(visitor.result.current).toEqual({ read: false, reason: 'admin' });
  });
});
