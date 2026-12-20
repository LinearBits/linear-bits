/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRO_FEATURES, proFacts, proFeatureForKey } from '@/lib/billing/proFeatures';
import { buildPricingModel } from '@/surfaces/commerce/billing/catalog/pricingCatalog';
import type { ProAccess } from '../hooks/proAccess';
import type { ProUsageRow } from '../hooks/useProFeatureUsage';
import type { ProViewer } from '../hooks/useProViewer';
import { ProPage } from './ProPage';

const state = vi.hoisted(() => ({
  pathname: '/pro',
  viewer: 'free' as string,
  free: false,
  access: 'locked' as string,
  usage: [] as unknown[],
  steps: [] as { id: string; label: string; href: string }[],
}));
const upgradeOpen = vi.hoisted(() => vi.fn());
const navigateToAppUrl = vi.hoisted(() => vi.fn());
const openAuthDialog = vi.hoisted(() => vi.fn());
const useAppHeader = vi.hoisted(() => vi.fn());

vi.mock('@/lib/navigation/useAppLocation', () => ({ useAppPathname: () => state.pathname }));
vi.mock('@/hooks/useSeoRoute', () => ({ useSeoRoute: vi.fn() }));
vi.mock('@/hooks/usePageSeo', () => ({ usePageSeo: vi.fn() }));
vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => null,
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ navigateToAppUrl, enterPricing: vi.fn() }),
}));
vi.mock('@/hooks/useAppLink', () => ({
  useAppLink: () => (href: string) => ({ href }),
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: upgradeOpen }),
}));
vi.mock('../hooks/useProPlan', () => ({
  useProPlan: () => ({
    viewer: state.viewer,
    planName: 'Pro',
    freeCovers: () => state.free,
    facts: proFacts(undefined),
  }),
}));
vi.mock('../hooks/useProFeatureAccess', () => ({
  useProFeatureAccess: () => () => state.access,
}));
vi.mock('../hooks/useProFeatureUsage', () => ({
  useProFeatureUsage: () => () => state.usage,
}));
vi.mock('../hooks/useProNextSteps', () => ({ useProNextSteps: () => state.steps }));

function show(
  pathname: string,
  viewer: ProViewer,
  access: ProAccess,
  usage: readonly ProUsageRow[] = [],
) {
  Object.assign(state, { pathname, viewer, access, usage: [...usage] });
  return render(<ProPage />);
}

const RUNS: ProUsageRow = {
  key: 'sandbox_runs',
  label: 'Hosted runs',
  unit: 'run',
  remaining: 3,
  limit: 200,
  resetsAt: null,
  low: true,
};

beforeEach(() => {
  state.steps = [];
  upgradeOpen.mockClear();
  navigateToAppUrl.mockClear();
  openAuthDialog.mockClear();
  useAppHeader.mockClear();
});
afterEach(cleanup);

describe('Pro hub', () => {
  it('lists every feature once and links each to its page', () => {
    show('/pro', 'free', 'locked');
    expect(screen.getByRole('heading', { level: 1, name: 'Pro features' })).toBeTruthy();
    for (const { id, title } of PRO_FEATURES) {
      expect(screen.getByRole('link', { name: title }).getAttribute('href')).toBe(`/pro/${id}`);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade to Pro' }));
    expect(upgradeOpen).toHaveBeenCalledWith({ source: 'pro:hub', planId: 'pro' });
  });

  it('gives a member what is left and a way in, and never an upgrade', () => {
    show('/pro', 'member', 'included', [RUNS]);
    expect(screen.queryByRole('button', { name: /Upgrade/ })).toBeNull();
    expect(screen.getByTestId('pro-usage-hosted-runs').textContent).toBe('3 of 200 left');
    expect(screen.getByRole('link', { name: 'Open Jobs: AI Apply' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Billing and usage' })).toBeTruthy();
  });

  it('offers nothing to buy while the plan is unknown', () => {
    for (const [viewer, access] of [
      ['checking', 'checking'],
      ['unconfirmed', 'unconfirmed'],
      ['withheld', 'unconfirmed'],
    ] as const) {
      const { unmount } = show('/pro', viewer, access);
      expect(screen.queryByRole('button', { name: /Upgrade/ })).toBeNull();
      unmount();
    }
  });

  it('asks a guest for the free account, not the plan', () => {
    show('/pro', 'guest', 'signed-out');
    expect(screen.queryByRole('button', { name: /Upgrade/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'pro:hub' });
  });

  it('asks a member whose session lapsed to sign in again', () => {
    show('/pro', 'session-expired', 'session-expired');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'login', source: 'pro:hub' });
  });

  it('shows waiting work only when there is some', () => {
    const { unmount } = show('/pro', 'member', 'included');
    expect(screen.queryByTestId('pro-next-steps')).toBeNull();
    unmount();
    state.steps = [{ id: 'reviews', label: '4 reviews due', href: '/learn' }];
    show('/pro', 'member', 'included');
    const steps = within(screen.getByRole('region', { name: 'Waiting for you' }));
    expect(steps.getByRole('link', { name: '4 reviews due' }).getAttribute('href')).toBe('/learn');
  });
});

describe('Pro feature page', () => {
  it('renders details, steps and both plans for every feature', () => {
    for (const feature of PRO_FEATURES) {
      const { unmount } = show(`/pro/${feature.id}`, 'free', 'locked');
      expect(screen.getByRole('heading', { level: 1, name: feature.title })).toBeTruthy();
      for (const { title } of feature.details) expect(screen.getByText(title)).toBeTruthy();
      for (const step of feature.steps) expect(screen.getByText(step)).toBeTruthy();
      expect(screen.getByRole('region', { name: 'Free and Pro' })).toBeTruthy();
      unmount();
    }
  });

  it('opens checkout for the feature and returns to its page', () => {
    show('/pro/debug-trace', 'free', 'locked');
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade to Pro' }));
    expect(upgradeOpen).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'pro:debug-trace', returnPath: '/pro/debug-trace' }),
    );
    expect(screen.queryByRole('region', { name: 'Your allowance' })).toBeNull();
  });

  it('lets a Free member use their share and offers the rest', () => {
    show('/pro/hosted-runs', 'free', 'limited', [RUNS]);
    expect(screen.getByRole('link', { name: 'Open Problems' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upgrade to Pro' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Your allowance' })).toBeTruthy();
  });

  it('gives the app header one back handler, so a render cannot loop', () => {
    const { rerender } = show('/pro/debug-trace', 'free', 'locked');
    rerender(<ProPage />);
    const handlers = useAppHeader.mock.calls.map(([header]) => header.onBack);
    expect(handlers.length).toBeGreaterThan(1);
    expect(new Set(handlers).size).toBe(1);
    handlers[0]();
    expect(navigateToAppUrl).toHaveBeenCalledWith('/pro');
  });

  it('asks a guest to sign in first', () => {
    show('/pro/debug-trace', 'guest', 'signed-out');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'pro:debug-trace' });
  });

  it('shows a member the balance and the way in', () => {
    show('/pro/hosted-runs', 'member', 'included', [RUNS]);
    const allowance = within(screen.getByRole('region', { name: 'Your allowance' }));
    expect(allowance.getByText('3 of 200 left')).toBeTruthy();
    expect(allowance.getByRole('progressbar', { name: 'Hosted runs left' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Upgrade|Sign in/ })).toBeNull();
  });

  it('does not sell a feature the catalog has moved into Free', () => {
    state.free = true;
    show('/pro/debug-trace', 'free', 'included');
    const plans = within(screen.getByRole('region', { name: 'Free and Pro' }));
    expect(plans.getByText('Included in the Free plan.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Upgrade/ })).toBeNull();
    state.free = false;
  });

  it('says so when the page does not exist', () => {
    show('/pro/nope', 'free', 'locked');
    expect(screen.getByText('That Pro feature does not exist.')).toBeTruthy();
  });
});

describe('Pro registry against the catalog', () => {
  it('only describes features the bundled Pro plan includes', () => {
    const grants = buildPricingModel(null).plans.find((plan) => plan.id === 'pro')?.grants;
    for (const { entitlement } of PRO_FEATURES) {
      if (entitlement.kind === 'flag') expect(grants?.(entitlement.key)).toBe(true);
      else expect(proFacts(undefined).pro(entitlement.meter)?.limit).not.toBe(0);
    }
  });

  it('explains everything Pro sells that Free does not', () => {
    const model = buildPricingModel(null);
    const grants = (id: string, key: string) =>
      model.plans.find((plan) => plan.id === id)?.grants(key) ?? false;
    const proOnly = model.groups
      .flatMap((group) => group.features.map((feature) => feature.key))
      .filter((key) => grants('pro', key) && !grants('free', key) && key !== 'new_features');
    expect(proOnly.length).toBeGreaterThan(0);
    expect(proOnly.filter((key) => !proFeatureForKey(key))).toEqual([]);
  });
});
