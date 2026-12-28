import { useId, useState } from 'react';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { userBillingHistoryQuery } from '@/platform/api/queries/adminBillingQueries';
import { RefreshCwIcon } from 'lucide-react';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';

type HistoryTab = 'events' | 'grants' | 'promos' | 'ledger';

const PREVIEW_ROWS = 12;
type HistoryProps = { userId: string; reloadNonce: number; defaultOpen?: boolean };

export function UserBillingHistorySection(props: HistoryProps) {
  return <CustomerTimeline key={props.userId} {...props} />;
}

function CustomerTimeline({ userId, reloadNonce, defaultOpen = false }: HistoryProps) {
  const tabsId = useId();
  const [expanded, setExpanded] = useState(defaultOpen);
  const [tab, setTab] = useState<HistoryTab>('events');
  const [showAll, setShowAll] = useState(false);
  const history = useAccountQuery(expanded ? userBillingHistoryQuery(userId, reloadNonce) : null);
  const data = history.data;
  const loading = history.isPending || history.isFetching;
  const error =
    history.error && (history.error.message || 'Could not load customer billing history');

  const counts = {
    events: data?.subscription_events.length ?? 0,
    grants: data?.grants.length ?? 0,
    promos: data?.promo_redemptions.length ?? 0,
    ledger: data?.meter_ledger.length ?? 0,
  };

  const historyLabel = (label: string, id: HistoryTab) =>
    data && !error ? `${label} (${counts[id]})` : label;
  const limit = showAll ? undefined : PREVIEW_ROWS;
  if (!expanded) {
    return (
      <section
        data-testid="user-billing-history"
        className="border-t border-edge pt-3 text-xs"
        aria-label="Customer billing history"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-xs font-medium text-ink">Account Billing & Meter Timeline</strong>
          <button tabIndex={0} type="button" className={btnCls} onClick={() => setExpanded(true)}>
            Load timeline
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="user-billing-history"
      className="space-y-2 border-t border-edge pt-3 text-xs"
      aria-label="Customer billing history"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-xs font-medium text-ink">Account Billing & Meter Timeline</strong>
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          aria-label="Refresh billing history"
          disabled={loading}
          onClick={() => void history.refetch()}
          aria-busy={loading}
        >
          <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} /> Refresh
        </button>
      </div>

      <AdminTabs<HistoryTab>
        id={tabsId}
        label="Billing history tabs"
        tabs={[
          { id: 'events', label: historyLabel('Events', 'events') },
          { id: 'grants', label: historyLabel('Grants', 'grants') },
          { id: 'promos', label: historyLabel('Promos', 'promos') },
          { id: 'ledger', label: historyLabel('Meter ledger', 'ledger') },
        ]}
        value={tab}
        onValueChange={(value) => {
          if (value !== tab) {
            setTab(value);
            setShowAll(false);
          }
        }}
        className="max-w-full flex-wrap"
      />
      <div
        role="tabpanel"
        id={`${tabsId}-panel-${tab}`}
        aria-labelledby={`${tabsId}-tab-${tab}`}
        aria-busy={loading}
        className="min-w-0 space-y-2 [overflow-wrap:anywhere]"
      >
        {error ? (
          <p role="alert" className="text-[11px] text-bad">
            {error}
          </p>
        ) : loading && !data ? (
          <p role="status" className="text-[11px] text-ink3">
            Loading customer history…
          </p>
        ) : tab === 'events' ? (
          data?.subscription_events.length ? (
            <ul className="divide-y divide-edge overflow-hidden rounded-md border border-edge">
              {data.subscription_events.slice(0, limit).map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2.5 py-2"
                >
                  <span>
                    <strong className="text-ink">{ev.status}</strong>
                    {ev.previous_status ? ` ← ${ev.previous_status}` : ''} · {ev.plan_id || 'free'}
                    {ev.cancel_reason ? ` (${ev.cancel_reason})` : ''}
                  </span>
                  <span className="text-[11px] tabular-nums text-ink3">
                    {formatDateTime(ev.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-ink3">No subscription events recorded.</p>
          )
        ) : tab === 'grants' ? (
          data?.grants.length ? (
            <ul className="divide-y divide-edge overflow-hidden rounded-md border border-edge">
              {data.grants.slice(0, limit).map((g) => (
                <li
                  key={g.id}
                  className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2.5 py-2"
                >
                  <span>
                    <strong className="text-ink">{g.entitlement_key}</strong> ({g.source_kind} ·{' '}
                    {g.state}){g.grant_amount !== null ? ` ×${g.grant_amount}` : ''}
                  </span>
                  <span className="text-[11px] tabular-nums text-ink3">
                    {formatDateTime(g.starts_at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-ink3">No entitlements or comp grants.</p>
          )
        ) : tab === 'promos' ? (
          data?.promo_redemptions.length ? (
            <ul className="divide-y divide-edge overflow-hidden rounded-md border border-edge">
              {data.promo_redemptions.slice(0, limit).map((p, i) => (
                <li
                  key={`${p.code}-${i}`}
                  className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2.5 py-2"
                >
                  <span>
                    <strong className="font-mono text-ink">{p.code || 'PROMO'}</strong> ·{' '}
                    {p.plan_id} ({p.interval}) · {p.status}
                  </span>
                  <span className="text-[11px] tabular-nums text-ink3">
                    {formatDateTime(p.started_at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-ink3">No promo code redemptions.</p>
          )
        ) : data?.meter_ledger.length ? (
          <ul className="divide-y divide-edge overflow-hidden rounded-md border border-edge">
            {data.meter_ledger.slice(0, limit).map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2.5 py-2"
              >
                <span>
                  <strong className="font-mono text-ink">{row.meter_key}</strong> · {row.reason}
                </span>
                <span
                  className={cn(
                    'font-mono text-[11px] font-semibold',
                    row.delta >= 0 ? 'text-good' : 'text-ink3',
                  )}
                >
                  {row.delta > 0 ? `+${row.delta}` : row.delta} · {formatDateTime(row.created_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-ink3">No meter ledger entries yet.</p>
        )}
        {data && !error && counts[tab] > PREVIEW_ROWS ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] tabular-nums text-ink3" aria-live="polite">
              {showAll ? counts[tab] : PREVIEW_ROWS} of {counts[tab]} entries
            </p>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              aria-expanded={showAll}
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll ? 'Show fewer' : `Show all ${counts[tab]}`}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
