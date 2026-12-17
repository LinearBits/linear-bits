import { useEffect, useState } from 'react';
import { BriefcaseBusiness, CalendarClock, Inbox } from 'lucide-react';
import { jobsLink } from '@/lib/navigation/jobsRoute';
import { getJobsSummary, type JobsSummary } from '@/platform/api/jobsSummaryApi';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';

// One read per account per tab, like the résumé badge: the dashboard remounts often.
const summaryByAccount = new Map<string, Promise<JobsSummary | null>>();

function loadSummary(accountId: string): Promise<JobsSummary | null> {
  const cached = summaryByAccount.get(accountId);
  if (cached) return cached;
  const pending = getJobsSummary().catch(() => null);
  summaryByAccount.set(accountId, pending);
  // A failed read is not the account's answer: one 5xx hid the card until reload.
  void pending.then((value) => {
    if (value === null && summaryByAccount.get(accountId) === pending) {
      summaryByAccount.delete(accountId);
    }
  });
  return pending;
}

/** Test seam: forget cached summaries. */
export function resetJobsSummaryCache(): void {
  summaryByAccount.clear();
}

function interviewWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * The learner's job search at a glance on the Learn dashboard: tracker stages,
 * the next interview and unread Jobs mail, each a link into Jobs. Renders
 * nothing until there is something to say, so learners who never used Jobs
 * see no empty card.
 */
export default function DashboardJobsCard({ accountId }: { accountId: string }) {
  const nav = useOptionalWorkspaceNavigation();
  const [loaded, setLoaded] = useState<{
    accountId: string;
    value: JobsSummary | null;
    failed: boolean;
  } | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let alive = true;
    void loadSummary(accountId).then((value) => {
      if (alive) setLoaded({ accountId, value, failed: value === null });
    });
    return () => {
      alive = false;
    };
  }, [accountId, retryTick]);

  // The previous account's job search must not paint while this one's loads.
  const settled = loaded?.accountId === accountId ? loaded : null;
  if (settled?.failed) {
    return (
      <div
        className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-line/60 bg-surface/60 px-3 py-2 text-xs text-ink-soft"
        role="status"
      >
        <span>Could not load your job search summary.</span>
        <button
          type="button"
          className="font-semibold text-accent hover:underline"
          onClick={() => {
            summaryByAccount.delete(accountId);
            setRetryTick((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  }
  const summary = settled?.value ?? null;
  if (!summary) return null;
  const active = summary.applied + summary.interviewing + summary.offer + summary.saved;
  if (active === 0 && summary.unread === 0 && !summary.nextInterview) return null;

  const go = (href: string) => {
    if (nav) nav.navigateToAppUrl(href);
    else window.location.assign(href);
  };
  const stages = [
    summary.offer ? `${summary.offer} offer${summary.offer === 1 ? '' : 's'}` : null,
    summary.interviewing ? `${summary.interviewing} interviewing` : null,
    summary.applied ? `${summary.applied} applied` : null,
    summary.saved ? `${summary.saved} saved` : null,
  ].filter(Boolean);
  const rowClass =
    'flex w-full items-center gap-2 rounded-lg border border-line/60 bg-surface/60 px-3 py-2 text-left text-xs text-ink hover:border-accent/40 hover:bg-surface-hover transition-colors';

  return (
    <div className="mb-2 grid gap-1.5" data-testid="dashboard-jobs-card">
      <button type="button" className={rowClass} onClick={() => go(jobsLink('pipeline'))}>
        <BriefcaseBusiness className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold">Job search</span>
          {stages.length ? <span className="text-ink-soft"> · {stages.join(' · ')}</span> : null}
        </span>
        {summary.appliedLast7 ? (
          <span className="shrink-0 text-2xs text-ink-soft">+{summary.appliedLast7} this week</span>
        ) : null}
      </button>
      {summary.nextInterview || summary.actionRequired ? (
        <button type="button" className={rowClass} onClick={() => go(jobsLink('interviews'))}>
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden />
          <span className="min-w-0 flex-1 truncate">
            {summary.nextInterview ? (
              <>
                <span className="font-semibold">{summary.nextInterview.title}</span>
                <span className="text-ink-soft">
                  {' '}
                  · {interviewWhen(summary.nextInterview.startsAt)}
                </span>
              </>
            ) : (
              <span className="font-semibold">Interview requests</span>
            )}
          </span>
          {summary.actionRequired ? (
            <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 text-2xs font-bold text-amber-600">
              {summary.actionRequired} to answer
            </span>
          ) : null}
        </button>
      ) : null}
      {summary.unread ? (
        <button type="button" className={rowClass} onClick={() => go(jobsLink('inbox'))}>
          <Inbox className="h-3.5 w-3.5 shrink-0 text-sky-500" aria-hidden />
          <span className="min-w-0 flex-1 truncate font-semibold">Job inbox</span>
          <span className="shrink-0 rounded-full bg-sky-500/15 px-1.5 text-2xs font-bold text-sky-600">
            {summary.unread} unread
          </span>
        </button>
      ) : null}
      {summary.appliedLast7 > 0 ? (
        <div
          data-testid="study-apply-momentum"
          className="flex items-center justify-between rounded-lg border border-line/50 bg-surface/40 px-3 py-1.5 text-2xs text-ink-soft"
        >
          <span>Weekly career momentum</span>
          <span className="font-medium text-ink">
            {summary.appliedLast7} application{summary.appliedLast7 === 1 ? '' : 's'} + active study
          </span>
        </div>
      ) : null}
    </div>
  );
}
