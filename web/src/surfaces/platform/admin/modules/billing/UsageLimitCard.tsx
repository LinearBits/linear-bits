import { useState } from 'react';
import { Loader2Icon, PlusIcon } from 'lucide-react';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@admin/lib/cn';
import {
  describeCell,
  type UsageLimitCell,
  type UsageLimitPeriod,
  type UsageLimitRow,
  type UsageLimitsSnapshot,
} from './usageLimitsApi';
import {
  cellRank,
  cellValid,
  diffRow,
  draftOf,
  isEmptyUpdate,
  NONE,
  PERIOD_LABELS,
  type RowDraft,
} from './usageLimitsHelpers';

function CellEditor({
  label,
  cell,
  period,
  disabled,
  onChange,
}: {
  label: string;
  cell: UsageLimitCell;
  period: UsageLimitPeriod;
  disabled: boolean;
  onChange: (cell: UsageLimitCell) => void;
}) {
  return (
    <div className="min-w-0 rounded-md border border-edge bg-[color:color-mix(in_srgb,var(--surface)_60%,transparent)] px-2 py-1.5">
      <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-ink3">
        {label}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <select
          className={cn(inputCls, 'min-w-[7.5rem] flex-1 py-1 text-xs')}
          aria-label={`${label} allowance`}
          value={cell.mode}
          disabled={disabled}
          onChange={(e) => {
            const mode = e.target.value as UsageLimitCell['mode'];
            onChange(
              mode === 'limit'
                ? { mode, limit: cell.mode === 'limit' ? cell.limit : 0 }
                : ({ mode } as UsageLimitCell),
            );
          }}
        >
          <option value="none">No allowance</option>
          <option value="limit">Limited</option>
          <option value="unlimited">Unlimited</option>
        </select>
        {cell.mode === 'limit' ? (
          <input
            className={cn(
              inputCls,
              'w-20 py-1 text-xs tabular-nums',
              !cellValid(cell) && 'border-bad',
            )}
            type="number"
            min={0}
            max={1_000_000}
            step={1}
            aria-label={`${label} limit`}
            value={Number.isFinite(cell.limit) ? cell.limit : ''}
            disabled={disabled}
            onChange={(e) => onChange({ mode: 'limit', limit: Number(e.target.value) })}
          />
        ) : null}
      </div>
      <p className="mt-0.5 text-[10px] text-ink3">{describeCell(cell, period)}</p>
    </div>
  );
}

export function UsageLimitCard({
  row,
  snapshot,
  draft,
  canManage,
  busy,
  onDraft,
  onSave,
}: {
  row: UsageLimitRow;
  snapshot: UsageLimitsSnapshot;
  draft: RowDraft;
  canManage: boolean;
  busy: boolean;
  onDraft: (draft: RowDraft) => void;
  onSave: () => void;
}) {
  const [offerToAdd, setOfferToAdd] = useState('');
  const update = diffRow(row, draft);
  const dirty = !isEmptyUpdate(update);
  const cellsValid =
    Object.values(draft.plans).every(cellValid) && Object.values(draft.offers).every(cellValid);
  const plans = snapshot.plans.filter((plan) => plan.active || row.plans[plan.id]);
  const freeRank = cellRank(draft.plans.free ?? NONE);
  const lowerPaidPlans = snapshot.plans
    .filter(
      (plan) =>
        plan.active && plan.id !== 'free' && cellRank(draft.plans[plan.id] ?? NONE) < freeRank,
    )
    .map((plan) => plan.name || plan.id);
  const valid = cellsValid && lowerPaidPlans.length === 0;
  const shownOffers = snapshot.offers.filter((offer) => draft.offers[offer.id]);
  const addableOffers = snapshot.offers.filter((offer) => offer.active && !draft.offers[offer.id]);
  const periods = row.countable
    ? (['never'] as UsageLimitPeriod[])
    : snapshot.periods.filter((p) => p !== 'billing_cycle' || row.period === 'billing_cycle');

  return (
    <li
      className={cn(
        'rounded-lg border px-2.5 py-2',
        draft.active
          ? 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]'
          : 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_5%,transparent)]',
        dirty && 'ring-1 ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]',
      )}
      aria-label={`${row.display_name || row.key} usage limit`}
    >
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-[1_1_14rem]">
          <p className="text-sm font-medium text-ink">
            {row.display_name || row.key}
            {!row.enforced ? (
              <span className="ml-1.5 rounded-full border border-edge px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink3">
                Not enforced here
              </span>
            ) : null}
            {!draft.active ? (
              <span className="ml-1.5 rounded-full border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-warn">
                Off
              </span>
            ) : null}
          </p>
          <p className="break-words text-[10px] text-ink3">
            <code>{row.key}</code> · {row.service_id}
            {row.unit ? ` · unit: ${row.unit}` : ''}
          </p>
          {row.surface ? <p className="mt-0.5 text-[11px] text-ink2">{row.surface}</p> : null}
        </div>
        <label className="flex items-center gap-1.5 text-[11px] text-ink3">
          Period
          <select
            className={cn(inputCls, 'py-1 text-xs')}
            aria-label={`${row.display_name || row.key} period`}
            value={draft.period}
            disabled={!canManage || busy || row.countable}
            onChange={(e) => onDraft({ ...draft, period: e.target.value as UsageLimitPeriod })}
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABELS[p] ?? p}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-ink3">
          <input
            type="checkbox"
            role="switch"
            aria-label={`${row.display_name || row.key} enforced`}
            checked={draft.active}
            disabled={!canManage || busy}
            onChange={(e) => onDraft({ ...draft, active: e.target.checked })}
          />
          {draft.active ? 'On' : 'Off'}
        </label>
      </div>

      <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-1.5">
        {plans.map((plan) => (
          <CellEditor
            key={plan.id}
            label={plan.name || plan.id}
            cell={draft.plans[plan.id] ?? NONE}
            period={draft.period}
            disabled={!canManage || busy}
            onChange={(cell) => onDraft({ ...draft, plans: { ...draft.plans, [plan.id]: cell } })}
          />
        ))}
        {shownOffers.map((offer) => (
          <CellEditor
            key={`offer:${offer.id}`}
            label={`+ ${offer.title || offer.id}`}
            cell={draft.offers[offer.id] ?? NONE}
            period={draft.period}
            disabled={!canManage || busy}
            onChange={(cell) =>
              onDraft({ ...draft, offers: { ...draft.offers, [offer.id]: cell } })
            }
          />
        ))}
      </div>

      {canManage ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {addableOffers.length ? (
            <span className="flex items-center gap-1.5">
              <select
                className={cn(inputCls, 'py-1 text-xs')}
                aria-label={`Add-on offer for ${row.display_name || row.key}`}
                value={offerToAdd}
                disabled={busy}
                onChange={(e) => setOfferToAdd(e.target.value)}
              >
                <option value="">Sell as add-on…</option>
                {addableOffers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.title || offer.id}
                  </option>
                ))}
              </select>
              <button
                tabIndex={busy || !offerToAdd ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={busy || !offerToAdd}
                onClick={() => {
                  onDraft({
                    ...draft,
                    offers: { ...draft.offers, [offerToAdd]: { mode: 'limit', limit: 10 } },
                  });
                  setOfferToAdd('');
                }}
              >
                <PlusIcon className="h-3.5 w-3.5" /> Add
              </button>
            </span>
          ) : null}
          <span className="flex-1" />
          {dirty ? (
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={busy}
              onClick={() => onDraft(draftOf(row))}
            >
              Reset
            </button>
          ) : null}
          <button
            tabIndex={busy || !dirty || !valid ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={busy || !dirty || !valid}
            title={
              !cellsValid
                ? 'Limits must be whole numbers from 0 to 1,000,000'
                : lowerPaidPlans.length
                  ? `Paid plans cannot have a lower allowance than Free (${lowerPaidPlans.join(', ')})`
                  : undefined
            }
            onClick={onSave}
          >
            {busy ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Save
          </button>
        </div>
      ) : null}
    </li>
  );
}
