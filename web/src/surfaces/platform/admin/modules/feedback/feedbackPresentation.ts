/**
 * Feedback triage presentation: the tone palette, the tab tables, and the pure
 * row predicates the panels read.
 *
 * Split out of the workbench because three of the four panels colour the same
 * chips from the same maps, and the inbox and the report detail derive the same
 * "is this waiting on us?" and "is this reporter paying?" answers from a row.
 * Two copies of a tone map is how an urgent priority ends up amber in one panel
 * and red in the other.
 */
import {
  BarChart3Icon,
  HistoryIcon,
  InboxIcon,
  MessageCircleIcon,
  MonitorSmartphoneIcon,
  WorkflowIcon,
} from 'lucide-react';
import {
  isFeedbackOpen,
  type AdminFeedbackPatch,
  type AdminFeedbackRecord,
  type FeedbackAssignee,
  type FeedbackStatus,
} from '@linearbits/shared/feedback/types';
import type { AdminTabOption } from '@admin/shell/AdminTabs';

export const PAGE_SIZE = 50;

/** Kind accents match the reporter-facing dialog so the same signal reads the same way. */
export const KIND_TONE: Record<string, string> = {
  bug: '#f87171',
  idea: '#fbbf24',
  improvement: '#38bdf8',
  praise: '#f472b6',
  question: '#a78bfa',
  refund: '#34d399',
  other: '#94a3b8',
};

export const STATUS_TONE: Record<string, string> = {
  new: '#38bdf8',
  triaged: '#a78bfa',
  planned: '#818cf8',
  in_progress: '#fbbf24',
  resolved: '#34d399',
  declined: '#94a3b8',
  duplicate: '#94a3b8',
};

export const PRIORITY_TONE: Record<string, string> = {
  low: '#94a3b8',
  normal: '#38bdf8',
  high: '#fbbf24',
  urgent: '#f87171',
};

/** The ball is with us. Same red the urgent priority uses, deliberately. */
export const AWAITING_TONE = '#f87171';
/** Past the support SLA: waiting on staff for over FEEDBACK_OVERDUE_HOURS. */
export const OVERDUE_TONE = '#fb923c';
export const MINE_TONE = '#38bdf8';
export const ASSIGNED_TONE = '#94a3b8';
/** A report that carries a viewport capture — worth spotting before you open it. */
export const CAPTURE_TONE = '#2dd4bf';
/** A task the team filed itself, as opposed to something a customer told us. */
export const INTERNAL_TONE = '#818cf8';
export const TAG_TONE = '#c084fc';
/** What a report is about — a problem, a lesson, an article. */
export const TARGET_TONE = '#2dd4bf';
export const DUPLICATE_TONE = '#94a3b8';

/**
 * Sentinel for the bulk assignee picker's "Unassign" row. The patch contract
 * uses an empty string to clear an assignment, but an empty `<option>` value is
 * already the prompt — so clearing needs a value of its own to be distinguishable
 * from "the operator opened the menu and changed nothing".
 */
export const UNASSIGN_VALUE = '__unassign__';

/** Which half of the queue the inbox is showing. '' is both. */
export type QueueFilter = '' | 'internal' | 'customer';

export const QUEUE_LABELS: Record<Exclude<QueueFilter, ''>, string> = {
  internal: 'team tasks',
  customer: 'customer feedback',
};

/**
 * Names the operator behind an id, for a chip or a picker row. Falls back to a
 * short id rather than to "Assigned": an operator scanning the inbox needs to
 * know it is *not theirs*, and a label that cannot say whose it is has still
 * said the useful half.
 */
export function assigneeLabel(assignees: readonly FeedbackAssignee[], id: string): string {
  const match = assignees.find((row) => row.id === id);
  if (!match) return `#${id.slice(0, 6)}`;
  return match.name?.trim() || match.email || `#${id.slice(0, 6)}`;
}

const APP_LABELS: Record<string, string> = {
  pad: 'Pad',
  jobs: 'Jobs',
  games: 'Games',
  company: 'Company',
  admin: 'Admin console',
};

/** Human name for a reporting surface, for filter options and summaries. */
export function feedbackAppLabel(app: string): string {
  return APP_LABELS[app] ?? app;
}

export type FeedbackPageTab = 'inbox' | 'insights';
export type FeedbackDetailTab = 'conversation' | 'workflow' | 'activity' | 'context';

export const PAGE_TABS: readonly AdminTabOption<FeedbackPageTab>[] = [
  {
    id: 'inbox',
    label: 'Inbox',
    icon: InboxIcon,
    info: {
      summary:
        'Every bug, idea and question learners and staff file, 50 to a page, with the open report in the workspace beside the list.',
      points: [
        'Search by reference, words, path or reporter email; Filters narrows by status, kind, app, priority, queue, tag and filing date.',
        'Overdue shows open reports with no staff reply in 48 hours.',
        'Check rows to change status, priority, owner or tags in bulk (Feedback manage), or delete them (Feedback delete).',
        'Export CSV downloads every report matching the current filters.',
        'Press ? for keyboard shortcuts — j/k walk the queue, e resolves, a assigns to you.',
      ],
      note: 'Opens on the reports that still need action. Sort applies on the server, across every page.',
    },
  },
  {
    id: 'insights',
    label: 'Insights',
    icon: BarChart3Icon,
    info: {
      summary:
        'Queue health at a glance: open and recent counts, reporter satisfaction, the 14-day filing trend, and where the work comes from.',
      points: [
        'Click a card, kind, priority, queue, tag, content target or surface to filter the inbox to it.',
        'Click the active one again to clear that filter.',
      ],
      note: 'CSAT averages the 1–5 ratings reporters left in the last 90 days; with no ratings it reads “—”, not zero.',
    },
  },
];

export const DETAIL_TABS: readonly AdminTabOption<FeedbackDetailTab>[] = [
  {
    id: 'conversation',
    label: 'Conversation',
    icon: MessageCircleIcon,
    info: {
      summary:
        'What the reporter wrote, their satisfaction rating, and the support thread with them.',
      points: [
        'Reply to the reporter (r), optionally starting from a saved reply.',
        'An unsent reply survives switching tabs; switching reports asks before discarding it.',
      ],
    },
  },
  {
    id: 'workflow',
    label: 'Workflow',
    icon: WorkflowIcon,
    info: {
      summary:
        'Triage fields for this report: status, priority, kind, severity, owner, internal note, the resolution the reporter sees, and duplicates.',
      points: [
        'Resolve (e), assign to yourself (a), tag (t) or merge into another report (m).',
        'Choose whether a status change emails the reporter.',
        'Delete the report (Feedback delete).',
      ],
      note: 'Every change needs Feedback manage and is recorded on the Activity tab.',
    },
  },
  {
    id: 'activity',
    label: 'Activity',
    icon: HistoryIcon,
    info: {
      summary:
        'The report’s audit trail, oldest first: filing, each triage change with before and after values, merges, replies and the reporter’s rating.',
      points: ['Read who changed what and when; it refreshes when the report changes.'],
    },
  },
  {
    id: 'context',
    label: 'Context',
    icon: MonitorSmartphoneIcon,
    info: {
      summary:
        'What the reporter’s browser captured when they filed: the screenshot, page, viewport, environment, user agent and the client errors just before the report.',
      points: ['Open the capture full size, served from the operator-only endpoint.'],
    },
  },
];

/**
 * Label for a reporter who is actually paying, or null.
 *
 * Derived from the plan + status already joined onto the row rather than an
 * entitlement lookup per row, which across a 50-row inbox would be 50 extra
 * resolves. Only the statuses that are genuinely being billed (or comped)
 * count — a lapsed subscriber reading as "Pro" in triage is worse than no
 * badge at all.
 */
export function payingReporterLabel(row: AdminFeedbackRecord): string | null {
  const plan = (row.reporterPlan ?? '').trim().toLowerCase();
  const status = (row.reporterStatus ?? '').trim().toLowerCase();
  if (!plan || plan === 'free') return null;
  if (!['active', 'trialing', 'comp'].includes(status)) return null;
  const name = plan.charAt(0).toUpperCase() + plan.slice(1);
  return status === 'trialing' ? `${name} trial` : name;
}

/** Chip predicate: an open report whose last word did not come from us. */
export function awaitingOperator(row: AdminFeedbackRecord): boolean {
  return isFeedbackOpen(row.status) && row.lastReplyRole !== 'operator';
}

/**
 * Mirror of the server's `awaiting` clause — `last_reply_role in ('', 'reporter')`,
 * with no status condition (repository.go:173-175). Deliberately looser than
 * {@link awaitingOperator}: narrowing it here would evict rows the server still
 * returns, so an in-place patch would drop a row that Apply brings straight back.
 */
export function matchesAwaitingFilter(row: AdminFeedbackRecord): boolean {
  return row.lastReplyRole !== 'operator';
}

/**
 * Statuses the server emails a reporter about when the patch asks it to.
 * Mirrors the Go notify set; `new` and `triaged` are bookkeeping nobody needs a
 * mail for.
 */
export const NOTIFY_STATUSES: ReadonlySet<FeedbackStatus> = new Set<FeedbackStatus>([
  'planned',
  'in_progress',
  'resolved',
  'declined',
  'duplicate',
]);

/**
 * The patch for a status change, carrying `notifyReporter` only when it can
 * mean something: a customer report moving to a status worth a mail. Internal
 * tasks have no reporter to tell, and the server would skip them anyway.
 */
export function statusPatch(
  status: FeedbackStatus,
  notify: boolean,
  record?: Pick<AdminFeedbackRecord, 'isInternal'>,
): AdminFeedbackPatch {
  if (!notify || record?.isInternal || !NOTIFY_STATUSES.has(status)) return { status };
  return { status, notifyReporter: true };
}

/** Mirrors the server's tag cap, so the editor stops offering an input it would drop. */
export const MAX_TAGS = 12;

/** A typed tag as the server will store it (`normalizeTags` in workflow_sanitize.go). */
export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/, '');
}

/** The inbox's `target` filter value for a report's subject, or '' when it has none. */
export function targetKey(row: Pick<AdminFeedbackRecord, 'targetType' | 'targetId'>): string {
  return row.targetType ? `${row.targetType}:${row.targetId ?? ''}` : '';
}

export function targetLabel(
  row: Pick<AdminFeedbackRecord, 'targetType' | 'targetId' | 'targetLabel'>,
): string {
  return row.targetLabel?.trim() || row.targetId || row.targetType || '';
}

/** Mirrors the list's target clause: `type:` alone matches the whole type, and ids may hold colons. */
export function matchesTargetFilter(row: AdminFeedbackRecord, filter: string): boolean {
  const cut = filter.indexOf(':');
  const type = cut < 0 ? filter : filter.slice(0, cut);
  const id = cut < 0 ? '' : filter.slice(cut + 1);
  if (row.targetType !== type) return false;
  return !id || row.targetId === id;
}

/** Fills a saved reply's placeholders for one report. */
export function fillSavedReply(body: string, record: AdminFeedbackRecord): string {
  const first = record.profileName?.trim().split(/\s+/)[0] ?? '';
  return body
    .replace(/\{\{\s*name\s*\}\}/g, first || 'there')
    .replace(/\{\{\s*reference\s*\}\}/g, record.reference);
}

const feedbackDayFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * The calendar day (YYYY-MM-DD) a report was filed on in the operator's zone —
 * the day the server's since/until filter reads, since adminFeedbackQuery sends
 * the browser zone as `tz`.
 */
export function feedbackFiledDay(createdAt: string, timeZone?: string): string {
  const at = Date.parse(createdAt);
  if (Number.isNaN(at)) return createdAt.slice(0, 10);
  try {
    const key = timeZone ?? '';
    let fmt = feedbackDayFormatters.get(key);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      feedbackDayFormatters.set(key, fmt);
    }
    const parts = fmt.formatToParts(at);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? '';
    const day = `${part('year')}-${part('month')}-${part('day')}`;
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : createdAt.slice(0, 10);
  } catch {
    return createdAt.slice(0, 10);
  }
}
