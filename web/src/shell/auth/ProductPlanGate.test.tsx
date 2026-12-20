/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { proFeature } from '@/lib/billing/proFeatures';
import { ProductPlanGate } from './ProductPlanGate';
import { scrollToBillingAnchor } from '@/lib/navigation/scrollToBillingAnchor';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { PremiumUpgradeContext } from '@/store/billing/premiumUpgradeContext';

const nav = vi.hoisted(() => ({ enterProfile: vi.fn(), enterPricing: vi.fn() }));
const auth = vi.hoisted(() => ({
  current: null as {
    profile: { id: string } | null;
    isAnonymous: boolean;
    loading?: boolean;
  } | null,
}));
const billing = vi.hoisted(() => ({
  current: null as { me: { plan_id: string } | null; meError: boolean } | null,
}));
const openAuthDialog = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => billing.current,
}));
vi.mock('@/store/workspace', () => ({ useWorkspaceNavigation: () => nav }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ minPlan: () => 'pro', catalog: [], ensureCatalog: vi.fn() }),
}));

beforeEach(() => {
  nav.enterProfile.mockClear();
  nav.enterPricing.mockClear();
  openAuthDialog.mockReset();
  billing.current = null;
  window.location.hash = '';
  resetConsentForTests();
});

afterEach(cleanup);

function clickCta(name: RegExp | string = /unlock with pro/i) {
  fireEvent.click(screen.getByRole('button', { name }));
}

describe('ProductPlanGate upgrade CTA', () => {
  it('does not offer Pro while the plan has not loaded', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    billing.current = { me: null, meError: false };
    render(<ProductPlanGate feature="problem_scenes" />);

    expect(screen.getByRole('heading', { name: 'Checking your plan…' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Nothing was charged');
    expect(screen.queryByRole('button', { name: /unlock with pro/i })).toBeNull();
    expect(screen.queryByText(/Stripe checkout/)).toBeNull();
    expect(screen.queryByText(/with Pro/)).toBeNull();
  });

  it('waits for the session instead of asking a reloading member to sign in', () => {
    auth.current = { profile: null, isAnonymous: true, loading: true };
    const view = render(<ProductPlanGate feature="problem_scenes" />);

    expect(screen.getByRole('heading', { name: 'Checking your plan…' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /sign in free/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /unlock with pro/i })).toBeNull();

    auth.current = { profile: { id: 'p1' }, isAnonymous: false, loading: false };
    view.rerender(<ProductPlanGate feature="problem_scenes" />);
    expect(screen.getByRole('button', { name: /unlock with pro/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /sign in free/i })).toBeNull();
  });

  it('asks a settled guest for the account', () => {
    auth.current = { profile: null, isAnonymous: true, loading: false };
    render(<ProductPlanGate feature="problem_scenes" />);
    clickCta(/sign in free/i);
    expect(openAuthDialog).toHaveBeenCalledWith({
      tab: 'signup',
      source: 'feature:problem_scenes',
    });
  });

  it('does not quote a token when the plan could not be read', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    billing.current = { me: { plan_id: 'free' }, meError: true };
    render(<ProductPlanGate feature="problem_scenes" />);

    expect(screen.getByRole('heading', { name: 'We could not confirm your plan' })).toBeTruthy();
    expect(screen.getByText('Nothing was charged.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /unlock with pro/i })).toBeNull();
    expect(screen.queryByText(/Stripe checkout/)).toBeNull();
    expect(screen.queryByText(/1 token/)).toBeNull();
  });

  it('keeps a caller title and preview when the plan could not be read', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    billing.current = { me: { plan_id: 'free' }, meError: true };
    render(
      <ProductPlanGate
        feature="problem_scenes"
        title="Scenes stayed shut"
        preview={<p>The plate</p>}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Scenes stayed shut' })).toBeTruthy();
    expect(screen.getByText('The plate')).toBeTruthy();
    expect(screen.queryByText(/Stripe checkout/)).toBeNull();
    expect(screen.queryByText(/1 token/)).toBeNull();
  });

  it('keeps the reusable gate heading subordinate by default', () => {
    auth.current = { profile: null, isAnonymous: true };
    render(<ProductPlanGate feature="problem_scenes" />);

    expect(screen.getByRole('heading', { level: 2, name: /^Unlock / })).toBeTruthy();
  });

  it('can own the page heading for a full-page gate', () => {
    auth.current = { profile: null, isAnonymous: true };
    render(<ProductPlanGate feature="problem_scenes" headingLevel="h1" />);

    expect(screen.getByRole('heading', { level: 1, name: /^Unlock / })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('shows what the walled feature does and links to its page', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    billing.current = { me: { plan_id: 'free' }, meError: false };
    render(<ProductPlanGate feature="debug_trace" />);

    const about = within(screen.getByRole('complementary', { name: 'About Debug Trace' }));
    for (const { title } of proFeature('debug-trace').details) {
      expect(about.getByText(title)).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'See how it works' }).getAttribute('href')).toBe(
      '/pro/debug-trace',
    );
  });

  it('quotes no token price while the server prices nothing', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    render(<ProductPlanGate feature="problem_scenes" />);

    expect(screen.getByText(/is included on the Pro plan/)).toBeTruthy();
    expect(screen.queryByText(/token/i)).toBeNull();
  });

  it('keeps the plan sentence for a feature no token can buy', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    render(<ProductPlanGate feature="scheduling" />);

    expect(
      screen.getByRole('heading', { name: 'Unlock Personal availability & booking links' }),
    ).toBeTruthy();
    expect(screen.getByText(/is included on the Pro plan/)).toBeTruthy();
  });

  it('asks a guest for the account', () => {
    auth.current = { profile: null, isAnonymous: true };
    render(<ProductPlanGate feature="problem_scenes" />);

    clickCta('Sign in free');

    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'feature:problem_scenes' }),
    );
    expect(nav.enterPricing).not.toHaveBeenCalled();
    expect(nav.enterProfile).not.toHaveBeenCalled();
  });

  it('treats an anonymous guest profile as signed out', () => {
    auth.current = { profile: { id: 'guest-1' }, isAnonymous: true };
    render(<ProductPlanGate feature="problem_scenes" />);

    clickCta('Sign in free');

    expect(openAuthDialog).toHaveBeenCalledOnce();
    expect(nav.enterPricing).not.toHaveBeenCalled();
    expect(nav.enterProfile).not.toHaveBeenCalled();
  });

  it('asks a guest to sign in before pitching a Pro-only feature', () => {
    auth.current = { profile: null, isAnonymous: true };
    render(<ProductPlanGate feature="scheduling" />);

    clickCta('Sign in free');

    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'feature:scheduling' }),
    );
    expect(nav.enterPricing).not.toHaveBeenCalled();
  });

  it('sends signed-in members to the profile billing section', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    render(<ProductPlanGate feature="problem_scenes" />);

    clickCta();

    expect(nav.enterProfile).toHaveBeenCalledTimes(1);
    expect(nav.enterPricing).not.toHaveBeenCalled();
  });

  it('waits for the lazily mounted billing anchor instead of a fixed delay', () => {
    vi.useFakeTimers();
    try {
      auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
      render(<ProductPlanGate feature="problem_scenes" />);

      clickCta();
      // The profile surface is a lazy chunk: it can easily still be loading here.
      vi.advanceTimersByTime(500);

      const anchor = document.createElement('div');
      anchor.id = 'billing';
      const scrollIntoView = vi.fn();
      anchor.scrollIntoView = scrollIntoView;
      document.body.appendChild(anchor);
      vi.advanceTimersByTime(500);

      expect(scrollIntoView).toHaveBeenCalled();
      anchor.remove();
    } finally {
      vi.useRealTimers();
    }
  });

  it('selects the billing profile tab before scrolling its anchor', () => {
    vi.useFakeTimers();
    const tab = document.createElement('button');
    tab.dataset.profileSection = 'billing';
    tab.dataset.profileViewActive = 'false';
    tab.setAttribute('aria-selected', 'false');
    const selectTab = vi.fn(() => {
      tab.dataset.profileViewActive = 'true';
      tab.setAttribute('aria-selected', 'true');
    });
    tab.addEventListener('click', selectTab);

    const anchor = document.createElement('div');
    anchor.id = 'billing';
    const scrollIntoView = vi.fn();
    anchor.scrollIntoView = scrollIntoView;
    document.body.append(tab, anchor);

    try {
      scrollToBillingAnchor();

      vi.advanceTimersToNextTimer();
      expect(selectTab).toHaveBeenCalledOnce();
      expect(scrollIntoView).not.toHaveBeenCalled();

      vi.advanceTimersToNextTimer();
      expect(scrollIntoView).toHaveBeenCalledOnce();
    } finally {
      tab.remove();
      anchor.remove();
      vi.useRealTimers();
    }
  });

  it('stops polling when the billing tab never becomes active', () => {
    vi.useFakeTimers();
    const tab = document.createElement('button');
    tab.dataset.profileSection = 'billing';
    tab.dataset.profileViewActive = 'false';
    const selectTab = vi.fn();
    tab.addEventListener('click', selectTab);
    document.body.appendChild(tab);

    try {
      scrollToBillingAnchor();
      vi.runAllTimers();

      expect(selectTab).toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      tab.remove();
      vi.useRealTimers();
    }
  });

  it('degrades to the guest path when no AuthProvider is mounted', () => {
    auth.current = null;
    render(<ProductPlanGate feature="problem_scenes" />);

    clickCta('Sign in free');

    expect(openAuthDialog).toHaveBeenCalledOnce();
    expect(nav.enterPricing).not.toHaveBeenCalled();
    expect(nav.enterProfile).not.toHaveBeenCalled();
  });

  it('does not open checkout for a guest when the upgrade dialog is mounted', () => {
    auth.current = { profile: null, isAnonymous: true };
    const open = vi.fn();
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <ProductPlanGate feature="problem_scenes" />
      </PremiumUpgradeContext.Provider>,
    );

    clickCta('Sign in free');

    expect(openAuthDialog).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it('does not sell a plan when the caller is only explaining a hold', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    const open = vi.fn();
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <ProductPlanGate feature="problem_scenes" offerPlan={false} />
      </PremiumUpgradeContext.Provider>,
    );

    expect(screen.queryByRole('button', { name: /unlock with pro/i })).toBeNull();
    expect(document.querySelector('.product-auth-gate__eyebrow')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('opens the app-wide premium dialog when its provider is mounted', () => {
    auth.current = { profile: { id: 'user-1' }, isAnonymous: false };
    const open = vi.fn();
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <ProductPlanGate feature="problem_scenes" />
      </PremiumUpgradeContext.Provider>,
    );

    clickCta();

    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'feature:problem_scenes',
        planId: 'pro',
        featureLabel: 'Memory House rooms',
      }),
    );
    expect(nav.enterPricing).not.toHaveBeenCalled();
    expect(nav.enterProfile).not.toHaveBeenCalled();
  });
});

describe('ProductPlanGate paywall analytics', () => {
  beforeEach(() => {
    auth.current = { profile: null, isAnonymous: true };
    (window as Window & { dataLayer?: unknown[] }).dataLayer = [];
    setConsent(true);
  });

  function events(): unknown[] {
    return ((window as Window & { dataLayer?: unknown[] }).dataLayer ?? []).filter(
      (entry): entry is { event: string } =>
        typeof entry === 'object' && entry !== null && 'event' in entry,
    );
  }

  it('reports which locked feature the visitor hit, and which ask it made', () => {
    render(<ProductPlanGate feature="problem_scenes" />);

    // A guest is asked for the account, never the plan.
    expect(events()).toEqual([
      { event: 'paywall_view', feature: 'problem_scenes', reason: 'sign-in' },
    ]);
  });

  it('reports a signed-in member’s wall as the plan ask', () => {
    auth.current = { profile: { id: 'p1' }, isAnonymous: false };
    render(<ProductPlanGate feature="problem_scenes" />);

    expect(events()).toEqual([
      { event: 'paywall_view', feature: 'problem_scenes', reason: 'plan' },
    ]);
  });

  it('waits for the session to settle rather than count one wall as two asks', () => {
    auth.current = { profile: null, isAnonymous: true, loading: true };
    const view = render(<ProductPlanGate feature="problem_scenes" />);
    expect(events()).toEqual([]);

    auth.current = { profile: { id: 'p1' }, isAnonymous: false, loading: false };
    view.rerender(<ProductPlanGate feature="problem_scenes" />);
    expect(events()).toEqual([
      { event: 'paywall_view', feature: 'problem_scenes', reason: 'plan' },
    ]);
  });

  it('does not re-report on re-render', () => {
    const view = render(<ProductPlanGate feature="debug_trace" />);
    view.rerender(<ProductPlanGate feature="debug_trace" />);

    // A re-render is not a new time the visitor hit the wall; counting it would
    // inflate the paywall→upgrade denominator by an arbitrary render count.
    expect(events()).toHaveLength(1);
  });

  it('stays silent for a visitor who has not accepted analytics', () => {
    setConsent(false);
    render(<ProductPlanGate feature="problem_scenes" />);

    expect(events()).toEqual([]);
  });
});
