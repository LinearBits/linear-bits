import { isBillingInterval } from '@linearbits/shared/billing/types';
import type { BillingCycle } from '../cards/PlanCard';
import type { FreeTierCopy } from '../catalog/freeTierCopy';
import {
  checkoutCurrencyNotice,
  formatAmount,
  isRegionalAccessPricing,
  planCurrencyForCycle,
  yearlySavingPercent,
  type PricingModel,
  type PricingPlan,
} from '../catalog/pricingCatalog';

/**
 * The cycle answer quotes real prices, so it is built from the live catalog
 * rather than written out. A hardcoded number here survived two repricings and
 * went out as JSON-LD both times.
 */
function cycleAnswer(plan: PricingPlan | undefined): string {
  if (!plan) return 'Same Pro access on every cycle. Switch or cancel anytime from your profile.';
  const { week: weeklyCents, month: monthlyCents, year: yearlyCents } = plan.cyclePriceCents;
  const yearlyCurrency = planCurrencyForCycle(plan, 'year');
  const parts: string[] = [];
  if (weeklyCents) {
    parts.push(
      `Weekly is ${formatAmount(weeklyCents, planCurrencyForCycle(plan, 'week'))}/week, renewing week to week.`,
    );
  }
  if (monthlyCents && yearlyCents && planCurrencyForCycle(plan, 'month') === yearlyCurrency) {
    const saved = yearlySavingPercent(monthlyCents, yearlyCents);
    parts.push(
      `Yearly Pro is ${formatAmount(yearlyCents, yearlyCurrency)}/year against ${formatAmount(monthlyCents * 12, yearlyCurrency)} paid monthly${
        saved ? ` — ${saved}% less` : ''
      }.`,
    );
  } else if (yearlyCents) {
    parts.push(`Yearly Pro is ${formatAmount(yearlyCents, yearlyCurrency)}/year, billed once.`);
  }
  parts.push('Same Pro access on every cycle. Switch or cancel anytime from your profile.');
  return parts.join(' ');
}

export function faqEntries(
  copy: FreeTierCopy,
  plan: PricingPlan | undefined,
  model: Pick<PricingModel, 'pricingContext'>,
) {
  const regionalAccess = isRegionalAccessPricing(model);
  return [
    {
      q: 'What does a free account get?',
      a: copy.faqAnswer,
    },
    {
      q: 'What does Pro add?',
      // Read from the same resolved policy as the answer above it. The two used
      // to be written out separately and stated opposite free-tier rules — and
      // this FAQ ships as schema.org JSON-LD, so an answer engine repeated
      // whichever it read first.
      a: copy.proBlurb,
    },
    {
      q: 'Which billing cycle should I pick?',
      a: cycleAnswer(plan),
    },
    // Only a viewer the API actually placed on the Access book is told about
    // it: a promise of automatic regional prices is false wherever no trusted
    // edge states the visitor's country.
    ...(regionalAccess
      ? [
          {
            q: 'How does Regional Access pricing work?',
            a: 'You are seeing Regional Access pricing based on your current trusted location. It includes the same Pro benefits and has no trial. Prices are shown in USD; the final local amount is shown by Stripe at checkout where supported (USD otherwise).',
          },
        ]
      : []),
    {
      q: 'Can I switch or cancel later?',
      a: 'Yes. Manage the subscription any time from the billing portal in your profile — that is also where you move between billing cycles.',
    },
    {
      q: 'What happens to my work if I cancel?',
      a: 'What you saved to your account stays there. On Free, new progress, notes, and plans are kept in this browser, and Pro syncs them again when you come back. Free Canvas allowances apply to new active boards and guest admission.',
    },
    {
      q: 'How is payment handled?',
      a: `Checkout and billing run on Stripe. We never see or store your card details. ${checkoutCurrencyNotice(model)} We do not show estimated exchange rates.`,
    },
  ] as const;
}

/**
 * `?cycle=week|month|year` pre-selects the toggle, so a campaign link or a
 * support reply can land a visitor on the cycle it talks about. Anything else
 * (or no window) yields null and the catalog default applies.
 */
export function cycleFromUrl(): BillingCycle | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('cycle');
  if (isBillingInterval(raw)) return raw;
  // Day-5 weekly → year offer from the onboarding drip.
  return params.get('offer') === 'year' ? 'year' : null;
}

export function yearOfferFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('offer') === 'year';
}

/** ISO 8601 period per cycle, for schema.org `billingDuration`. */
export const BILLING_DURATION: Record<BillingCycle, string> = {
  week: 'P1W',
  month: 'P1M',
  year: 'P1Y',
};

/** Cycle noun used in the structured-data offer name ("Pro (yearly)"). */
export const CYCLE_NOUN: Record<BillingCycle, string> = {
  week: 'weekly',
  month: 'monthly',
  year: 'yearly',
};
