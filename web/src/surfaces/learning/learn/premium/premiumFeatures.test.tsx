// @vitest-environment happy-dom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EXTRA_SOLUTIONS,
  PREMIUM_CONTENT,
  PERSONALIZATION,
  PRINTABLE_PACKS,
  PROBLEM_SCENES,
  TIMED_ASSESSMENTS,
  usePremiumFeature,
} from './premiumFeatures';

/**
 * Mirrors the shared EntitlementsProvider resolution order: admins always pass,
 * /api/billing/me flags win when present, otherwise plan features (none here).
 */
const scenario = {
  isAdmin: false,
  flags: null as Record<string, boolean> | null,
  loading: false,
  /** Billing catalog plans; empty means unread, so the bundled rows decide. */
  catalog: [] as { id: string; features: string[] }[],
};

/** Shared context surface read directly by usePremiumFeature for `resolved`. */
const sharedScenario = {
  ctx: null as { me: unknown; meError: boolean; ensureCatalog?: () => void } | null,
};

const authScenario = {
  loading: false,
  isAnonymous: false,
  profile: null as {
    plan_id?: string;
    subscription_status?: string;
    current_period_end?: string | null;
  } | null,
};

/** Entitlement-snapshot integrity — see shell/billing/sessionIntegrity. */
const integrityScenario = {
  trusted: true,
  revalidating: false,
  sessionExpired: false,
};

const canSpy = vi.fn((feature: string): boolean => {
  if (scenario.isAdmin) return true;
  if (scenario.flags && Object.prototype.hasOwnProperty.call(scenario.flags, feature)) {
    return !!scenario.flags[feature];
  }
  return false;
});

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    planId: 'free',
    effectivePlanId: 'free',
    subscriptionStatus: 'none',
    hasAdminAccess: scenario.isAdmin,
    isAdmin: scenario.isAdmin,
    catalog: scenario.catalog,
    billingEnabled: true,
    loading: scenario.loading,
    entitlements: {},
    can: canSpy,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => sharedScenario.ctx,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authScenario,
}));

vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({
    ...integrityScenario,
    freshness: integrityScenario.trusted ? 'fresh' : 'expired',
    revalidate: vi.fn(),
  }),
}));

beforeEach(() => {
  scenario.isAdmin = false;
  scenario.flags = null;
  scenario.loading = false;
  scenario.catalog = [
    { id: 'free', features: ['learn', PRINTABLE_PACKS, TIMED_ASSESSMENTS] },
    { id: 'pro', features: [PREMIUM_CONTENT, EXTRA_SOLUTIONS, PERSONALIZATION] },
  ];
  canSpy.mockClear();
  sharedScenario.ctx = null;
  authScenario.loading = false;
  authScenario.isAnonymous = false;
  authScenario.profile = null;
  integrityScenario.trusted = true;
  integrityScenario.revalidating = false;
  integrityScenario.sessionExpired = false;
});

describe('premium feature constants', () => {
  it('match the backend billing.grant_rules flag keys exactly', () => {
    expect(PREMIUM_CONTENT).toBe('premium_content');
    expect(EXTRA_SOLUTIONS).toBe('extra_solutions');
    expect(PROBLEM_SCENES).toBe('problem_scenes');
    expect(PRINTABLE_PACKS).toBe('printable_packs');
    expect(TIMED_ASSESSMENTS).toBe('timed_assessments');
  });
});

describe('usePremiumFeature', () => {
  it('resolves false for free users without the flag', () => {
    const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

    expect(result.current.allowed).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(result.current.minPlan).toBe('pro');
    expect(canSpy).toHaveBeenCalledWith('personalization');
  });

  it('resolves true for an active pro subscriber via billing flags', () => {
    scenario.flags = { personalization: true, premium_content: true };

    const saved = renderHook(() => usePremiumFeature(PERSONALIZATION));
    const library = renderHook(() => usePremiumFeature(PREMIUM_CONTENT));

    expect(saved.result.current.allowed).toBe(true);
    expect(library.result.current.allowed).toBe(true);
    expect(canSpy).toHaveBeenCalledWith('personalization');
    expect(canSpy).toHaveBeenCalledWith('premium_content');
  });

  it('keeps public learning features open while account and billing state settle', () => {
    scenario.loading = true;
    authScenario.loading = true;
    authScenario.isAnonymous = true;
    integrityScenario.trusted = false;

    for (const feature of [PRINTABLE_PACKS, TIMED_ASSESSMENTS] as const) {
      const { result } = renderHook(() => usePremiumFeature(feature));
      expect(result.current).toMatchObject({
        allowed: true,
        loading: false,
        resolved: true,
        minPlan: 'free',
      });
    }
  });

  it('keeps a catalog-restricted problem library locked until Pro is confirmed', () => {
    authScenario.isAnonymous = true;
    const content = renderHook(() => usePremiumFeature(PREMIUM_CONTENT));
    expect(content.result.current.allowed).toBe(false);
    content.unmount();

    authScenario.isAnonymous = false;
    scenario.flags = { premium_content: true };
    const proContent = renderHook(() => usePremiumFeature(PREMIUM_CONTENT));
    expect(proContent.result.current.allowed).toBe(true);
  });

  it('keeps catalog-restricted solution languages locked until Pro is confirmed', () => {
    authScenario.isAnonymous = true;
    const guest = renderHook(() => usePremiumFeature(EXTRA_SOLUTIONS));
    expect(guest.result.current.allowed).toBe(false);
    guest.unmount();

    authScenario.isAnonymous = false;
    scenario.flags = { extra_solutions: true };
    const pro = renderHook(() => usePremiumFeature(EXTRA_SOLUTIONS));
    expect(pro.result.current.allowed).toBe(true);
  });

  it('resolves true for admins even without flags', () => {
    scenario.isAdmin = true;

    const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

    expect(result.current.allowed).toBe(true);
  });

  describe('stale entitlement snapshots', () => {
    it('fails closed for a subscriber whose snapshot outlived the grace window', () => {
      // The paying case is the point: `can()` still says yes off the cached
      // /api/billing/me, and trusting it forever is the revenue hole.
      scenario.flags = { personalization: true };
      integrityScenario.trusted = false;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.allowed).toBe(false);
    });

    it('fails closed for admins too — the snapshot, not the role, is the doubt', () => {
      scenario.isAdmin = true;
      integrityScenario.trusted = false;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.allowed).toBe(false);
    });

    it('surfaces session expiry so hosts upsell sign-in, not a plan', () => {
      integrityScenario.trusted = false;
      integrityScenario.sessionExpired = true;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.sessionExpired).toBe(true);
    });
  });

  it('passes entitlements loading through', () => {
    scenario.loading = true;

    const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

    expect(result.current.loading).toBe(true);
    expect(result.current.allowed).toBe(false);
  });

  describe('resolved (upsell trustworthiness)', () => {
    it('is false for a signed-in user until /api/billing/me arrives', () => {
      sharedScenario.ctx = { me: null, meError: false };

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.resolved).toBe(false);
    });

    it('flips true once me arrives with flags', () => {
      sharedScenario.ctx = { me: { flags: { personalization: true } }, meError: false };
      scenario.flags = { personalization: true };

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.resolved).toBe(true);
      expect(result.current.allowed).toBe(true);
    });

    it('is true immediately for anonymous users (never entitled)', () => {
      sharedScenario.ctx = { me: null, meError: false };
      authScenario.isAnonymous = true;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.resolved).toBe(true);
      expect(result.current.allowed).toBe(false);
    });

    it('is true when /api/billing/me errored (fail to upsell, not blank)', () => {
      sharedScenario.ctx = { me: null, meError: true };

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.resolved).toBe(true);
      expect(result.current.allowed).toBe(false);
    });

    it('keeps a profile-held plan open while billing could not be read', () => {
      sharedScenario.ctx = { me: null, meError: true };
      authScenario.profile = { plan_id: 'pro', subscription_status: 'active' };

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.resolved).toBe(true);
      expect(result.current.allowed).toBe(true);
    });

    it('keeps an expired gift shut while billing could not be read', () => {
      sharedScenario.ctx = { me: null, meError: true };
      authScenario.profile = {
        plan_id: 'pro',
        subscription_status: 'comp',
        current_period_end: '2000-01-01T00:00:00Z',
      };

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.allowed).toBe(false);
    });

    it('withholds allowed while auth is still resolving (stale profile must not unlock)', () => {
      // Until auth settles the profile on hand may belong to the previous
      // session, so `can()` is answering about someone else — fail closed.
      scenario.flags = { personalization: true };
      authScenario.loading = true;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.allowed).toBe(false);
      expect(result.current.resolved).toBe(false);
    });

    it('is false while auth itself is still resolving', () => {
      sharedScenario.ctx = { me: null, meError: false };
      authScenario.isAnonymous = true;
      authScenario.loading = true;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.resolved).toBe(false);
    });

    it('holds the placeholder while the snapshot is being re-checked', () => {
      // A revalidation in flight means the cached answer is under review —
      // upselling a subscriber mid-check is the flash this prevents.
      sharedScenario.ctx = { me: { flags: { personalization: true } }, meError: false };
      scenario.flags = { personalization: true };
      integrityScenario.revalidating = true;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));

      expect(result.current.resolved).toBe(false);
      expect(result.current.allowed).toBe(true);
    });

    it('falls back to the legacy loading signal without the shared provider', () => {
      sharedScenario.ctx = null;
      scenario.loading = true;

      const loading = renderHook(() => usePremiumFeature(PERSONALIZATION));
      expect(loading.result.current.resolved).toBe(false);

      scenario.loading = false;
      const settled = renderHook(() => usePremiumFeature(PERSONALIZATION));
      expect(settled.result.current.resolved).toBe(true);
    });
  });

  describe('the billing catalog decides what Free includes', () => {
    const FREE_WITHOUT = (...missing: string[]) => [
      {
        id: 'free',
        features: [
          'learn',
          'dojo',
          'games',
          'canvas',
          'memorization',
          'problem_scenes',
          'debug_trace',
          'timed_assessments',
          'printable_packs',
        ].filter((key) => !missing.includes(key)),
      },
      { id: 'pro', features: ['premium_content', 'personalization', 'timed_assessments'] },
    ];

    it('opens a feature on the live Free plan to guests without waiting on auth', () => {
      scenario.catalog = FREE_WITHOUT();
      authScenario.isAnonymous = true;
      authScenario.loading = true;
      integrityScenario.trusted = false;

      for (const feature of ['dojo', 'games', 'canvas', PROBLEM_SCENES] as const) {
        const { result } = renderHook(() => usePremiumFeature(feature));
        expect(result.current).toMatchObject({ allowed: true, resolved: true, minPlan: 'free' });
      }
    });

    it('locks a feature the admin moved off Free and names the plan that has it', () => {
      scenario.catalog = FREE_WITHOUT(TIMED_ASSESSMENTS, PROBLEM_SCENES);
      authScenario.isAnonymous = true;

      const timed = renderHook(() => usePremiumFeature(TIMED_ASSESSMENTS));
      expect(timed.result.current).toMatchObject({ allowed: false, minPlan: 'pro' });
      const scenes = renderHook(() => usePremiumFeature(PROBLEM_SCENES));
      expect(scenes.result.current.allowed).toBe(false);
    });

    it('opens a feature the admin moved onto Free, personalization included', () => {
      scenario.catalog = [{ id: 'free', features: ['learn', PERSONALIZATION] }];
      authScenario.isAnonymous = true;

      const { result } = renderHook(() => usePremiumFeature(PERSONALIZATION));
      expect(result.current).toMatchObject({ allowed: true, minPlan: 'free' });
      expect(canSpy).not.toHaveBeenCalledWith(PERSONALIZATION);
    });

    it('still opens a moved-off feature to a member whose plan grants it', () => {
      scenario.catalog = FREE_WITHOUT('dojo');
      scenario.flags = { dojo: true };

      const { result } = renderHook(() => usePremiumFeature('dojo'));
      expect(result.current.allowed).toBe(true);
    });

    it('falls back to the bundled Free row while the catalog is unread', () => {
      scenario.catalog = [];
      authScenario.isAnonymous = true;

      for (const feature of [
        'dojo',
        'canvas',
        'memorization',
        'scheduling',
        PREMIUM_CONTENT,
      ] as const) {
        expect(renderHook(() => usePremiumFeature(feature)).result.current.allowed).toBe(true);
      }
      for (const feature of [
        'games',
        'debug_trace',
        'plans',
        'printable_packs',
        'timed_assessments',
        EXTRA_SOLUTIONS,
      ] as const) {
        expect(renderHook(() => usePremiumFeature(feature)).result.current.allowed, feature).toBe(
          false,
        );
      }
      expect(renderHook(() => usePremiumFeature('code_execution')).result.current.allowed).toBe(
        false,
      );
      // Saving learning to the account is Pro (20261122070000), even offline.
      expect(renderHook(() => usePremiumFeature(PERSONALIZATION)).result.current.allowed).toBe(
        false,
      );
    });

    // Only the surfaces that can wall (useFeaturePlanAccess) load a guest's
    // catalog; every other gate keeps to the bundled Free row, so a guest page
    // does not fetch /api/billing/catalog just to render.
    it('never asks the provider for the catalog itself', () => {
      const ensureCatalog = vi.fn();
      sharedScenario.ctx = { me: null, meError: false, ensureCatalog };
      authScenario.isAnonymous = true;
      renderHook(() => usePremiumFeature(PERSONALIZATION));
      expect(ensureCatalog).not.toHaveBeenCalled();
    });
  });
});
