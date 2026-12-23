import { CalendarCheck2Icon, ShieldAlertIcon } from 'lucide-react';

function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.ceil((ts - Date.now()) / (24 * 60 * 60 * 1000)));
}

/**
 * Concise health & renewal clarity card on `/profile#billing`: billing state,
 * auto-renew vs scheduled end date, days left, and dunning grace countdown.
 */
export function SubscriptionHealthCard({
  planName,
  status,
  periodEnd,
  scheduledCancel,
  pastDueGraceRemaining,
  onOpenUsage,
}: {
  planName: string;
  status: string;
  periodEnd: string | null | undefined;
  scheduledCancel: string | null;
  pastDueGraceRemaining?: number | null;
  onOpenUsage?: (() => void) | undefined;
}) {
  if (!planName || !['active', 'trialing', 'past_due'].includes(status)) return null;

  const daysLeft = daysUntil(periodEnd);
  const formattedEnd =
    periodEnd && daysLeft !== null
      ? new Date(periodEnd).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : null;
  const pastDue = status === 'past_due';

  return (
    <div
      data-testid="subscription-health-card"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-default bg-surface-75 px-4 py-3 text-xs"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {pastDue ? (
          <ShieldAlertIcon className="h-4 w-4 shrink-0 text-warn" aria-hidden />
        ) : (
          <CalendarCheck2Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
        )}
        <div>
          <p className="font-semibold text-ink">
            {scheduledCancel
              ? `${planName} ends at period end`
              : pastDue
                ? `${planName} payment past due`
                : status === 'trialing'
                  ? `${planName} free trial active`
                  : `${planName} auto-renews`}
          </p>
          <p className="text-ink3">
            {formattedEnd ? (
              <>
                {scheduledCancel
                  ? 'Access runs through '
                  : status === 'trialing'
                    ? 'First charge '
                    : pastDue
                      ? 'Billing period ends '
                      : 'Next billing '}
                <strong className="tabular-nums text-ink2">{formattedEnd}</strong>
                {daysLeft !== null ? ` (${daysLeft}d remaining)` : ''}
              </>
            ) : (
              'Billing date unavailable'
            )}
            {pastDue && typeof pastDueGraceRemaining === 'number'
              ? ` · ${pastDueGraceRemaining}d grace window left`
              : ''}
          </p>
        </div>
      </div>
      {onOpenUsage ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onOpenUsage}
          className="rounded-md border border-border-control bg-control px-2.5 py-1.5 pointer-coarse:min-h-11 font-medium text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink"
        >
          View receipts &amp; ledger
        </button>
      ) : null}
    </div>
  );
}
