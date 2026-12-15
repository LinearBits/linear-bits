/**
 * Everything the feedback console reads and writes: the inbox page, the pulse,
 * the operator roster, the deep-linked report, and the triage mutations.
 *
 * ONE hook, not one per concern, and deliberately so. The filters are what
 * `load` sends as its query, `load` is what every mutation calls to reconcile
 * the page it just changed, and the mutations are what decide whether a patched
 * row still belongs in the queue the filters describe. Split three ways, the
 * three files would import each other in a circle.
 *
 * What is NOT here: which tab is open, whether the filter popover is showing,
 * and the report-a-task dialog's captured context. Those are the workbench's
 * own view state — nothing outside the component that renders them can observe
 * them, and moving them here would make every keystroke in a filter box a
 * re-render of the fifty-row table.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  bulkPatchAdminFeedback,
  deleteAdminFeedback,
  fetchAdminFeedbackCsv,
  fetchAdminFeedbackStats,
  getAdminFeedback,
  ADMIN_FEEDBACK_SORTS,
  isFeedbackOverdue,
  listAdminFeedback,
  type AdminFeedbackInboxParams,
  type AdminFeedbackSort,
  listFeedbackAssignees,
  listFeedbackTags,
  mergeAdminFeedback,
  patchAdminFeedback,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import {
  FEEDBACK_PRIORITIES,
  feedbackKindLabel,
  feedbackStatusLabel,
  isFeedbackOpen,
  type AdminFeedbackPatch,
  type AdminFeedbackRecord,
  type AdminFeedbackStats,
  type FeedbackApp,
  type FeedbackAssignee,
  type FeedbackKind,
  type FeedbackPriority,
  type FeedbackStatus,
  type FeedbackTagCount,
} from '@linearbits/shared/feedback/types';
import { countLabel } from '@/lib/utils/plural';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAdminModulePermission, useAdminPermission } from '@admin/shell/useAdminPermission';
import { useAuth } from '@admin/shell/adminAuth';
import { useToast } from '@admin/shell/ToastProvider';
import {
  SUGGESTED_PRIORITIES,
  useFeedbackTriage,
  type SuggestedPriority,
} from '@admin/modules/ml/FeedbackMlSignals';
import {
  MAX_TAGS,
  PAGE_SIZE,
  QUEUE_LABELS,
  feedbackAppLabel,
  feedbackFiledDay,
  matchesAwaitingFilter,
  matchesTargetFilter,
  statusPatch,
  type QueueFilter,
} from './feedbackPresentation';

export { feedbackFiledDay } from './feedbackPresentation';

/** The bulk endpoint's per-request ceiling. */
const BULK_CHUNK = 100;

/** A target filter: the `type:id` the server reads, and the name the summary shows. */
/**
 * Which side of the inbox shows: `open` (the default) hides the terminal
 * statuses, `closed` is the archive of resolved, declined and duplicate
 * reports, `all` is both. An explicit status filter takes precedence over it.
 */
export type FeedbackInboxView = 'open' | 'closed' | 'all';

export interface TargetFilter {
  key: string;
  label: string;
}

export function useFeedbackModel() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const canDelete = useAdminPermission('feedback', 'delete');
  // The server's triage gate is `manage`; a view grant reads the inbox only.
  const canTriage = useAdminModulePermission('feedback', 'manage');
  const myId = profile?.id ?? '';
  const [searchParams, setSearchParams] = useSearchParams();

  const [rows, setRows] = useState<AdminFeedbackRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [loadedAt, setLoadedAt] = useState('');
  const [stats, setStats] = useState<AdminFeedbackStats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A ?open= deep link can point at a report that is not on the current page,
  // so the fetched record is kept beside the list rather than injected into it.
  const [linkedRecord, setLinkedRecord] = useState<AdminFeedbackRecord | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  // Holds the id that could not be opened, so Retry has something to retry.
  const [linkError, setLinkError] = useState('');
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const listReq = useLatestRequest();
  const linkReq = useLatestRequest();
  const statsReq = useLatestRequest();
  // The reply composer and the resolution draft live inside the report panel;
  // the id switch that would unmount them is decided here, so the dirty bit has
  // to travel up.
  const draftDirtyRef = useRef(false);
  const setDraftDirty = useCallback((dirty: boolean) => {
    draftDirtyRef.current = dirty;
  }, []);
  const [pendingSelect, setPendingSelect] = useState<string | null>(null);
  // The open report as last drawn. A load, a filter change or a triage patch can
  // take it off the page; with an unsent reply or resolution in it, it is pinned
  // instead of unmounting the panel (and the draft) under the operator.
  const selectedRef = useRef<AdminFeedbackRecord | null>(null);
  const keepOpenDraft = useCallback((record: AdminFeedbackRecord | null | undefined) => {
    if (!record || !draftDirtyRef.current) return false;
    // A record already pinned for this report (a deep link, a just-sent reply,
    // a patch result) is at least as fresh as the row being dropped.
    setLinkedRecord((current) => (current?.id === record.id ? current : record));
    return true;
  }, []);

  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | ''>('');
  const [kindFilter, setKindFilter] = useState<FeedbackKind | ''>('');
  const [appFilter, setAppFilter] = useState<FeedbackApp | ''>('');
  // Seeded from the URL on mount only, so the dashboard's "priority waiting"
  // tile lands on the right queue without the filters then fighting the URL.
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
  // A status the operator picked is the narrower question; the view would only
  // contradict it (a "resolved" filter inside the Open view is always empty).
  const viewApplies = !statusFilter;
  // The "Needs action only" toggle: on is the Open view; off leaves the Closed
  // view alone and otherwise shows everything.
  const setOpenOnly = useCallback((next: boolean | ((current: boolean) => boolean)) => {
    setInboxViewState((current) => {
      const on = typeof next === 'function' ? next(current === 'open') : next;
      if (on) return 'open';
      return current === 'open' ? 'all' : current;
    });
  }, []);
  /** Switching views drops a status filter, which would otherwise override it. */
  const setInboxView = useCallback((view: FeedbackInboxView) => {
    setInboxViewState(view);
    setStatusFilter('');
  }, []);
  // Server-side: the list endpoint filters on last_reply_role, so this narrows
  // every page rather than the loaded one.
  // Seeded from the URL on mount so the dashboard's awaiting tiles land here.
  const [awaitingOnly, setAwaitingOnly] = useState(() => {
    const raw = searchParams.get('awaiting') ?? '';
    return raw !== '' && raw !== '0' && raw !== 'false';
  });
  // Server-side SLA filter: open and waiting on staff (the reporter spoke
  // last, or nobody has replied) for over 48h. Seeded from the URL like awaiting.
  const [overdueOnly, setOverdueOnly] = useState(() => {
    const raw = searchParams.get('overdue') ?? '';
    return raw !== '' && raw !== '0' && raw !== 'false';
  });
  // Server-side order. Not a filter: it never narrows the queue, so it stays
  // out of the active-filter count and survives Clear filters.
  const [sort, setSort] = useState<AdminFeedbackSort>(() => {
    const raw = searchParams.get('sort') as AdminFeedbackSort | null;
    return raw && ADMIN_FEEDBACK_SORTS.includes(raw) ? raw : 'newest';
  });
  const [mineOnly, setMineOnly] = useState(false);
  // Server-side: the team's own tasks and the customer queue are one table, and
  // triaging either one is a different job. Read from the URL on mount like the
  // other seeded filters, so `?queue=internal` is a shareable link into one half.
  const [queueFilter, setQueueFilter] = useState<QueueFilter>(() => {
    const raw = searchParams.get('queue');
    return raw === 'internal' || raw === 'customer' ? raw : '';
  });
  // The applied query is separate from the typed one so keystrokes don't fire a
  // request per character; Enter or Apply promotes it.
  const [appliedSearch, setAppliedSearch] = useState('');
  // The operator roster behind the assignee picker. Fetched once: it is a list
  // of colleagues, not a list that moves while you triage.
  const [assignees, setAssignees] = useState<FeedbackAssignee[]>([]);
  const [tagFilter, setTagFilter] = useState(() => searchParams.get('tag') ?? '');
  const [targetFilter, setTargetFilter] = useState<TargetFilter | null>(() => {
    const key = searchParams.get('target');
    return key ? { key, label: key } : null;
  });
  const [sinceFilter, setSinceFilter] = useState('');
  const [untilFilter, setUntilFilter] = useState('');
  // The triage model's suggested priority. Client-side and page-local: the
  // model reads the loaded page only, so this narrows and orders what is on
  // screen and never the query. The operator's own priority stays the record.
  const [suggestedPriorityFilter, setSuggestedPriorityFilter] = useState<SuggestedPriority | ''>(
    '',
  );
  const [suggestedSort, setSuggestedSort] = useState(false);
  // Every tag in use, for the editor's autocomplete and the filter's options.
  const [tagCatalog, setTagCatalog] = useState<FeedbackTagCount[]>([]);
  // Whether a status change on the open report emails its reporter. Reset per
  // report, so opting out once is never silently carried to the next ticket.
  const [notifyOnStatus, setNotifyOnStatus] = useState(true);

  // Everything but the page window; the CSV export sends the same narrowing.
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

  const load = useCallback(async () => {
    const reqId = listReq.begin();
    let movingToAvailablePage = false;
    setLoading(true);
    setListError('');
    try {
      const start = page * PAGE_SIZE;
      const { rows: list, total: t } = await listAdminFeedback({
        start,
        end: start + PAGE_SIZE,
        ...filterParams,
      });
      if (!listReq.isLatest(reqId)) return null;
      // Deleting or triaging away the last rows of the last page leaves the
      // offset past the end; the page change re-runs this load.
      if (page > 0 && start >= t) {
        movingToAvailablePage = true;
        setPage(Math.max(0, Math.ceil(t / PAGE_SIZE) - 1));
        return null;
      }
      const open = selectedRef.current;
      if (open && !list.some((row) => row.id === open.id)) keepOpenDraft(open);
      setRows(list);
      setTotal(t);
      setLoadedAt(new Date().toISOString());
      // Selection is scoped to the rows on screen, but a refetch is not always a
      // new scope: replying or backfilling a page must not throw away a
      // multi-row selection, so only ids that did not survive are dropped.
      setSelection((prev) => {
        if (prev.size === 0) return prev;
        const next = new Set(list.filter((row) => prev.has(row.id)).map((row) => row.id));
        return next.size === prev.size ? prev : next;
      });
      return list;
    } catch (err) {
      if (!listReq.isLatest(reqId)) return null;
      keepOpenDraft(selectedRef.current);
      setRows([]);
      setTotal(0);
      setSelection(new Set());
      setListError(err instanceof Error ? err.message : 'Failed to load feedback');
      return null;
    } finally {
      if (listReq.isLatest(reqId) && !movingToAvailablePage) setLoading(false);
    }
  }, [filterParams, keepOpenDraft, listReq, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const refreshTags = useCallback(() => {
    void listFeedbackTags().then(setTagCatalog);
  }, []);
  useEffect(() => {
    refreshTags();
  }, [refreshTags]);

  // Best effort: a roster that fails to load costs the picker its names, not
  // the panel its triage controls — "Assign to me" works from `myId` alone.
  useEffect(() => {
    let live = true;
    void listFeedbackAssignees().then((rows) => {
      if (live) setAssignees(rows);
    });
    return () => {
      live = false;
    };
  }, []);

  // Back to page one in the same render as the filter change; reset from an effect,
  // `load` would first fire for the old page.
  const filterKey = JSON.stringify(filterParams);
  const [pagedFilterKey, setPagedFilterKey] = useState(filterKey);
  if (pagedFilterKey !== filterKey) {
    setPagedFilterKey(filterKey);
    setPage(0);
  }

  useEffect(() => {
    setSelection(new Set());
  }, [mineOnly]);

  const refreshStats = useCallback(async () => {
    // fetchAdminFeedbackStats swallows 403/500 into null, so "no stats" has to
    // be told apart from "still loading" or the pulse spins forever.
    // Sequenced: refreshes after quick patches overlap, and an older count
    // landing last would overwrite the newer one.
    const request = statsReq.begin();
    const next = await fetchAdminFeedbackStats();
    if (!statsReq.isLatest(request)) return;
    setStats(next);
    setStatsFailed(next === null);
  }, [statsReq]);

  useEffect(() => {
    void refreshStats();
    return () => {
      statsReq.begin();
    };
  }, [refreshStats, statsReq]);

  const openReport = useCallback(
    async (id: string) => {
      const reqId = linkReq.begin();
      setSelectedId(id);
      setLinkError('');
      setLinkLoading(true);
      try {
        const full = await getAdminFeedback(id);
        if (!linkReq.isLatest(reqId)) return;
        // getAdminFeedback collapses 404, 403 and network failure into null. Left
        // unsaid, a dead dashboard link is indistinguishable from clicking nothing.
        if (full) setLinkedRecord(full);
        else setLinkError(id);
      } catch {
        if (linkReq.isLatest(reqId)) setLinkError(id);
      } finally {
        if (linkReq.isLatest(reqId)) setLinkLoading(false);
      }
    },
    [linkReq],
  );

  const selectReport = useCallback(
    (id: string) => {
      if (id === selectedId) return;
      if (draftDirtyRef.current) {
        setPendingSelect(id);
        return;
      }
      linkReq.begin();
      setLinkLoading(false);
      setLinkError('');
      setSelectedId(id);
    },
    [linkReq, selectedId],
  );

  /**
   * A link inside the open report (its parent, a duplicate) switches reports
   * like a row click does, so an unsent reply or resolution asks first. The
   * target may be off the page, so it is fetched rather than picked from rows.
   */
  const requestOpenReport = useCallback(
    (id: string) => {
      if (id === selectedId) return;
      if (draftDirtyRef.current) {
        setPendingSelect(id);
        return;
      }
      void openReport(id);
    },
    [openReport, selectedId],
  );

  useEffect(() => {
    setNotifyOnStatus(true);
  }, [selectedId]);

  const handledOpenSearch = useRef<string | null>(null);
  useEffect(() => {
    // Act on ?open= only when the query itself changes (a new deep link), not
    // when the selection does — otherwise a manual row click re-runs this and
    // reverts to the (never-cleared) deep-linked id.
    const raw = searchParams.toString();
    if (handledOpenSearch.current === raw) return;
    handledOpenSearch.current = raw;
    const requestedId = searchParams.get('open');
    if (requestedId) void openReport(requestedId);
  }, [openReport, searchParams]);

  // The open report and the queue it was found in live in the URL (replaced,
  // not pushed), so a reload or a copied link lands in the same triage spot.
  // Skips the first run: on mount the URL is the source, not the target.
  const urlSynced = useRef(false);
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;
  useEffect(() => {
    if (!urlSynced.current) {
      urlSynced.current = true;
      return;
    }
    const current = searchParamsRef.current;
    const next = new URLSearchParams(current);
    const put = (key: string, value: string) => {
      if (value) next.set(key, value);
      else next.delete(key);
    };
    put('open', selectedId ?? '');
    put('queue', queueFilter);
    put('priority', priorityFilter);
    put('awaiting', awaitingOnly ? '1' : '');
    put('overdue', overdueOnly ? '1' : '');
    put('sort', sort === 'newest' ? '' : sort);
    put('unresolved', inboxView === 'all' ? '0' : '');
    put('closed', closedOnly ? '1' : '');
    put('tag', tagFilter);
    put('target', targetFilter?.key ?? '');
    if (next.toString() === current.toString()) return;
    handledOpenSearch.current = next.toString();
    setSearchParams(next, { replace: true });
  }, [
    awaitingOnly,
    closedOnly,
    inboxView,
    overdueOnly,
    priorityFilter,
    queueFilter,
    selectedId,
    setSearchParams,
    sort,
    tagFilter,
    targetFilter,
  ]);

  const selected = useMemo(() => {
    const fromRows = rows.find((row) => row.id === selectedId);
    if (fromRows) return fromRows;
    return linkedRecord && linkedRecord.id === selectedId ? linkedRecord : null;
  }, [linkedRecord, rows, selectedId]);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  // The models' read of the page: one request per page, nothing while they
  // are unavailable.
  const mlTriage = useFeedbackTriage(rows);
  // Every other filter is applied by the server. The suggested-priority filter
  // and sort apply to the loaded page, and only once suggestions exist: while
  // they load, or when the model is off, the page shows as the server sent it
  // rather than emptying out.
  const visibleRows = useMemo(() => {
    if (mlTriage.size === 0 || (!suggestedPriorityFilter && !suggestedSort)) return rows;
    const filtered = suggestedPriorityFilter
      ? rows.filter((row) => mlTriage.get(row.id)?.priority === suggestedPriorityFilter)
      : rows;
    if (!suggestedSort) return filtered;
    const rank = (id: string) => {
      const at = SUGGESTED_PRIORITIES.indexOf(mlTriage.get(id)?.priority as SuggestedPriority);
      return at < 0 ? SUGGESTED_PRIORITIES.length : at;
    };
    // Stable: equal suggestions keep the server's order.
    return [...filtered].sort(
      (a, b) =>
        rank(a.id) - rank(b.id) ||
        (mlTriage.get(b.id)?.confidence ?? 0) - (mlTriage.get(a.id)?.confidence ?? 0),
    );
  }, [mlTriage, rows, suggestedPriorityFilter, suggestedSort]);
  const hiddenBySuggestion = rows.length - visibleRows.length;
  // Selection is scoped to the rows on screen, and the suggested-priority
  // filter hides rows without a refetch. A hidden row left selected was still
  // patched by a bulk action — and its reporter mailed by a bulk status change
  // whose confirmation only counted the visible rows, or was skipped outright
  // when none were visible.
  useEffect(() => {
    setSelection((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(visibleRows.map((row) => row.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [visibleRows]);

  const matchesActiveFilters = useCallback(
    (record: AdminFeedbackRecord) => {
      if (statusFilter && record.status !== statusFilter) return false;
      if (kindFilter && record.kind !== kindFilter) return false;
      if (appFilter && record.app !== appFilter) return false;
      if (priorityFilter && record.priority !== priorityFilter) return false;
      if (viewApplies && openOnly && !isFeedbackOpen(record.status)) return false;
      if (viewApplies && closedOnly && isFeedbackOpen(record.status)) return false;
      if (awaitingOnly && !matchesAwaitingFilter(record)) return false;
      if (overdueOnly && !isFeedbackOverdue(record)) return false;
      if (queueFilter && Boolean(record.isInternal) !== (queueFilter === 'internal')) return false;
      // The server narrows "assigned to me" by assignee, so a report handed to a
      // colleague (or unassigned) from that view has left it.
      if (mineOnly && record.assigneeProfileId !== myId) return false;
      if (tagFilter && !(record.tags ?? []).includes(tagFilter)) return false;
      if (targetFilter && !matchesTargetFilter(record, targetFilter.key)) return false;
      const filed = feedbackFiledDay(record.createdAt);
      if (sinceFilter && filed < sinceFilter) return false;
      if (untilFilter && filed > untilFilter) return false;
      if (appliedSearch) {
        const query = appliedSearch.toLowerCase();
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
    },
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
      tagFilter,
      targetFilter,
      untilFilter,
      viewApplies,
    ],
  );

  const clearFilters = useCallback(() => {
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
    setPage(0);
  }, []);

  // Named filters, so an empty inbox can say which of them emptied it.
  const appliedSummary = [
    statusFilter ? `status ${feedbackStatusLabel(statusFilter)}` : '',
    kindFilter ? `kind ${feedbackKindLabel(kindFilter)}` : '',
    appFilter ? `app ${feedbackAppLabel(appFilter)}` : '',
    priorityFilter ? `priority ${priorityFilter}` : '',
    queueFilter ? QUEUE_LABELS[queueFilter] : '',
    appliedSearch ? `search “${appliedSearch}”` : '',
    openOnly && viewApplies ? 'needs action only' : '',
    closedOnly && viewApplies ? 'closed only' : '',
    awaitingOnly ? 'awaiting our reply' : '',
    overdueOnly ? 'overdue' : '',
    mineOnly ? 'assigned to me' : '',
    tagFilter ? `tag #${tagFilter}` : '',
    targetFilter ? `about “${targetFilter.label}”` : '',
    suggestedPriorityFilter
      ? `suggested ${suggestedPriorityFilter.toUpperCase()} on this page`
      : '',
    sinceFilter && untilFilter
      ? `filed ${sinceFilter} – ${untilFilter}`
      : sinceFilter
        ? `filed since ${sinceFilter}`
        : untilFilter
          ? `filed until ${untilFilter}`
          : '',
  ]
    .filter(Boolean)
    .join(' + ');

  // Patches are applied in place so triaging a row does not scroll the inbox
  // back to the top mid-pass.
  /** Folds one server-returned record into the page; false when it left the queue. */
  const reconcileRecord = useCallback(
    (record: AdminFeedbackRecord) => {
      const id = record.id;
      const keep = matchesActiveFilters(record);
      setRows((prev) =>
        keep
          ? prev.map((row) => (row.id === id ? record : row))
          : prev.filter((row) => row.id !== id),
      );
      setLinkedRecord((prev) => (prev && prev.id === id ? record : prev));
      if (!keep) {
        setTotal((current) => Math.max(0, current - 1));
        // Resolving a report with a half-written reply must not throw the reply away.
        const pinned = selectedRef.current?.id === id && keepOpenDraft(record);
        if (!pinned) setSelectedId((current) => (current === id ? null : current));
        setSelection((current) => {
          if (!current.has(id)) return current;
          const next = new Set(current);
          next.delete(id);
          return next;
        });
      }
      return keep;
    },
    [keepOpenDraft, matchesActiveFilters],
  );

  const applyPatch = useCallback(
    async (id: string, patch: AdminFeedbackPatch) => {
      setSaving(true);
      try {
        const res = await patchAdminFeedback(id, patch);
        if (!res.ok) {
          toast(res.error, 'bad');
          return;
        }
        const keep = reconcileRecord(res.data);
        void refreshStats();
        if (patch.tags) refreshTags();
        toast(keep ? 'Report updated' : 'Report updated — no longer matches your filters', 'good');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to update feedback', 'bad');
      } finally {
        setSaving(false);
      }
    },
    [reconcileRecord, refreshStats, refreshTags, toast],
  );

  /**
   * Merges a report into another as its duplicate. Resolves to an error message
   * for the merge form to show inline (a mistyped reference is the common case),
   * or '' on success. The page is reloaded so the parent's duplicate count moves.
   */
  const mergeReport = useCallback(
    async (id: string, into: string, notifyReporter: boolean): Promise<string> => {
      setSaving(true);
      try {
        const res = await mergeAdminFeedback(id, into, notifyReporter);
        if (!res.ok) return res.error;
        reconcileRecord(res.data);
        void load();
        void refreshStats();
        toast(`Merged ${res.data.reference} into ${res.data.duplicateOfReference || into}`, 'good');
        return '';
      } catch (err) {
        return err instanceof Error ? err.message : 'Merge failed';
      } finally {
        setSaving(false);
      }
    },
    [load, reconcileRecord, refreshStats, toast],
  );

  /**
   * Bulk edits go through the bulk endpoint: one request (per hundred rows) and
   * one stats refresh, however many rows are selected. Each group is its own
   * patch because a tag add is a different tag set per row.
   */
  const runBulk = useCallback(
    async (
      groups: readonly { ids: string[]; patch: AdminFeedbackPatch }[],
      skipped?: { count: number; reason: string },
    ) => {
      const sent = groups.reduce((n, group) => n + group.ids.length, 0);
      if (sent === 0) return;
      const skippedCount = skipped?.count ?? 0;
      const requested = sent + skippedCount;
      setSaving(true);
      try {
        const updated = new Map<string, AdminFeedbackRecord>();
        let missing = 0;
        let failed = 0;
        for (const group of groups) {
          for (let i = 0; i < group.ids.length; i += BULK_CHUNK) {
            const ids = group.ids.slice(i, i + BULK_CHUNK);
            const res = await bulkPatchAdminFeedback(ids, group.patch);
            if (!res.ok) {
              failed += ids.length;
              continue;
            }
            for (const row of res.data.updated ?? []) updated.set(row.id, row);
            missing += res.data.missing?.length ?? 0;
            failed += res.data.failed?.length ?? 0;
          }
        }
        const dropped = [...updated.values()].filter((row) => !matchesActiveFilters(row));
        const droppedIds = new Set(dropped.map((row) => row.id));
        setRows((prev) =>
          prev.flatMap((row) => {
            const next = updated.get(row.id);
            if (!next) return [row];
            return matchesActiveFilters(next) ? [next] : [];
          }),
        );
        if (dropped.length > 0) {
          setTotal((current) => Math.max(0, current - dropped.length));
          const open = selectedRef.current;
          const pinned = Boolean(
            open && droppedIds.has(open.id) && keepOpenDraft(updated.get(open.id)),
          );
          if (!pinned) {
            setSelectedId((current) => (current && droppedIds.has(current) ? null : current));
          }
          // Backfill, as bulk delete does: resolving a whole page out of the
          // queue left "Nothing in the inbox." over a total with Next enabled.
          void load();
        }
        setLinkedRecord((current) =>
          current && updated.has(current.id) ? updated.get(current.id)! : current,
        );
        setSelection(new Set());
        if (updated.size > 0) void refreshStats();
        if (groups.some((group) => group.patch.tags)) refreshTags();
        const problems = [
          skippedCount > 0 ? `${skippedCount} skipped (${skipped?.reason})` : '',
          missing > 0 ? `${missing} no longer exist` : '',
          failed > 0 ? `${failed} failed` : '',
        ]
          .filter(Boolean)
          .join(', ');
        toast(
          problems
            ? `${updated.size} of ${requested} updated — ${problems}`
            : `${countLabel(updated.size, 'report')} updated`,
          problems ? 'bad' : 'good',
        );
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Bulk update failed', 'bad');
      } finally {
        setSaving(false);
      }
    },
    [keepOpenDraft, load, matchesActiveFilters, refreshStats, refreshTags, toast],
  );

  const bulkPatch = useCallback(
    (patch: AdminFeedbackPatch) => runBulk([{ ids: [...selection], patch }]),
    [runBulk, selection],
  );

  const bulkDelete = useCallback(async () => {
    const ids = [...selection];
    if (ids.length === 0) return;
    setSaving(true);
    try {
      const results = await Promise.allSettled(ids.map((id) => deleteAdminFeedback(id)));
      const removed = new Set<string>();
      let failed = 0;
      results.forEach((result, i) => {
        const id = ids[i]!;
        if (result.status === 'fulfilled' && result.value.ok) removed.add(id);
        else failed += 1;
      });
      setRows((prev) => prev.filter((row) => !removed.has(row.id)));
      setTotal((current) => Math.max(0, current - removed.size));
      setSelectedId((current) => (current && removed.has(current) ? null : current));
      setLinkedRecord((current) => (current && removed.has(current.id) ? null : current));
      setSelection(new Set());
      if (removed.size > 0) {
        void refreshStats();
        // Backfill: without it the page keeps a hole, and deleting all of it
        // renders "Nothing in the inbox." with Next still enabled.
        void load();
      }
      toast(
        failed > 0
          ? `${removed.size} of ${ids.length} deleted — ${failed} failed`
          : `${removed.size} reports deleted`,
        failed > 0 ? 'bad' : 'good',
      );
    } finally {
      setSaving(false);
    }
  }, [load, refreshStats, selection, toast]);

  const toggleRowSelection = useCallback((id: string) => {
    setSelection((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const toggleAllSelection = useCallback((ids: string[], select: boolean) => {
    setSelection(select ? new Set(ids) : new Set());
  }, []);

  const remove = useCallback(
    async (id: string) => {
      setSaving(true);
      try {
        const res = await deleteAdminFeedback(id);
        if (!res.ok) {
          toast(res.error, 'bad');
          return;
        }
        setRows((prev) => prev.filter((row) => row.id !== id));
        setSelectedId((current) => (current === id ? null : current));
        setLinkedRecord((current) => (current?.id === id ? null : current));
        setSelection((current) => {
          if (!current.has(id)) return current;
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        setTotal((t) => Math.max(0, t - 1));
        void refreshStats();
        void load();
        toast('Feedback deleted', 'good');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to delete feedback', 'bad');
      } finally {
        setSaving(false);
      }
    },
    [load, refreshStats, toast],
  );

  // Stable so the memoized inbox skips its 50-row table on search keystrokes,
  // which rebuild `renderPanel` but are only applied on submit.
  const retryInbox = useCallback(() => void load(), [load]);
  const showAllReports = useCallback(() => setMineOnly(false), []);
  const bulkSetStatus = useCallback(
    (status: FeedbackStatus, notify: boolean) => void bulkPatch(statusPatch(status, notify)),
    [bulkPatch],
  );
  /** Adds one tag to every selected row, grouped by the tag set each row ends up with. */
  const bulkAddTag = useCallback(
    (raw: string) => {
      const tag = raw.trim();
      if (!tag) return;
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
      const limit = `already ${MAX_TAGS} tags`;
      if (groups.size === 0) {
        if (full > 0) toast(`No report tagged #${tag} — ${full} skipped (${limit})`, 'bad');
        else if (already > 0) toast(`Every selected report is already tagged #${tag}`, 'good');
        return;
      }
      void runBulk([...groups.values()], full > 0 ? { count: full, reason: limit } : undefined);
    },
    [rows, runBulk, selection, toast],
  );
  const bulkSetPriority = useCallback(
    (priority: FeedbackPriority) => void bulkPatch({ priority }),
    [bulkPatch],
  );
  const bulkSetAssignee = useCallback(
    (assigneeProfileId: string) => void bulkPatch({ assigneeProfileId }),
    [bulkPatch],
  );
  /**
   * Promote the typed query to the applied one. Separate from `search` so a
   * keystroke costs nothing: the request only re-fires when this moves.
   */
  const applySearch = useCallback(() => {
    setAppliedSearch(search.trim());
    setPage(0);
  }, [search]);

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

  const [exporting, setExporting] = useState(false);
  const exportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const res = await fetchAdminFeedbackCsv(filterParams);
      if (!res.ok) {
        toast(res.error, 'bad');
        return;
      }
      const url = URL.createObjectURL(res.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } finally {
      setExporting(false);
    }
  }, [filterParams, toast]);

  const cancelPendingSelect = useCallback(() => setPendingSelect(null), []);

  /** Take the row switch the unsent-reply confirm was holding, and drop the draft. */
  const confirmPendingSelect = useCallback(() => {
    const next = pendingSelect;
    setPendingSelect(null);
    if (!next) return;
    draftDirtyRef.current = false;
    if (!rows.some((row) => row.id === next)) {
      void openReport(next);
      return;
    }
    linkReq.begin();
    setLinkLoading(false);
    setLinkError('');
    setSelectedId(next);
  }, [linkReq, openReport, pendingSelect, rows]);

  /**
   * Fold a sent reply into the pinned record, then reconcile the page.
   *
   * A reply flips last_reply_role to 'operator', which can drop the row out of
   * the awaiting (or needs-action) queue on the very next load. Pin it first so
   * the thread the operator just wrote into survives the refetch instead of
   * collapsing to "Select a report". Pinning the pre-reply snapshot would keep
   * rendering the "Awaiting us" chip on a thread we just answered, so the reply
   * is folded in before the row is pinned.
   */
  const noteReplySent = useCallback(
    (record: AdminFeedbackRecord) => {
      const replied: AdminFeedbackRecord = {
        ...record,
        lastReplyRole: 'operator',
        replyCount: (record.replyCount ?? 0) + 1,
      };
      setLinkedRecord(replied);
      void load().then((list) => {
        if (list && !list.some((row) => row.id === replied.id)) {
          toast('Replied — this thread left your current queue', 'good');
        }
      });
      void refreshStats();
    },
    [load, refreshStats, toast],
  );

  /**
   * A task the team just filed itself. Refetched rather than prepended: the new
   * row belongs to the queue only if it matches the filters currently applied,
   * and the server is the one that knows. Opening it regardless is deliberate —
   * the operator asked for this row — unless doing so would unmount a
   * half-written reply to a customer, which is not recoverable and so wins.
   */
  const openFiledTask = useCallback(
    ({ id, reference }: { id: string; reference: string }) => {
      void load();
      void refreshStats();
      if (draftDirtyRef.current) {
        toast(`Filed ${reference} — it is waiting in the inbox`, 'good');
        return;
      }
      void openReport(id);
    },
    [load, openReport, refreshStats, toast],
  );

  return {
    canDelete,
    canTriage,
    myId,
    profile,

    rows,
    visibleRows,
    hiddenBySuggestion,
    mlTriage,
    total,
    page,
    setPage,
    loading,
    listError,
    loadedAt,
    reload: load,
    retryInbox,

    stats,
    statsFailed,
    refreshStats,

    selectedId,
    selected,
    selectReport,
    openReport,
    requestOpenReport,
    linkLoading,
    linkError,

    selection,
    toggleRowSelection,
    toggleAllSelection,

    assignees,
    saving,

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
    applySearch,
    clearFilters,
    appliedSummary,
    activeFilterCount,
    showAllReports,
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
    tagCatalog,
    exportCsv,
    exporting,
    notifyOnStatus,
    setNotifyOnStatus,

    applyPatch,
    mergeReport,
    bulkAddTag,
    bulkSetStatus,
    bulkSetPriority,
    bulkSetAssignee,
    bulkDelete,
    remove,

    setDraftDirty,
    noteReplySent,
    openFiledTask,
    pendingSelect,
    cancelPendingSelect,
    confirmPendingSelect,
  };
}
