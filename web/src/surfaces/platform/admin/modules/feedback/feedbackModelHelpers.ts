import { isFeedbackOverdue } from '@linearbits/shared/feedback/adminFeedbackApi';
import {
  feedbackKindLabel,
  feedbackStatusLabel,
  isFeedbackOpen,
  type AdminFeedbackPatch,
  type AdminFeedbackRecord,
  type FeedbackApp,
  type FeedbackKind,
  type FeedbackPriority,
  type FeedbackStatus,
} from '@linearbits/shared/feedback/types';
import {
  MAX_TAGS,
  QUEUE_LABELS,
  feedbackAppLabel,
  feedbackFiledDay,
  matchesAwaitingFilter,
  matchesTargetFilter,
  type FeedbackPageTab,
  type QueueFilter,
} from './feedbackPresentation';

/** The bulk endpoint's per-request ceiling. */
export const BULK_CHUNK = 100;

export type FeedbackInboxView = 'open' | 'closed' | 'all';

export interface TargetFilter {
  key: string;
  label: string;
}

export interface FeedbackFilterValues {
  statusFilter: FeedbackStatus | '';
  kindFilter: FeedbackKind | '';
  appFilter: FeedbackApp | '';
  priorityFilter: FeedbackPriority | '';
  appliedSearch: string;
  openOnly: boolean;
  closedOnly: boolean;
  viewApplies: boolean;
  awaitingOnly: boolean;
  overdueOnly: boolean;
  queueFilter: QueueFilter;
  mineOnly: boolean;
  myId: string;
  tagFilter: string;
  targetFilter: TargetFilter | null;
  sinceFilter: string;
  untilFilter: string;
  suggestedPriorityFilter: string;
}

export function matchesFeedbackFilters(
  record: AdminFeedbackRecord,
  f: FeedbackFilterValues,
): boolean {
  if (f.statusFilter && record.status !== f.statusFilter) return false;
  if (f.kindFilter && record.kind !== f.kindFilter) return false;
  if (f.appFilter && record.app !== f.appFilter) return false;
  if (f.priorityFilter && record.priority !== f.priorityFilter) return false;
  if (f.viewApplies && f.openOnly && !isFeedbackOpen(record.status)) return false;
  if (f.viewApplies && f.closedOnly && isFeedbackOpen(record.status)) return false;
  if (f.awaitingOnly && !matchesAwaitingFilter(record)) return false;
  if (f.overdueOnly && !isFeedbackOverdue(record)) return false;
  if (f.queueFilter && Boolean(record.isInternal) !== (f.queueFilter === 'internal')) return false;
  if (f.mineOnly && record.assigneeProfileId !== f.myId) return false;
  if (f.tagFilter && !(record.tags ?? []).includes(f.tagFilter)) return false;
  if (f.targetFilter && !matchesTargetFilter(record, f.targetFilter.key)) return false;
  const filed = feedbackFiledDay(record.createdAt);
  if (f.sinceFilter && filed < f.sinceFilter) return false;
  if (f.untilFilter && filed > f.untilFilter) return false;
  if (f.appliedSearch) {
    const query = f.appliedSearch.toLowerCase();
    const haystack = [
      record.reference,
      record.subject,
      record.message,
      record.route,
      record.path,
      record.profileEmail,
      record.contactEmail,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(query)) return false;
  }
  return true;
}

export function buildFeedbackAppliedSummary(f: FeedbackFilterValues): string {
  return [
    f.statusFilter ? `status ${feedbackStatusLabel(f.statusFilter)}` : '',
    f.kindFilter ? `kind ${feedbackKindLabel(f.kindFilter)}` : '',
    f.appFilter ? `app ${feedbackAppLabel(f.appFilter)}` : '',
    f.priorityFilter ? `priority ${f.priorityFilter}` : '',
    f.queueFilter ? QUEUE_LABELS[f.queueFilter] : '',
    f.appliedSearch ? `search “${f.appliedSearch}”` : '',
    f.openOnly && f.viewApplies ? 'needs action only' : '',
    f.closedOnly && f.viewApplies ? 'closed only' : '',
    f.awaitingOnly ? 'awaiting our reply' : '',
    f.overdueOnly ? 'overdue' : '',
    f.mineOnly ? 'assigned to me' : '',
    f.tagFilter ? `tag #${f.tagFilter}` : '',
    f.targetFilter ? `about “${f.targetFilter.label}”` : '',
    f.suggestedPriorityFilter
      ? `suggested ${f.suggestedPriorityFilter.toUpperCase()} on this page`
      : '',
    f.sinceFilter && f.untilFilter
      ? `filed ${f.sinceFilter} – ${f.untilFilter}`
      : f.sinceFilter
        ? `filed since ${f.sinceFilter}`
        : f.untilFilter
          ? `filed until ${f.untilFilter}`
          : '',
  ]
    .filter(Boolean)
    .join(' + ');
}

export function groupBulkTagPatches(
  rows: readonly AdminFeedbackRecord[],
  selection: ReadonlySet<string>,
  tag: string,
): {
  groups: { ids: string[]; patch: AdminFeedbackPatch }[];
  already: number;
  full: number;
} {
  const groups = new Map<string, { ids: string[]; patch: AdminFeedbackPatch }>();
  let already = 0;
  let full = 0;
  for (const row of rows) {
    if (!selection.has(row.id)) continue;
    const current = row.tags ?? [];
    if (current.includes(tag)) {
      already += 1;
      continue;
    }
    if (current.length >= MAX_TAGS) {
      full += 1;
      continue;
    }
    const tags = [...current, tag];
    const key = JSON.stringify([...tags].sort());
    const group = groups.get(key) ?? { ids: [], patch: { tags } };
    group.ids.push(row.id);
    groups.set(key, group);
  }
  return { groups: [...groups.values()], already, full };
}

export function buildFeedbackSearchParams(
  current: URLSearchParams,
  state: {
    pageTab: FeedbackPageTab;
    selectedId: string | null;
    queueFilter: QueueFilter;
    priorityFilter: FeedbackPriority | '';
    awaitingOnly: boolean;
    overdueOnly: boolean;
    sort: string;
    inboxView: FeedbackInboxView;
    closedOnly: boolean;
    tagFilter: string;
    targetFilter: TargetFilter | null;
  },
): URLSearchParams {
  const next = new URLSearchParams(current);
  const put = (key: string, value: string) => {
    if (value) next.set(key, value);
    else next.delete(key);
  };
  put('section', state.pageTab === 'inbox' ? '' : state.pageTab);
  put('open', state.selectedId ?? '');
  put('queue', state.queueFilter);
  put('priority', state.priorityFilter);
  put('awaiting', state.awaitingOnly ? '1' : '');
  put('overdue', state.overdueOnly ? '1' : '');
  put('sort', state.sort === 'newest' ? '' : state.sort);
  put('unresolved', state.inboxView === 'all' ? '0' : '');
  put('closed', state.closedOnly ? '1' : '');
  put('tag', state.tagFilter);
  put('target', state.targetFilter?.key ?? '');
  return next;
}
