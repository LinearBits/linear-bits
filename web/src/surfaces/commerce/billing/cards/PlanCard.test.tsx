/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PlanCard } from '../cards/PlanCard';
import { FREE_PROBLEM_COUNT_FALLBACK } from '../catalog/freeTierCopy';
import type { PricingPlan } from '../catalog/pricingCatalog';

function plan(overrides: Partial<PricingPlan> = {}): PricingPlan {
  const features = overrides.features ?? ['premium_content', 'plans', 'problem_scenes'];
  return {
    id: 'pro',
    name: 'Pro',
    description: 'Everything unlocked',
    // Live pricing: $7/wk · $17/mo · $79/yr (migration 179).
    priceCents: 1700,
    currency: 'usd',
    priceBook: 'standard',
    adaptivePricing: true,
    automaticTax: false,
    cyclePriceCents: { week: 700, month: 1700, year: 7900 },
    availableCycles: ['week', 'month', 'year'],
    trialDays: 0,
    // Mirrors the catalog: month and year carry the plan's trial, weekly never
    // does (a 7-day trial on a 7-day cycle is the whole first period free).
    cycleTrialDays: overrides.cycleTrialDays ?? {
      week: 0,
      month: overrides.trialDays ?? 0,
      year: overrides.trialDays ?? 0,
    },
    highlight: true,
    features,
    cardFeatures: overrides.cardFeatures ?? features,
    grants: (key: string) => features.includes(key),
    priceConfirmed: true,
    ...overrides,
  };
}

const labelFor = (key: string) => `Label:${key}`;

describe('PlanCard', () => {
  it('promises a tax line only when checkout adds tax', () => {
    const { rerender } = render(
      <PlanCard plan={plan()} cycle="month" labelFor={labelFor} onSelect={vi.fn()} />,
    );
    expect(screen.queryByText('Taxes calculated at checkout')).toBeNull();
    rerender(
      <PlanCard
        plan={plan({ automaticTax: true })}
        cycle="month"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText('Taxes calculated at checkout')).toBeTruthy();
  });

  it('lists every card feature — no truncation', () => {
    const features = Array.from({ length: 12 }, (_, i) => `feature_${i}`);
    render(
      <PlanCard
        plan={plan({ id: 'custom', features, cardFeatures: features })}
        cycle="month"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );

    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    // No PLAN_LEAD for unknown plan ids — bullets only.
    expect(items).toHaveLength(features.length);
    expect(items.at(-1)?.textContent).toBe('Label:feature_11');
  });

  it('offers a compact, informational comparison without duplicating the flow action', () => {
    const features = Array.from({ length: 8 }, (_, i) => `feature_${i}`);
    render(
      <PlanCard
        plan={plan({ id: 'free', name: 'Free', priceCents: 0, features, cardFeatures: features })}
        cycle="month"
        labelFor={labelFor}
        compact
        showAction={false}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole('article').getAttribute('data-compact')).toBe('true');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByText('Everything unlocked')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start free' })).toBeNull();
  });

  it('leads the free card with the current public catalog promise', () => {
    render(
      <PlanCard
        plan={plan({ id: 'free', name: 'Free', priceCents: 0 })}
        cycle="month"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getAllByRole('listitem')[0]?.textContent).toBe(
      `${FREE_PROBLEM_COUNT_FALLBACK} free Easy problems with lessons and Memory Rooms`,
    );
    expect(screen.getByText('Forever free')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start free' })).toBeTruthy();
  });

  it('leads Pro with the Free-plus framing', () => {
    render(<PlanCard plan={plan()} cycle="month" labelFor={labelFor} onSelect={vi.fn()} />);

    expect(screen.getAllByRole('listitem')[0]?.textContent).toBe('Everything in Free, plus');
    expect(screen.getByText('Billed monthly · cancel anytime')).toBeTruthy();
  });

  it('switches to the annual price and explains the saving', () => {
    render(<PlanCard plan={plan()} cycle="year" labelFor={labelFor} onSelect={vi.fn()} />);

    // The struck-through figure is the same twelve months at the catalog's own
    // monthly price (12 × $17), never an invented list price — and it is read
    // out as exactly that.
    expect(screen.queryByText('$228')).toBeNull();
    const was = screen.getByText(/\$204/);
    expect(was.tagName).toBe('S');
    expect(was.textContent).toBe('Same twelve months paid monthly: $204');
    expect(screen.getByText('$79')).toBeTruthy();
    expect(screen.getByText('/yr')).toBeTruthy();
    expect(screen.getByText('Save 61%')).toBeTruthy();
    expect(screen.getByText('$6.58/mo billed yearly · save 61%')).toBeTruthy();
    expect(screen.getByText('Saves $125 vs monthly')).toBeTruthy();
  });

  it('never strikes a comparison price when yearly is not cheaper', () => {
    render(
      <PlanCard
        plan={plan({ cyclePriceCents: { month: 500, year: 6000 } })}
        cycle="year"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByText(/paid monthly/)).toBeNull();
    expect(screen.queryByText(/vs monthly/)).toBeNull();
    expect(screen.queryByText(/^Save \d+%$/)).toBeNull();
  });

  it('lists only what the plan grants, with the free note under it', () => {
    render(
      <PlanCard
        plan={plan({
          id: 'free',
          name: 'Free',
          priceCents: 0,
          features: ['plans'],
          cardFeatures: ['plans', 'premium_content'],
        })}
        cycle="month"
        labelFor={labelFor}
        freeNote="Your plans save in this browser."
        onSelect={vi.fn()}
      />,
    );
    const items = screen.getAllByRole('listitem');
    // lead + the one granted bullet; a key the plan does not grant never shows.
    expect(items.map((li) => li.textContent)).toEqual([
      `${FREE_PROBLEM_COUNT_FALLBACK} free Easy problems with lessons and Memory Rooms`,
      'Label:plans',
    ]);
    expect(screen.queryByText(/premium_content/)).toBeNull();
    expect(screen.getByText('Your plans save in this browser.')).toBeTruthy();
  });

  // Weekly is the default cycle: it is sold as one week, never restated as a
  // monthly rate, and never inherits monthly's suffix, badge, or trial.
  it('prices the weekly cycle in weeks, not months', () => {
    render(<PlanCard plan={plan()} cycle="week" labelFor={labelFor} onSelect={vi.fn()} />);

    expect(screen.getByText('$7')).toBeTruthy();
    expect(screen.getByText('/wk')).toBeTruthy();
    expect(screen.getByText('Weekly')).toBeTruthy();
    expect(screen.queryByText('Monthly')).toBeNull();
    expect(screen.getByText('Billed weekly · cancel anytime')).toBeTruthy();
    expect(screen.queryByText(/\/mo billed weekly/)).toBeNull();
    expect(screen.queryByText('Billed monthly · cancel anytime')).toBeNull();
  });

  it('does not promise the monthly trial on a weekly card', () => {
    render(
      <PlanCard
        plan={plan({ trialDays: 7 })}
        cycle="week"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.queryByText(/free trial/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Become Pro weekly' })).toBeTruthy();
  });

  it('keeps the monthly price when the plan has no annual row', () => {
    render(
      <PlanCard
        plan={plan({
          // "No annual row" is now the absence of a year price, not a null field.
          cyclePriceCents: { month: 1700 },
          availableCycles: ['month'],
        })}
        cycle="year"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('$17')).toBeTruthy();
    expect(screen.getByText('/mo')).toBeTruthy();
  });

  it('marks the active subscription instead of offering it again', () => {
    const onSelect = vi.fn();
    const onManage = vi.fn();
    render(
      <PlanCard
        plan={plan()}
        cycle="month"
        labelFor={labelFor}
        isCurrent
        onSelect={onSelect}
        onManage={onManage}
      />,
    );

    expect(screen.getByRole('button', { name: 'Your current plan' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getByRole('article').getAttribute('data-current')).toBe('true');
    expect(screen.getByRole('article').getAttribute('data-featured')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Manage billing' }));
    expect(onManage).toHaveBeenCalledOnce();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('marks a cadence-unknown active tier without claiming the public price is its rate', () => {
    const onManage = vi.fn();
    render(
      <PlanCard
        plan={plan()}
        cycle="year"
        labelFor={labelFor}
        isPlanActive
        onSelect={vi.fn()}
        onManage={onManage}
      />,
    );

    expect(screen.getByRole('button', { name: 'Plan active' })).toHaveProperty('disabled', true);
    expect(screen.getAllByText('Plan active')).toHaveLength(2);
    expect(
      screen.getByText('Public price shown — check billing for your rate and cadence.'),
    ).toBeTruthy();
    expect(screen.getByText('$79')).toBeTruthy();
    // "Recommended" yields to the current-plan badge so both Pro cards match.
    expect(screen.queryByText('Recommended')).toBeNull();
    expect(screen.getByRole('article').getAttribute('data-featured')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Manage billing' }));
    expect(onManage).toHaveBeenCalledOnce();
  });

  it('disables paid checkout only when the catalog says it is off', () => {
    const { rerender } = render(
      <PlanCard plan={plan()} cycle="month" labelFor={labelFor} onSelect={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Become Pro' })).toHaveProperty('disabled', false);

    rerender(
      <PlanCard
        plan={plan()}
        cycle="month"
        labelFor={labelFor}
        checkoutDisabled
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Become Pro' })).toHaveProperty('disabled', true);
  });

  it('does not quote or sell a bundled fallback price as live', () => {
    render(
      <PlanCard
        plan={plan({ priceConfirmed: false })}
        cycle="month"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('Live price unavailable')).toBeTruthy();
    expect(screen.queryByText('$17')).toBeNull();
    expect(screen.getByRole('button', { name: 'Checkout unavailable' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('shows progress while checkout is opening', () => {
    render(<PlanCard plan={plan()} cycle="month" labelFor={labelFor} busy onSelect={vi.fn()} />);

    const cta = screen.getByRole('button', { name: 'Opening checkout…' });
    expect(cta).toHaveProperty('disabled', true);
  });

  it('labels the yearly CTA so monthly and yearly can share one view', () => {
    render(<PlanCard plan={plan()} cycle="year" featured labelFor={labelFor} onSelect={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Become Pro yearly' })).toBeTruthy();
    expect(screen.getByText('Recommended')).toBeTruthy();
    expect(screen.queryByText('Monthly')).toBeNull();
  });

  it('sells the trial with per-cycle labels and the new-members caveat', () => {
    const { rerender } = render(
      <PlanCard
        plan={plan({ trialDays: 7 })}
        cycle="month"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Try Pro free for 7 days' })).toBeTruthy();
    // Checkout only grants the trial to first-time subscribers, so the card
    // copy must scope the promise instead of promising it to everyone.
    expect(screen.getByText(/free trial for new members/i)).toBeTruthy();

    // Monthly and yearly Pro sit side by side — identical trial CTAs would be
    // indistinguishable to assistive tech.
    rerender(
      <PlanCard
        plan={plan({ trialDays: 7 })}
        cycle="year"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Try Pro yearly free for 7 days' })).toBeTruthy();
  });

  it('turns the CTA into "Start free month" while a promo code covers the card', () => {
    const { rerender } = render(
      <PlanCard
        plan={plan({ trialDays: 7 })}
        cycle="month"
        labelFor={labelFor}
        promoTrial={{ code: 'FREEMONTH', trialDays: 30 }}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Start free month' })).toBeTruthy();
    expect(screen.getByTestId('pcard-promo-note').textContent).toMatch(
      /^FREEMONTH: \$0 today, then \$17\/mo from .+ · card required, cancel anytime$/,
    );
    // The code's terms replace the plan trial's, never stack beside them.
    expect(screen.queryByText(/free trial for new members/i)).toBeNull();

    rerender(
      <PlanCard
        plan={plan()}
        cycle="year"
        labelFor={labelFor}
        promoTrial={{ code: 'FREEMONTH', trialDays: 30 }}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Start free month, then yearly' })).toBeTruthy();

    // The plan the member already holds is never sold again, code or not.
    rerender(
      <PlanCard
        plan={plan()}
        cycle="month"
        labelFor={labelFor}
        isCurrent
        promoTrial={{ code: 'FREEMONTH', trialDays: 30 }}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('pcard-promo-note')).toBeNull();
  });

  it('uses the singular for a one-day trial', () => {
    render(
      <PlanCard
        plan={plan({ trialDays: 1 })}
        cycle="month"
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Try Pro free for 1 day' })).toBeTruthy();
  });

  it('badges the monthly card without featuring it', () => {
    render(
      <PlanCard
        plan={plan()}
        cycle="month"
        featured={false}
        labelFor={labelFor}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('Monthly')).toBeTruthy();
    expect(screen.queryByText('Recommended')).toBeNull();
    expect(screen.getByRole('button', { name: 'Become Pro' })).toBeTruthy();
  });

  it('labels an included staff plan without selling it', () => {
    const onSelect = vi.fn();
    render(
      <PlanCard
        plan={plan()}
        cycle="month"
        labelFor={labelFor}
        accessIncluded
        onSelect={onSelect}
      />,
    );
    const cta = screen.getByRole('button', { name: 'Included with this account' });
    expect(cta).toHaveProperty('disabled', true);
    fireEvent.click(cta);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.queryByText('Your plan')).toBeNull();
  });

  it('labels the lower regional book without changing the Pro benefits', () => {
    const access = plan({
      priceCents: 600,
      priceBook: 'access',
      cyclePriceCents: { week: 200, month: 600, year: 3000 },
    });
    render(<PlanCard plan={access} cycle="month" labelFor={labelFor} onSelect={() => {}} />);

    expect(screen.getByText('Regional Access pricing')).toBeTruthy();
    expect(screen.getByText('$6')).toBeTruthy();
    expect(screen.getByText('Label:premium_content')).toBeTruthy();
  });
});
