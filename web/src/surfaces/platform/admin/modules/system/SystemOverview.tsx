import { useCallback } from 'react';
import {
  BarChart3Icon,
  CalendarClockIcon,
  DatabaseZapIcon,
  FileTextIcon,
  MailIcon,
  SproutIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { AdminTable } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { ageLabel, fetchSystemAlerts, fetchSystemJobs } from './systemApi';
import { RecentAlerts } from './RecentAlertsSection';
import {
  BacklogCard,
  OverviewSection,
  RUN_COLUMNS,
  RUN_DETAIL,
  SEED_COLUMNS,
  SEED_DETAIL,
} from './SystemOverviewSections';
import { useSystemFetch } from './systemUi';

export function SystemOverview({
  reload,
  onRetry,
  onOpenAlerts,
}: {
  reload: number;
  onRetry: () => void;
  onOpenAlerts: () => void;
}) {
  const jobs = useSystemFetch(fetchSystemJobs, reload);
  const loadAlerts = useCallback(() => fetchSystemAlerts({ pageSize: 5 }), []);
  const alerts = useSystemFetch(loadAlerts, reload);

  if (jobs.status === 'error' && !jobs.data) {
    return (
      <div className="p-3">
        <ErrorRetry message={jobs.error} onRetry={onRetry} layout="banner" />
      </div>
    );
  }
  if (!jobs.data) {
    return (
      <div className="p-3">
        <LoadingLine>Loading background state…</LoadingLine>
      </div>
    );
  }
  const j = jobs.data;
  const m = j.migrations;
  const lastRun = j.platformReports.runs[0];
  const currentSeeds = j.seeds.filter((s) => s.checksum_current).length;
  const failedDeliveries = j.platformReports.deliveries.failed ?? 0;

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
      {jobs.status === 'error' ? (
        <ErrorRetry message={jobs.error} onRetry={onRetry} layout="banner" />
      ) : null}
      <StatGrid className="xl:grid-cols-3">
        <StatCard
          label="Migrations"
          icon={DatabaseZapIcon}
          value={
            m.available ? (m.upToDate ? 'Up to date' : `${m.pendingCount} pending`) : 'Unknown'
          }
          tone={!m.available ? 'warn' : m.upToDate ? 'good' : 'bad'}
          alarm={m.available && m.driftedCount > 0}
          {...(m.available && m.totalCount > 0
            ? { ring: { value: m.appliedCount, max: m.totalCount, label: 'Migrations applied' } }
            : {})}
          sub={
            <>
              applied {m.appliedVersion || '—'} · binary {m.latestVersion || '—'} · {m.appliedCount}
              /{m.totalCount}
              {m.driftedCount > 0 ? ` · ${m.driftedCount} drifted` : ''}
            </>
          }
          info={{
            summary:
              'The last migration applied to this database against the newest one compiled into the running binary.',
            note: 'Drifted means an applied migration file changed after it ran — its checksum no longer matches. Pending ones apply on the next boot or through scripts/migrate-db.sh.',
          }}
        />
        <BacklogCard
          label="Mail outbox"
          icon={MailIcon}
          backlog={j.mailOutbox}
          to="?tab=mail"
          info={{
            summary:
              'Transactional mail waiting to send: pending plus retrying rows, the oldest one, what failed for good in 7 days and what went out in the last 24 hours.',
            note: 'Failed counts dead-lettered rows — the worker gave up after its retries. Open the Mail tab for the rows themselves.',
          }}
        />
        <BacklogCard
          label="Booking outbox"
          icon={CalendarClockIcon}
          backlog={j.calendlyOutbox}
          info={{
            summary:
              'Scheduling notifications waiting to send, with the same retry and dead-letter counts as the mail outbox.',
          }}
        />
        <StatCard
          label="Problem stats"
          icon={BarChart3Icon}
          value={j.problemStats.available ? `${ageLabel(j.problemStats.refreshed_at)} ago` : '—'}
          tone={j.problemStats.available ? 'info' : 'neutral'}
          sub={
            j.problemStats.available
              ? `watermark ${j.problemStats.watermark ? ageLabel(j.problemStats.watermark) + ' ago' : 'none yet'}`
              : 'Not recorded here'
          }
          info={{
            summary:
              'When the problem-stats rollup last refreshed, and the newest activity it has folded in (the watermark).',
            note: 'A refresh that stops moving means the worker that owns it is not running; nothing else reports it.',
          }}
        />
        <StatCard
          label="Daily platform report"
          icon={FileTextIcon}
          value={lastRun ? lastRun.status : j.platformReports.available ? 'No runs yet' : '—'}
          tone={
            lastRun
              ? lastRun.status === 'sent'
                ? 'good'
                : lastRun.status === 'failed'
                  ? 'bad'
                  : 'warn'
              : 'neutral'
          }
          {...(lastRun && lastRun.recipient_count > 0
            ? {
                ring: {
                  value: lastRun.delivered_count,
                  max: lastRun.recipient_count,
                  label: 'Recipients delivered',
                },
              }
            : {})}
          sub={
            lastRun
              ? `${lastRun.delivered_count}/${lastRun.recipient_count} delivered · ${failedDeliveries} failed 30d`
              : 'Not recorded here'
          }
          info={{
            summary:
              "The owner's daily system report: the latest run's status and how many recipients it reached.",
            note: 'Schedule, recipients and Send now live in Site Config → Daily report.',
          }}
        />
        <StatCard
          label="Seeds"
          icon={SproutIcon}
          value={`${currentSeeds}/${j.seeds.length} current`}
          tone={j.seeds.length > 0 && currentSeeds === j.seeds.length ? 'good' : 'warn'}
          {...(j.seeds.length > 0
            ? { ring: { value: currentSeeds, max: j.seeds.length, label: 'Seeds current' } }
            : {})}
          sub="Bootstrap seed checksums vs the binary"
          info={{
            summary:
              'Bootstrap seeds whose stored checksum matches the seed compiled into this binary.',
          }}
        />
      </StatGrid>
      {j.mailOutbox.last_error || j.calendlyOutbox.last_error ? (
        <div className="space-y-1 rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_5%,transparent)] p-2.5 text-[11px]">
          {j.mailOutbox.last_error ? (
            <p className="break-words">
              <b className="text-bad">Mail outbox last error:</b>{' '}
              <span className="text-ink2">{j.mailOutbox.last_error}</span>
            </p>
          ) : null}
          {j.calendlyOutbox.last_error ? (
            <p className="break-words">
              <b className="text-bad">Booking outbox last error:</b>{' '}
              <span className="text-ink2">{j.calendlyOutbox.last_error}</span>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <OverviewSection
          title="Recent alerts"
          info={{
            summary:
              'The five alert keys that fired most recently. Each key is one row, overwritten on every firing.',
            points: [
              'Open an alert for its full message and acknowledgement.',
              'Acknowledge it from the details so the next owner knows it was seen.',
            ],
          }}
        >
          <RecentAlerts state={alerts} onRetry={onRetry} onOpenAlerts={onOpenAlerts} />
        </OverviewSection>
        <OverviewSection
          title="Platform report runs"
          info={{
            summary: 'The latest daily platform report runs, newest first.',
            points: ['Open a run for its completion time and full error.'],
          }}
        >
          {j.platformReports.available ? (
            <AdminTable
              label="Platform report runs"
              rows={j.platformReports.runs}
              columns={RUN_COLUMNS}
              rowKey={(row) => String(row.id)}
              detail={RUN_DETAIL}
              empty="No report has run yet."
              minWidth="28rem"
              focusable={false}
            />
          ) : (
            <p className={cn(consoleChrome.empty, 'm-2.5')}>
              Platform reports are not recorded here.
            </p>
          )}
        </OverviewSection>
      </div>
      <OverviewSection
        title="Bootstrap seeds"
        info={{
          summary:
            'Seed runs recorded in seed_runs: status, row count, and whether the checksum matches this binary.',
          note: 'Workers report only through what they write — outboxes, report runs, the stats watermark and seed runs. There is no live worker heartbeat, so a worker with no ledger has no status to show here.',
        }}
      >
        <AdminTable
          label="Bootstrap seeds"
          rows={j.seeds}
          columns={SEED_COLUMNS}
          rowKey={(row) => row.name}
          detail={SEED_DETAIL}
          empty="No seed state recorded."
          minWidth="28rem"
          focusable={false}
        />
      </OverviewSection>
    </div>
  );
}
