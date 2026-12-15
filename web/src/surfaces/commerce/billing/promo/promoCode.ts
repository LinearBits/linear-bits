import type { BillingInterval } from '@linearbits/shared/billing/types';

/** A promo the server accepted, reduced to what the pricing surfaces render. */
export interface AppliedPromo {
  code: string;
  trialDays: number;
  /** "First month free" — the server's own wording. */
  headline: string;
  description: string;
  /** Plans and cycles the code works on; empty means the server named none (all). */
  planIds: readonly string[];
  intervals: readonly BillingInterval[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

const INTERVAL_NOUN: Record<BillingInterval, string> = {
  week: 'weekly',
  month: 'monthly',
  year: 'yearly',
};

/** Whether `promo` applies to this plan on this cycle. */
export function promoAppliesTo(
  promo: AppliedPromo | null | undefined,
  planId: string,
  interval: BillingInterval,
): boolean {
  if (!promo) return false;
  if (promo.planIds.length && !promo.planIds.includes(planId)) return false;
  return !promo.intervals.length || promo.intervals.includes(interval);
}

/** "monthly and yearly" — the cycles a code works on, for the not-this-cycle note. */
export function promoIntervalsPhrase(promo: AppliedPromo): string {
  const words = promo.intervals.map((interval) => INTERVAL_NOUN[interval]);
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The day the first charge lands: today plus the trial. */
export function promoRenewalDate(trialDays: number, now: number = Date.now()): string {
  return new Date(now + trialDays * DAY_MS).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** "free month" / "2 free weeks" / "free week" / "10 free days". */
function trialNoun(trialDays: number): string {
  if (trialDays >= 28 && trialDays <= 31) return 'free month';
  if (trialDays === 7) return 'free week';
  if (trialDays % 7 === 0 && trialDays <= 56) return `${trialDays / 7} free weeks`;
  return `${trialDays} free ${trialDays === 1 ? 'day' : 'days'}`;
}

/**
 * Plan-card CTA while a code applies: "Start free month". A non-monthly card
 * names its cycle so two cards never share one accessible name.
 */
export function promoCtaLabel(trialDays: number, cycleWord = ''): string {
  const base = `Start ${trialNoun(trialDays)}`;
  return cycleWord ? `${base}, then ${cycleWord}` : base;
}

export function promoSummary(promo: AppliedPromo, zeroToday: string, now?: number): string {
  return `${promo.code} · ${promo.headline} — card required, ${zeroToday} today, renews ${promoRenewalDate(
    promo.trialDays,
    now,
  )} unless you cancel`;
}
