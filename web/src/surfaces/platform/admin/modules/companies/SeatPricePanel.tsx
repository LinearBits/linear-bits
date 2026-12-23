import { useState } from 'react';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { consoleChrome } from '@admin/shell/console';
import {
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { cn } from '@admin/lib/cn';
import {
  saveSeatPrice,
  type SeatPriceInput,
  type StaffPricing,
  type StaffSeatPrice,
} from './companiesApi';
import { draftOf, money, readDraft } from './seatPriceDraft';

export function SeatPricePanel({
  pricing,
  onSaved,
}: {
  pricing: StaffPricing;
  onSaved: () => void;
}) {
  return (
    <div className="space-y-4">
      {pricing.stripe_ready ? null : (
        <p className="rounded-lg border border-edge px-3 py-2 text-xs text-warn">
          Stripe checkout is off here. You can save prices, but companies cannot buy until it is on.
        </p>
      )}
      {pricing.prices.map((price) => (
        <SeatPriceForm
          key={`${price.interval}:${price.updated_at}`}
          price={price}
          onSaved={onSaved}
        />
      ))}
    </div>
  );
}

function SeatPriceForm({ price, onSaved }: { price: StaffSeatPrice; onSaved: () => void }) {
  const { toast } = useToast();
  const saved = draftOf(price);
  const [draft, setDraft] = useState(saved);
  const [confirming, setConfirming] = useState<SeatPriceInput | null>(null);
  const [touched, setTouched] = useState(false);
  const read = readDraft(draft, price.currency);
  const next = 'price' in read ? read.price : null;
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const per = price.interval === 'year' ? 'year' : 'month';
  const heading = price.interval === 'year' ? 'Yearly' : 'Monthly';
  useUnsavedChangesWarning(changed);

  const set = (patch: Partial<typeof draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setTouched(true);
  };

  return (
    <form
      className="space-y-2.5 rounded-xl border border-edge p-3"
      aria-label={`${heading} seat price`}
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(true);
        if (next && changed) setConfirming(next);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-ink">{heading}</h3>
        <span className={cn(consoleChrome.badge, price.active ? 'text-good' : 'text-ink3')}>
          {price.active ? 'On sale' : 'Not on sale'}
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] items-end gap-2">
        <Field label={`Price per person per ${per} (${price.currency.toUpperCase()})`}>
          <input
            className={inputCls}
            inputMode="decimal"
            value={draft.amount}
            onChange={(event) => set({ amount: event.target.value })}
          />
        </Field>
        <Field label="Fewest people">
          <input
            className={inputCls}
            inputMode="numeric"
            value={draft.minSeats}
            onChange={(event) => set({ minSeats: event.target.value })}
          />
        </Field>
        <Field label="Price stops rising at (people)">
          <input
            className={inputCls}
            inputMode="numeric"
            value={draft.capSeats}
            onChange={(event) => set({ capSeats: event.target.value })}
          />
        </Field>
      </div>
      <label className="flex min-h-8 items-center gap-2 text-xs text-ink">
        <input
          type="checkbox"
          checked={draft.active}
          onChange={(event) => set({ active: event.target.checked })}
        />
        Companies can buy this
      </label>
      {next ? (
        <p className="text-[11px] text-ink3">
          {`A company pays from ${money(next.unit_cents * next.min_seats, next.currency)} up to ${money(next.unit_cents * next.price_cap_seats, next.currency)} a ${per}. From ${next.price_cap_seats.toLocaleString()} people on, the total stays there.`}
        </p>
      ) : touched && 'problem' in read ? (
        <p role="alert" className="text-[11px] text-bad">
          {read.problem}
        </p>
      ) : null}
      <button
        tabIndex={!next || !changed ? -1 : 0}
        type="submit"
        className={primaryBtnCls}
        disabled={!next || !changed}
      >
        Save {heading.toLowerCase()} price
      </button>
      <ConfirmDialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={confirming?.active ? `Sell the ${heading.toLowerCase()} plan?` : 'Save this price?'}
        description={
          confirming
            ? `${money(confirming.unit_cents, confirming.currency)} per person per ${per}, never more than ${money(confirming.unit_cents * confirming.price_cap_seats, confirming.currency)}. ${
                confirming.active
                  ? 'Companies can buy it right away.'
                  : 'New companies cannot buy it.'
              } Companies that already pay keep their price.`
            : ''
        }
        confirmLabel={confirming?.active ? 'Put on sale' : 'Save price'}
        onConfirm={async () => {
          if (!confirming) return;
          const res = await saveSeatPrice(price.interval, confirming);
          if (!res.ok) throw new Error(res.error || 'Could not save the price');
          toast(`${heading} price saved`, 'good');
          setConfirming(null);
          onSaved();
        }}
      />
    </form>
  );
}
