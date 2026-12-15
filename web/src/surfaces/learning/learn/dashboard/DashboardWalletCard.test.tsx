// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TokensApi } from '@/hooks/useTokens';

const flags = vi.hoisted(() => ({ billing: true }));
const nav = vi.hoisted(() => ({ enterPricing: vi.fn() }));
const tokens = vi.hoisted(() => ({ value: {} as TokensApi }));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => (key === 'billing' ? flags.billing : false),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => tokens.value,
}));

const wallet = vi.hoisted(() => ({
  value: { level: 'ok', usage: null, runOutOn: null } as {
    level: 'ok' | 'low' | 'critical' | 'empty';
    usage: {
      spent: number;
      actions: { action_key: string; count: number; tokens: number }[];
    } | null;
    runOutOn: Date | null;
  },
}));

vi.mock('@/surfaces/learning/learn/tokens/useWalletStatus', () => ({
  useWalletStatus: () => wallet.value,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: { id: 'acct-1', is_admin: false } }),
}));

const billingState = vi.hoisted(() => ({
  meError: false,
  includeMe: false,
  me: null as { plan_id: string } | null,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billingState.includeMe
      ? { meError: billingState.meError, isAdmin: false, me: billingState.me }
      : { meError: billingState.meError, isAdmin: false },
}));

const { DashboardWalletCard } = await import('./DashboardWalletCard');
const { hasAutoUnlockConsent, rememberAutoUnlockConsent } =
  await import('@/surfaces/learning/learn/premium/autoUnlock');

function stubTokens(overrides: Partial<TokensApi> = {}): TokensApi {
  return {
    identityResolved: true,
    ready: true,
    loading: false,
    errored: false,
    signedIn: true,
    available: true,
    unlimited: false,
    balance: 1000,
    allowance: 1000,
    cap: 3000,
    periodEnd: null,
    costOf: () => 1,
    canAfford: () => true,
    isUnlocked: () => false,
    spend: async () => ({ ok: true, alreadyUnlocked: false, unlimited: false, balance: 999 }),
    refresh: async () => undefined,
    noteCharged: async () => undefined,
    ...overrides,
  };
}

describe('DashboardWalletCard', () => {
  beforeEach(() => {
    flags.billing = true;
    nav.enterPricing.mockClear();
    tokens.value = stubTokens();
    wallet.value = { level: 'ok', usage: null, runOutOn: null };
    billingState.meError = false;
    billingState.includeMe = false;
    billingState.me = null;
  });

  it('turns automatic problem opening back off', () => {
    rememberAutoUnlockConsent('acct-1');
    render(<DashboardWalletCard />);

    fireEvent.click(screen.getByRole('button', { name: 'Ask before opening problems' }));

    expect(hasAutoUnlockConsent('acct-1')).toBe(false);
    expect(screen.queryByRole('button', { name: 'Ask before opening problems' })).toBeNull();
  });

  it('leaves the dashboard when no learning action is priced', () => {
    for (const costOf of [() => null, () => 0]) {
      tokens.value = stubTokens({ costOf });
      const { container, unmount } = render(<DashboardWalletCard />);
      expect(container.firstChild).toBeNull();
      unmount();
    }
  });

  it('keeps the card while a refresh still has the balance', () => {
    tokens.value = stubTokens({ ready: false, loading: true, available: true, balance: 940 });
    render(<DashboardWalletCard />);
    expect(screen.getByRole('region', { name: 'Your tokens' })).toBeTruthy();
    expect(screen.getByText('940 left')).toBeTruthy();
  });

  it('keeps the balance and hides Become Pro while the plan has not loaded', () => {
    billingState.includeMe = true;
    billingState.me = null;
    render(<DashboardWalletCard />);
    expect(screen.getByText('1,000 left')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
    expect(screen.getByText('Checking your plan…')).toBeTruthy();
  });

  it('keeps the balance and hides Become Pro while the plan could not be loaded', () => {
    billingState.meError = true;
    render(<DashboardWalletCard />);
    expect(screen.getByText('1,000 left')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
    expect(screen.getByText(/could not confirm your plan/i)).toBeTruthy();
  });

  it('stays off the dashboard when a balance could not be read, since no price is known', () => {
    tokens.value = stubTokens({ available: false, errored: true, ready: false });
    const { container } = render(<DashboardWalletCard />);
    expect(container.firstChild).toBeNull();
  });

  it('names only the actions the server actually prices', () => {
    tokens.value = stubTokens({
      costOf: (action) => (action === 'problem_unlock' ? 1 : action === 'dojo_session' ? 2 : null),
    });
    const { container } = render(<DashboardWalletCard />);

    const region = screen.getByRole('region', { name: 'Your tokens' });
    expect(region.classList.contains('lw--wallet')).toBe(true);
    expect(region.classList.contains('ph-no-capture')).toBe(true);
    expect(region.getAttribute('data-analytics-sensitive')).toBe('true');
    expect(screen.getByText('1,000 left')).toBeTruthy();
    expect(
      screen.getByText(
        'Opening a problem costs 1 token. A Recall Dojo costs 2 tokens. Pro uses no tokens.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Running your code/)).toBeNull();
    // Teach-only: no empty body cell.
    expect(container.querySelector('.lw__body')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Become Pro' }));
    expect(nav.enterPricing).toHaveBeenCalledOnce();
  });

  it('quotes every priced action at its server price', () => {
    tokens.value = stubTokens({
      costOf: (action) =>
        ({
          problem_unlock: 4,
          code_run: 2,
          dojo_session: 3,
          debug_trace: 5,
          timed_assessment: 6,
        })[action] ?? null,
    });
    render(<DashboardWalletCard />);
    expect(
      screen.getByText(
        'Opening a problem costs 4 tokens. Running your code costs 2 tokens. A Recall Dojo costs 3 tokens. A debug session costs 5 tokens. A timed assessment costs 6 tokens. Pro uses no tokens.',
      ),
    ).toBeTruthy();
  });

  it('says the leftover cannot cover the next price when the wallet is empty but not zero', () => {
    tokens.value = stubTokens({
      balance: 1,
      periodEnd: new Date(Date.UTC(2026, 8, 1)),
      costOf: (action) => (action === 'problem_unlock' ? 4 : null),
    });
    wallet.value = { level: 'empty', usage: null, runOutOn: null };
    render(<DashboardWalletCard />);
    expect(screen.getByText('1 left')).toBeTruthy();
    expect(
      screen.getByText(
        /1 left until .*, which cannot cover the next price\. Opening a problem costs 4 tokens\. Pro uses no tokens\.$/,
      ),
    ).toBeTruthy();
  });

  it('names the spent window instead of inventing a leftover balance', () => {
    tokens.value = stubTokens({
      balance: 0,
      periodEnd: new Date(Date.UTC(2026, 8, 1)),
      costOf: (action) => (action === 'code_run' ? 2 : null),
    });
    render(<DashboardWalletCard />);

    expect(screen.getByText('0 left')).toBeTruthy();
    expect(
      screen.getByText(
        /Allowance is spent until .*\. Running your code costs 2 tokens\. Pro uses no tokens\./,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Opening a problem/)).toBeNull();
  });

  it('forecasts a draining wallet from the month it can actually describe', () => {
    tokens.value = stubTokens({ balance: 180, periodEnd: new Date(Date.UTC(2026, 9, 1)) });
    wallet.value = {
      level: 'low',
      usage: {
        spent: 820,
        actions: [
          { action_key: 'problem_unlock', count: 60, tokens: 60 },
          { action_key: 'code_run', count: 760, tokens: 760 },
        ],
      },
      runOutOn: new Date(Date.UTC(2026, 8, 24, 12)),
    };
    render(<DashboardWalletCard />);

    expect(screen.getByText('180 left')).toBeTruthy();
    const teach = screen.getByText(/This month you opened 60 problems and ran your code 760 times/);
    expect(teach.textContent).toMatch(/180 left until /);
    expect(teach.textContent).toMatch(/at this pace they run out around /);
    expect(teach.textContent).toMatch(/Pro uses no tokens\.$/);
  });

  it('leaves the grid when there is nothing to convert', () => {
    const hidden: Array<Partial<TokensApi> | { billing: false }> = [
      { billing: false },
      { available: false, signedIn: false },
      { unlimited: true },
    ];
    for (const case_ of hidden) {
      flags.billing = 'billing' in case_ ? case_.billing : true;
      tokens.value = stubTokens('billing' in case_ ? {} : (case_ as Partial<TokensApi>));
      const { container, unmount } = render(<DashboardWalletCard />);
      expect(container.firstChild).toBeNull();
      unmount();
    }
  });
});
