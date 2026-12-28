import { Clock3Icon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { cn } from '@linearbits/shared/ui/cn';
import { type DailyPlatformReportSettings } from './dailyReportApi';
import { lastRunLabel, savedStamp } from './dailyReportHelpers';

export function DailyReportStatusCards({
  statusLabel,
  storedEnabled,
  snapshot,
  stampZone,
  formatStamp,
}: {
  statusLabel: string;
  storedEnabled: boolean;
  snapshot: DailyPlatformReportSettings | null;
  stampZone: string;
  formatStamp: (value: string | null | undefined, timezone: string) => string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3">
        <p className={consoleChrome.metaLabel}>Delivery</p>
        <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-ink">
          <Clock3Icon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />{' '}
          {statusLabel}
        </p>
        <p
          className={cn(
            'mt-1 text-[11px]',
            snapshot?.deliveryConfigured ? 'text-good' : 'text-warn',
          )}
        >
          {snapshot?.deliveryConfigured
            ? 'Email delivery ready'
            : 'Email delivery is not configured'}
        </p>
        <p className="text-[11px] text-ink3">
          {storedEnabled && !snapshot?.deliveryConfigured
            ? 'Automatic delivery requires configured email'
            : storedEnabled && !snapshot?.automaticDeliveryEnabled
              ? 'Automatic delivery is disabled in this environment'
              : storedEnabled && snapshot?.nextScheduledAt
                ? `Next run ${formatStamp(snapshot.nextScheduledAt, stampZone)}`
                : storedEnabled
                  ? 'Next run is not scheduled yet'
                  : 'Automatic delivery is paused'}
        </p>
      </div>
      <div className="rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3">
        <p className={consoleChrome.metaLabel}>Last run</p>
        <p className="mt-1 text-xs font-semibold text-ink">
          {lastRunLabel(snapshot?.lastStatus ?? 'never', snapshot?.lastFailedCount ?? 0)}
        </p>
        <p className="text-[11px] text-ink3">
          {snapshot?.lastStatus === 'never'
            ? 'No attempt recorded'
            : `${snapshot?.lastDeliveredCount ?? 0} delivered · ${snapshot?.lastFailedCount ?? 0} failed`}
        </p>
        {snapshot?.lastAttemptAt ? (
          <p className="text-[11px] text-ink3">
            Last attempt {formatStamp(snapshot.lastAttemptAt, stampZone)}
          </p>
        ) : null}
        {snapshot?.lastSentAt ? (
          <p className="text-[11px] text-ink3">
            Most recent delivery {formatStamp(snapshot.lastSentAt, stampZone)}
          </p>
        ) : null}
        {snapshot?.lastError ? (
          <p className="mt-0.5 break-words text-[11px] text-bad">{snapshot.lastError}</p>
        ) : null}
        {snapshot && savedStamp(snapshot.updatedAt) ? (
          <p className="text-[11px] text-ink3">
            Settings updated {formatStamp(snapshot.updatedAt, stampZone)}
          </p>
        ) : null}
      </div>
    </div>
  );
}
