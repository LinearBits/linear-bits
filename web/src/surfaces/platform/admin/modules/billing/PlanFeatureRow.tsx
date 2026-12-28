import { useState } from 'react';
import { Loader2Icon } from 'lucide-react';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { featureTier, type PlanFeatureRow, type PlanFeaturesSnapshot } from './planFeaturesApi';
import {
  chipCls,
  diffRow,
  draftOf,
  ENFORCEMENT_HINT,
  ENFORCEMENT_LABEL,
  isEmptyUpdate,
  paidPlansMissingFreeFeature,
  planRank,
  TIER_LABEL,
  tierChipCls,
  type RowDraft,
} from './planFeaturesHelpers';

function PlanSwitch({
  label,
  feature,
  checked,
  disabled,
  title,
  onChange,
}: {
  label: string;
  feature: string;
  checked: boolean;
  disabled: boolean;
  title?: string | undefined;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      title={title}
      className={cn(
        'inline-flex min-h-7 cursor-pointer select-none items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition',
        checked
          ? 'border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_12%,transparent)] text-ink'
          : 'border-edge bg-[color:color-mix(in_srgb,var(--surface)_60%,transparent)] text-ink3',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        type="checkbox"
        role="switch"
        className="h-3.5 w-3.5 accent-[var(--accent)]"
        aria-label={`${feature} on ${label}`}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function FeatureRow({
  row,
  snapshot,
  draft,
  canManage,
  busy,
  onDraft,
  onSave,
}: {
  row: PlanFeatureRow;
  snapshot: PlanFeaturesSnapshot;
  draft: RowDraft;
  canManage: boolean;
  busy: boolean;
  onDraft: (draft: RowDraft) => void;
  onSave: () => void;
}) {
  const [offerToAdd, setOfferToAdd] = useState('');
  const name = row.display_name || row.key;
  const update = diffRow(row, draft);
  const dirty = !isEmptyUpdate(update);
  const tier = featureTier(draft.active, draft.plans);
  const missing = paidPlansMissingFreeFeature(draft, snapshot.plans);
  // Retired plans stay visible only while they still grant the feature, so
  // their rule can be withdrawn; Starter is labelled legacy (no longer sold).
  const plans = snapshot.plans
    .filter((plan) => plan.active || row.plans[plan.id])
    .sort((a, b) => planRank(a.id) - planRank(b.id));
  const grantedOffers = snapshot.offers.filter(
    (offer) => draft.offers[offer.id] || row.offers[offer.id],
  );
  const addableOffers = snapshot.offers.filter((offer) => offer.active && !draft.offers[offer.id]);
  const lockedFree = Boolean(row.core);
  const meters = row.meters ?? [];

  return (
    <li
      aria-label={`${name} feature`}
      className={cn(
        'rounded-lg border px-2.5 py-2',
        draft.active
          ? 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]'
          : 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_5%,transparent)]',
        dirty && 'ring-1 ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]',
      )}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-[1_1_16rem]">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-ink">
            {name}
            <span className={cn(chipCls, tierChipCls[tier])}>{TIER_LABEL[tier]}</span>
            <span
              className={cn(chipCls, 'border-edge text-ink3')}
              title={ENFORCEMENT_HINT[row.enforcement]}
            >
              {ENFORCEMENT_LABEL[row.enforcement]}
            </span>
          </p>
          <p className="break-words text-[10px] text-ink3">
            <code>{row.key}</code> · {row.service_id}
          </p>
          {row.surface ? <p className="mt-0.5 text-[11px] text-ink2">{row.surface}</p> : null}
          {meters.length ? (
            <p className="mt-0.5 text-[10px] text-ink3">
              Capped per period in Usage limits:{' '}
              {meters.map((m) => m.replace(/_/g, ' ')).join(', ')}
            </p>
          ) : null}
        </div>
        <label
          className="inline-flex items-center gap-1.5 text-[11px] text-ink3"
          title={row.active_locked || undefined}
        >
          <input
            type="checkbox"
            role="switch"
            aria-label={`${name} switched on`}
            checked={draft.active}
            disabled={!canManage || busy || Boolean(row.active_locked)}
            onChange={(e) => onDraft({ ...draft, active: e.target.checked })}
          />
          {draft.active ? 'On' : 'Off'}
        </label>
      </div>

      <div
        className="mt-2 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label={`${name} plans`}
      >
        {plans.map((plan) => {
          const freeLocked = lockedFree && plan.id === 'free';
          return (
            <PlanSwitch
              key={plan.id}
              feature={name}
              label={`${plan.name || plan.id}${plan.id === 'starter' ? ' (legacy)' : ''}`}
              checked={Boolean(draft.plans[plan.id])}
              disabled={!canManage || busy || !draft.active || freeLocked}
              title={freeLocked ? 'Core access stays on Free.' : undefined}
              onChange={(checked) =>
                onDraft({ ...draft, plans: { ...draft.plans, [plan.id]: checked } })
              }
            />
          );
        })}
        {grantedOffers.map((offer) => (
          <PlanSwitch
            key={`offer:${offer.id}`}
            feature={name}
            label={`+ ${offer.title || offer.id}`}
            checked={Boolean(draft.offers[offer.id])}
            disabled={!canManage || busy || !draft.active}
            onChange={(checked) =>
              onDraft({ ...draft, offers: { ...draft.offers, [offer.id]: checked } })
            }
          />
        ))}
      </div>

      {missing.length ? (
        <p role="alert" className="mt-1.5 text-[11px] text-bad">
          Free includes this, so {missing.join(' and ')} must too — upgrading never takes a feature
          away.
        </p>
      ) : null}
      {!draft.active ? (
        <p className="mt-1.5 text-[11px] text-warn">
          {row.off_means === 'open'
            ? 'Off lifts this gate: everyone gets the feature, guests included.'
            : 'Off: no plan grants this feature (staff keep it).'}
        </p>
      ) : null}

      {canManage ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {addableOffers.length && draft.active ? (
            <span className="flex items-center gap-1.5">
              <select
                className={cn(inputCls, 'py-1 text-xs')}
                aria-label={`Add-on offer for ${name}`}
                value={offerToAdd}
                disabled={busy}
                onChange={(e) => setOfferToAdd(e.target.value)}
              >
                <option value="">Also sell as add-on…</option>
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
                  onDraft({ ...draft, offers: { ...draft.offers, [offerToAdd]: true } });
                  setOfferToAdd('');
                }}
              >
                Add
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
            tabIndex={0}
            type="button"
            className={primaryBtnCls}
            aria-label={`Save ${name}`}
            disabled={busy || !dirty || missing.length > 0}
            onClick={onSave}
          >
            {busy ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Save
          </button>
        </div>
      ) : null}
    </li>
  );
}
