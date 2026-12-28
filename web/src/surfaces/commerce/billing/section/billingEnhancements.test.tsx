/** @vitest-environment happy-dom */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CycleSavingsBanner } from '../cards/CycleSavingsBanner';
import { SubscriptionHealthCard } from './SubscriptionHealthCard';
import type { PricingPlan } from '../catalog/pricingCatalog';

afterEach(cleanup);

const PRO_PLAN: PricingPlan = {
  id: 'pro',
  name: 'Pro',
  description: 'Full access',
  priceCents: 1900,
  cyclePriceCents: { month: 1900, year: 14400 },
  cycleTrialDays: { month: 7, year: 7 },
  availableCycles: ['month', 'year'],
  currency: 'usd',
  priceConfirmed: true,
  priceBook: 'standard',
  adaptivePricing: true,
  automaticTax: true,
  trialDays: 7,
  highlight: true,
  features: [],
  cardFeatures: [],
  grants: () => true,
};

describe('Billing Learner enhancements', () => {
  it.each(['week', 'month'] as const)('names the monthly baseline when %s is selected', (cycle) => {
    render(
      <CycleSavingsBanner
        paidPlan={{
          ...PRO_PLAN,
          priceCents: 1700,
          availableCycles: ['week', 'month', 'year'],
          cyclePriceCents: { week: 700, month: 1700, year: 7900 },
        }}
        activeCycle={cycle}
      />,
    );
    const banner = screen.getByTestId('cycle-savings-banner');
    expect(banner.textContent).toContain(cycle === 'week' ? '$7/week' : '$17/month');
    expect(banner.textContent).toContain(
      'Yearly saves $125 (61%) compared with 12 monthly payments',
    );
  });

  it('shows annual dollar savings, effective monthly rate, and trial badge', () => {
    render(
      <CycleSavingsBanner
        paidPlan={PRO_PLAN}
        activeCycle="year"
        trialEligible={true}
        regionalAccess={true}
      />,
    );
    const banner = screen.getByTestId('cycle-savings-banner');
    expect(banner.textContent).toMatch(/Save \$84/);
    expect(banner.textContent).toMatch(/\$12(\.00)?\/mo eq\./);
    expect(banner.textContent).toContain('Regional Access Pricing');
    expect(banner.textContent).toContain('7-day free trial eligible');
  });

  it.each(['comp', 'canceled', 'unpaid', 'paused', 'incomplete', 'none', 'unknown'])(
    'avoids claiming a renewal for %s access',
    (status) => {
      render(
        <SubscriptionHealthCard
          planName="Pro"
          status={status}
          periodEnd={null}
          scheduledCancel={null}
        />,
      );
      expect(screen.queryByText(/auto-renews/)).toBeNull();
    },
  );

  it('displays renewal status without inventing a date for unreadable billing dates', () => {
    render(
      <SubscriptionHealthCard
        planName="Pro"
        status="active"
        periodEnd="bad-date"
        scheduledCancel={null}
      />,
    );
    expect(screen.getByText('Pro auto-renews')).toBeTruthy();
    expect(screen.getByText('Billing date unavailable')).toBeTruthy();
  });

  it('shows past-due dunning grace countdown and receipt shortcut on SubscriptionHealthCard', () => {
    const onUsage = vi.fn();
    const futureIso = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    render(
      <SubscriptionHealthCard
        planName="Pro"
        status="past_due"
        periodEnd={futureIso}
        scheduledCancel={null}
        pastDueGraceRemaining={9}
        onOpenUsage={onUsage}
      />,
    );
    const card = screen.getByTestId('subscription-health-card');
    expect(card.textContent).toContain('Pro payment past due');
    expect(card.textContent).toContain('9d grace window left');
    fireEvent.click(screen.getByRole('button', { name: /View receipts/i }));
    expect(onUsage).toHaveBeenCalledTimes(1);
  });
});
