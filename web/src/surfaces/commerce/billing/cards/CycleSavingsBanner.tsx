import { SparklesIcon } from 'lucide-react';
import { type BillingCycle } from './PlanCard';
import {
  CYCLE_LABELS,
  formatAmount,
  planCurrencyForCycle,
  yearlySavingPercent,
  type PricingPlan,
} from '../catalog/pricingCatalog';

/**
 * Highlights annual dollar/percentage savings, effective monthly cost, and
 * trial eligibility above or beside plan pricing cards.
 */
export function CycleSavingsBanner({
  paidPlan,
  activeCycle,
  trialEligible,
  regionalAccess,
}: {
  paidPlan: PricingPlan | undefined;
  activeCycle: BillingCycle;
  trialEligible?: boolean | undefined;
  regionalAccess?: boolean;
}) {
  if (!paidPlan || !paidPlan.priceConfirmed) return null;

  const monthlyCents = paidPlan.cyclePriceCents.month ?? paidPlan.priceCents;
  const yearlyCents = paidPlan.cyclePriceCents.year;
  const activePrice = paidPlan.cyclePriceCents[activeCycle];
  const trialDays = paidPlan.cycleTrialDays[activeCycle] ?? 0;
  const currency = planCurrencyForCycle(paidPlan, activeCycle);
  const comparisonCurrency = planCurrencyForCycle(paidPlan, 'month');
  const comparableYearly =
    planCurrencyForCycle(paidPlan, 'year') === comparisonCurrency ? yearlyCents : undefined;

  const savePct = comparableYearly ? yearlySavingPercent(monthlyCents, comparableYearly) : null;
  const annualSavingsCents =
    monthlyCents && comparableYearly ? Math.max(0, monthlyCents * 12 - comparableYearly) : 0;
  const effectiveMonthly = comparableYearly ? Math.round(comparableYearly / 12) : null;

  return (
    <div
      data-testid="cycle-savings-banner"
      className="flex flex-wrap items-center justify-between gap-2 min-w-0 rounded-lg border border-edge bg-panel2/60 px-4 py-2.5 text-xs tabular-nums text-ink2 [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <SparklesIcon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
        <span>
          <strong className="text-ink">{CYCLE_LABELS[activeCycle]}</strong>
          {activePrice !== undefined
            ? ` · ${formatAmount(activePrice, currency)}/${activeCycle}`
            : null}
          {activeCycle === 'year' && annualSavingsCents > 0 ? (
            <span className="ml-1.5 text-good font-semibold">
              Save {formatAmount(annualSavingsCents, currency)}/yr
              {savePct ? ` (${savePct}% off` : ''}
              {effectiveMonthly
                ? `${savePct ? ', ' : ' ('}${formatAmount(effectiveMonthly, currency)}/mo eq.)`
                : savePct
                  ? ')'
                  : ''}
            </span>
          ) : annualSavingsCents > 0 ? (
            <span className="ml-1.5 text-ink3">
              Yearly saves {formatAmount(annualSavingsCents, comparisonCurrency)}
              {savePct ? ` (${savePct}%)` : ''} compared with 12 monthly payments
            </span>
          ) : null}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[length:var(--fs-2xs)]">
        {regionalAccess ? (
          <span className="rounded-md border border-accent/40 bg-accent/10 px-2 py-0.5 font-semibold text-accent">
            Regional Access Pricing
          </span>
        ) : null}
        {trialDays > 0 && trialEligible === true ? (
          <span className="rounded-md border border-good/40 bg-good/10 px-2 py-0.5 font-semibold text-good">
            {trialDays}-day free trial eligible
          </span>
        ) : trialEligible === false ? (
          <span className="rounded-md border border-edge bg-panel px-2 py-0.5 text-ink3">
            Direct billing (trial previously used)
          </span>
        ) : null}
      </div>
    </div>
  );
}
