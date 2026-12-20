/** @vitest-environment happy-dom */
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunQuotaView } from './useRunQuota';

const personalization = vi.hoisted(() => ({
  canMark: false,
  hideForGuest: false,
  needsSignIn: false,
  pending: false,
  requireAccount: vi.fn(() => false),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));
const quota = vi.hoisted(() => ({
  current: {} as RunQuotaView,
}));
vi.mock('./useRunQuota', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./useRunQuota')>()),
  useRunQuota: () => quota.current,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ catalog: null }),
}));
const billingCatalog = vi.hoisted(() => ({
  current: null as { entitlements: Array<{ key: string }> } | null,
  ensureCatalog: vi.fn(),
}));
const debugFeature = vi.hoisted(() => ({
  allowed: true,
  resolved: true,
  loading: false,
  minPlan: 'pro' as const,
  sessionExpired: false,
}));
vi.mock('./premiumFeatures', () => ({
  usePremiumFeature: () => debugFeature,
}));
vi.mock('@/platform', () => ({
  minPlanForFeature: () => 'pro',
  planDisplayName: () => 'Pro',
}));
const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics/track', () => ({ track }));
const upgrade = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => upgrade,
}));
/** The live billing catalog; null = no provider (seeded fallback allowances). */
const billing = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.ctx ?? {
      fullCatalog: billingCatalog.current,
      ensureCatalog: billingCatalog.ensureCatalog,
    },
}));
const site = vi.hoisted(() => ({
  config: { freeSolutionLanguages: ['go'] } as Record<string, unknown>,
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: site.config }),
}));

const { useCodeRunAccess, paidSolutionLanguages, runQuotaExhaustedLede, codeRunUpgradeLede } =
  await import('./useCodeRunAccess');
const { CodeRunLockNotice } = await import('./CodeRunLockNotice');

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
    resetsAt: new Date(Date.now() + 3 * 3600_000),
    exhausted: false,
    debugAllowed: false,
    aiAllowed: false,
    refresh: async () => undefined,
    noteRun: () => undefined,
    ...overrides,
  };
}

describe('useCodeRunAccess', () => {
  beforeEach(() => {
    personalization.canMark = false;
    personalization.needsSignIn = false;
    personalization.pending = false;
    personalization.requireAccount.mockReset();
    personalization.requireAccount.mockReturnValue(false);
    upgrade.open.mockReset();
    quota.current = quotaView({});
    billingCatalog.current = null;
    billingCatalog.ensureCatalog.mockReset();
    billing.ctx = null;
    debugFeature.allowed = true;
    debugFeature.resolved = true;
  });

  it('lets a Free member run while today has runs left, but requires a debug grant', () => {
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(true);
    expect(result.current.debugAllowed).toBe(false);
    expect(result.current.requestRun()).toBe(true);
    expect(upgrade.open).not.toHaveBeenCalled();
    expect(result.current.requestDebug()).toBe(false);
    expect(personalization.requireAccount).toHaveBeenCalledTimes(1);
  });

  it('blocks debug traces when the debug_trace entitlement is missing even with a debug quota', () => {
    debugFeature.allowed = false;
    quota.current = quotaView({ debugAllowed: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.debugAllowed).toBe(false);
    expect(result.current.requestDebug()).toBe(false);
    expect(upgrade.open).toHaveBeenCalledWith(
      expect.objectContaining({
        planId: 'pro',
        featureLabel: 'Debug tracing',
      }),
    );
  });

  it('lets a Free member use the daily debug taster and prompts after it is spent', () => {
    quota.current = quotaView({ debugAllowed: true });
    const { result, rerender } = renderHook(() => useCodeRunAccess('test'));
    expect(result.current.debugAllowed).toBe(true);
    expect(result.current.requestDebug()).toBe(true);
    expect(personalization.requireAccount).not.toHaveBeenCalled();

    quota.current = quotaView({ debugAllowed: false });
    rerender();
    expect(result.current.debugAllowed).toBe(false);
    expect(result.current.requestDebug()).toBe(false);
    expect(personalization.requireAccount).toHaveBeenCalledTimes(1);
  });

  it('lets the server decide a debug trace when its allowance read fails', () => {
    quota.current = quotaView({ ready: false, errored: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));
    expect(result.current.debugAllowed).toBe(true);
    expect(result.current.requestDebug()).toBe(true);
    expect(personalization.requireAccount).not.toHaveBeenCalled();
    // Browser runs have no server check, so the Run meter needs this signal
    // (debugAllowed is true here) to hold them while the allowance is unknown.
    expect(result.current.allowanceMetered).toBe(true);
  });

  it('does not mark an entitled member as allowance-metered', () => {
    personalization.canMark = true;
    quota.current = quotaView({ ready: false, errored: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));
    expect(result.current.allowanceMetered).toBe(false);
  });

  it('turns the Run click into the refill-aware plan prompt once the day is spent', () => {
    quota.current = quotaView({ remaining: 0, exhausted: true });
    const { result } = renderHook(() => useCodeRunAccess('run-studio'));

    expect(result.current.allowed).toBe(false);
    expect(result.current.pending).toBe(false);
    expect(result.current.requestRun()).toBe(false);
    expect(upgrade.open).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'run-studio-quota',
        planId: 'pro',
        title: 'Keep running with Pro',
        lede: expect.stringMatching(/used today's 10 sandbox runs; they refill in 3 hours/),
      }),
    );
    expect(personalization.requireAccount).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith('run_quota_exhausted', { origin: 'run' });
  });

  it('holds the lock while the allowance has not answered', () => {
    quota.current = quotaView({ ready: false, loading: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(false);
    expect(result.current.pending).toBe(true);
    expect(result.current.requestRun()).toBe(false);
    expect(upgrade.open).not.toHaveBeenCalled();
    expect(personalization.requireAccount).not.toHaveBeenCalled();
  });

  it('lets a Free member run when the allowance could not be read, not the Pro wall', () => {
    // Unknown is not "nothing left": the server's run-token check decides.
    quota.current = quotaView({
      ready: false,
      loading: false,
      limit: 0,
      remaining: 0,
      errored: true,
    });
    const { result } = renderHook(() => useCodeRunAccess());
    expect(result.current.allowed).toBe(true);
    expect(result.current.requestRun()).toBe(true);
    expect(personalization.requireAccount).not.toHaveBeenCalled();
  });

  it('falls back to the plain plan prompt when the catalog grants no allowance', () => {
    quota.current = quotaView({ none: true, limit: 0, remaining: 0 });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(false);
    expect(result.current.requestRun()).toBe(false);
    expect(personalization.requireAccount).toHaveBeenCalledTimes(1);
    expect(upgrade.open).not.toHaveBeenCalled();
  });

  it('ignores the allowance for a plan whose runs are unlimited', () => {
    personalization.canMark = true;
    quota.current = quotaView({ unlimited: true, limit: -1, remaining: 0 });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(true);
    expect(result.current.debugAllowed).toBe(true);
    expect(result.current.requestRun()).toBe(true);
  });

  // The API spends the run meter before it looks at code_execution, so a plan
  // below the top allowance (legacy Starter, a comp) is refused once it is
  // spent; the client locks with it and offers the higher plan.
  it('locks a paid plan below the top allowance once spent and offers the higher plan', () => {
    personalization.canMark = true;
    quota.current = quotaView({ isPro: false, limit: 500, remaining: 0, exhausted: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(false);
    expect(result.current.requestRun()).toBe(false);
    expect(upgrade.open).toHaveBeenCalled();
  });

  it('blocks a Pro member once their high-cap allowance is spent without opening upgrade dialog', () => {
    personalization.canMark = true;
    quota.current = quotaView({ isPro: true, limit: 500, remaining: 0, exhausted: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(false);
    expect(result.current.requestRun()).toBe(false);
    expect(upgrade.open).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith('run_quota_exhausted', { origin: 'other' });
  });

  it('never pitches Pro to a Pro member whose entitlements could not be read', () => {
    quota.current = quotaView({ isPro: true, limit: 500, remaining: 0, exhausted: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.requestRun()).toBe(false);
    expect(upgrade.open).not.toHaveBeenCalled();
  });

  it('turns the Debug click into a refill-aware debug-trace upgrade prompt once the Free debug taster is spent', () => {
    const resetsAt = new Date(Date.now() + 3 * 3600_000);
    quota.current = quotaView({
      debugAllowed: false,
      debug: {
        unlimited: false,
        limit: 3,
        remaining: 0,
        period: 'day',
        resetsAt,
        exhausted: true,
      },
    });
    const { result } = renderHook(() => useCodeRunAccess('run-studio'));

    expect(result.current.debugAllowed).toBe(false);
    expect(result.current.requestDebug()).toBe(false);
    expect(upgrade.open).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'run-studio-debug-quota',
        planId: 'pro',
        title: 'Keep debugging with Pro',
        lede: expect.stringMatching(/used today's 3 debug traces; they refill in 3 hours/),
      }),
    );
    expect(personalization.requireAccount).not.toHaveBeenCalled();
  });

  it('locks a paid plan on debug traces once its debug cap is spent and suppresses upsell for top-tier Pro', () => {
    personalization.canMark = true;
    const resetsAt = new Date(Date.now() + 3 * 3600_000);
    quota.current = quotaView({
      isPro: true,
      limit: 500,
      remaining: 450,
      exhausted: false,
      debugAllowed: false,
      debug: {
        unlimited: false,
        limit: 200,
        remaining: 0,
        period: 'day',
        resetsAt,
        exhausted: true,
      },
    });
    const { result } = renderHook(() => useCodeRunAccess('run-studio'));

    expect(result.current.allowed).toBe(true);
    expect(result.current.debugAllowed).toBe(false);
    expect(result.current.requestDebug()).toBe(false);
    expect(upgrade.open).not.toHaveBeenCalled();
    expect(personalization.requireAccount).not.toHaveBeenCalled();
  });

  it('sends a guest to sign in before any allowance is consulted', () => {
    personalization.needsSignIn = true;
    quota.current = quotaView({ signedIn: false, ready: false });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(false);
    expect(result.current.needsSignIn).toBe(true);
    expect(result.current.pending).toBe(false);
    expect(result.current.requestRun()).toBe(false);
    expect(personalization.requireAccount).toHaveBeenCalledTimes(1);
  });

  it('opens guest runs and debug traces when the verified catalog deactivates code execution', () => {
    personalization.needsSignIn = true;
    personalization.pending = true;
    quota.current = quotaView({ signedIn: false, ready: false, loading: true });
    const { result, rerender } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(false);
    expect(billingCatalog.ensureCatalog).toHaveBeenCalledTimes(1);
    billingCatalog.current = { entitlements: [] };
    rerender();

    expect(result.current.allowed).toBe(true);
    expect(result.current.debugAllowed).toBe(true);
    expect(result.current.needsSignIn).toBe(false);
    expect(result.current.pending).toBe(false);
    expect(result.current.requestRun()).toBe(true);
    expect(result.current.requestDebug()).toBe(true);
    expect(personalization.requireAccount).not.toHaveBeenCalled();
    expect(billingCatalog.ensureCatalog).toHaveBeenCalledTimes(1);
  });

  it('opens Free debug traces when code execution is deactivated despite a spent allowance', () => {
    billingCatalog.current = { entitlements: [] };
    quota.current = quotaView({ remaining: 0, exhausted: true });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(true);
    expect(result.current.debugAllowed).toBe(true);
    expect(result.current.requestRun()).toBe(true);
    expect(result.current.requestDebug()).toBe(true);
    expect(upgrade.open).not.toHaveBeenCalled();
  });

  it('keeps the sign-in gate when the verified catalog still has code execution active', () => {
    billingCatalog.current = { entitlements: [{ key: 'code_execution' }] };
    personalization.needsSignIn = true;
    quota.current = quotaView({ signedIn: false, ready: false });
    const { result } = renderHook(() => useCodeRunAccess('test'));

    expect(result.current.allowed).toBe(false);
    expect(result.current.debugAllowed).toBe(false);
    expect(result.current.needsSignIn).toBe(true);
  });
});

describe('CodeRunLockNotice', () => {
  beforeEach(() => {
    personalization.canMark = false;
    personalization.needsSignIn = false;
    personalization.pending = false;
    quota.current = quotaView({});
    billing.ctx = null;
    site.config = { freeSolutionLanguages: ['go'] };
  });

  it('names the allowances the live catalog sets, in their own period', () => {
    billing.ctx = {
      fullCatalog: {
        plans: [
          { id: 'free', allowances: { sandbox_runs: { limit: 20, period: 'week' } } },
          {
            id: 'pro',
            allowances: {
              sandbox_runs: { limit: 900, period: 'week' },
              debug_traces: { limit: 50, period: 'week' },
            },
          },
        ],
      },
    };
    personalization.needsSignIn = true;
    quota.current = quotaView({ signedIn: false, ready: false });
    render(<CodeRunLockNotice source="test" />);

    const text = screen.getByTestId('code-run-lock').textContent ?? '';
    expect(text).toContain('Sign in for 20 hosted runs a week.');
    expect(text).toContain('900 hosted runs and 50 debug traces a week');
    expect(text).not.toMatch(/daily|a day|500|200/);
  });

  it('names no number when the paid plan has no run allowance on record', () => {
    billing.ctx = {
      fullCatalog: {
        plans: [
          { id: 'free', allowances: {} },
          { id: 'pro', allowances: {} },
        ],
      },
    };
    quota.current = quotaView({ remaining: 0, exhausted: true });
    render(<CodeRunLockNotice source="test" />);

    const text = screen.getByTestId('code-run-lock').textContent ?? '';
    expect(text).toContain('Pro includes higher run and debug-trace limits.');
    expect(text).not.toMatch(/500|200/);
  });

  it('offers local practice when hosted execution is locked', () => {
    quota.current = quotaView({ none: true, limit: 0, remaining: 0 });
    render(<CodeRunLockNotice source="test" />);

    const text = screen.getByTestId('code-run-lock').textContent ?? '';
    expect(text).toContain('You can copy your code and run it locally for free.');
    expect(text).toContain('verified submissions');
  });

  it('stays out of the way while runs are left', () => {
    const { container } = render(<CodeRunLockNotice source="test" />);
    expect(container.firstChild).toBeNull();
  });

  it('explains free local practice and paid hosted execution', () => {
    personalization.needsSignIn = true;
    quota.current = quotaView({ signedIn: false, ready: false });
    render(<CodeRunLockNotice source="test" />);

    const notice = screen.getByTestId('code-run-lock');
    expect(notice.getAttribute('data-reason')).toBe('sign-in');
    expect(screen.getByText('Sign in to use hosted code execution')).toBeTruthy();
    expect(notice.textContent).toContain('You can copy your code and run it locally for free.');
    expect(notice.textContent).not.toMatch(/run JavaScript in your browser/i);
    expect(notice.textContent).toContain(
      'Pro includes 100 hosted runs and 200 debug traces a day.',
    );
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('names the spent allowance and the refill time, and still sells the plan', () => {
    quota.current = quotaView({ remaining: 0, exhausted: true });
    render(<CodeRunLockNotice source="test" />);

    const notice = screen.getByTestId('code-run-lock');
    expect(notice.getAttribute('data-reason')).toBe('quota');
    expect(screen.getByText("Today's 10 free runs are used")).toBeTruthy();
    expect(
      screen.getByText(
        /refills in 3 hours\. Pro includes 100 hosted runs and 200 debug traces a day\./,
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Get Pro' })).toBeTruthy();
  });

  it('names the spent Pro allowance without free label or Get Pro button', () => {
    quota.current = quotaView({ isPro: true, limit: 500, remaining: 0, exhausted: true });
    render(<CodeRunLockNotice source="test" />);

    const notice = screen.getByTestId('code-run-lock');
    expect(notice.getAttribute('data-reason')).toBe('quota');
    expect(screen.getByText("Today's 500 runs are used")).toBeTruthy();
    expect(screen.getByText(/Your Pro daily allowance of 500 hosted runs refills/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Get Pro' })).toBeNull();
  });

  it('names a weekly or one-off allowance by its own period, not "today"', () => {
    quota.current = quotaView({ period: 'week', remaining: 0, exhausted: true });
    const view = render(<CodeRunLockNotice source="test" />);
    expect(screen.getByText("This week's 10 free runs are used")).toBeTruthy();
    view.unmount();

    quota.current = quotaView({ period: 'never', resetsAt: null, remaining: 0, exhausted: true });
    render(<CodeRunLockNotice source="test" />);
    const notice = screen.getByTestId('code-run-lock');
    expect(screen.getByText('Your 10 free runs are used')).toBeTruthy();
    expect(notice.textContent).not.toContain('midnight UTC');
  });

  it('keeps the plain plan copy when the catalog grants no allowance', () => {
    quota.current = quotaView({ none: true, limit: 0, remaining: 0 });
    render(<CodeRunLockNotice source="test" />);

    expect(screen.getByTestId('code-run-lock').getAttribute('data-reason')).toBe('plan');
    expect(screen.getByText('Hosted code execution is included in Pro')).toBeTruthy();
  });

  it('expands the non-invasive cloud time-travel debug preview and copies local CLI fallback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    quota.current = quotaView({ none: true, limit: 0, remaining: 0 });
    render(<CodeRunLockNotice source="test" />);

    const toggle = screen.getByTestId('code-run-cloud-preview-toggle');
    expect(screen.queryByTestId('code-run-cloud-preview')).toBeNull();
    fireEvent.click(toggle);

    const preview = screen.getByTestId('code-run-cloud-preview');
    expect(preview.textContent).toContain(
      'Interactive Time-Travel Debug & Multi-Language Cloud Judge Preview',
    );
    expect(preview.textContent).toContain('Duplicate detected at idx 4');

    fireEvent.click(screen.getByRole('button', { name: 'Frame 3 · Verified Return' }));
    expect(preview.textContent).toContain('All 42 hidden judge cases passed');

    fireEvent.click(screen.getByTestId('code-run-copy-local-cli'));
    await waitFor(() =>
      expect(screen.getByTestId('code-run-copy-local-cli').textContent).toContain(
        'Copied local CLI hint',
      ),
    );
    expect(writeText).toHaveBeenCalledOnce();
  });
});

describe('code-run copy helpers', () => {
  it('lists the solution languages the paid plan adds', () => {
    expect(paidSolutionLanguages(['go'])).toEqual(['java', 'python']);
    expect(paidSolutionLanguages([' GO ', 'java'])).toEqual(['python']);
    expect(paidSolutionLanguages(['go', 'java', 'python'])).toEqual([]);
    expect(paidSolutionLanguages([])).toEqual(['java', 'python', 'go']);
  });

  it('states the paid allowance in its period, or no number at all', () => {
    expect(codeRunUpgradeLede('Pro', 20, ['go'], { limit: 40, period: 'month' })).toBe(
      'Pro includes 40 hosted runs a month, including verified submissions. You can copy your code and run it locally for free.',
    );
    expect(codeRunUpgradeLede('Pro', 20, [], null)).toBe(
      'Pro includes hosted code execution, including verified submissions. You can copy your code and run it locally for free.',
    );
    expect(
      runQuotaExhaustedLede(
        'Pro',
        { limit: 3, resetsAt: null, period: 'week' },
        { paidRuns: { limit: -1, period: 'day' }, paidTraces: { limit: 20, period: 'week' } },
      ),
    ).toBe(
      "You have used this week's 3 sandbox runs. Pro includes unlimited hosted runs and 20 debug traces a week.",
    );
  });
});
