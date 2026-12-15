// @vitest-environment happy-dom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const premium = vi.hoisted(() => ({ allowed: false, resolved: true, sessionExpired: false }));
const auth = vi.hoisted(() => ({
  profile: { id: 'u1' } as { id: string } | null,
  isAnonymous: false,
  loading: false,
}));
const shared = vi.hoisted(() => ({ ctx: null as null | { ensureCatalog: () => void } }));
const promptLockedAccess = vi.hoisted(() => vi.fn());

vi.mock('./premiumFeatures', () => ({
  usePremiumFeature: () => ({ ...premium, loading: false, minPlan: 'pro' }),
}));
vi.mock('./useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess }),
}));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => false,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    hasAdminAccess: false,
    // The plan's name is the catalog's, never a literal.
    catalog: [{ id: 'pro', name: 'Member', features: [], price_cents: 0, interval: 'month' }],
  }),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => shared.ctx,
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth }));

import { useFeaturePlanAccess, useFeaturePlanPrompt } from './featurePlanAccess';

beforeEach(() => {
  premium.allowed = false;
  premium.resolved = true;
  premium.sessionExpired = false;
  auth.profile = { id: 'u1' };
  auth.isAnonymous = false;
  auth.loading = false;
  shared.ctx = null;
  promptLockedAccess.mockReset();
});

describe('useFeaturePlanAccess', () => {
  it('is locked only once the answer is in and says no', () => {
    expect(renderHook(() => useFeaturePlanAccess('debug_trace')).result.current.locked).toBe(true);
    premium.resolved = false;
    expect(renderHook(() => useFeaturePlanAccess('debug_trace')).result.current.locked).toBe(false);
    premium.resolved = true;
    premium.allowed = true;
    expect(renderHook(() => useFeaturePlanAccess('debug_trace')).result.current.open).toBe(true);
  });
});

describe('useFeaturePlanAccess after a decision', () => {
  // A session re-check makes the answer unresolved again; the wall it already
  // drew must hold, or the surface mounts (board boot, game start) and its
  // side effects run until /api/auth/me answers.
  it('keeps a decided wall shut while the session is re-checked', () => {
    const { result, rerender } = renderHook(() => useFeaturePlanAccess('canvas'));
    expect(result.current.locked).toBe(true);
    premium.resolved = false;
    rerender();
    expect(result.current.locked).toBe(true);
    premium.resolved = true;
    premium.allowed = true;
    rerender();
    expect(result.current.open).toBe(true);
  });

  it('does not carry one feature’s wall to another while re-checking', () => {
    const { result, rerender } = renderHook(
      ({ feature }: { feature: 'canvas' | 'debug_trace' }) => useFeaturePlanAccess(feature),
      { initialProps: { feature: 'canvas' as 'canvas' | 'debug_trace' } },
    );
    expect(result.current.locked).toBe(true);
    premium.resolved = false;
    rerender({ feature: 'debug_trace' });
    expect(result.current.open).toBe(true);
  });

  it('loads the catalog for a guest, because the wall may follow it', () => {
    const ensureCatalog = vi.fn();
    shared.ctx = { ensureCatalog };
    auth.isAnonymous = true;
    auth.profile = null;
    renderHook(() => useFeaturePlanAccess('canvas'));
    expect(ensureCatalog).toHaveBeenCalledTimes(1);
  });
});

describe('useFeaturePlanPrompt', () => {
  it('pitches the plan named by the catalog to a signed-in member', () => {
    const { result } = renderHook(() => useFeaturePlanPrompt('debug_trace', 'run-studio'));
    result.current.prompt();
    expect(promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'plan',
        feature: 'Debug tracing',
        source: 'run-studio-plan',
        title: 'Debug tracing comes with Member',
      }),
    );
  });

  it('asks a guest for the free account first', () => {
    auth.profile = null;
    auth.isAnonymous = true;
    const { result } = renderHook(() => useFeaturePlanPrompt('debug_trace', 'run-studio'));
    result.current.prompt();
    expect(promptLockedAccess).toHaveBeenCalledWith(expect.objectContaining({ reason: 'sign-in' }));
  });
});
