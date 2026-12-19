/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PremiumUpgradeContext } from '@/store/billing/premiumUpgradeContext';

const integrityState = vi.hoisted(() => ({
  sessionExpired: false,
  trusted: true,
  revalidating: false,
}));

/**
 * The upsell only inverts its CTAs when a token would buy something here, so
 * this double is what puts it in that state.
 */
const tokens = vi.hoisted(() => ({
  signedIn: true,
  balance: 0,
  cost: 1 as number | null,
  available: true,
  errored: false,
}));
const auth = vi.hoisted(() => ({
  profile: { id: 'user-1' } as { id: string; is_admin?: boolean } | null,
  isAnonymous: false,
}));
const billing = vi.hoisted(() => ({
  current: null as { me: { plan_id: string } | null; meError: boolean } | null,
}));
const openAuthDialog = vi.hoisted(() => vi.fn());
const reloadTokens = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/store/billing/tokensStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/billing/tokensStore')>();
  return { ...actual, refreshTokens: () => reloadTokens() };
});
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    identityResolved: true,
    ready: true,
    loading: false,
    signedIn: tokens.signedIn,
    available: tokens.available,
    errored: tokens.errored,
    unlimited: false,
    balance: tokens.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: new Date('2026-10-01T00:00:00Z'),
    costOf: () => tokens.cost,
    canAfford: () => tokens.cost !== null && tokens.balance >= tokens.cost,
    isUnlocked: () => false,
    spend: vi.fn(),
    refresh: () => reloadTokens(),
  }),
}));

vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({
    freshness: 'fresh',
    sessionExpired: integrityState.sessionExpired,
    trusted: integrityState.trusted,
    revalidating: integrityState.revalidating,
    revalidate: vi.fn(),
  }),
}));

vi.mock('@/platform', () => ({
  FEATURE_LABELS: { debug_trace: 'Debug tracing' },
  planDisplayName: () => 'Pro',
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => billing.current,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: auth.profile, isAnonymous: auth.isAnonymous }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));

vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ minPlan: () => 'pro', catalog: [], isAdmin: false }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterProfile: vi.fn(), enterPricing: vi.fn() }),
}));

import { PremiumFeatureUpsell } from './PremiumFeatureUpsell';

function renderUpsell() {
  return render(
    <PremiumFeatureUpsell
      feature="debug_trace"
      title="Debug tracing is Pro"
      lede="Step through execution state."
    />,
  );
}

describe('PremiumFeatureUpsell', () => {
  beforeEach(() => {
    integrityState.sessionExpired = false;
    integrityState.trusted = true;
    integrityState.revalidating = false;
    tokens.signedIn = true;
    tokens.balance = 0;
    tokens.cost = 1;
    tokens.available = true;
    tokens.errored = false;
    auth.profile = { id: 'user-1' };
    auth.isAnonymous = false;
    openAuthDialog.mockReset();
    billing.current = null;
  });

  it('does not offer Pro while the plan has not loaded', () => {
    billing.current = { me: null, meError: false };
    renderUpsell();
    expect(screen.getByText('Checking your plan…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pro/ })).toBeNull();
  });

  it('asks a visitor for the free account instead of sending them to checkout', () => {
    tokens.signedIn = false;
    auth.profile = null;
    auth.isAnonymous = true;
    render(
      <PremiumFeatureUpsell
        feature="debug_trace"
        title="Alternative approaches"
        lede="Every method, line by line."
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'feature:debug_trace' }),
    );
    expect(screen.queryByRole('button', { name: 'Unlock Debug tracing with Pro' })).toBeNull();
  });

  it('does not pitch Pro while the wallet is still loading', () => {
    tokens.available = false;
    render(
      <PremiumFeatureUpsell
        feature="debug_trace"
        title="Debug tracing is Pro"
        lede="Step through execution state."
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('Checking your tokens…');
    expect(screen.queryByRole('button', { name: 'Unlock Debug tracing with Pro' })).toBeNull();
  });

  it('does not sell Pro when a token-priced balance could not be read', () => {
    tokens.available = false;
    tokens.errored = true;
    render(
      <PremiumFeatureUpsell
        feature="debug_trace"
        title="Debug tracing is Pro"
        lede="Step through execution state."
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
      />,
    );
    expect(screen.getByRole('status').textContent).toMatch(/could not be read/);
    expect(screen.queryByRole('button', { name: /Pro/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadTokens).toHaveBeenCalledOnce();
  });

  it('pitches the upgrade CTA while the session is intact', () => {
    renderUpsell();
    expect(screen.getByRole('button', { name: 'Unlock Debug tracing with Pro' })).toBeTruthy();
    expect(screen.queryByText('Your session expired')).toBeNull();
  });

  it('shows the sign-back-in notice instead of an upgrade pitch on a lapsed session', () => {
    // The viewer may well be a subscriber whose cookie lapsed — an upgrade CTA
    // here would pitch them a plan they already pay for.
    integrityState.sessionExpired = true;
    renderUpsell();
    expect(screen.getByText('Your session expired')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unlock Debug tracing with Pro' })).toBeNull();
  });

  it('leads with the spend and demotes the plan when a token would buy it', () => {
    // Nobody holding the price should be sold a subscription instead of the
    // button that opens the thing.
    tokens.balance = 12;
    render(
      <PremiumFeatureUpsell
        feature="debug_trace"
        title="Alternative approaches"
        lede="Every method, line by line."
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
        tokenLabel="this problem"
      />,
    );
    expect(screen.getByTestId('token-unlock-button')).toBeTruthy();
    expect(screen.getByText('Alternative approaches — 1 token')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go unlimited with Pro' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unlock Debug tracing with Pro' })).toBeNull();
  });

  it('names a leftover that cannot cover the feature price', () => {
    tokens.balance = 1;
    tokens.cost = 4;
    render(
      <PremiumFeatureUpsell
        feature="debug_trace"
        title="Alternative approaches"
        lede="Every method, line by line."
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
      />,
    );
    expect(screen.getByText(/1 token left cannot cover the 4 tokens it costs/)).toBeTruthy();
  });

  it('keeps the plan pitch once the allowance is spent', () => {
    render(
      <PremiumFeatureUpsell
        feature="debug_trace"
        title="Alternative approaches"
        lede="Every method, line by line."
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
      />,
    );
    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Unlock Debug tracing with Pro' })).toBeTruthy();
  });

  it('opens the app-wide premium dialog with the gated feature context', () => {
    const open = vi.fn();
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PremiumFeatureUpsell
          feature="debug_trace"
          title="Debug tracing is Pro"
          lede="Step through execution state."
          intent={{ kind: 'start-debug-trace', itemId: 'two-sum-sorted' }}
        />
      </PremiumUpgradeContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unlock Debug tracing with Pro' }));
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'feature:debug_trace',
        planId: 'pro',
        featureLabel: 'Debug tracing',
        intent: { kind: 'start-debug-trace', itemId: 'two-sum-sorted' },
      }),
    );
  });

  it('does not sell Pro to a platform admin', () => {
    auth.profile = { id: 'user-1', is_admin: true };
    renderUpsell();
    expect(screen.queryByTestId('premium-feature-upsell-debug_trace')).toBeNull();
    expect(screen.queryByRole('button', { name: /Pro/ })).toBeNull();
  });
});
