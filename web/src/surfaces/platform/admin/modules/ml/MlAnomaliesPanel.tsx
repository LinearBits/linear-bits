import { ArrowDownRightIcon, ArrowRightIcon, ArrowUpRightIcon } from 'lucide-react';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { cn } from '@linearbits/shared/ui/cn';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { fetchMlAnomalies, type MlAnomalyMetric } from './mlLabApi';
import { MlAnomalyChart } from './MlAnomalyChart';
import { featureLabel, MlChip, MlUnavailable, numLabel, useMlRead } from './mlLabUi';

const SPANS = [30, 90, 180] as const;

export function parseSpan(value: string | null): number {
  const parsed = Number(value);
  return (SPANS as readonly number[]).includes(parsed) ? parsed : 90;
}

const TREND = {
  up: { icon: ArrowUpRightIcon, label: 'trending up' },
  down: { icon: ArrowDownRightIcon, label: 'trending down' },
  flat: { icon: ArrowRightIcon, label: 'flat' },
} as const;

function MetricCard({ metric }: { metric: MlAnomalyMetric }) {
  const { result } = metric;
  const trend = TREND[result.trend];
  const recent = [...result.anomalies].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  const name = featureLabel(metric.metric);
  return (
    <section
      className="min-w-0 space-y-1.5 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-2.5"
      aria-label={`${name} anomalies`}
    >
      <header className="flex flex-wrap items-center gap-1.5">
        <h3 className="text-xs font-semibold capitalize text-ink">{name}</h3>
        <MlBadge title="Anomaly band from a LinearBits machine-learning model" />
        <span className="inline-flex items-center gap-0.5 text-[11px] text-ink3">
          <trend.icon className="h-3 w-3" aria-hidden="true" /> {trend.label}
        </span>
        <span className="ms-auto">
          {result.anomalies.length > 0 ? (
            <MlChip tone="bad">
              {result.anomalies.length} {result.anomalies.length === 1 ? 'anomaly' : 'anomalies'}
            </MlChip>
          ) : (
            <MlChip tone="good">normal</MlChip>
          )}
        </span>
      </header>
      <MlAnomalyChart result={result} label={name} />
      {result.level_shift ? (
        <p className="text-[11px] text-warn">
          Level shift from {result.level_shift.date}: {result.level_shift.delta >= 0 ? '+' : ''}
          {numLabel(result.level_shift.delta)} per day
        </p>
      ) : null}
      {recent.length > 0 ? (
        <ul className="space-y-0.5 text-[11px] tabular-nums">
          {recent.map((anomaly) => (
            <li key={anomaly.date} className="flex flex-wrap items-center gap-x-2">
              <span className="font-mono text-ink3">{anomaly.date}</span>
              <span
                className={cn(
                  'font-semibold',
                  anomaly.direction === 'drop' ? 'text-warn' : 'text-bad',
                )}
              >
                {anomaly.direction}
              </span>
              <span className="text-ink2">
                {numLabel(anomaly.value)} vs {numLabel(anomaly.expected)} expected
              </span>
              <span className="text-ink3">z {numLabel(anomaly.z)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function MlAnomaliesPanel({
  days,
  onDaysChange,
  reload,
}: {
  days: number;
  onDaysChange: (days: number) => void;
  reload: number;
}) {
  const { state, load } = useMlRead(() => fetchMlAnomalies(days), [days, reload]);

  let body;
  if (state.status === 'loading') {
    body = <LoadingLine>Scanning daily metrics…</LoadingLine>;
  } else if (state.status === 'error') {
    body =
      state.httpStatus === 403 || state.httpStatus === 404 ? (
        <MlUnavailable reason={state.error} httpStatus={state.httpStatus} onRetry={load} />
      ) : (
        <ErrorRetry message={state.error} onRetry={load} />
      );
  } else if (!state.data.available) {
    body = <MlUnavailable reason={state.data.reason} onRetry={load} />;
  } else {
    // A metric the model could not score must not just vanish from the grid.
    const skipped = state.data.unavailable ?? [];
    const skippedNote =
      skipped.length > 0 ? (
        <p className="text-[11px] text-warn" role="status">
          Not scored this time:{' '}
          {skipped
            .map((row) => `${featureLabel(row.metric)}${row.reason ? ` (${row.reason})` : ''}`)
            .join(', ')}
          .
        </p>
      ) : null;
    body =
      state.data.metrics.length === 0 ? (
        <>
          <p className="text-xs text-ink3">No metric series came back for this window.</p>
          {skippedNote}
        </>
      ) : (
        <>
          {skippedNote}
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
            {state.data.metrics.map((metric) => (
              <MetricCard key={metric.metric} metric={metric} />
            ))}
          </div>
        </>
      );
  }

  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[11px] text-ink3">
          Shaded band: expected range (weekday seasonality + rolling trend). Dots: anomalous days.
        </p>
        <div
          role="group"
          aria-label="Window"
          className="ms-auto inline-flex gap-0.5 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] p-0.5"
        >
          {SPANS.map((span) => (
            <button
              tabIndex={0}
              key={span}
              type="button"
              aria-pressed={days === span}
              onClick={() => onDaysChange(span)}
              className={cn(
                'min-h-7 rounded-md px-2 text-[11px] font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                days === span ? 'bg-panel text-ink shadow-theme-sm' : 'text-ink3 hover:text-ink',
              )}
            >
              {span} days
            </button>
          ))}
        </div>
      </div>
      {body}
    </div>
  );
}
