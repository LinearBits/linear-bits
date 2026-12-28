import { useEffect, useId, useRef } from 'react';
import { ExternalLinkIcon, ScrollTextIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail } from '@admin/shell/detail/adminDetailContext';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { cn } from '@linearbits/shared/ui/cn';
import { stampedTime } from '@admin/lib/format';
import { actionColor, actionLabel } from './dashboardAuditActions';
import { type AuditRow } from './metricsApi';

export function ActivityPanel({
  rows,
  error,
  browsable,
  canOpenAudit,
}: {
  rows: AuditRow[];
  error?: string;
  browsable: ReadonlySet<string>;
  /** The Audit log module rides the Database grant; without it the link would bounce. */
  canOpenAudit: boolean;
}) {
  const detail = useAdminDetail();
  const owner = useId();
  const openKey = detail?.spec?.owner === owner ? detail.spec.key : null;

  const recordLink = (row: AuditRow) =>
    row.record_id && browsable.has(row.resource)
      ? `/admin/data?resource=${row.resource}&open=${encodeURIComponent(row.record_id)}`
      : null;

  const openRow = (index: number) => {
    const row = rows[index];
    if (!row || !detail) return;
    const target = row.resource ? `${row.resource}${row.record_id ? `#${row.record_id}` : ''}` : '';
    const record = recordLink(row);
    detail.open({
      key: String(row.id),
      owner,
      title: row.summary ?? `${actionLabel(row.action)} ${row.resource}`,
      subtitle: `${row.actor_email ?? 'system'} · ${stampedTime(row.created_at)}`,
      icon: ScrollTextIcon,
      badges: (
        <span className={cn(consoleChrome.badge, actionColor(row.action))}>
          {actionLabel(row.action)}
        </span>
      ),
      body: (
        <AdminDetailSection
          title="Audit entry"
          fields={[
            { label: 'Entry', value: <span className="font-mono">#{row.id}</span> },
            { label: 'Action', value: <span className="font-mono">{row.action}</span> },
            { label: 'Actor', value: row.actor_email ?? 'system' },
            { label: 'Role', value: row.actor_role },
            { label: 'Resource', value: target ? <span className="font-mono">{target}</span> : '' },
            { label: 'When', value: stampedTime(row.created_at) },
            { label: 'IP', value: row.ip },
            {
              label: 'Request',
              value: row.request_id ? (
                <span className="break-all font-mono">{row.request_id}</span>
              ) : (
                ''
              ),
            },
            { label: 'Summary', value: row.summary, wide: true },
          ]}
        />
      ),
      actions: (
        <>
          {record ? (
            <GuardedLink to={record} className={btnCls}>
              <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" /> Open record
            </GuardedLink>
          ) : null}
          {canOpenAudit ? (
            <GuardedLink to={`/admin/audit?open=${row.id}`} className={cn(btnCls, 'text-accent')}>
              <ScrollTextIcon className="h-3.5 w-3.5" aria-hidden="true" /> Open in Audit log
            </GuardedLink>
          ) : null}
        </>
      ),
      position: `${index + 1} of ${rows.length}`,
      onPrevious: index > 0 ? () => openRowRef.current(index - 1) : undefined,
      onNext: index < rows.length - 1 ? () => openRowRef.current(index + 1) : undefined,
    });
  };
  const openRowRef = useRef(openRow);
  openRowRef.current = openRow;

  const detailRef = useRef(detail);
  detailRef.current = detail;

  // A poll that brings the open entry back re-renders it with the fresh row;
  // one that has scrolled out of the feed closes.
  useEffect(() => {
    if (!openKey) return;
    const index = rows.findIndex((row) => String(row.id) === openKey);
    if (index >= 0) openRowRef.current(index);
    else detailRef.current?.close();
  }, [openKey, rows]);
  useEffect(
    () => () => {
      const current = detailRef.current;
      if (current?.spec?.owner === owner) current.close();
    },
    [owner],
  );

  // Same precedence as MetricsPanel: a failed 30s poll leaves the rows intact,
  // so blanking a feed the operator was reading is the wrong trade.
  if (error && rows.length === 0) {
    return (
      <p className={consoleChrome.empty} role="alert">
        Activity unavailable: {error}
      </p>
    );
  }
  if (rows.length === 0) return <p className={consoleChrome.empty}>No admin activity yet.</p>;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      {error ? (
        <p className="text-[11px] text-warn">Last refresh failed — showing the previous feed.</p>
      ) : null}
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {rows.map((r, index) => {
          const target = r.resource ? `${r.resource}${r.record_id ? `#${r.record_id}` : ''}` : '';
          const record = recordLink(r);
          const active = openKey === String(r.id);
          const heading = (
            <>
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn('size-1.5 shrink-0 rounded-full bg-current', actionColor(r.action))}
                />
                <span className={cn('text-[10px] font-bold uppercase', actionColor(r.action))}>
                  {actionLabel(r.action)}
                </span>
                <span className="ml-auto text-[10px] text-ink3">{stampedTime(r.created_at)}</span>
              </span>
              <span
                className="block line-clamp-2 whitespace-normal text-xs text-ink2 [overflow-wrap:anywhere]"
                title={r.summary ?? ''}
              >
                {r.summary ?? `${r.action} ${r.resource}`}
              </span>
            </>
          );
          return (
            <li
              key={r.id}
              className={cn(
                'rounded-md border px-2 py-1 transition-colors',
                active
                  ? 'border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]'
                  : 'border-[color:color-mix(in_srgb,var(--border)_50%,transparent)]',
              )}
            >
              {detail ? (
                <button
                  tabIndex={0}
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => openRow(index)}
                  className="block w-full rounded text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
                >
                  {heading}
                </button>
              ) : (
                <div>{heading}</div>
              )}
              <p className="truncate text-[10px] text-ink3">
                {r.actor_email ?? 'system'}
                {target ? ' · ' : ''}
                {target && record ? (
                  <GuardedLink to={record} className="text-accent hover:underline">
                    {target}
                  </GuardedLink>
                ) : (
                  target
                )}
              </p>
            </li>
          );
        })}
      </ul>
      {canOpenAudit ? (
        <GuardedLink to="/admin/audit" className={cn(btnCls, 'mt-1 text-accent')}>
          <ScrollTextIcon className="h-3 w-3" /> View all operation history
        </GuardedLink>
      ) : null}
    </div>
  );
}
