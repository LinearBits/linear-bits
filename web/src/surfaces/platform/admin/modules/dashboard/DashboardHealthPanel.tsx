import { type ReactNode } from 'react';
import { HeartPulseIcon } from 'lucide-react';
import { type SiteConfig } from '@linearbits/shared/api/usersApi';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { cn } from '@linearbits/shared/ui/cn';
import {
  flagStoreHealth,
  type AdminFeatureFlagSnapshot,
} from '@admin/modules/flags/featureFlagsApi';
import { HealthGauge, type HealthCheck } from './DashboardVisuals';
import { migrationStatus, type AdminMetrics } from './metricsApi';

/**
 * Health rows share one neutral chrome, so "Maintenance ON" and "3 drifted" —
 * the two states here that need someone to act now — read exactly like "off"
 * and "up to date". The tone paints the value, which is where the reading is.
 */
function StatusChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: 'bad' | 'warn';
}) {
  return (
    <div
      className={cn(
        consoleChrome.statusChip,
        tone === 'bad' && 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)]',
        tone === 'warn' && 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)]',
      )}
    >
      <span className={consoleChrome.statusChipLabel}>{label}</span>
      <span
        className={cn(
          consoleChrome.statusChipValue,
          tone === 'bad' && 'bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
          tone === 'warn' && 'bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function HealthPanel({
  metrics,
  metricsError,
  config,
  error,
  flags,
  flagsError,
  onRetry,
}: {
  metrics: AdminMetrics | null;
  metricsError: string;
  config: SiteConfig | null;
  error?: string;
  flags: AdminFeatureFlagSnapshot | null;
  flagsError: string;
  onRetry: () => void;
}) {
  // The site config and the metrics are separate reads, and each section below
  // reports its own state. A failed config read used to replace the whole
  // panel, so schema drift and a dead database went unreported for exactly as
  // long as Site Config was down.
  if (!config && !metrics && !error && !metricsError) return <LoadingLine>Loading…</LoadingLine>;
  const flagsOn = flags ? flags.flags.filter((flag) => flag.effective).length : 0;
  const flagsHealth = flags ? flagStoreHealth(flags) : null;
  const flagsChip: { value: string; tone?: 'bad' | 'warn' } = !flags
    ? flagsError
      ? { value: 'unavailable', tone: 'bad' }
      : { value: '…' }
    : flagsHealth === 'unavailable'
      ? { value: `${flagsOn}/${flags.flags.length} on · storage unavailable`, tone: 'bad' }
      : flagsHealth === 'degraded'
        ? { value: `${flagsOn}/${flags.flags.length} on · storage degraded`, tone: 'warn' }
        : { value: `${flagsOn}/${flags.flags.length} on` };
  const migration = metrics?.health.migration;
  const seeds = metrics?.health.seeds;
  const seedStatus = metrics?.health.seedStatus;
  const dbLatencyMs = metrics?.health.dbLatencyMs;
  // Learn only cares about its own seeds — jobtrace belongs to the Jobs product,
  // so `seeds.jobSources` stays out of both the total and the fallback count.
  const learnSeedTotal = 2;
  const currentSeeds = seedStatus?.available
    ? [seedStatus.achievements, seedStatus.content].filter(
        (seed) => seed.rowCount > 0 && seed.checksumCurrent,
      ).length
    : seeds
      ? [seeds.achievements, seeds.contentCourses].filter((count) => count > 0).length
      : 0;
  const { label: migrationLabel, tone: migrationTone } = migrationStatus(migration);
  // The gauge reads the same facts as the chips below it, one segment each.
  const checks: HealthCheck[] = [
    {
      label: 'Maintenance',
      state: config ? (config.maintenance?.enabled ? 'bad' : 'good') : error ? 'bad' : 'unknown',
    },
    {
      label: 'Flags',
      state: flagsChip.tone ?? (flags ? 'good' : 'unknown'),
    },
    {
      label: 'Database',
      state: !metrics
        ? metricsError
          ? 'bad'
          : 'unknown'
        : metricsError
          ? 'warn'
          : dbLatencyMs == null
            ? 'bad'
            : 'good',
    },
    { label: 'Migrations', state: metrics ? (migrationTone ?? 'good') : 'unknown' },
    {
      label: 'Seeds',
      state: metrics ? (currentSeeds === learnSeedTotal ? 'good' : 'warn') : 'unknown',
    },
  ];
  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-start justify-between gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] px-2.5 py-2">
        <HealthGauge checks={checks} />
        <InfoButton
          label="About the health checks"
          icon={HeartPulseIcon}
          align="end"
          info={{
            title: 'Health checks',
            summary:
              'Five checks, one segment each: green is fine, amber needs a look, red needs someone now, grey has not been read yet.',
            points: [
              'Maintenance: the learner-facing maintenance notice (red while it is on). Flip it in Site Config.',
              'Flags: the flag store the API enforces, including a degraded or unavailable store.',
              'Database: a live latency probe on every poll; a failed probe is unreachable, never a latency.',
              'Migrations and Seeds: the applied schema and bootstrap seed checksums against this binary.',
            ],
            note: 'If a whole metrics poll fails, the database reads unknown rather than its last latency, and the chips keep the previous schema state under a notice.',
          }}
        />
      </div>
      {config ? (
        <>
          {/* The maintenance notice is flipped from /config in this same console, so a
              config read that failed after the first one leaves these chips
              describing a site that may already have changed. */}
          {error ? (
            <p className="text-[11px] text-warn">
              Last refresh failed — showing the previous health state.
            </p>
          ) : null}
          <StatusChip
            label="Maintenance notice"
            value={config.maintenance?.enabled ? 'ON' : 'off'}
            {...(config.maintenance?.enabled ? { tone: 'bad' as const } : {})}
          />
        </>
      ) : error ? (
        <div className="flex flex-wrap items-center gap-2 text-bad" role="alert">
          <span>{error}</span>
          <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : (
        // Still in flight: the metrics read often lands first, and this used to
        // flash "could not be loaded" with a Retry for a read nobody had lost.
        <StatusChip label="Maintenance notice" value="…" />
      )}
      <StatusChip
        label="Flags"
        value={flagsChip.value}
        {...(flagsChip.tone ? { tone: flagsChip.tone } : {})}
      />
      {metrics?.health ? (
        <div className="space-y-1.5 border-t border-edge pt-1.5">
          {/* A whole metrics read fails exactly when the database is down (the
              count tiles stop being served from cache), and the chips below
              kept the last healthy latency with nothing saying it was old. */}
          {metricsError ? (
            <p role="status" className="text-[11px] text-warn">
              Last metrics refresh failed — schema and seed chips are from the previous read.
            </p>
          ) : null}
          {/* A probe that failed has no latency; the time it took to fail read
              as a healthy database while the counts came from cache. */}
          <StatusChip
            label="DB"
            value={
              metricsError ? 'unknown' : dbLatencyMs == null ? 'unreachable' : `${dbLatencyMs}ms`
            }
            {...(metricsError
              ? { tone: 'warn' as const }
              : dbLatencyMs == null
                ? { tone: 'bad' as const }
                : {})}
          />
          <StatusChip
            label="Schema"
            value={(() => {
              const applied = migration?.appliedVersion || metrics.health.schemaVersion || '—';
              const latest = migration?.latestVersion || '—';
              // Migration names are long enough that "x / x" wrapped onto two
              // lines to say the schema is current. Show the pair only when it
              // is actually a pair.
              return applied === latest ? applied : `${applied} / ${latest}`;
            })()}
          />
          <StatusChip
            label="Migrations"
            value={migrationLabel}
            {...(migrationTone ? { tone: migrationTone } : {})}
          />
          <StatusChip
            label="Seeds"
            value={`${currentSeeds}/${learnSeedTotal} ${seedStatus?.available ? 'current' : 'ready'}`}
          />
        </div>
      ) : metricsError ? (
        <p className="border-t border-edge pt-1.5 text-bad" role="alert">
          Database and schema status unavailable: {metricsError}
        </p>
      ) : null}
      {config ? (
        <p className="text-[11px] text-ink3">Hero slug: {config.homeHeroPageSlug || '—'}</p>
      ) : null}
    </div>
  );
}
