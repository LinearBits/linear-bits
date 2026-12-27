import { countLabel } from '@/lib/utils/plural';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangleIcon, HourglassIcon, PiggyBankIcon, ReceiptTextIcon } from 'lucide-react';
import { LoadingLine } from '@admin/shell/forms/adminFormUi';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import {
  fetchAdminMetrics,
  mrrTileCaption,
  nonUsdRefundNote,
  type AdminMetrics,
} from '@admin/modules/dashboard/metricsApi';
import { formatMoney } from '@admin/lib/format';
import { PayingTrend } from './RevenueLedgerPanels';
import { RefreshButton } from './BillingWorkbenchControls';

/**
 * The revenue the "Revenue" module never showed. Every number comes from the
 * `ops.revenue` / `ops.refunds` block `/api/admin/metrics` already computes off
 * the live plan catalog — no per-plan fan-out over the user list.
 */
export function MoneyPanel() {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminMetrics();
    setLoading(false);
    if (res.ok) {
      setMetrics(res.data);
      setError('');
    } else {
      setError(res.error);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const ops = metrics?.ops;
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <RefreshButton label="Refresh revenue" busy={loading} onClick={() => void load()} />
      </div>
      {/* Its own request: the trend failing must not blank the tiles, nor they it. */}
      <PayingTrend />
      {loading ? (
        <LoadingLine>Loading revenue…</LoadingLine>
      ) : ops ? (
        <>
          {/* A failed refresh keeps the last figures, but must say they are
              the last figures — silently showing them read as "refreshed". */}
          {error ? (
            <p role="alert" className="text-xs text-bad">
              Could not refresh revenue: {error}. Showing the last loaded figures.
            </p>
          ) : null}
          <MoneyTiles ops={ops} />
        </>
      ) : (
        <p role="alert" className="text-xs text-bad">
          {/* A runtime failure to READ ops metrics is not a missing API build —
              blaming the build sent operators to check a deploy that is fine. */}
          {error || 'Revenue metrics are unavailable right now. Other billing data is unaffected.'}
        </p>
      )}
    </div>
  );
}

function MoneyTiles({ ops }: { ops: NonNullable<AdminMetrics['ops']> }) {
  const { revenue, refunds } = ops;
  const mrr = mrrTileCaption(revenue);
  const conversion =
    revenue.trialConversionRate == null ? null : Math.round(revenue.trialConversionRate * 100);
  const arrCents = revenue.mrrCents * 12;
  const activeBase = revenue.payingActive + revenue.canceled30d;
  const cancelShare = activeBase > 0 ? Math.round((revenue.canceled30d / activeBase) * 100) : 0;
  return (
    <div className="space-y-2">
      <StatGrid className="grid-cols-2 md:grid-cols-2 xl:grid-cols-2">
        <StatCard
          label="MRR"
          value={formatMoney(revenue.mrrCents)}
          sub={mrr.sub}
          alarm={mrr.alarm}
          icon={PiggyBankIcon}
          tone="good"
          info={{
            summary:
              'Monthly recurring revenue: each active subscription valued at the monthly price of the cycle and price book it bought, from the live catalog.',
            note: 'Trialing and comped accounts are not revenue and are counted separately. A subscription the catalog cannot price adds nothing, turns this card red and is named in the caption.',
          }}
        />
        <StatCard
          label="Trialing"
          value={revenue.trialing.toLocaleString()}
          sub={
            conversion == null
              ? `${revenue.trialEndingIn3d} convert within 3d`
              : `${conversion}% convert · ${revenue.trialEndingIn3d} within 3d`
          }
          icon={HourglassIcon}
          tone="accent"
          {...(conversion == null
            ? {}
            : { ring: { value: conversion, max: 100, label: 'Trials that converted' } })}
          info={{
            summary:
              'Subscriptions in a trial now and how many trials end in the next three days — the accounts about to be charged for the first time.',
            note: 'Conversion counts only trials started 7–37 days ago, so trials still running never read as failures.',
          }}
        />
        <StatCard
          label="Past due"
          value={revenue.pastDue.toLocaleString()}
          sub="renewal failing — card needs updating"
          alarm={revenue.pastDue > 0}
          icon={AlertTriangleIcon}
          tone="warn"
          info={{
            summary:
              'Subscriptions whose renewal payment is failing while Stripe retries. The Past due panel lists them oldest first.',
          }}
        />
        <StatCard
          label="Refunded 30d"
          // An unreadable refund ledger arrives as zeros with available: false;
          // "$0" there would read as a quiet month.
          value={refunds.available === false ? '—' : formatMoney(refunds.amountCents30d)}
          sub={
            refunds.available === false
              ? `Refund ledger unavailable · ${revenue.canceled30d} canceled`
              : `${countLabel(refunds.count30d, 'refund')}${nonUsdRefundNote(refunds.nonUsdCount30d)} · ${revenue.canceled30d} canceled`
          }
          icon={ReceiptTextIcon}
          tone="neutral"
          info={{
            summary:
              'USD refunded in the last 30 days and how many subscriptions were canceled in the same window.',
            note: 'Refunds in another currency are counted but not added to the USD sum.',
          }}
        />
      </StatGrid>
      <div
        data-testid="revenue-pipeline-strip"
        className="grid grid-cols-1 gap-2 rounded-lg border border-edge bg-panel/50 p-2.5 text-[11px] sm:grid-cols-3"
      >
        <div>
          <p className="text-ink3">ARR Run Rate</p>
          <p className="font-semibold text-ink">{formatMoney(arrCents)}</p>
          <p className="text-[10px] text-ink3">
            {revenue.payingActive} paid · {revenue.comped} comped
          </p>
        </div>
        <div>
          <p className="text-ink3">Trial Conversion Cohort</p>
          <p className="font-semibold text-ink">
            {revenue.trialsConverted}/{revenue.trialsSettled} converted
          </p>
          <p className="text-[10px] text-ink3">
            {conversion != null ? `${conversion}% rate · ` : ''}
            {revenue.trialEndingIn3d} converting ≤3d
          </p>
        </div>
        <div>
          <p className="text-ink3">30d Cancel Pressure</p>
          <p className="font-semibold text-ink">{cancelShare}% churn share</p>
          <p className="text-[10px] text-ink3">
            {revenue.canceled30d} canceled · {revenue.pastDue} in dunning
          </p>
        </div>
      </div>
    </div>
  );
}
