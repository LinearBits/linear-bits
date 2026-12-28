import { StatusCode, TimestampInfo } from '@linearbits/design/ui/TelemetryPrimitives';
import { formatDateTime } from '@admin/lib/format';
import { cn } from '@linearbits/shared/ui/cn';
import { inputCls } from '@admin/shell/forms/adminFormUi';

export type TelemetryLogRow = {
  id: number;
  category: string;
  event_name: string;
  outcome: string;
  plan_id: string;
  feature_key: string;
  meter_key: string;
  metadata?: Record<string, unknown>;
  created_at: string;
};

export function TelemetryLogsCard({
  recentLogs,
  summary,
  logCategory,
  onLogCategoryChange,
  logOutcome,
  onLogOutcomeChange,
  logQuery,
  onLogQueryChange,
  logLimit,
  onLogLimitChange,
}: {
  recentLogs: TelemetryLogRow[] | undefined;
  summary:
    | {
        total_logs_24h: number;
        failure_logs_24h: number;
        denied_logs_24h: number;
      }
    | undefined;
  logCategory: string;
  onLogCategoryChange: (value: string) => void;
  logOutcome: string;
  onLogOutcomeChange: (value: string) => void;
  logQuery: string;
  onLogQueryChange: (value: string) => void;
  logLimit: number;
  onLogLimitChange: (value: number) => void;
}) {
  return (
    <div className="rounded-[var(--radius)] border border-border-default bg-surface-100 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="heading-default text-ink">Backend Structured Telemetry Logs</h4>
          <span className="font-mono text-[11px] tabular-nums text-foreground-lighter">
            24h: {summary?.total_logs_24h ?? 0} total · {summary?.failure_logs_24h ?? 0} failures ·{' '}
            {summary?.denied_logs_24h ?? 0} denied · 90d auto-retention
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            aria-label="Filter telemetry category"
            className={cn(inputCls, 'w-auto px-2 py-1 text-xs')}
            value={logCategory}
            onChange={(e) => onLogCategoryChange(e.target.value)}
          >
            <option value="all">All categories</option>
            <option value="billing">Billing</option>
            <option value="entitlement">Entitlement</option>
            <option value="quota">Quota</option>
            <option value="analytics">Analytics</option>
          </select>
          <select
            aria-label="Filter telemetry outcome"
            className={cn(inputCls, 'w-auto px-2 py-1 text-xs')}
            value={logOutcome}
            onChange={(e) => onLogOutcomeChange(e.target.value)}
          >
            <option value="all">All outcomes</option>
            <option value="ok">ok</option>
            <option value="denied">denied</option>
            <option value="failure">failure</option>
          </select>
          <input
            aria-label="Search telemetry logs"
            className={cn(inputCls, 'w-36 px-2 py-1 text-xs')}
            placeholder="Search event, meter..."
            value={logQuery}
            onChange={(e) => onLogQueryChange(e.target.value)}
          />
          <select
            aria-label="Telemetry log limit"
            className={cn(inputCls, 'w-auto px-2 py-1 text-xs')}
            value={String(logLimit)}
            onChange={(e) => onLogLimitChange(Number(e.target.value))}
          >
            <option value="50">50 rows</option>
            <option value="100">100 rows</option>
            <option value="200">200 rows</option>
          </select>
        </div>
      </div>
      {(recentLogs?.length ?? 0) === 0 ? (
        <p className="text-[11px] text-foreground-lighter">
          No backend telemetry logs matching filter.
        </p>
      ) : (
        <ul className="max-h-60 space-y-1.5 overflow-y-auto text-[11px]">
          {(recentLogs ?? []).map((row) => {
            const metaEntries = row.metadata ? Object.entries(row.metadata).slice(0, 4) : [];
            const outcomeTone =
              row.outcome === 'failure' ? 'bad' : row.outcome === 'denied' ? 'warn' : 'good';
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border-muted bg-surface-75 px-2.5 py-1.5"
              >
                <span className="text-foreground-light">
                  <span className="mr-1.5 rounded-[4px] border border-border-default bg-surface-100 px-1.5 py-0.5 font-mono text-[10px] text-foreground-lighter">
                    {row.category}
                  </span>
                  <strong className="font-mono text-ink">{row.event_name}</strong>{' '}
                  {row.feature_key ? `· ${row.feature_key}` : ''}
                  {row.meter_key ? `· ${row.meter_key}` : ''}
                  {row.plan_id ? `· plan:${row.plan_id}` : ''}
                  {metaEntries.length > 0 ? (
                    <span className="ml-1.5 font-mono text-[10px] text-foreground-lighter">
                      ({metaEntries.map(([k, v]) => `${k}=${String(v)}`).join(', ')})
                    </span>
                  ) : null}
                </span>
                <span className="inline-flex items-center gap-1.5 text-foreground-lighter">
                  <StatusCode code={row.outcome} tone={outcomeTone} />
                  <TimestampInfo
                    value={row.created_at}
                    label={formatDateTime(row.created_at)}
                    className="text-[11px]"
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
