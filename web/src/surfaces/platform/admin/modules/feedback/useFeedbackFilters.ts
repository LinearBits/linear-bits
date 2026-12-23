import { useCallback, useMemo, useState } from 'react';
import {
  ADMIN_FEEDBACK_SORTS,
  type AdminFeedbackInboxParams,
  type AdminFeedbackSort,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import {
  FEEDBACK_PRIORITIES,
  type AdminFeedbackRecord,
  type FeedbackApp,
  type FeedbackKind,
  type FeedbackPriority,
  type FeedbackStatus,
} from '@linearbits/shared/feedback/types';
import type { SuggestedPriority } from '@admin/modules/ml/FeedbackMlSignals';
import type { QueueFilter } from './feedbackPresentation';
import {
  buildFeedbackAppliedSummary,
  matchesFeedbackFilters,
  type FeedbackInboxView,
  type TargetFilter,
} from './feedbackModelHelpers';

export function useFeedbackFilters(searchParams: URLSearchParams, myId: string) {
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | ''>('');
  const [kindFilter, setKindFilter] = useState<FeedbackKind | ''>('');
  const [appFilter, setAppFilter] = useState<FeedbackApp | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<FeedbackPriority | ''>(() => {
    const raw = searchParams.get('priority') as FeedbackPriority | null;
    return raw && FEEDBACK_PRIORITIES.includes(raw) ? raw : '';
  });
  const [search, setSearch] = useState('');
  const [inboxView, setInboxViewState] = useState<FeedbackInboxView>(() => {
    const closed = searchParams.get('closed') ?? '';
    if (closed !== '' && closed !== '0' && closed !== 'false') return 'closed';
    const raw = searchParams.get('unresolved');
    return raw === null || (raw !== '0' && raw !== 'false') ? 'open' : 'all';
  });
  const openOnly = inboxView === 'open';
  const closedOnly = inboxView === 'closed';
  const viewApplies = !statusFilter;
  const setOpenOnly = useCallback((next: boolean | ((current: boolean) => boolean)) => {
    setInboxViewState((current) => {
      const on = typeof next === 'function' ? next(current === 'open') : next;
      if (on) return 'open';
      return current === 'open' ? 'all' : current;
    });
  }, []);
  const setInboxView = useCallback((view: FeedbackInboxView) => {
    setInboxViewState(view);
    setStatusFilter('');
  }, []);
  const [awaitingOnly, setAwaitingOnly] = useState(() => {
    const raw = searchParams.get('awaiting') ?? '';
    return raw !== '' && raw !== '0' && raw !== 'false';
  });
  const [overdueOnly, setOverdueOnly] = useState(() => {
    const raw = searchParams.get('overdue') ?? '';
    return raw !== '' && raw !== '0' && raw !== 'false';
  });
  const [sort, setSort] = useState<AdminFeedbackSort>(() => {
    const raw = searchParams.get('sort') as AdminFeedbackSort | null;
    return raw && ADMIN_FEEDBACK_SORTS.includes(raw) ? raw : 'newest';
  });
  const [mineOnly, setMineOnly] = useState(false);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>(() => {
    const raw = searchParams.get('queue');
    return raw === 'internal' || raw === 'customer' ? raw : '';
  });
  const [appliedSearch, setAppliedSearch] = useState('');
  const [tagFilter, setTagFilter] = useState(() => searchParams.get('tag') ?? '');
  const [targetFilter, setTargetFilter] = useState<TargetFilter | null>(() => {
    const key = searchParams.get('target');
    return key ? { key, label: key } : null;
  });
  const [sinceFilter, setSinceFilter] = useState('');
  const [untilFilter, setUntilFilter] = useState('');
  const [suggestedPriorityFilter, setSuggestedPriorityFilter] = useState<SuggestedPriority | ''>(
    '',
  );
  const [suggestedSort, setSuggestedSort] = useState(false);

  const filterParams = useMemo<AdminFeedbackInboxParams>(
    () => ({
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(kindFilter ? { kind: kindFilter } : {}),
      ...(appFilter ? { app: appFilter } : {}),
      ...(priorityFilter ? { priority: priorityFilter } : {}),
      ...(appliedSearch ? { q: appliedSearch } : {}),
      ...(openOnly && viewApplies ? { unresolved: true } : {}),
      ...(closedOnly && viewApplies ? { closed: true } : {}),
      ...(awaitingOnly ? { awaiting: true } : {}),
      ...(overdueOnly ? { overdue: true } : {}),
      ...(sort !== 'newest' ? { sort } : {}),
      ...(queueFilter ? { internal: queueFilter === 'internal' } : {}),
      ...(mineOnly ? { assignee: 'me' } : {}),
      ...(tagFilter ? { tag: tagFilter } : {}),
      ...(targetFilter ? { target: targetFilter.key } : {}),
      ...(sinceFilter ? { since: sinceFilter } : {}),
      ...(untilFilter ? { until: untilFilter } : {}),
    }),
    [
      appFilter,
      appliedSearch,
      awaitingOnly,
      closedOnly,
      kindFilter,
      mineOnly,
      openOnly,
      overdueOnly,
      priorityFilter,
      queueFilter,
      sinceFilter,
      sort,
      statusFilter,
      tagFilter,
      targetFilter,
      untilFilter,
      viewApplies,
    ],
  );

  const filterValues = useMemo(
    () => ({
      statusFilter,
      kindFilter,
      appFilter,
      priorityFilter,
      appliedSearch,
      openOnly,
      closedOnly,
      viewApplies,
      awaitingOnly,
      overdueOnly,
      queueFilter,
      mineOnly,
      myId,
      tagFilter,
      targetFilter,
      sinceFilter,
      untilFilter,
      suggestedPriorityFilter,
    }),
    [
      appFilter,
      appliedSearch,
      awaitingOnly,
      closedOnly,
      kindFilter,
      mineOnly,
      myId,
      openOnly,
      overdueOnly,
      priorityFilter,
      queueFilter,
      sinceFilter,
      statusFilter,
      suggestedPriorityFilter,
      tagFilter,
      targetFilter,
      untilFilter,
      viewApplies,
    ],
  );

  const matchesActiveFilters = useCallback(
    (record: AdminFeedbackRecord) => matchesFeedbackFilters(record, filterValues),
    [filterValues],
  );

  const appliedSummary = useMemo(() => buildFeedbackAppliedSummary(filterValues), [filterValues]);

  const activeFilterCount = [
    statusFilter,
    kindFilter,
    appFilter,
    priorityFilter,
    queueFilter,
    appliedSearch,
    openOnly && viewApplies,
    closedOnly && viewApplies,
    awaitingOnly,
    overdueOnly,
    mineOnly,
    tagFilter,
    targetFilter,
    sinceFilter || untilFilter,
    suggestedPriorityFilter,
  ].filter(Boolean).length;

  const resetFilterState = useCallback(() => {
    setStatusFilter('');
    setKindFilter('');
    setAppFilter('');
    setPriorityFilter('');
    setQueueFilter('');
    setSearch('');
    setAppliedSearch('');
    setInboxViewState('all');
    setAwaitingOnly(false);
    setOverdueOnly(false);
    setMineOnly(false);
    setTagFilter('');
    setTargetFilter(null);
    setSinceFilter('');
    setUntilFilter('');
    setSuggestedPriorityFilter('');
  }, []);

  const showAllReports = useCallback(() => setMineOnly(false), []);

  return {
    statusFilter,
    setStatusFilter,
    kindFilter,
    setKindFilter,
    appFilter,
    setAppFilter,
    priorityFilter,
    setPriorityFilter,
    queueFilter,
    setQueueFilter,
    openOnly,
    setOpenOnly,
    closedOnly,
    inboxView,
    setInboxView,
    awaitingOnly,
    setAwaitingOnly,
    overdueOnly,
    setOverdueOnly,
    sort,
    setSort,
    mineOnly,
    setMineOnly,
    search,
    setSearch,
    appliedSearch,
    setAppliedSearch,
    tagFilter,
    setTagFilter,
    targetFilter,
    setTargetFilter,
    sinceFilter,
    setSinceFilter,
    untilFilter,
    setUntilFilter,
    suggestedPriorityFilter,
    setSuggestedPriorityFilter,
    suggestedSort,
    setSuggestedSort,
    filterParams,
    matchesActiveFilters,
    appliedSummary,
    activeFilterCount,
    resetFilterState,
    showAllReports,
  };
}
