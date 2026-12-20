/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRO_FEATURES } from '@/lib/billing/proFeatures';
import { BillingUsagePage } from './BillingUsagePage';

const billing = vi.hoisted(() => ({
  meError: false,
  meHidden: false,
  effectivePlanId: 'free',
  includeMe: false,
  me: null as null,
  fullCatalog: null as unknown,
}));
const auth = vi.hoisted(() => ({
  profile: null as null | {
    plan_id?: string;
    subscription_status?: string;
    current_period_end?: string | null;
  },
}));

const shared = vi.hoisted(() => ({
  onOfferCheckoutEvent: null as
    null | ((offer: Record<string, unknown>, quantity: number, stage: string) => void),
}));
const ga4 = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics/ga4Ecommerce', () => ({ trackGa4Ecommerce: ga4 }));

vi.mock('@linearbits/shared/billing', () => ({
  BillingUsagePage: (props: {
    onOfferCheckoutEvent?: typeof shared.onOfferCheckoutEvent;
    fallbackPlan?: { planId: string; status?: string };
    includeMeter?: (key: string) => boolean;
    includePackOffer?: () => boolean;
    includeAddonOffer?: () => boolean;
    usageSummary?: ReactNode;
  }) => {
    shared.onOfferCheckoutEvent = props.onOfferCheckoutEvent ?? null;
    return (
      <div
        data-testid="shared-usage"
        data-plan={props.fallbackPlan?.planId ?? ''}
        data-status={props.fallbackPlan?.status ?? ''}
        data-tokens={String(props.includeMeter?.('learn_tokens'))}
        data-personalization={String(props.includeMeter?.('personalization'))}
        data-packs={String(props.includePackOffer?.())}
        data-addons={String(props.includeAddonOffer?.())}
      >
        {props.usageSummary}
      </div>
    );
  },
}));
vi.mock('@/hooks/useProRelease', () => ({
  useProRelease: () => ({
    settled: true,
    pagesOpen: true,
    entryOpen: () => true,
    featureOpen: ({ id }: { id: string }) => id !== 'certificates',
  }),
}));
vi.mock('@linearbits/shared/billing/api', () => ({
  fetchBillingUsage: vi.fn(async () => null),
}));
vi.mock('@/platform/api/billingValueApi', () => ({
  getBillingValueSummary: vi.fn().mockResolvedValue({ ok: false, status: 503, error: 'off' }),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe
      ? {
          meError: billing.meError,
          meHidden: billing.meHidden,
          effectivePlanId: billing.effectivePlanId,
          me: billing.me,
        }
      : {
          meError: billing.meError,
          meHidden: billing.meHidden,
          effectivePlanId: billing.effectivePlanId,
          fullCatalog: billing.fullCatalog,
        },
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: auth.profile }),
}));

describe('BillingUsagePage', () => {
  beforeEach(() => {
    billing.meError = false;
    billing.meHidden = false;
    billing.effectivePlanId = 'free';
    billing.includeMe = false;
    billing.me = null;
    billing.fullCatalog = null;
    auth.profile = null;
  });

  it('gives the shared page its allowance panels, so each limit is listed once', () => {
    render(<BillingUsagePage />);
    expect(screen.getAllByTestId('standing-limits-panel')).toHaveLength(1);
    expect(
      within(screen.getByTestId('shared-usage')).getByTestId('standing-limits-panel'),
    ).toBeTruthy();
  });

  it('navigates the plan comparison by keyboard and labels each preview', () => {
    render(<BillingUsagePage />);
    const tabs = within(screen.getByRole('tablist', { name: 'What Pro adds' })).getAllByRole('tab');
    const first = tabs[0]!;
    const last = tabs[tabs.length - 1]!;
    const panel = screen.getByRole('tabpanel');
    expect(first.getAttribute('aria-controls')).toBe(panel.id);
    expect(first.tabIndex).toBe(0);
    expect(last.tabIndex).toBe(-1);
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(last);
    expect(last.getAttribute('aria-selected')).toBe('true');
    expect(panel.getAttribute('aria-labelledby')).toBe(last.id);
    fireEvent.keyDown(last, { key: 'Home' });
    expect(document.activeElement).toBe(first);
    expect(first.getAttribute('aria-selected')).toBe('true');
  });

  it("reports an offer checkout in the offer currency's major units", () => {
    render(<BillingUsagePage />);
    shared.onOfferCheckoutEvent!(
      { id: 'pack-1', title: 'Pack', kind: 'pack', price_cents: 1500, currency: 'jpy' },
      2,
      'begin_checkout',
    );
    expect(ga4).toHaveBeenCalledWith(
      'begin_checkout',
      expect.objectContaining({
        currency: 'JPY',
        value: 3000,
        items: [expect.objectContaining({ price: 1500, quantity: 2 })],
      }),
    );
  });

  it('hides historical learning tokens and offers without claiming Free is Pro', () => {
    render(<BillingUsagePage />);
    const usage = screen.getByTestId('shared-usage');
    expect(usage.getAttribute('data-tokens')).toBe('false');
    expect(usage.getAttribute('data-personalization')).toBe('true');
    expect(usage.getAttribute('data-packs')).toBe('false');
    expect(usage.getAttribute('data-addons')).toBe('false');
    expect(screen.queryByTestId('pro-perks-card')).toBeNull();
  });

  it('shows only released Pro benefits to a confirmed Pro account', () => {
    billing.effectivePlanId = 'pro';
    render(<BillingUsagePage />);
    const perks = screen.getByTestId('pro-perks-card');
    expect(perks.textContent).toContain('Pro Active');
    for (const { id, title } of PRO_FEATURES) {
      if (id === 'certificates') expect(perks.textContent).not.toContain(title);
      else expect(perks.textContent).toContain(title);
    }
    expect(within(perks).getByRole('link', { name: 'Hosted runs' }).getAttribute('href')).toBe(
      '/pro/hosted-runs',
    );
    expect(perks.textContent).not.toMatch(/match deck|autopilot|monthly certificate/i);
    expect(perks.textContent).toContain('100 hosted runs a day, with verified submissions.');
    expect(perks.textContent).toContain('200 hosted traces a day');
    // Account saving is the lead Pro benefit; AI names its catalog allowance.
    const [firstPerk] = within(perks).getAllByRole('listitem');
    expect(firstPerk?.textContent).toContain('Account sync');
    expect(perks.textContent).toContain(
      '20 AI Coach requests a day, including AI review of your solution.',
    );
    expect(perks.textContent).toContain('Check my twist');
    expect(perks.textContent).not.toMatch(
      /full problem library|pro solutions|\btokens?\b|premium (problems|content)/i,
    );
  });

  it('states the run perk from the catalog allowances and their period', () => {
    billing.effectivePlanId = 'pro';
    billing.fullCatalog = {
      plans: [
        {
          id: 'pro',
          allowances: {
            sandbox_runs: { limit: 1000, period: 'week' },
            debug_traces: { limit: 100, period: 'week' },
          },
        },
      ],
    };
    render(<BillingUsagePage />);
    const perks = screen.getByTestId('pro-perks-card');
    expect(perks.textContent).toContain('1000 hosted runs a week');
    expect(perks.textContent).toContain('100 hosted traces a week');
    expect(perks.textContent).not.toMatch(/(runs|traces) a day/);
  });

  it('does not claim Pro from an expired profile plan', () => {
    billing.includeMe = true;
    auth.profile = { plan_id: 'pro', subscription_status: 'canceled' };
    render(<BillingUsagePage />);
    expect(screen.queryByTestId('pro-perks-card')).toBeNull();
  });

  it('does not reveal a held Pro plan while billing is hidden', () => {
    billing.meHidden = true;
    billing.effectivePlanId = 'pro';
    render(<BillingUsagePage />);
    expect(screen.queryByTestId('pro-perks-card')).toBeNull();
  });

  it('passes the profile plan while billing has not loaded', () => {
    billing.includeMe = true;
    auth.profile = { plan_id: 'pro', subscription_status: 'active' };
    render(<BillingUsagePage />);
    expect(screen.getByTestId('shared-usage').getAttribute('data-plan')).toBe('pro');
    expect(screen.getByTestId('shared-usage').getAttribute('data-status')).toBe('active');
  });

  it('passes the profile plan while billing could not be read', () => {
    billing.meError = true;
    auth.profile = { plan_id: 'pro', subscription_status: 'active' };
    render(<BillingUsagePage />);
    expect(screen.getByTestId('shared-usage').getAttribute('data-plan')).toBe('pro');
  });

  it('keeps the last billed plan while billing could not be re-read', () => {
    billing.meError = true;
    billing.effectivePlanId = 'pro';
    auth.profile = { plan_id: 'free', subscription_status: 'none' };
    render(<BillingUsagePage />);
    expect(screen.getByTestId('shared-usage').getAttribute('data-plan')).toBe('');
  });

  it('collapses and expands Pro perks persistently', () => {
    localStorage.removeItem('lb:billing-pro-perks');
    billing.effectivePlanId = 'pro';
    const first = render(<BillingUsagePage />);
    const toggle = screen.getByRole('button', { name: 'Collapse Pro perks' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(within(screen.getByTestId('pro-perks-card')).getByRole('list')).toBeTruthy();

    fireEvent.click(toggle);
    expect(localStorage.getItem('lb:billing-pro-perks')).toBe('0');
    expect(within(screen.getByTestId('pro-perks-card')).queryByRole('list')).toBeNull();

    first.unmount();
    cleanup();
    render(<BillingUsagePage />);
    expect(
      screen.getByRole('button', { name: 'Expand Pro perks' }).getAttribute('aria-expanded'),
    ).toBe('false');
    localStorage.removeItem('lb:billing-pro-perks');
  });
});
