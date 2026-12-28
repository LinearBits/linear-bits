import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { BellIcon, CheckIcon, Loader2Icon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import {
  acknowledgeSystemAlert,
  alertAcknowledged,
  type AlertPage,
  type AlertRow,
} from './systemApi';
import { AckBadge, acknowledgementText, withAcknowledgement, type AckStamp } from './SystemLists';
import { stamp, When, type FetchState } from './systemUi';

/**
 * The five newest alerts. Each row opens the console's details sidebar, where
 * an unacknowledged alert can be acknowledged without leaving the overview.
 */
export function RecentAlerts({
  state,
  onRetry,
  onOpenAlerts,
}: {
  state: FetchState<AlertPage>;
  onRetry: () => void;
  onOpenAlerts: () => void;
}) {
  const host = useAdminDetail();
  const ownerId = useId();
  const { toast } = useToast();
  const [acks, setAcks] = useState<Record<string, AckStamp>>({});
  const [ackBusy, setAckBusy] = useState<string | null>(null);
  const data = state.data;
  const acknowledgements = data?.acknowledgements !== false;
  const rows = useMemo(
    () => (data?.rows ?? []).map((row) => withAcknowledgement(row, acks[row.key])),
    [acks, data?.rows],
  );
  const openKey = host?.spec?.owner === ownerId ? host.spec.key : null;

  const acknowledge = useCallback(
    async (row: AlertRow) => {
      setAckBusy(row.key);
      try {
        const res = await acknowledgeSystemAlert(row.key);
        if (!res.ok) {
          toast(res.error || `Could not acknowledge ${row.key}`, 'bad');
          return;
        }
        const { acknowledged_at, acknowledged_by } = res.data;
        setAcks((current) => ({ ...current, [row.key]: { acknowledged_at, acknowledged_by } }));
        toast(`Acknowledged ${row.key}`, 'good');
      } finally {
        setAckBusy(null);
      }
    },
    [toast],
  );

  const buildSpec = (index: number): AdminDetailSpec | null => {
    const row = rows[index];
    if (!row) return null;
    const acked = alertAcknowledged(row);
    return {
      key: row.key,
      owner: ownerId,
      icon: BellIcon,
      title: <span className="font-mono">{row.key}</span>,
      subtitle: `Fired ${row.fire_count.toLocaleString()} ${row.fire_count === 1 ? 'time' : 'times'}`,
      ...(acknowledgements ? { badges: <AckBadge row={row} /> } : {}),
      body: (
        <AdminDetailSection
          title="Alert"
          fields={[
            { label: 'Alert key', value: <span className="font-mono">{row.key}</span> },
            { label: 'Times fired', value: row.fire_count.toLocaleString() },
            { label: 'Last fired', value: stamp(row.last_fired_at) },
            { label: 'Updated', value: stamp(row.updated_at) },
            ...(acknowledgements
              ? [{ label: 'Acknowledged', value: acknowledgementText(row) }]
              : []),
            {
              label: 'Last message',
              value: row.last_message ? (
                <span className="whitespace-pre-wrap">{row.last_message}</span>
              ) : null,
              wide: true,
            },
          ]}
        />
      ),
      actions: (
        <>
          <button tabIndex={0} type="button" className={btnCls} onClick={onOpenAlerts}>
            All alerts
          </button>
          {acknowledgements && !acked ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={ackBusy !== null}
              onClick={() => void acknowledge(row)}
            >
              {ackBusy === row.key ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Acknowledge
            </button>
          ) : null}
        </>
      ),
      position: `${index + 1} of ${rows.length}`,
      onPrevious: index > 0 ? () => openRef.current(index - 1) : undefined,
      onNext: index < rows.length - 1 ? () => openRef.current(index + 1) : undefined,
    };
  };
  const openAt = (index: number) => {
    const spec = buildSpec(index);
    if (spec && host) host.open(spec);
  };
  const openRef = useRef(openAt);
  openRef.current = openAt;

  const hostRef = useRef(host);
  hostRef.current = host;

  // A refetch or an acknowledgement re-renders the open record in place; an
  // alert the list no longer holds closes.
  useEffect(() => {
    if (!openKey) return;
    const index = rows.findIndex((row) => row.key === openKey);
    if (index >= 0) openRef.current(index);
    else hostRef.current?.close();
  }, [rows, openKey, ackBusy]);

  // Leaving the overview takes its record with it.
  useEffect(
    () => () => {
      const current = hostRef.current;
      if (current?.spec?.owner === ownerId) current.close();
    },
    [ownerId],
  );

  if (data && !data.available) {
    return <p className={cn(consoleChrome.empty, 'm-2.5')}>Ops alerts are not recorded here.</p>;
  }
  if (data && rows.length === 0) {
    return <p className={cn(consoleChrome.empty, 'm-2.5')}>No alert has fired.</p>;
  }
  // The jobs snapshot can land first; an empty list here read as a blank section.
  if (!data && state.status === 'loading') {
    return (
      <div className="p-2.5">
        <LoadingLine>Loading alerts…</LoadingLine>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="p-2.5">
        <ErrorRetry message={state.error} onRetry={onRetry} />
      </div>
    );
  }
  return (
    <>
      <ul
        aria-label="Recent alerts"
        className="divide-y divide-[color:color-mix(in_srgb,var(--border)_50%,transparent)]"
      >
        {rows.map((row, index) => {
          const active = openKey === row.key;
          const content = (
            <>
              <span className="font-mono text-[11px] text-ink">{row.key}</span>
              <span className="min-w-0 flex-1 truncate text-ink3" title={row.last_message}>
                {row.last_message}
              </span>
              {acknowledgements && !alertAcknowledged(row) ? (
                <span
                  className="size-1.5 shrink-0 self-center rounded-full bg-warn"
                  title="Not acknowledged"
                  aria-hidden="true"
                />
              ) : null}
              <span className="shrink-0 text-[11px] text-ink3">
                ×{row.fire_count} · <When iso={row.last_fired_at} />
              </span>
            </>
          );
          const rowCls = 'flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-xs';
          return (
            <li key={row.key}>
              {host ? (
                // Outside a details host (a test, a modal) the row stays plain text.
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={active}
                  onClick={() => openAt(index)}
                  className={cn(
                    rowCls,
                    'transition hover:bg-[color:color-mix(in_srgb,var(--surface-2)_45%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                    active && 'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]',
                  )}
                >
                  {content}
                </button>
              ) : (
                <div className={rowCls}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {data && data.total > 0 ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onOpenAlerts}
          className="border-t border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-1.5 text-left text-[11px] font-semibold text-accent hover:underline"
        >
          All {data.total} alerts →
        </button>
      ) : null}
    </>
  );
}
