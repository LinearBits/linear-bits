import { useId, useState } from 'react';
import {
  FormCard,
  FormCardContent,
  FormCardFooter,
  FormCardHeader,
  FormItemLayout,
} from '@linearbits/sdk/ui';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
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
  const id = useId();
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
    <FormCard
      asForm
      aria-label={`${heading} seat price`}
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(true);
        if (next && changed) setConfirming(next);
      }}
    >
      <FormCardHeader
        title={heading}
        actions={
          <span className={cn(consoleChrome.badge, price.active ? 'text-good' : 'text-ink3')}>
            {price.active ? 'On sale' : 'Not on sale'}
          </span>
        }
      />
      <FormCardContent>
        <FormItemLayout
          layout="horizontal"
          label={`Price per person per ${per} (${price.currency.toUpperCase()})`}
          htmlFor={`${id}-amount`}
        >
          <input
            id={`${id}-amount`}
            className={inputCls}
            inputMode="decimal"
            value={draft.amount}
            onChange={(event) => set({ amount: event.target.value })}
          />
        </FormItemLayout>
        <FormItemLayout layout="horizontal" label="Fewest people" htmlFor={`${id}-min`}>
          <input
            id={`${id}-min`}
            className={inputCls}
            inputMode="numeric"
            value={draft.minSeats}
            onChange={(event) => set({ minSeats: event.target.value })}
          />
        </FormItemLayout>
        <FormItemLayout
          layout="horizontal"
          label="Price stops rising at (people)"
          htmlFor={`${id}-cap`}
          description={
            next
              ? `A company pays from ${money(next.unit_cents * next.min_seats, next.currency)} up to ${money(next.unit_cents * next.price_cap_seats, next.currency)} a ${per}. From ${next.price_cap_seats.toLocaleString()} people on, the total stays there.`
              : undefined
          }
        >
          <input
            id={`${id}-cap`}
            className={inputCls}
            inputMode="numeric"
            value={draft.capSeats}
            onChange={(event) => set({ capSeats: event.target.value })}
          />
        </FormItemLayout>
        <label
          htmlFor={`${id}-active`}
          className="flex max-w-md cursor-pointer items-center justify-between gap-4 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2"
        >
          <span className="text-xs font-semibold text-ink">Companies can buy this</span>
          <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
            <input
              id={`${id}-active`}
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={draft.active}
              onChange={(event) => set({ active: event.target.checked })}
            />
            <span
              aria-hidden="true"
              className="h-5 w-9 rounded-full border border-edge bg-panel2 transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-0.5 size-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4 rtl:peer-checked:-translate-x-4"
            />
          </span>
        </label>
      </FormCardContent>
      <FormCardFooter
        dirty={changed}
        hint={
          touched && 'problem' in read ? (
            <span role="alert" className="text-bad">
              {read.problem}
            </span>
          ) : undefined
        }
      >
        {changed ? (
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => {
              setDraft(saved);
              setTouched(false);
            }}
          >
            Cancel
          </button>
        ) : null}
        <button
          tabIndex={!next || !changed ? -1 : 0}
          type="submit"
          className={primaryBtnCls}
          disabled={!next || !changed}
        >
          Save {heading.toLowerCase()} price
        </button>
      </FormCardFooter>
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
    </FormCard>
  );
}
