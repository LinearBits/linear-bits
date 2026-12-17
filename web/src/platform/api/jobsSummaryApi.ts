/**
 * The few Jobs reads Learn surfaces show (the dashboard's job-search card).
 * Learn may not import `@jobs`, so this reads the same `/api/jobs/*` routes
 * the Jobs client does, typed only as far as Learn needs.
 */
import { platformFetchResult } from './platformClient';

export interface JobsSummary {
  /** Roles on the tracker, by stage. */
  saved: number;
  applied: number;
  interviewing: number;
  offer: number;
  appliedLast7: number;
  /** Unread Jobs updates plus unread apply-inbox mail and messages (the Jobs bell's count). */
  unread: number;
  /** Interview requests still waiting on the candidate. */
  actionRequired: number;
  /** The soonest scheduled interview with a time, if any. */
  nextInterview: { title: string; startsAt: string } | null;
}

interface CountsBody {
  counts?: Partial<Record<'saved' | 'applied' | 'interviewing' | 'offer' | 'appliedLast7', number>>;
}
interface InterviewEventsBody {
  interviewEvents?: { status?: string; title?: string; startsAt?: string }[];
}

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** One summary for the signed-in viewer; null when the tracker itself can't be read. */
export async function getJobsSummary(now: number = Date.now()): Promise<JobsSummary | null> {
  const [apps, unread, events] = await Promise.all([
    platformFetchResult<CountsBody>('/api/jobs/applications?limit=1&offset=0'),
    getJobsUnreadCount(),
    platformFetchResult<InterviewEventsBody>('/api/jobs/interview-events'),
  ]);
  if (!apps.ok) return null;
  const counts = apps.data?.counts ?? {};
  const list = events.ok ? (events.data?.interviewEvents ?? []) : [];
  const upcoming = list
    .filter((e) => e.status === 'scheduled' && e.startsAt && Date.parse(e.startsAt) >= now)
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!))[0];
  return {
    saved: num(counts.saved),
    applied: num(counts.applied),
    interviewing: num(counts.interviewing),
    offer: num(counts.offer),
    appliedLast7: num(counts.appliedLast7),
    // The same count the Jobs bell shows, so the dashboard and both bells agree.
    unread: unread ?? 0,
    actionRequired: list.filter((e) => e.status === 'action_required').length,
    nextInterview: upcoming
      ? { title: upcoming.title ?? 'Interview', startsAt: upcoming.startsAt! }
      : null,
  };
}

/** One Jobs notification (match round, AI Apply update, interview request, reply). */
interface JobsAlert {
  id: number;
  kind: string;
  title: string;
  body: string;
  readAt?: string | null;
  createdAt: string;
}

interface UpdatesBody {
  notifications?: JobsAlert[];
  unread?: number;
  unreadUpdates?: number;
}
interface UnreadBody {
  unread?: number;
}

/** Mail replies and interview requests filed under a mail thread count once, as mail. */
function countsAsUpdate(alert: JobsAlert): boolean {
  return !(
    (alert.kind === 'email_reply' || alert.kind === 'interview_request') &&
    alert.body.split('\n').some((line) => line.trim().startsWith('mail-thread:'))
  );
}

/**
 * The Jobs bell's count, read the way Jobs reads it: sums available unread
 * updates, apply-inbox mail, and first-party messages when optional channels are
 * unavailable or disabled. Returns null only when every channel read fails, so
 * the badge keeps its last value instead of flashing to zero.
 */
export async function getJobsUnreadCount(): Promise<number | null> {
  const [updates, mail, firstParty] = await Promise.all([
    platformFetchResult<UpdatesBody>('/api/jobs/inbox?limit=1'),
    platformFetchResult<UnreadBody>('/api/jobs/mail/threads?limit=1'),
    platformFetchResult<UnreadBody>('/api/jobs/first-party/messages?limit=1'),
  ]);
  if (!updates.ok && !mail.ok && !firstParty.ok) return null;
  const updateUnread = !updates.ok
    ? 0
    : typeof updates.data?.unreadUpdates === 'number'
      ? updates.data.unreadUpdates
      : (updates.data?.notifications ?? []).filter((n) => countsAsUpdate(n) && !n.readAt).length;
  return (
    num(updateUnread) +
    (mail.ok ? num(mail.data?.unread) : 0) +
    (firstParty.ok ? num(firstParty.data?.unread) : 0)
  );
}

export interface JobsEnrichmentSummary {
  smartSearchQuery: string;
  roleCategory: string;
  country: string;
  seniorityLevel: string;
  primaryCodingLanguage?: string;
  topSkills?: string[];
}

/**
 * The resume enrichment summary for the current session, or null when there is
 * none. A failed read rejects instead, so a caller that keeps the answer for
 * the session asks again rather than keeping a 5xx as "no résumé".
 */
export async function getJobsEnrichmentSummary(): Promise<JobsEnrichmentSummary | null> {
  const res = await platformFetchResult<{ metadata?: JobsEnrichmentSummary }>(
    '/api/jobs/enrichment-summary',
  );
  if (!res.ok) throw new Error('The résumé summary could not be read');
  return res.data?.metadata ?? null;
}
