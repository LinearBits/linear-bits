import { AlertTriangleIcon, CalendarClockIcon, Loader2Icon } from 'lucide-react';

export function BillingAlerts({
  trialNotice,
  billingProblem,
  showManage,
  portalBusy,
  scheduledCancel,
  isRefund,
  onManage,
}: {
  trialNotice: string | null;
  billingProblem: string | null;
  showManage: boolean;
  portalBusy: boolean;
  scheduledCancel: string | null;
  isRefund: boolean;
  onManage: () => void;
}) {
  return (
    <>
      {trialNotice ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-ink2"
        >
          <CalendarClockIcon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">{trialNotice}</span>
          {showManage ? (
            <button
              tabIndex={portalBusy ? -1 : 0}
              type="button"
              onClick={onManage}
              disabled={portalBusy}
              className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-md border border-accent/50 bg-accent/5 px-3 py-1.5 text-sm font-semibold transition hover:bg-accent/15 active:scale-[0.98] disabled:opacity-50 touch-manipulation"
            >
              {portalBusy ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
              {scheduledCancel ? 'Resume or manage' : 'Manage or cancel'}
            </button>
          ) : null}
        </div>
      ) : null}
      {billingProblem ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn"
        >
          <AlertTriangleIcon className="h-4 w-4 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1">{billingProblem}</span>
          {showManage ? (
            <button
              tabIndex={portalBusy ? -1 : 0}
              type="button"
              onClick={onManage}
              disabled={portalBusy}
              className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-md border border-warn/50 bg-warn/5 px-3 py-1.5 text-sm font-semibold transition hover:bg-warn/15 active:scale-[0.98] disabled:opacity-50 touch-manipulation"
            >
              {portalBusy ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
              {isRefund ? 'Manage billing' : 'Update payment method'}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
