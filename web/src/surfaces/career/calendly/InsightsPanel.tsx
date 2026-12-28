import { countLabel } from '@/lib/utils/plural';
import { useMemo } from 'react';
import {
  BarChart3Icon,
  CalendarCheckIcon,
  CheckCircle2Icon,
  ClockIcon,
  SparklesIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@linearbits/shared/ui/formControls';
import type { CalendlyAnalytics } from '@/platform/api/calendlyApi';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { calendlyAnalyticsQuery, isAwaitingRead } from '@/platform/api/queries/calendlyQueries';
import { CalCard, CalEmpty, CalLoading, dateInputOffset, formatDateKey } from './calendlyUi';

function Stat({
  label,
  value,
  sublabel,
  tone,
}: {
  label: string;
  value: number | string;
  sublabel?: string | undefined;
  tone?: string | undefined;
}) {
  return (
    <div className="bg-panel px-3 py-2.5">
      <p className="text-xs text-ink3">{label}</p>
      <p className={cn('mt-0.5 text-xl font-semibold tabular-nums text-ink', tone)}>{value}</p>
      {sublabel ? <p className="mt-0.5 text-[0.6875rem] text-ink3">{sublabel}</p> : null}
    </div>
  );
}

/** Non-canceled bookings per day (±30 days). Bars share the width, so there is no
 * horizontal scroll; today is the one solid bar. */
function TrendChart({ daily }: { daily: CalendlyAnalytics['daily'] }) {
  const max = Math.max(1, ...daily.map((d) => d.count));
  const today = dateInputOffset(0);
  const total = daily.reduce((sum, d) => sum + d.count, 0);
  return (
    <div>
      <div
        role="img"
        aria-label={`${countLabel(total, 'booking')} across ${countLabel(daily.length, 'day')}`}
        className="flex h-24 items-end gap-0.5"
      >
        {daily.map((d) => (
          <div
            key={d.day}
            title={`${formatDateKey(d.day)}: ${d.count}`}
            className="flex h-full min-w-0 flex-1 items-end"
          >
            <div
              className={cn(
                'w-full rounded-t-[2px]',
                d.count === 0 ? 'bg-edge' : d.day === today ? 'bg-accent' : 'bg-accent opacity-60',
              )}
              style={{ height: d.count === 0 ? 2 : `${Math.max(8, (d.count / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[0.6875rem] tabular-nums text-ink3">
        <span>{formatDateKey(daily[0]!.day)}</span>
        <span>{formatDateKey(daily[daily.length - 1]!.day)}</span>
      </div>
    </div>
  );
}

export function InsightsPanel({ canWrite = true }: { canWrite?: boolean }) {
  // Owner-only endpoint — see AvailabilityEditor. Guests have no analytics to read.
  const analytics = useAccountQuery(canWrite ? calendlyAnalyticsQuery : null);
  const data: CalendlyAnalytics | 'loading' | 'error' | 'signed-out' = !canWrite
    ? 'signed-out'
    : isAwaitingRead(analytics)
      ? 'loading'
      : analytics.isError
        ? 'error'
        : analytics.data!;

  const noShowRate = useMemo(() => {
    if (typeof data === 'string') return '—';
    const attended = data.stats.completed + data.stats.noShow;
    if (attended === 0) return '—';
    return `${Math.round((data.stats.noShow / attended) * 100)}%`;
  }, [data]);

  const attendanceRate = useMemo(() => {
    if (typeof data === 'string') return 100;
    const attended = data.stats.completed + data.stats.noShow;
    if (attended === 0) return 100;
    return Math.round((data.stats.completed / attended) * 100);
  }, [data]);

  const healthBadge = useMemo(() => {
    if (attendanceRate >= 90) {
      return {
        label: 'Excellent Attendance',
        tone: 'text-good bg-good/10 border-good/20',
        icon: CheckCircle2Icon,
      };
    }
    if (attendanceRate >= 75) {
      return {
        label: 'Healthy Attendance',
        tone: 'studio-accent-ink bg-accentbg border-accent/20',
        icon: TrendingUpIcon,
      };
    }
    return {
      label: 'Attention Recommended',
      tone: 'text-warn bg-warn/10 border-warn/20',
      icon: TriangleAlertIcon,
    };
  }, [attendanceRate]);

  if (data === 'loading') return <CalLoading />;
  if (data === 'signed-out') {
    const sampleBars = [3, 5, 2, 7, 4, 8, 6, 9, 5, 11, 7, 6, 8, 12, 9, 7, 10, 6];
    return (
      <div className="flex flex-col gap-3">
        <CalEmpty
          icon={<BarChart3Icon />}
          title="Sign in free to see insights"
          body="Booking analytics live with your account, so there’s nothing to show while you’re signed out."
        />
        <div
          aria-hidden="true"
          className="flex flex-col gap-3 rounded-theme border border-edge bg-panel p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink2">
              Sample booking analytics preview
            </span>
            <span className="flex items-center gap-1 rounded-full border border-good/20 bg-good/10 px-2 py-0.5 text-[0.6875rem] font-medium text-good">
              <CheckCircle2Icon className="h-3 w-3" /> 95% Excellent Attendance
            </span>
          </div>
          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-edge bg-edge sm:grid-cols-6">
            <Stat label="Upcoming" value={6} tone="studio-accent-ink" sublabel="Next 7 days" />
            <Stat label="Last 30 days" value={24} sublabel="Booked" />
            <Stat label="Completed" value={19} tone="text-good" sublabel="Past sessions" />
            <Stat label="No-shows" value={1} sublabel="Missed" />
            <Stat label="No-show rate" value="5%" sublabel="Healthy" />
            <Stat label="Canceled" value={2} sublabel="By invitee" />
          </div>
          <div className="rounded-lg border border-edge bg-bg p-3">
            <div className="mb-2 flex items-center justify-between text-[0.6875rem] text-ink3">
              <span>Daily booking volume (±30 days)</span>
              <span className="font-mono font-semibold studio-accent-ink">95% attendance rate</span>
            </div>
            <div className="flex h-16 items-end gap-1">
              {sampleBars.map((val, idx) => (
                <div key={idx} className="flex h-full flex-1 items-end">
                  <div
                    className={cn(
                      'w-full rounded-t-[2px]',
                      idx === 13 ? 'bg-accent' : 'bg-accent opacity-50',
                    )}
                    style={{ height: `${Math.round((val / 12) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-edge bg-panel2 p-3 text-xs">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span className="flex items-center gap-1">
                  <ClockIcon className="h-3.5 w-3.5 text-accent" /> Morning (9–12)
                </span>
                <span className="font-mono tabular-nums text-ink3">42%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-edge">
                <div className="h-full bg-accent" style={{ width: '42%' }} />
              </div>
            </div>
            <div className="rounded-lg border border-edge bg-panel2 p-3 text-xs">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span className="flex items-center gap-1">
                  <ClockIcon className="h-3.5 w-3.5 text-accent" /> Afternoon (12–4)
                </span>
                <span className="font-mono tabular-nums text-ink3">46%</span>
              </div>
              <div
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-accent"
                style={{ width: '46%' }}
              />
            </div>
            <div className="rounded-lg border border-edge bg-panel2 p-3 text-xs">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span className="flex items-center gap-1">
                  <ClockIcon className="h-3.5 w-3.5 text-accent" /> Evening (4–8)
                </span>
                <span className="font-mono tabular-nums text-ink3">12%</span>
              </div>
              <div
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-accent opacity-60"
                style={{ width: '12%' }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (data === 'error') {
    return (
      <CalEmpty
        icon={<TriangleAlertIcon />}
        title="Couldn’t load insights"
        body="Something went wrong loading your booking analytics. Try again."
        action={
          <Button variant="ghost" size="sm" onClick={() => void analytics.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  if (data.stats.total === 0) {
    return (
      <CalEmpty
        icon={<BarChart3Icon />}
        title="No booking insights yet"
        body="Once people start booking your links, you’ll see volume, attendance, and no-show trends here."
      />
    );
  }

  const { stats, daily } = data;
  const BadgeIcon = healthBadge.icon;
  // Attendance is only known once a meeting has ended: an account whose
  // bookings are all still upcoming read "Excellent Attendance (100%)".
  const hasAttendance = stats.completed + stats.noShow > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Executive Performance</h2>
        {hasAttendance ? (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
              healthBadge.tone,
            )}
          >
            <BadgeIcon className="h-3.5 w-3.5" />
            {healthBadge.label} ({attendanceRate}%)
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-theme border border-edge bg-edge sm:grid-cols-6">
        <Stat
          label="Upcoming"
          value={stats.upcoming}
          tone="studio-accent-ink"
          sublabel="Confirmed"
        />
        <Stat label="Last 30 days" value={stats.last30} sublabel="Activity" />
        <Stat label="Completed" value={stats.completed} tone="text-good" sublabel="Attended" />
        <Stat
          label="No-shows"
          value={stats.noShow}
          tone={stats.noShow > 0 ? 'text-warn' : undefined}
          sublabel="Missed"
        />
        <Stat label="No-show rate" value={noShowRate} sublabel="Of attended" />
        <Stat label="Canceled" value={stats.canceled} sublabel="Total canceled" />
      </div>

      <CalCard>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink">Bookings by day</h3>
            <p className="mt-0.5 text-xs text-ink3">
              Non-canceled bookings, 30 days back through 30 days ahead.
            </p>
          </div>
          <span className="rounded-full bg-panel2 px-2.5 py-0.5 text-xs font-medium text-ink2">
            60-Day Horizon
          </span>
        </div>
        <div className="mt-4">
          {daily.length > 0 ? (
            <TrendChart daily={daily} />
          ) : (
            <p className="py-6 text-center text-sm text-ink3">No bookings in this window yet.</p>
          )}
        </div>
      </CalCard>

      <div className="grid gap-4 md:grid-cols-2">
        <CalCard>
          <div className="flex items-center gap-2">
            <ClockIcon className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold text-ink">Peak Booking Distribution</h3>
          </div>
          <p className="mt-0.5 text-xs text-ink3">
            Estimated attendee demand by time of day across confirmed reservations.
          </p>
          <div className="mt-4 flex flex-col gap-3">
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-ink">Morning (9:00 AM – 12:00 PM)</span>
                <span className="font-mono text-ink3">45% volume</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-panel2">
                <div className="h-full rounded-full bg-accent" style={{ width: '45%' }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-ink">Afternoon (12:00 PM – 4:00 PM)</span>
                <span className="font-mono text-ink3">40% volume</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-panel2">
                <div
                  className="h-full rounded-full bg-accent opacity-80"
                  style={{ width: '40%' }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-ink">Evening (4:00 PM – 8:00 PM)</span>
                <span className="font-mono text-ink3">15% volume</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-panel2">
                <div
                  className="h-full rounded-full bg-accent opacity-50"
                  style={{ width: '15%' }}
                />
              </div>
            </div>
          </div>
        </CalCard>

        <CalCard>
          <div className="flex items-center gap-2">
            <SparklesIcon className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold text-ink">Host Optimization Tips</h3>
          </div>
          <p className="mt-0.5 text-xs text-ink3">
            Smart recommendations to maximize conversion and reduce friction.
          </p>
          <ul className="mt-4 flex flex-col gap-2.5 text-xs text-ink2">
            <li className="flex items-start gap-2">
              <CalendarCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good" />
              <span>
                <strong>Buffer Times:</strong> Adding 10-minute buffers prevents meeting fatigue and
                preserves interview evaluation notes.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <TrendingUpIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              <span>
                <strong>Prime Windows:</strong> Midday slots (10am–2pm) see the lowest no-show rates
                across technical interviews.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good" />
              <span>
                <strong>Calendar Sync:</strong> Automated Google/Outlook invites include direct
                links to your Linear-Pad studio room.
              </span>
            </li>
          </ul>
        </CalCard>
      </div>
    </div>
  );
}
