/**
 * Everything the feedback console reads and writes: the inbox page, the pulse,
 * the operator roster, the deep-linked report, and the triage mutations.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import {
  deleteAdminFeedback,
  fetchAdminFeedbackStats,
  getAdminFeedback,
  listAdminFeedback,
  listFeedbackAssignees,
  listFeedbackTags,
  mergeAdminFeedback,
  patchAdminFeedback,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import type {
  AdminFeedbackPatch,
  AdminFeedbackRecord,
  AdminFeedbackStats,
  FeedbackAssignee,
  FeedbackTagCount,
} from '@linearbits/shared/feedback/types';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAdminModulePermission, useAdminPermission } from '@admin/shell/useAdminPermission';
import { useAuth } from '@admin/shell/adminAuth';
import { useToast } from '@admin/shell/ToastProvider';
import {
  SUGGESTED_PRIORITIES,
  useFeedbackTriage,
  type SuggestedPriority,
} from '@admin/modules/ml/FeedbackMlSignals';
import { PAGE_SIZE, type FeedbackPageTab } from './feedbackPresentation';
import { buildFeedbackSearchParams, type FeedbackInboxView } from './feedbackModelHelpers';
import { useFeedbackBulkActions } from './useFeedbackBulkActions';
import { useFeedbackFilters } from './useFeedbackFilters';

export { feedbackFiledDay } from './feedbackPresentation';
export type { FeedbackInboxView };

const EMPTY_ASSIGNEES: FeedbackAssignee[] = [];

export function useFeedbackModel() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const canDelete = useAdminPermission('feedback', 'delete');
  const canTriage = useAdminModulePermission('feedback', 'manage');
  const myId = profile?.id ?? '';
  const [searchParams, setSearchParams] = useSearchParams();
  const [pageTab, setPageTab] = useState<FeedbackPageTab>(() =>
    searchParams.get('section') === 'insights' ? 'insights' : 'inbox',
  );

  const [rows, setRows] = useState<AdminFeedbackRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [loadedAt, setLoadedAt] = useState('');
  const [stats, setStats] = useState<AdminFeedbackStats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [linkedRecord, setLinkedRecord] = useState<AdminFeedbackRecord | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const listReq = useLatestRequest();
  const linkReq = useLatestRequest();
  const statsReq = useLatestRequest();
  const tagsReq = useLatestRequest();
  const mutatingRef = useRef(false);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const draftDirtyRef = useRef(false);
  const setDraftDirty = useCallback((dirty: boolean) => {
    draftDirtyRef.current = dirty;
  }, []);
  const [pendingSelect, setPendingSelect] = useState<string | null>(null);
  const selectedRef = useRef<AdminFeedbackRecord | null>(null);
  const keepOpenDraft = useCallback((record: AdminFeedbackRecord | null | undefined) => {
    if (!record || !draftDirtyRef.current) return false;
    setLinkedRecord((current) => (current?.id === record.id ? current : record));
    return true;
  }, []);

  const [tagCatalog, setTagCatalog] = useState<FeedbackTagCount[]>([]);
  const [notifyOnStatus, setNotifyOnStatus] = useState(true);

  const filters = useFeedbackFilters(searchParams, myId);
  const {
    awaitingOnly,
    closedOnly,
    filterParams,
    inboxView,
    matchesActiveFilters,
    mineOnly,
    overdueOnly,
    priorityFilter,
    queueFilter,
    resetFilterState,
    search,
    appliedSearch: _appliedSearch,
    setAppliedSearch,
    sort,
    suggestedPriorityFilter,
    suggestedSort,
    tagFilter,
    targetFilter,
    ...publicFilters
  } = filters;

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
    const reqId = tagsReq.begin();
    void listFeedbackTags()
      .then((tags) => {
        if (tagsReq.isLatest(reqId)) setTagCatalog(tags);
      })
      .catch(() => {});
  }, [tagsReq]);
  useEffect(() => {
    refreshTags();
    return () => {
      tagsReq.begin();
    };
  }, [refreshTags, tagsReq]);

  // Best effort: a roster that fails to load costs the picker its names, not
  // the panel its triage controls — "Assign to me" works from `myId` alone.
  const assigneesQuery = useAccountQuery(
    accountQuery(['admin', 'feedback', 'assignees'], () => listFeedbackAssignees(), {
      staleTime: 0,
    }),
  );
  const assignees = assigneesQuery.data ?? EMPTY_ASSIGNEES;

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
    const raw = searchParams.toString();
    if (handledOpenSearch.current === raw) return;
    handledOpenSearch.current = raw;
    const requestedId = searchParams.get('open');
    if (requestedId) void openReport(requestedId);
  }, [openReport, searchParams]);

  const urlSynced = useRef(false);
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;
  useEffect(() => {
    if (!urlSynced.current) {
      urlSynced.current = true;
      return;
    }
    const current = searchParamsRef.current;
    const next = buildFeedbackSearchParams(current, {
      pageTab,
      selectedId,
      queueFilter,
      priorityFilter,
      awaitingOnly,
      overdueOnly,
      sort,
      inboxView,
      closedOnly,
      tagFilter,
      targetFilter,
    });
    if (next.toString() === current.toString()) return;
    handledOpenSearch.current = next.toString();
    setSearchParams(next, { replace: true });
  }, [
    awaitingOnly,
    closedOnly,
    inboxView,
    overdueOnly,
    pageTab,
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

  const mlTriage = useFeedbackTriage(rows);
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
    return [...filtered].sort(
      (a, b) =>
        rank(a.id) - rank(b.id) ||
        (mlTriage.get(b.id)?.confidence ?? 0) - (mlTriage.get(a.id)?.confidence ?? 0),
    );
  }, [mlTriage, rows, suggestedPriorityFilter, suggestedSort]);
  const hiddenBySuggestion = rows.length - visibleRows.length;
  useEffect(() => {
    setSelection((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(visibleRows.map((row) => row.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [visibleRows]);

  const clearFilters = useCallback(() => {
    resetFilterState();
    setPage(0);
  }, [resetFilterState]);

  const reconcileRecord = useCallback(
    (record: AdminFeedbackRecord) => {
      const id = record.id;
      const keep = matchesActiveFilters(record);
      const wasInRows = rowsRef.current.some((row) => row.id === id);
      setRows((prev) =>
        keep
          ? prev.map((row) => (row.id === id ? record : row))
          : prev.filter((row) => row.id !== id),
      );
      setLinkedRecord((prev) => (prev && prev.id === id ? record : prev));
      if (!keep) {
        if (wasInRows) setTotal((current) => Math.max(0, current - 1));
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
      if (mutatingRef.current) return;
      mutatingRef.current = true;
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
        mutatingRef.current = false;
        setSaving(false);
      }
    },
    [reconcileRecord, refreshStats, refreshTags, toast],
  );

  const mergeReport = useCallback(
    async (id: string, into: string, notifyReporter: boolean): Promise<string> => {
      if (mutatingRef.current) return 'Another action is already in progress';
      mutatingRef.current = true;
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
        mutatingRef.current = false;
        setSaving(false);
      }
    },
    [load, reconcileRecord, refreshStats, toast],
  );

  const bulk = useFeedbackBulkActions({
    rows,
    selection,
    filterParams,
    selectedRef,
    keepOpenDraft,
    matchesActiveFilters,
    load,
    refreshStats,
    refreshTags,
    setRows,
    setTotal,
    setSelectedId,
    setLinkedRecord,
    setSelection,
    setSaving,
    toast,
  });

  const remove = useCallback(
    async (id: string) => {
      if (mutatingRef.current) return;
      mutatingRef.current = true;
      setSaving(true);
      try {
        const res = await deleteAdminFeedback(id);
        if (!res.ok) {
          toast(res.error, 'bad');
          return;
        }
        const wasInRows = rowsRef.current.some((row) => row.id === id);
        setRows((prev) => prev.filter((row) => row.id !== id));
        setSelectedId((current) => (current === id ? null : current));
        setLinkedRecord((current) => (current?.id === id ? null : current));
        setSelection((current) => {
          if (!current.has(id)) return current;
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        if (wasInRows) setTotal((t) => Math.max(0, t - 1));
        void refreshStats();
        void load();
        toast('Feedback deleted', 'good');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to delete feedback', 'bad');
      } finally {
        mutatingRef.current = false;
        setSaving(false);
      }
    },
    [load, refreshStats, toast],
  );

  const retryInbox = useCallback(() => void load(), [load]);
  const applySearch = useCallback(() => {
    setAppliedSearch(search.trim());
    setPage(0);
  }, [search, setAppliedSearch]);

  const cancelPendingSelect = useCallback(() => setPendingSelect(null), []);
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

  const noteReplySent = useCallback(
    (record: AdminFeedbackRecord) => {
      setLinkedRecord((current) => {
        const base = current && current.id === record.id ? current : record;
        return {
          ...base,
          lastReplyRole: 'operator',
          replyCount: (base.replyCount ?? 0) + 1,
        };
      });
      void load().then((list) => {
        if (list && !list.some((row) => row.id === record.id)) {
          toast('Replied — this thread left your current queue', 'good');
        }
      });
      void refreshStats();
    },
    [load, refreshStats, toast],
  );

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
    pageTab,
    setPageTab,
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
    assignees,
    saving,
    tagCatalog,
    notifyOnStatus,
    setNotifyOnStatus,
    applySearch,
    clearFilters,
    applyPatch,
    mergeReport,
    remove,
    setDraftDirty,
    noteReplySent,
    openFiledTask,
    pendingSelect,
    cancelPendingSelect,
    confirmPendingSelect,
    ...publicFilters,
    awaitingOnly,
    inboxView,
    mineOnly,
    overdueOnly,
    priorityFilter,
    queueFilter,
    search,
    sort,
    suggestedPriorityFilter,
    suggestedSort,
    tagFilter,
    targetFilter,
    ...bulk,
  };
}
