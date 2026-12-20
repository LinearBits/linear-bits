/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { learnErrors } from '@/lib/errors/learnErrors';
import { storePendingPlanPurchaseAnalytics } from '@/store/billing/pendingPurchaseAnalytics';
import {
  readPendingPremiumAction,
  storePendingPremiumAction,
} from '../checkout/pendingPremiumAction';
import { SubscribedPage } from './SubscribedPage';
import { SUBSCRIBED_COPY, subscribedConfirmedBody } from './subscribedCopy';
import { STORAGE_KEYS } from '@/store/storageKeys';

const refreshProfile = vi.fn(async () => {});
const refreshEntitlements = vi.fn(async () => {});
const track = vi.fn();
const enterBrowse = vi.fn();
const enterLearn = vi.fn();
const enterOnboarding = vi.fn();
const enterProfile = vi.fn();
const navigateToAppUrl = vi.fn();

let effectivePlanId = 'free';
let subscriptionStatus = 'none';
let meError = false;
let billingMe: { plan_id: string } | null = {
  plan_id: 'free',
};
let profile: {
  id: string;
  is_anonymous?: boolean;
  plan_id?: string;
  subscription_status?: string;
  current_period_end?: string;
} | null = { id: 'p1', is_anonymous: false };

vi.mock('@/shell/auth', () => ({
  useAuth: () => ({ refreshProfile, profile }),
  invalidateBillingPlansCache: vi.fn(),
  useEntitlements: () => ({
    effectivePlanId,
    subscriptionStatus,
    catalog: [],
    billingEnabled: true,
    ensureCatalog: vi.fn(),
  }),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    me: billingMe,
    meError,
    refresh: refreshEntitlements,
    fullCatalog: null,
    ensureCatalog: vi.fn(),
    loading: false,
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    enterBrowse,
    enterLearn,
    enterOnboarding,
    enterProfile,
    navigateToAppUrl,
  }),
}));

vi.mock('@/lib/analytics/track', () => ({ track: (...args: unknown[]) => track(...args) }));

describe('SubscribedPage', () => {
  beforeEach(() => {
    refreshProfile.mockReset().mockResolvedValue(undefined);
    refreshEntitlements.mockReset().mockResolvedValue(undefined);
    track.mockReset();
    enterBrowse.mockReset();
    enterLearn.mockReset();
    enterOnboarding.mockReset();
    enterProfile.mockReset();
    navigateToAppUrl.mockReset();
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    meError = false;
    billingMe = { plan_id: 'free' };
    profile = { id: 'p1', is_anonymous: false };
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/subscribed');
  });

  it('sends a subscriber who finished the walk on a Pro visit to Learn, not back to /start', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    billingMe = { plan_id: 'pro' };
    profile = { id: 'p1', is_anonymous: false, plan_id: 'pro', subscription_status: 'active' };
    // A Pro walk is stored durably and its tab copy removed.
    window.localStorage.setItem(
      STORAGE_KEYS.LEARN_ONBOARDING,
      JSON.stringify({ goal: '', when: '', patternId: '', roomAnswer: null, completedAt: 1 }),
    );
    render(<SubscribedPage />);
    fireEvent.click(screen.getByRole('button', { name: SUBSCRIBED_COPY.learnCta }));
    expect(enterBrowse).toHaveBeenCalledTimes(1);
    expect(enterOnboarding).not.toHaveBeenCalled();
  });

  it('does not start a confirming poll for a subscriber while billing has not loaded', () => {
    billingMe = null;
    effectivePlanId = 'free';
    profile = {
      id: 'p1',
      is_anonymous: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    window.history.replaceState(null, '', '/subscribed?billing=success');
    render(<SubscribedPage />);
    expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.alreadyProTitle })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: SUBSCRIBED_COPY.checkingTitle })).toBeNull();
    expect(document.querySelector('.subscribed-page__figure [data-content-mark]')).toBeTruthy();
  });

  it('keeps a held plan while billing has not loaded', () => {
    billingMe = null;
    effectivePlanId = 'free';
    profile = {
      id: 'p1',
      is_anonymous: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    render(<SubscribedPage />);
    expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.alreadyProTitle })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: SUBSCRIBED_COPY.idleTitle })).toBeNull();
  });

  it('gives a subscriber somewhere to start', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    billingMe = { plan_id: 'pro' };
    profile = {
      id: 'p1',
      is_anonymous: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    render(<SubscribedPage />);
    const start = within(screen.getByRole('navigation', { name: SUBSCRIBED_COPY.startHeading }));
    expect(start.getByRole('link', { name: 'Hosted runs' }).getAttribute('href')).toBe(
      '/pro/hosted-runs',
    );
    expect(
      start.getByRole('link', { name: SUBSCRIBED_COPY.allFeatures }).getAttribute('href'),
    ).toBe('/pro');
  });

  it('does not claim a purchase while billing has not loaded for a free account', () => {
    billingMe = null;
    effectivePlanId = 'free';
    profile = { id: 'p1', is_anonymous: false, plan_id: 'free', subscription_status: 'none' };
    render(<SubscribedPage />);
    expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.idleTitle })).toBeTruthy();
  });

  it('keeps a held plan when billing could not be read', () => {
    meError = true;
    effectivePlanId = 'free';
    profile = {
      id: 'p1',
      is_anonymous: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    render(<SubscribedPage />);
    expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.alreadyProTitle })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: SUBSCRIBED_COPY.idleTitle })).toBeNull();
  });

  it('keeps a comp that billing already returned while it could not be re-read', () => {
    meError = true;
    effectivePlanId = 'pro';
    profile = { id: 'p1', is_anonymous: false, plan_id: 'free', subscription_status: 'none' };
    render(<SubscribedPage />);
    expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.alreadyProTitle })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: SUBSCRIBED_COPY.idleTitle })).toBeNull();
    expect(track).not.toHaveBeenCalled();
  });

  it('does not claim a purchase on a bare visit', () => {
    render(<SubscribedPage />);
    expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.idleTitle })).toBeTruthy();
    expect(screen.getByText(SUBSCRIBED_COPY.idleSignedInBody)).toBeTruthy();
    expect(track).not.toHaveBeenCalled();
  });

  it('asks a signed-out visitor to use the checkout account without claiming a purchase', () => {
    profile = null;
    render(<SubscribedPage />);
    expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.idleTitle })).toBeTruthy();
    expect(screen.getByText(SUBSCRIBED_COPY.idleBody)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Subscription status' }).textContent).toContain(
      SUBSCRIBED_COPY.idleEyebrow,
    );
    expect(track).not.toHaveBeenCalled();
  });

  it('counts a checkout this tab started even when the webhook lands first', async () => {
    storePendingPlanPurchaseAnalytics('pro', 'year', 'standard', 'usd', 'p1');
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    window.history.replaceState(null, '', '/subscribed?billing=success');

    render(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.confirmedTitle })).toBeTruthy(),
    );
    expect(screen.getByRole('region', { name: 'Subscription status' }).textContent).toContain(
      SUBSCRIBED_COPY.confirmedEyebrow,
    );
    expect(track).toHaveBeenCalledWith('purchase', {
      plan: 'pro:year',
      surface: 'subscribed',
      price_book: 'standard',
      currency: 'usd',
    });
  });

  it('fires purchase only after the plan flips to Pro', async () => {
    storePendingPlanPurchaseAnalytics('pro', 'month', 'standard', 'usd', 'p1');
    window.history.replaceState(null, '', '/subscribed?billing=success');
    refreshProfile.mockImplementation(async () => {
      effectivePlanId = 'pro';
      subscriptionStatus = 'active';
    });

    render(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.confirmedTitle })).toBeTruthy(),
    );
    expect(screen.getByRole('region', { name: 'Subscription status' }).textContent).toContain(
      SUBSCRIBED_COPY.confirmedEyebrow,
    );
    expect(track).toHaveBeenCalledWith('purchase', {
      plan: 'pro:month',
      surface: 'subscribed',
      price_book: 'standard',
      currency: 'usd',
    });
  });

  // The "before" snapshot of a cold load is the loading placeholder: until auth and
  // billing answer, every account reads Free. The real plan arriving afterwards is
  // not a sale, and `purchase` is the ad-conversion event.
  it('does not count a typed success URL opened cold by an account that was already Pro', async () => {
    billingMe = null;
    profile = null;
    window.history.replaceState(null, '', '/subscribed?billing=success');
    const view = render(<SubscribedPage />);
    await waitFor(() => expect(refreshProfile).toHaveBeenCalled());

    profile = { id: 'p1', is_anonymous: false, plan_id: 'pro', subscription_status: 'active' };
    billingMe = { plan_id: 'pro' };
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    view.rerender(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: SUBSCRIBED_COPY.checkingTitle })).toBeNull(),
    );
    expect(track).not.toHaveBeenCalledWith('purchase', expect.anything());
  });

  it('confirms a plan flip but does not count it in a tab that never started a checkout', async () => {
    window.history.replaceState(null, '', '/subscribed?billing=success');
    refreshProfile.mockImplementation(async () => {
      effectivePlanId = 'pro';
      subscriptionStatus = 'active';
    });

    render(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.confirmedTitle })).toBeTruthy(),
    );
    expect(screen.getByRole('region', { name: 'Subscription status' }).textContent).toContain(
      SUBSCRIBED_COPY.confirmedEyebrow,
    );
    expect(track).not.toHaveBeenCalledWith('purchase', expect.anything());
  });

  it('treats a comped plan as already on, including a typed success URL', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'comp';
    window.history.replaceState(null, '', '/subscribed?billing=success');

    render(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.alreadyProTitle })).toBeTruthy(),
    );
    expect(track).not.toHaveBeenCalled();
    expect(screen.queryByText(learnErrors.billing.checkoutUnconfirmed)).toBeNull();
    expect(window.location.search).toBe('');
  });

  it('does not count a typed success URL when Pro was already on', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    window.history.replaceState(null, '', '/subscribed?billing=success');

    render(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.alreadyProTitle })).toBeTruthy(),
    );
    expect(track).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });

  it('continues into the locked route without dropping the saved action', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });

    render(<SubscribedPage />);
    fireEvent.click(screen.getByRole('button', { name: SUBSCRIBED_COPY.resumeCta }));

    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/studio?item=locked-one');
    // The navigation mock does not move the URL, so the action stays for a retry.
    expect(readPendingPremiumAction()?.returnPath).toBe('/learn/studio?item=locked-one');
  });

  it('settles a typed success URL from the profile when billing could not be read', async () => {
    meError = true;
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    profile = {
      id: 'p1',
      is_anonymous: false,
      plan_id: 'pro',
      subscription_status: 'active',
    };
    window.history.replaceState(null, '', '/subscribed?billing=success');

    render(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.alreadyProTitle })).toBeTruthy(),
    );
    expect(track).not.toHaveBeenCalled();
    expect(screen.queryByText(learnErrors.billing.checkoutUnconfirmed)).toBeNull();
    expect(window.location.search).toBe('');
  });

  it('counts a checkout when the profile flipped to Pro and billing could not be read', async () => {
    storePendingPlanPurchaseAnalytics('pro', 'month', 'standard', 'usd', 'p1');
    meError = true;
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    window.history.replaceState(null, '', '/subscribed?billing=success');
    refreshProfile.mockImplementation(async () => {
      profile = {
        id: 'p1',
        is_anonymous: false,
        plan_id: 'pro',
        subscription_status: 'active',
      };
    });

    render(<SubscribedPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: SUBSCRIBED_COPY.confirmedTitle })).toBeTruthy(),
    );
    expect(screen.getByRole('region', { name: 'Subscription status' }).textContent).toContain(
      SUBSCRIBED_COPY.confirmedEyebrow,
    );
    expect(track).toHaveBeenCalledWith('purchase', {
      plan: 'pro:month',
      surface: 'subscribed',
      price_book: 'standard',
      currency: 'usd',
    });
  });

  it('shows the unconfirmed line when success never becomes Pro', async () => {
    vi.useFakeTimers();
    try {
      window.history.replaceState(null, '', '/subscribed?billing=success');
      render(<SubscribedPage />);
      for (let i = 0; i < 20; i += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2000);
        });
        if (screen.queryByText(learnErrors.billing.checkoutUnconfirmed)) break;
      }
      expect(screen.getByText(learnErrors.billing.checkoutUnconfirmed)).toBeTruthy();
      expect(track).not.toHaveBeenCalledWith('purchase', expect.anything());
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves the unconfirmed line once a re-check finds the plan active', async () => {
    vi.useFakeTimers();
    try {
      storePendingPlanPurchaseAnalytics('pro', 'month', 'standard', 'usd', 'p1');
      window.history.replaceState(null, '', '/subscribed?billing=success');
      const view = render(<SubscribedPage />);
      for (let i = 0; i < 20; i += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2000);
        });
        if (screen.queryByText(learnErrors.billing.checkoutUnconfirmed)) break;
      }
      expect(screen.getByText(learnErrors.billing.checkoutUnconfirmed)).toBeTruthy();
      expect(track).not.toHaveBeenCalledWith('purchase', expect.anything());

      effectivePlanId = 'pro';
      subscriptionStatus = 'active';
      billingMe = { plan_id: 'pro' };
      fireEvent.click(screen.getByRole('button', { name: 'Re-check subscription status' }));
      view.rerender(<SubscribedPage />);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.queryByText(learnErrors.billing.checkoutUnconfirmed)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Re-check subscription status' })).toBeNull();
      // The sale the slow webhook confirmed is still counted, once.
      expect(track.mock.calls.filter(([name]) => name === 'purchase')).toEqual([
        [
          'purchase',
          { plan: 'pro:month', surface: 'subscribed', price_book: 'standard', currency: 'usd' },
        ],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('subscribedConfirmedBody', () => {
  it('names the catalog allowances, or none at all', () => {
    expect(subscribedConfirmedBody('500 hosted runs and 200 debug traces a day')).toBe(
      'Progress, notes, and plans now save to your account, with 500 hosted runs and 200 debug traces a day on the hosted runner. Your plan may take a moment to show on every screen.',
    );
    expect(subscribedConfirmedBody(null)).toBe(SUBSCRIBED_COPY.confirmedBody);
    expect(SUBSCRIBED_COPY.confirmedBody).not.toMatch(/\d/);
  });

  it('welcomes Pro with account saving, never a library or rooms it no longer gates', () => {
    const lines = [
      ...Object.values(SUBSCRIBED_COPY),
      subscribedConfirmedBody('100 hosted runs and 200 debug traces a day'),
    ].join(' ');
    expect(SUBSCRIBED_COPY.confirmedBody).toMatch(/save to your account/);
    expect(lines).not.toMatch(
      /complete problem library|full (problem )?library|rooms? (stays? )?open/i,
    );
    expect(lines).not.toMatch(/\btokens?\b|unlock/i);
  });
});
