import { BanIcon, CalendarPlusIcon } from 'lucide-react';
import { btnCls, dangerCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { type AdminRefund } from './billingUserApi';
import { money, shortDate, TRIAL_EXTENSION_DAYS } from './supportBillingHelpers';

export function SupportBillingRefundsList({ refunds }: { refunds: AdminRefund[] }) {
  if (refunds.length === 0) return null;
  return (
    <div className="space-y-1">
      <h4 className="text-[11px] font-semibold text-ink3">Refunds issued here</h4>
      <ul className="space-y-1">
        {refunds.map((r) => (
          <li key={r.id} className="rounded-lg border border-edge px-2.5 py-1.5 text-xs">
            <span className="font-semibold text-ink">{money(r.amount_cents, r.currency)}</span>{' '}
            <span className="text-ink3">
              {shortDate(r.created_at)}
              {r.actor_email ? ` · ${r.actor_email}` : ''}
              {r.reason ? ` · ${r.reason.replace(/_/g, ' ')}` : ''}
            </span>
            {r.note ? <p className="mt-0.5 text-ink3">{r.note}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SupportBillingSubscriptionSection({
  cancelable,
  cancelPending,
  subscriptionStatus,
  trialing,
  trialDays,
  busy,
  onCancelMode,
  onTrialDaysChange,
  onConfirmTrial,
}: {
  cancelable: boolean;
  cancelPending: boolean | null;
  subscriptionStatus: string;
  trialing: boolean;
  trialDays: number;
  busy: boolean;
  onCancelMode: (mode: 'period_end' | 'immediate' | 'resume') => void;
  onTrialDaysChange: (days: number) => void;
  onConfirmTrial: () => void;
}) {
  return (
    <div className="space-y-2 border-t border-edge pt-2.5">
      <h4 className="text-[11px] font-semibold text-ink3">Subscription</h4>
      {cancelable ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {cancelPending === true ? null : (
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={busy}
              onClick={() => onCancelMode('period_end')}
            >
              <BanIcon className="h-3.5 w-3.5" aria-hidden="true" /> Cancel at period end
            </button>
          )}
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={dangerCls}
            disabled={busy}
            onClick={() => onCancelMode('immediate')}
          >
            <BanIcon className="h-3.5 w-3.5" aria-hidden="true" /> Cancel immediately
          </button>
          {cancelPending === false ? null : (
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={busy}
              onClick={() => onCancelMode('resume')}
            >
              {cancelPending
                ? 'Undo pending cancellation'
                : 'Undo pending cancellation (if Stripe has one)'}
            </button>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-ink3">
          Nothing to cancel: the subscription on file is {subscriptionStatus.trim() || 'no longer'}{' '}
          billing.
        </p>
      )}

      {trialing ? (
        <div className="flex flex-wrap items-end gap-1.5">
          <label className="flex flex-col gap-1 text-xs text-ink3">
            Extend trial by
            <select
              className={cn(inputCls, 'w-28')}
              value={trialDays}
              onChange={(e) => onTrialDaysChange(Number(e.target.value))}
            >
              {TRIAL_EXTENSION_DAYS.map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </select>
          </label>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={onConfirmTrial}
          >
            <CalendarPlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Extend trial
          </button>
        </div>
      ) : null}
    </div>
  );
}
