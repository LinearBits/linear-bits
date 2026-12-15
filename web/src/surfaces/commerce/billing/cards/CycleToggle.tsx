import {
  CYCLE_LABELS,
  cycleHint,
  formatAmount,
  monthlySavingPercent,
  yearlySavingPercent,
} from '../catalog/pricingCatalog';
import type { BillingCycle } from './PlanCard';
import './cycleToggle.css';

/**
 * Cycle selector above the paid plan card.
 *
 * Replaces the old one-card-per-cycle layout. Three cycles rendered as
 * three cards (plus Free) reads as a pricing supermarket, which is the opposite
 * of the premium positioning; one card behind a toggle keeps the page to two.
 *
 * Weekly sits first and is the default on every pricing surface (see
 * `defaultCycle`): one week is the lowest commitment. While a `?promo=` code is
 * parked the surfaces open on monthly instead, because promo codes do not cover
 * weekly. Monthly and yearly follow with their computed savings badges.
 */
export function CycleToggle({
  cycles,
  value,
  monthlyCents,
  priceFor,
  onChange,
  hint,
  currency = 'usd',
  currencyFor = () => currency,
}: {
  cycles: BillingCycle[];
  value: BillingCycle;
  /** Monthly price, for the per-month comparison under each segment. */
  monthlyCents: number;
  priceFor: (cycle: BillingCycle) => number | undefined;
  onChange: (cycle: BillingCycle) => void;
  currency?: string;
  currencyFor?: (cycle: BillingCycle) => string;
  /**
   * Replaces the default line beside the pill (`cycleHint`). The plan card
   * already prints the cycle's billing note, so the default says why to pick
   * the cycle rather than repeating it; pass "" to show no line at all.
   */
  hint?: string | null;
}) {
  // One cycle is not a choice — rendering a single-segment toggle is noise.
  if (cycles.length < 2) return null;

  // The cycles that actually render — arrow keys walk this list.
  const sold = cycles.filter((cycle) => Boolean(priceFor(cycle)));
  // Clamp to a rendered cycle: `cycles` is the union across paid plans while
  // `priceFor` reads one plan, so `value` can name a cycle with no radio. Left
  // unclamped every radio was tabIndex -1 and the group fell out of Tab order.
  const current = sold.includes(value) ? value : sold[0];
  if (!current) return null;
  const yearly = priceFor('year');
  const monthlyCurrency = currencyFor('month');
  const comparableYearly = currencyFor('year') === monthlyCurrency ? yearly : undefined;
  const note = hint ?? cycleHint(current, monthlyCents, comparableYearly);
  // Computed from the live prices, so the tag can never outlive a repricing.
  const yearlySave = comparableYearly ? yearlySavingPercent(monthlyCents, comparableYearly) : null;
  const weekly = priceFor('week');
  // Optics only — stated against the weekly rate stretched across a month,
  // the same "not what anyone actually pays" comparison the yearly tag uses.
  const monthlySave =
    weekly && currencyFor('week') === monthlyCurrency
      ? monthlySavingPercent(weekly, monthlyCents)
      : null;

  return (
    <div className="cycle-toggle">
      <div
        className="cycle-toggle__track"
        role="radiogroup"
        aria-label="Billing cycle"
        onKeyDown={(event) => {
          // APG radiogroup: one Tab stop, arrows move AND select.
          const step =
            event.key === 'ArrowRight' || event.key === 'ArrowDown'
              ? 1
              : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                ? -1
                : 0;
          const edge = event.key === 'Home' ? 0 : event.key === 'End' ? sold.length - 1 : -1;
          if (step === 0 && edge < 0) return;
          event.preventDefault();
          const at = Math.max(0, sold.indexOf(current));
          const nextIndex = edge >= 0 ? edge : (at + step + sold.length) % sold.length;
          const next = sold[nextIndex];
          if (!next || next === current) return;
          onChange(next);
          const target = event.currentTarget.querySelector<HTMLButtonElement>(
            `[data-cycle="${next}"]`,
          );
          target?.focus();
        }}
      >
        {cycles.map((cycle) => {
          const cents = priceFor(cycle);
          if (!cents) return null;
          const selected = cycle === current;
          const save =
            cycle === 'year' && yearlySave
              ? `−${yearlySave}%`
              : cycle === 'month' && monthlySave
                ? `−${monthlySave}%`
                : undefined;
          return (
            <button
              key={cycle}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              className="cycle-toggle__option"
              data-cycle={cycle}
              data-selected={selected ? 'true' : undefined}
              // Rendered by CSS (`attr(data-save)`) rather than as text so the
              // option's text stays "Yearly$79": the saving is already spoken
              // by the note below and on the card's badge.
              data-save={save}
              onClick={() => onChange(cycle)}
            >
              <span className="cycle-toggle__label">{CYCLE_LABELS[cycle]}</span>
              <span className="cycle-toggle__price">{formatAmount(cents, currencyFor(cycle))}</span>
            </button>
          );
        })}
      </div>
      {/* Announced on change so the per-month maths reaches AT — the price is
          inside the button label and would not be re-read on its own.
          aria-live rather than role="status": the pricing pages already own a
          single status region for checkout messages, and a second one makes
          "the status message" ambiguous to both AT and tests. */}
      <p className="cycle-toggle__note" aria-live="polite">
        {note ?? ' '}
      </p>
    </div>
  );
}
