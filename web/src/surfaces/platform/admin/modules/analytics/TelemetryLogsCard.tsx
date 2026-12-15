import { formatDateTime } from '@admin/lib/format';
import { cn } from '@admin/lib/cn';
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
    <div className="rounded-xl border border-edge bg-panel p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-ink">Backend Structured Telemetry Logs</h4>
          <span className="text-[11px] text-ink3">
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
        <p className="text-[11px] text-ink3">No backend telemetry logs matching filter.</p>
      ) : (
        <ul className="max-h-60 space-y-1 overflow-y-auto text-[11px]">
          {(recentLogs ?? []).map((row) => {
            const metaEntries = row.metadata ? Object.entries(row.metadata).slice(0, 4) : [];
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-edge/70 bg-panel2/40 px-2.5 py-1.5"
              >
                <span>
                  <span className="rounded bg-panel px-1.5 py-0.5 font-mono text-[10px] text-ink3 mr-1.5">
                    {row.category}
                  </span>
                  <strong className="font-mono text-ink">{row.event_name}</strong>{' '}
                  {row.feature_key ? `· ${row.feature_key}` : ''}
                  {row.meter_key ? `· ${row.meter_key}` : ''}
                  {row.plan_id ? `· plan:${row.plan_id}` : ''}
                  {metaEntries.length > 0 ? (
                    <span className="ml-1.5 font-mono text-[10px] text-ink3">
                      ({metaEntries.map(([k, v]) => `${k}=${String(v)}`).join(', ')})
                    </span>
                  ) : null}
                </span>
                <span className="text-ink3">
                  <strong
                    className={
                      row.outcome === 'failure'
                        ? 'text-bad'
                        : row.outcome === 'denied'
                          ? 'text-warn'
                          : 'text-good'
                    }
                  >
                    {row.outcome}
                  </strong>{' '}
                  · {formatDateTime(row.created_at)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
