import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  CalendarClockIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  FlameIcon,
  GiftIcon,
  ListChecksIcon,
  RefreshCwIcon,
  RepeatIcon,
  SparklesIcon,
  UserPlusIcon,
} from 'lucide-react';
import {
  fetchAdminUserLearning,
  type AdminUserLearning,
} from '@linearbits/shared/api/adminUsersApi';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, pct, stampedTime } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry } from '@admin/shell/forms/adminFormUi';
import { StatCard, StatGrid } from '@admin/shell/StatCard';

/**
 * The account's learning footprint: progress, usage meters, reviews,
 * enrollments, saved-thing counts, mail preferences, terms, sign-in providers
 * and referral. A Users view read; every block the server could not answer
 * (a table it does not have) shows an Unavailable chip instead of a number.
 */
export function UserLearningPanel({ userId }: { userId: string }) {
  const [learning, setLearning] = useState<AdminUserLearning | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const request = useLatestRequest();

  useEffect(() => {
    const id = request.begin();
    setLoading(true);
    setError('');
    void fetchAdminUserLearning(userId)
      .then((next) => {
        if (!request.isLatest(id)) return;
        setLearning(next);
      })
      .catch((err: unknown) => {
        if (!request.isLatest(id)) return;
        setLearning(null);
        setError(err instanceof Error ? err.message : 'Could not load learning data');
      })
      .finally(() => {
        if (request.isLatest(id)) setLoading(false);
      });
    return () => {
      request.begin();
    };
  }, [request, userId, reload]);

  const refresh = useCallback(() => setReload((n) => n + 1), []);

  return (
    <div data-testid="panel-learning" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={consoleChrome.metaLabel}>Learning</p>
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          onClick={refresh}
          disabled={loading}
          aria-label="Refresh learning"
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
        </button>
      </div>
      {loading && !learning ? (
        <LearningSkeleton />
      ) : error && !learning ? (
        <ErrorRetry layout="banner" message={error} onRetry={refresh} />
      ) : learning ? (
        <>
          {error ? <ErrorRetry layout="banner" message={error} onRetry={refresh} /> : null}
          <ProgressSection progress={learning.progress} />
          <UsageSection usage={learning.usage} />
          <ReviewsSection reviews={learning.reviews} />
          <EnrollmentsSection enrollments={learning.enrollments} />
          <CountsSection counts={learning.counts} />
          <MailSection mail={learning.mail} />
          <TermsSection terms={learning.terms} />
          <IdentitiesSection identities={learning.identities} />
          <ReferralSection referral={learning.referral} />
        </>
      ) : null}
    </div>
  );
}

function LearningSkeleton() {
  return (
    <div role="status" aria-label="Loading learning" className="space-y-3">
      <span className="sr-only">Loading learning…</span>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="h-14 animate-pulse rounded-lg bg-panel2" />
        ))}
      </div>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-lg bg-panel2" />
      ))}
    </div>
  );
}

function Section({
  title,
  available,
  summary,
  children,
}: {
  title: string;
  /** False renders the Unavailable chip and no body. */
  available: boolean;
  summary?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-2 border-t border-edge pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={consoleChrome.metaLabel}>{title}</p>
        {available ? summary : <UnavailableChip />}
      </div>
      {available ? children : null}
    </section>
  );
}

function UnavailableChip() {
  return (
    <span
      className={cn(
        consoleChrome.badge,
        'border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] text-warn',
      )}
    >
      Unavailable
    </span>
  );
}

function count(value: number | null): ReactNode {
  return value === null ? <UnavailableChip /> : value.toLocaleString();
}

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink3">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

function ProgressSection({ progress }: { progress: AdminUserLearning['progress'] }) {
  const { attempted, solved, activeDays30 } = progress;
  return (
    <Section
      title="Progress"
      available={progress.available}
      summary={
        <span className="text-[11px] text-ink3">
          Last activity:{' '}
          {progress.lastActivityAt ? stampedTime(progress.lastActivityAt) : 'none recorded'}
        </span>
      }
    >
      {/* The workspace column is narrow at every width: two cards a row, three
          only on the widest screens. */}
      <StatGrid className="md:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-3">
        <StatCard
          label="Attempted"
          value={count(attempted)}
          icon={ListChecksIcon}
          tone="accent"
          info={{
            summary: 'Problems with at least one attempt in this account’s progress record.',
          }}
        />
        <StatCard
          label="Solved"
          value={count(solved)}
          icon={CheckCircle2Icon}
          tone="good"
          {...(solved !== null && attempted !== null && attempted > 0
            ? {
                sub: `of ${attempted.toLocaleString()} attempted`,
                ring: { value: solved, max: attempted, label: 'Solved of attempted' },
              }
            : {})}
          info={{ summary: 'Problems this account has mastered, out of those it attempted.' }}
        />
        <StatCard
          label="XP"
          value={count(progress.xpTotal)}
          icon={SparklesIcon}
          tone="accent"
          info={{ summary: 'The XP total on the profile — the same number the learner sees.' }}
        />
        <StatCard
          label="Streak"
          value={count(progress.streakDays)}
          {...(progress.streakDays !== null ? { sub: 'days in a row' } : {})}
          icon={FlameIcon}
          tone="warn"
          info={{
            summary:
              'Consecutive study days (UTC) ending today or yesterday, counted the way the learner dashboard counts them.',
          }}
        />
        <StatCard
          label="Active days (30d)"
          value={count(activeDays30)}
          icon={CalendarDaysIcon}
          tone="info"
          {...(activeDays30 !== null
            ? { ring: { value: activeDays30, max: 30, label: 'Active days of the last 30' } }
            : {})}
          info={{ summary: 'Distinct study days in the last 30, from the learning activity log.' }}
        />
      </StatGrid>
    </Section>
  );
}

function UsageSection({ usage }: { usage: AdminUserLearning['usage'] }) {
  return (
    <Section
      title="Usage meters"
      available={usage.available}
      summary={
        <span className={consoleChrome.statusChip}>
          <span className={consoleChrome.statusChipLabel}>plan</span>
          <span className={consoleChrome.statusChipValue}>{usage.effectivePlan ?? '—'}</span>
        </span>
      }
    >
      {usage.meters.length === 0 ? (
        <p className="text-[11px] text-ink3">No meters recorded.</p>
      ) : (
        <table className="w-full text-[11px]" aria-label="Usage meters">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-[0.06em] text-ink3">
              <th className="py-1 pr-2 font-semibold">Meter</th>
              <th className="py-1 pr-2 font-semibold">Used / limit</th>
              <th className="py-1 pr-2 font-semibold">Remaining</th>
              <th className="py-1 pr-2 font-semibold">Period</th>
              <th className="py-1 font-semibold">Resets</th>
            </tr>
          </thead>
          <tbody>
            {usage.meters.map((meter) => (
              <tr key={meter.meter} className="border-t border-edge">
                <td className="py-1 pr-2 font-mono text-ink2">{meter.meter}</td>
                <td className="py-1 pr-2 tabular-nums text-ink">
                  {meter.used.toLocaleString()} /{' '}
                  {meter.unlimited || meter.limit === null ? '∞' : meter.limit.toLocaleString()}
                </td>
                <td className="py-1 pr-2 tabular-nums text-ink2">
                  {meter.unlimited ? '∞' : meter.remaining === null ? '—' : meter.remaining}
                </td>
                <td className="py-1 pr-2 text-ink2">{meter.period || '—'}</td>
                <td className="py-1 text-ink2">
                  {meter.resetsAt ? formatDateTime(meter.resetsAt) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

function ReviewsSection({ reviews }: { reviews: AdminUserLearning['reviews'] }) {
  return (
    <Section title="Reviews" available={reviews.available}>
      <StatGrid className="md:grid-cols-2 xl:grid-cols-2">
        <StatCard
          label="Due"
          value={count(reviews.due)}
          icon={CalendarClockIcon}
          tone={reviews.due ? 'warn' : 'neutral'}
          info={{ summary: 'Spaced-repetition reviews due now for this account.' }}
        />
        <StatCard
          label="Scheduled"
          value={count(reviews.scheduled)}
          icon={RepeatIcon}
          tone="accent"
          info={{ summary: 'Reviews on the account’s schedule, due later.' }}
        />
      </StatGrid>
    </Section>
  );
}

function EnrollmentsSection({ enrollments }: { enrollments: AdminUserLearning['enrollments'] }) {
  return (
    <Section
      title="Enrollments"
      available={enrollments.available}
      summary={<span className="text-[11px] text-ink3">{enrollments.items.length}</span>}
    >
      {enrollments.items.length === 0 ? (
        <p className="text-[11px] text-ink3">No enrollments.</p>
      ) : (
        <table className="w-full text-[11px]" aria-label="Enrollments">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-[0.06em] text-ink3">
              <th className="py-1 pr-2 font-semibold">Course</th>
              <th className="py-1 pr-2 font-semibold">Status</th>
              <th className="py-1 pr-2 font-semibold">Progress</th>
              <th className="py-1 pr-2 font-semibold">Enrolled</th>
              <th className="py-1 font-semibold">Updated</th>
            </tr>
          </thead>
          <tbody>
            {enrollments.items.map((item) => (
              <tr key={item.courseId} className="border-t border-edge">
                <td className="py-1 pr-2 font-mono text-ink2">{item.courseId}</td>
                <td className="py-1 pr-2 text-ink">{item.status || '—'}</td>
                <td className="py-1 pr-2 tabular-nums text-ink2">
                  {item.progress === null ? '—' : pct(item.progress)}
                </td>
                <td className="py-1 pr-2 text-ink2">
                  {item.enrolledAt ? formatDateTime(item.enrolledAt) : '—'}
                </td>
                <td className="py-1 text-ink2">
                  {item.updatedAt ? formatDateTime(item.updatedAt) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

const COUNT_LABELS: readonly [keyof AdminUserLearning['counts'], string][] = [
  ['notes', 'Notes'],
  ['bookmarks', 'Bookmarks'],
  ['tags', 'Tags'],
  ['prepPlans', 'Plans'],
  ['credentials', 'Credentials'],
  ['submissions', 'Submissions'],
  ['studyCanvases', 'Study canvases'],
];

function CountsSection({ counts }: { counts: AdminUserLearning['counts'] }) {
  return (
    <Section title="Saved" available>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
        {COUNT_LABELS.map(([key, label]) => {
          const value = counts[key];
          // A count an older server does not send is left out, not shown as unavailable.
          return value === undefined ? null : <Tile key={key} label={label} value={count(value)} />;
        })}
      </div>
    </Section>
  );
}

function preferenceValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return JSON.stringify(value);
}

function PreferenceList({
  label,
  values,
}: {
  label: string;
  values: Record<string, unknown> | null;
}) {
  return (
    <div className="rounded-lg border border-edge px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink3">{label}</p>
        {values === null ? <UnavailableChip /> : null}
      </div>
      {values === null ? null : Object.keys(values).length === 0 ? (
        <p className="mt-1 text-[11px] text-ink3">No preferences set.</p>
      ) : (
        <dl
          className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[11px]"
          aria-label={`${label} preferences`}
        >
          {Object.entries(values).map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="font-mono text-ink3">{key}</dt>
              <dd className="break-all text-ink">{preferenceValue(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function NotificationsTable({
  notifications,
}: {
  notifications: AdminUserLearning['mail']['notifications'];
}) {
  return (
    <div className="rounded-lg border border-edge px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink3">
          Notifications
        </p>
        {notifications === null ? <UnavailableChip /> : null}
      </div>
      {notifications === null ? null : notifications.length === 0 ? (
        <p className="mt-1 text-[11px] text-ink3">No notification preferences set.</p>
      ) : (
        <table className="mt-1 w-full text-[11px]" aria-label="Notification preferences">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-[0.06em] text-ink3">
              <th className="py-1 pr-2 font-semibold">Event</th>
              <th className="py-1 pr-2 font-semibold">Channel</th>
              <th className="py-1 pr-2 font-semibold">Cadence</th>
              <th className="py-1 font-semibold">Enabled</th>
            </tr>
          </thead>
          <tbody>
            {notifications.map((item, index) => (
              <tr key={`${item.event}:${item.channel}:${index}`} className="border-t border-edge">
                <td className="py-1 pr-2 font-mono text-ink2">{item.event || '—'}</td>
                <td className="py-1 pr-2 text-ink2">{item.channel || '—'}</td>
                <td className="py-1 pr-2 text-ink2">{item.cadence || '—'}</td>
                <td className="py-1 text-ink">{item.enabled ? 'On' : 'Off'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function MailSection({ mail }: { mail: AdminUserLearning['mail'] }) {
  return (
    <Section title="Email" available={mail.available}>
      <div className="grid gap-2 sm:grid-cols-2">
        <PreferenceList label="Reminders" values={mail.reminders} />
        <PreferenceList label="Drip" values={mail.drip} />
      </div>
      <NotificationsTable notifications={mail.notifications} />
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink3">
        Recent lifecycle mail
      </p>
      {mail.recentLifecycle.length === 0 ? (
        <p className="text-[11px] text-ink3">No lifecycle mail sent.</p>
      ) : (
        <ul className="space-y-1" aria-label="Recent lifecycle mail">
          {mail.recentLifecycle.map((item, index) => (
            <li
              key={`${item.kind}:${item.sentAt}:${index}`}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] px-2 py-1 text-[11px]"
            >
              <span className="font-mono text-ink2">{item.kind || '—'}</span>
              <span className={consoleChrome.badge}>{item.status || 'unknown'}</span>
              <span className="text-ink3">{item.sentAt ? stampedTime(item.sentAt) : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function TermsSection({ terms }: { terms: AdminUserLearning['terms'] }) {
  return (
    <Section title="Terms" available={terms.available}>
      {terms.acceptedAt ? (
        <p className="text-[11px] text-ink">
          Version <span className="font-mono">{terms.version ?? '—'}</span> accepted{' '}
          {stampedTime(terms.acceptedAt)}
          {terms.surface ? ` via ${terms.surface}` : ''}
          {terms.profileVersion ? ` · profile version ${terms.profileVersion}` : ''}
        </p>
      ) : (
        <p className="text-[11px] text-ink3">Not accepted</p>
      )}
    </Section>
  );
}

function IdentitiesSection({ identities }: { identities: AdminUserLearning['identities'] }) {
  return (
    <Section title="Linked sign-in providers" available={identities.available}>
      {identities.items.length === 0 ? (
        <p className="text-[11px] text-ink3">No linked providers.</p>
      ) : (
        <ul className="space-y-1" aria-label="Linked sign-in providers">
          {identities.items.map((item) => (
            <li
              key={`${item.provider}:${item.createdAt}`}
              className="flex flex-wrap items-center gap-2 text-[11px]"
            >
              <span className={consoleChrome.badge}>{item.provider || 'unknown'}</span>
              {item.verified ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] text-good',
                  )}
                >
                  Verified
                </span>
              ) : null}
              <span className="text-ink3">
                Linked {item.createdAt ? formatDateTime(item.createdAt) : '—'}
                {item.lastUsedAt ? ` · last used ${stampedTime(item.lastUsedAt)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function ReferralSection({ referral }: { referral: AdminUserLearning['referral'] }) {
  return (
    <Section
      title="Referral"
      available={referral.available}
      summary={
        referral.code ? (
          <span className={cn(consoleChrome.statusChip)}>
            <span className={consoleChrome.statusChipLabel}>code</span>
            <span className={consoleChrome.statusChipValue}>{referral.code}</span>
          </span>
        ) : (
          <span className="text-[11px] text-ink3">No referral code</span>
        )
      }
    >
      <StatGrid className="md:grid-cols-2 xl:grid-cols-2">
        <StatCard
          label="Claims"
          value={count(referral.claims)}
          icon={UserPlusIcon}
          tone="accent"
          info={{ summary: 'Accounts that signed up with this account’s referral code.' }}
        />
        <StatCard
          label="Rewards granted"
          value={count(referral.rewardsGranted)}
          icon={GiftIcon}
          tone="good"
          info={{ summary: 'Referral rewards granted to this account for its claims.' }}
        />
      </StatGrid>
    </Section>
  );
}
