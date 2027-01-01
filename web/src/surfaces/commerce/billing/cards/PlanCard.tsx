import { ArrowRightIcon, CheckIcon, Loader2Icon } from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import type { BillingInterval } from '@linearbits/shared/billing/types';
import {
  CYCLE_LABELS,
  CYCLE_SUFFIX,
  formatAmount,
  cycleNote,
  planCurrencyForCycle,
  yearlySavingPercent,
  type PricingPlan,
} from '../catalog/pricingCatalog';
import './planCards.css';
import {
  useFreeTierCopy,
  type FreeTierCopy,
} from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { STAFF_INCLUDED_CTA } from '@/store/billing/staffAccess';
import { promoCtaLabel, promoRenewalDate } from '../promo/promoCode';

/**
 * Billing cycle a card is priced on. Widened from month-vs-year: cycles are
 * rows in billing.plan_prices now, not a boolean.
 */
export type BillingCycle = BillingInterval;

/** Cycle word used in accessible CTA labels ("Become Pro yearly"). */
const CYCLE_WORD: Record<BillingCycle, string> = {
  week: 'weekly',
  month: '',
  year: 'yearly',
};

/** The Pro bullets (account saving first) say what it adds; the lead says what it keeps. */
function planLead(planId: string, copy: FreeTierCopy): string | undefined {
  if (planId === 'free') return copy.freeLead;
  if (planId === 'pro') return 'Everything in Free, plus';
  return undefined;
}

export function PlanCard({
  plan,
  cycle,
  labelFor,
  isCurrent = false,
  isPlanActive = false,
  busy = false,
  checkoutDisabled = false,
  featured,
  freeNote,
  compact = false,
  showAction = true,
  accessIncluded = false,
  freeActionLabel,
  freeActionDisabled = false,
  promoTrial = null,
  trialEligible,
  onSelect,
  onManage,
}: {
  plan: PricingPlan;
  cycle: BillingCycle;
  /** Entitlement key → public label, from the catalog. */
  labelFor: (key: string) => string;
  isCurrent?: boolean;
  /**
   * Tier is held but billing cadence and rate are unknown. Styled like
   * {@link isCurrent}, but copy identifies the displayed price as public rather
   * than claiming it is the subscriber's current billing arrangement.
   */
  isPlanActive?: boolean;
  busy?: boolean;
  /** True when checkout is disabled by the live catalog or its fallback guard. */
  checkoutDisabled?: boolean;
  /** Override `plan.highlight` when monthly + yearly Pro share one view. */
  featured?: boolean;
  /** Condensed comparison for narrow decision surfaces such as onboarding. */
  compact?: boolean;
  /** Keep an informational card without duplicating a surrounding flow action. */
  showAction?: boolean;
  /**
   * Viewer already holds this tier without a paid membership (platform admin).
   * The CTA is disabled and never says "Become Pro" or "Your plan".
   */
  accessIncluded?: boolean;
  /**
   * Overrides the free card's "Start free" action label. A member with a live
   * billing relationship is routed to the Stripe portal when they pick Free —
   * which is correct, but "Start free" described none of it.
   */
  freeActionLabel?: string;
  /** The free card states what happens rather than offering a step (a gift that lapses on its own). */
  freeActionDisabled?: boolean;
  /**
   * An applied promo code that covers this plan on this cycle: checkout opens
   * as a card-required trial, so the CTA reads "Start free month".
   */
  promoTrial?: { code: string; trialDays: number } | null;
  /** Whether the viewer is eligible for a free trial (`false` suppresses trial CTA/copy). */
  trialEligible?: boolean | undefined;
  /**
   * One line under a card's own bullets (the Free card's run meter and where
   * unsaved work lives). A card lists only what its plan grants — never the
   * next tier's features greyed out, which read as items of this plan.
   */
  freeNote?: string;
  onSelect: (plan: PricingPlan) => void;
  onManage?: () => void;
}) {
  const free = plan.priceCents <= 0;
  const pricePending = !free && !plan.priceConfirmed;
  const monthlyCents = plan.cyclePriceCents.month ?? plan.priceCents;
  // Resolve the cycle BEFORE the price. A card asked for a cycle this plan does
  // not sell falls back to monthly, and the label has to fall back with it —
  // pricing the monthly amount but still saying "billed yearly" would render
  // "$0.42/mo billed yearly · save 92%".
  const effectiveCycle: BillingCycle = plan.cyclePriceCents[cycle] ? cycle : 'month';
  const price = plan.cyclePriceCents[effectiveCycle] ?? plan.priceCents;
  const currency = planCurrencyForCycle(plan, effectiveCycle);
  const comparableMonthly = planCurrencyForCycle(plan, 'month') === currency ? monthlyCents : 0;
  const annual = effectiveCycle === 'year' ? (plan.cyclePriceCents.year ?? null) : null;
  const note =
    effectiveCycle === 'month'
      ? null
      : cycleNote(effectiveCycle, price, comparableMonthly, currency);
  const savePercent =
    effectiveCycle === 'year' && annual ? yearlySavingPercent(comparableMonthly, annual) : null;
  // The struck-through figure is the SAME twelve months paid monthly — the
  // catalog's own monthly price × 12, never an invented list price — and it
  // only appears while yearly is genuinely cheaper than that.
  const monthlyForYearCents = savePercent && annual ? monthlyCents * 12 : null;
  const yearlySavedCents =
    monthlyForYearCents && annual && monthlyForYearCents > annual
      ? monthlyForYearCents - annual
      : null;
  const lead = planLead(plan.id, useFreeTierCopy());
  const bullets = plan.cardFeatures.length ? plan.cardFeatures : plan.features;
  // A card lists only what its plan grants, even if a caller passes extra keys.
  const visibleBullets = (compact ? bullets.slice(0, 3) : bullets).filter((key) =>
    plan.grants(key),
  );
  const isFeatured = featured ?? plan.highlight;
  // Per-cycle trial: weekly is 0 in the catalog, and promising a trial the
  // weekly checkout will not grant is a promise the card cannot keep.
  const trialDays =
    trialEligible === false ? 0 : (plan.cycleTrialDays[effectiveCycle] ?? plan.trialDays);
  // Current and cadence-unknown active share the same badge and CTA — not the
  // featured chrome. Featured styling made Pro look like a different card from
  // Free, which is the mismatch subscribers kept seeing.
  const held = isCurrent || isPlanActive;
  const cadenceUnknown = isPlanActive && !isCurrent;
  // Cards for different cycles sit behind one toggle but share a plan name, so
  // the cycle has to reach the accessible label or they are indistinguishable.
  const cycleWord = free ? '' : CYCLE_WORD[effectiveCycle];
  const promo =
    !accessIncluded && !free && !pricePending && !held && promoTrial && promoTrial.trialDays > 0
      ? promoTrial
      : null;
  const trial = !promo && !accessIncluded && !free && !pricePending && !held && trialDays > 0;
  // Trial labels keep the plan/cycle words: monthly and yearly Pro sit side by
  // side, and identical "start free trial" buttons are indistinguishable to AT.
  const ctaLabel = accessIncluded
    ? STAFF_INCLUDED_CTA
    : free
      ? (freeActionLabel ?? 'Start free')
      : pricePending
        ? 'Checkout unavailable'
        : busy
          ? 'Opening checkout…'
          : promo
            ? promoCtaLabel(promo.trialDays, cycleWord)
            : trial
              ? cycleWord
                ? `Try ${plan.name} ${cycleWord} free for ${trialDays} ${plural(trialDays, 'day')}`
                : `Try ${plan.name} free for ${trialDays} ${plural(trialDays, 'day')}`
              : cycleWord
                ? `Become ${plan.name} ${cycleWord}`
                : `Become ${plan.name}`;

  return (
    <article
      className="pcard"
      data-plan={plan.id}
      data-cycle={free ? undefined : effectiveCycle}
      data-featured={isFeatured && !held && !accessIncluded ? 'true' : undefined}
      data-current={held ? 'true' : undefined}
      data-compact={compact ? 'true' : undefined}
    >
      {isFeatured && !held && !accessIncluded ? (
        <span className="pcard__tag">Recommended</span>
      ) : null}
      <div className="pcard__top">
        <span className="pcard__name">{plan.name}</span>
        <div className="pcard__badges">
          {/* Names the cycle when nothing else does. The save badge already
              carries "yearly" implicitly, so the two never stack. */}
          {!free && !pricePending && !savePercent ? (
            <span className="pcard__badge">{CYCLE_LABELS[effectiveCycle]}</span>
          ) : null}
          {!free && !pricePending && plan.priceBook === 'access' ? (
            <span className="pcard__badge">Regional Access pricing</span>
          ) : null}
          {!pricePending && savePercent ? (
            <span className="pcard__badge pcard__badge--save">Save {savePercent}%</span>
          ) : null}
          {held ? (
            <span className="pcard__badge pcard__badge--current">
              {cadenceUnknown ? 'Plan active' : 'Your plan'}
            </span>
          ) : null}
        </div>
      </div>

      <p className="pcard__price">
        {pricePending ? (
          <strong className="pcard__price-unavailable">Live price unavailable</strong>
        ) : price > 0 ? (
          <>
            <strong>{formatAmount(price, currency)}</strong>
            <small>{CYCLE_SUFFIX[effectiveCycle]}</small>
            {monthlyForYearCents ? (
              <s className="pcard__was">
                <span className="sr-only">Same twelve months paid monthly: </span>
                {formatAmount(monthlyForYearCents, currency)}
              </s>
            ) : null}
          </>
        ) : (
          // The plan name already says "Free"; the price states the amount.
          <strong>{formatAmount(0, currency)}</strong>
        )}
      </p>
      {!pricePending && note ? <p className="pcard__note">{note}</p> : null}
      {!pricePending && !free && effectiveCycle === 'month' ? (
        <p className="pcard__note pcard__note--muted">Billed monthly · cancel anytime</p>
      ) : null}
      {free ? <p className="pcard__note pcard__note--muted">Forever free</p> : null}
      {trial ? (
        // Checkout only grants the trial to first-time subscribers, so the card
        // must not promise it unconditionally.
        <p className="pcard__note pcard__note--muted">
          {trialDays}-day free trial for new members · card required, cancel anytime
        </p>
      ) : null}
      {promo ? (
        <p className="pcard__note pcard__note--promo" data-testid="pcard-promo-note">
          {promo.code}: {formatAmount(0, currency)} today, then {formatAmount(price, currency)}
          {CYCLE_SUFFIX[effectiveCycle]} from {promoRenewalDate(promo.trialDays)} · card required,
          cancel anytime
        </p>
      ) : null}
      {cadenceUnknown && !free ? (
        <p className="pcard__note">Public price shown — check billing for your rate and cadence.</p>
      ) : held && !free ? (
        <p className="pcard__note">Active on your account</p>
      ) : null}
      {!free && !pricePending && plan.automaticTax ? (
        <p className="pcard__note pcard__note--tax text-[length:var(--fs-tight)] opacity-70">
          Taxes calculated at checkout
        </p>
      ) : null}
      {!pricePending && yearlySavedCents ? (
        <p className="pcard__cycnote">
          <span aria-hidden>✦ </span>
          Saves {formatAmount(yearlySavedCents, currency)} vs monthly
        </p>
      ) : null}

      {/* No description paragraph: it restated the bullets below it. The
          catalog description still feeds structured data on /pricing. */}
      <ul className="pcard__features">
        {lead ? (
          <li className="pcard__lead">
            <CheckIcon aria-hidden />
            {free &&
            visibleBullets.includes('premium_content') &&
            labelFor('premium_content').startsWith('Full problem library')
              ? `${labelFor('premium_content')}, lessons & Memory Rooms`
              : lead}
          </li>
        ) : null}
        {visibleBullets
          .filter(
            (key) =>
              !(
                free &&
                lead &&
                key === 'premium_content' &&
                labelFor(key).startsWith('Full problem library')
              ),
          )
          .map((key) => (
            <li key={key}>
              <CheckIcon aria-hidden />
              {labelFor(key)}
            </li>
          ))}
      </ul>
      {freeNote && !compact ? <p className="pcard__offnote">{freeNote}</p> : null}

      {showAction ? (
        <button
          tabIndex={
            busy ||
            held ||
            accessIncluded ||
            pricePending ||
            (!free && checkoutDisabled) ||
            (free && freeActionDisabled)
              ? -1
              : 0
          }
          type="button"
          onClick={() => onSelect(plan)}
          disabled={
            busy ||
            held ||
            accessIncluded ||
            pricePending ||
            (!free && checkoutDisabled) ||
            (free && freeActionDisabled)
          }
          className="pcard__cta"
        >
          {busy ? <Loader2Icon className="pcard__spin" aria-hidden /> : null}
          {/* The visible text is the accessible name — no aria-label to drift from it. */}
          <span>{held ? (cadenceUnknown ? 'Plan active' : 'Your current plan') : ctaLabel}</span>
          {!busy && !held && !accessIncluded && !pricePending && !(free && freeActionDisabled) ? (
            <ArrowRightIcon aria-hidden />
          ) : null}
        </button>
      ) : null}

      {showAction && held && onManage ? (
        <button tabIndex={0} type="button" onClick={onManage} className="pcard__manage">
          Manage billing
        </button>
      ) : null}
    </article>
  );
}
