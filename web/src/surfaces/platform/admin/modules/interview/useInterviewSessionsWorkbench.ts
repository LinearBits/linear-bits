import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  getResource,
  listResource,
  recordResourceExport,
  type ResourceRow,
} from '@admin/modules/data/resourceApi';
import { downloadCsv } from '@admin/lib/csv';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useToast } from '@admin/shell/ToastProvider';
import { applyMutationResult, mutationErrorMessage } from '@admin/lib/mutationResult';
import { useAdminSaveShortcut, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import type { SessionDetailTab } from './SessionDetailPanel';
import {
  endInterviewSessionsBatched,
  updateInterviewSession,
  type InterviewSessionPatch,
} from './interviewOpsApi';
import { SESSION_CSV_COLUMNS, walkPages } from './interviewCsv';
import { asStringOrEmpty, cell } from './sessionFormat';
import {
  PAGE_SIZE,
  PARTICIPANT_PAGE,
  uniqueParticipants,
  type InterviewPageTab,
  type PendingDiscard,
  type SessionFilterValues,
} from './interviewWorkbenchTabs';

export function useInterviewSessionsWorkbench(canManage: boolean) {
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const listReq = useLatestRequest();
  const detailReq = useLatestRequest();
  const opReq = useLatestRequest();

  const [rows, setRows] = useState<ResourceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ResourceRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [participants, setParticipants] = useState<ResourceRow[]>([]);
  const [participantTotal, setParticipantTotal] = useState(0);
  const [rosterFailed, setRosterFailed] = useState(false);
  const [rosterWindow, setRosterWindow] = useState({ id: '', limit: PARTICIPANT_PAGE });
  const [clearRevision, setClearRevision] = useState(0);
  const [appliedFilters, setAppliedFilters] = useState({ query: '', status: '', revision: 0 });
  const [notesDraft, setNotesDraft] = useState('');
  const [recommendationDraft, setRecommendationDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [opBusy, setOpBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null);
  const [confirmLifecycle, setConfirmLifecycle] = useState(false);
  const [confirmGuestLink, setConfirmGuestLink] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [confirmBulkEnd, setConfirmBulkEnd] = useState(false);
  const [pageTab, setPageTab] = useState<InterviewPageTab>(() =>
    new URLSearchParams(location.search).get('tab') === 'scheduling' ? 'scheduling' : 'sessions',
  );
  const [detailTab, setDetailTab] = useState<SessionDetailTab>('summary');
  const [sessionsVisited, setSessionsVisited] = useState(pageTab === 'sessions');
  const [schedulingVisited, setSchedulingVisited] = useState(pageTab === 'scheduling');
  const rosterLimit = rosterWindow.id === selectedId ? rosterWindow.limit : PARTICIPANT_PAGE;

  const dirtyRef = useRef(false);
  const draftSessionRef = useRef<string | null>(null);
  const notesBaseRef = useRef('');
  const notesDraftRef = useRef(notesDraft);
  const recommendationDraftRef = useRef(recommendationDraft);
  const pinnedIdRef = useRef<string | null>(null);
  const activeSelectionRef = useRef<string | null>(selectedId);
  const handledSearch = useRef<string | null>(null);

  useEffect(() => {
    activeSelectionRef.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    notesDraftRef.current = notesDraft;
  }, [notesDraft]);
  useEffect(() => {
    recommendationDraftRef.current = recommendationDraft;
  }, [recommendationDraft]);

  const writeSearch = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(location.search);
      mutate(params);
      const search = params.toString() ? `?${params.toString()}` : '';
      if (search === location.search) return;
      handledSearch.current = search;
      void navigate({ pathname: location.pathname, search }, { replace: true });
    },
    [location.pathname, location.search, navigate],
  );

  const showSession = useCallback(
    (id: string) => {
      activeSelectionRef.current = id;
      setSelectedId(id);
      writeSearch((params) => params.set('open', id));
    },
    [writeSearch],
  );

  const load = useCallback(async () => {
    const reqId = listReq.begin();
    setLoading(true);
    try {
      const start = page * PAGE_SIZE;
      const res = await listResource('interview_sessions', {
        start,
        end: start + PAGE_SIZE,
        sort: 'updated_at',
        order: 'desc',
        ...(appliedFilters.query ? { q: appliedFilters.query } : {}),
        ...(appliedFilters.status ? { filters: { status: appliedFilters.status } } : {}),
      });
      if (!listReq.isLatest(reqId)) return;
      setRows(res.rows);
      setTotal(res.total);
      setError('');
      setSelectedId((current) => {
        if (!current) return res.rows[0] ? cell(res.rows[0], 'id') : null;
        if (dirtyRef.current || current === pinnedIdRef.current) return current;
        if (res.rows.some((row) => cell(row, 'id') === current)) return current;
        return res.rows[0] ? cell(res.rows[0], 'id') : null;
      });
    } catch (err) {
      if (!listReq.isLatest(reqId)) return;
      setRows([]);
      setTotal(0);
      setError(err instanceof Error ? err.message : 'Failed to load interview sessions');
    } finally {
      if (listReq.isLatest(reqId)) setLoading(false);
    }
  }, [appliedFilters, listReq, page]);

  useEffect(() => {
    if (!sessionsVisited) return;
    void load();
  }, [load, sessionsVisited]);

  const loadDetail = useCallback(async () => {
    if (!selectedId) {
      setDetail(null);
      setParticipants([]);
      setParticipantTotal(0);
      setRosterFailed(false);
      setDetailError('');
      setNotesDraft('');
      notesDraftRef.current = '';
      notesBaseRef.current = '';
      setRecommendationDraft('');
      recommendationDraftRef.current = '';
      draftSessionRef.current = null;
      return;
    }
    const reqId = detailReq.begin();
    setDetailLoading(true);
    try {
      const [session, roster] = await Promise.all([
        getResource('interview_sessions', selectedId),
        walkPages(
          (start, end) =>
            listResource('interview_participants', {
              start,
              end,
              sort: 'last_seen_at',
              order: 'desc',
              filters: { session_id: selectedId },
            }),
          rosterLimit,
        ).then(
          (res) => ({ rows: uniqueParticipants(res.rows), total: res.total, failed: false }),
          () => ({ rows: [] as ResourceRow[], total: 0, failed: true }),
        ),
      ]);
      if (!detailReq.isLatest(reqId)) return;
      setDetail(session);
      setDetailError('');
      setParticipants(roster.rows);
      setParticipantTotal(roster.total);
      setRosterFailed(roster.failed);
      if (!dirtyRef.current || draftSessionRef.current !== selectedId) {
        const nextNotes = asStringOrEmpty(session.notes);
        const nextRec = asStringOrEmpty(session.recommendation);
        setNotesDraft(nextNotes);
        notesDraftRef.current = nextNotes;
        notesBaseRef.current = nextNotes;
        setRecommendationDraft(nextRec);
        recommendationDraftRef.current = nextRec;
        draftSessionRef.current = selectedId;
      }
    } catch (err) {
      if (!detailReq.isLatest(reqId)) return;
      setDetail(null);
      setParticipants([]);
      setParticipantTotal(0);
      setRosterFailed(false);
      setDetailError(err instanceof Error ? err.message : 'Failed to load session detail');
    } finally {
      if (detailReq.isLatest(reqId)) setDetailLoading(false);
    }
  }, [detailReq, rosterLimit, selectedId]);

  useEffect(() => {
    if (!sessionsVisited) return;
    void loadDetail();
  }, [loadDetail, sessionsVisited]);

  const refresh = useCallback(() => {
    setSessionsVisited(true);
    void load();
    void loadDetail();
  }, [load, loadDetail]);

  const changePage = useCallback((nextPage: number) => {
    setChecked(new Set());
    setPage(nextPage);
  }, []);

  const applyFilters = useCallback((next: SessionFilterValues) => {
    setChecked(new Set());
    setPage(0);
    setAppliedFilters((current) => ({ ...next, revision: current.revision + 1 }));
  }, []);

  const clearFilters = useCallback(() => {
    setChecked(new Set());
    setClearRevision((revision) => revision + 1);
    setPage(0);
    setAppliedFilters((current) => ({ query: '', status: '', revision: current.revision + 1 }));
  }, []);

  const selectSession = useCallback(
    (id: string) => {
      if (id === selectedId) return;
      if (dirtyRef.current) {
        setPendingDiscard({ kind: 'select', id });
        return;
      }
      showSession(id);
    },
    [selectedId, showSession],
  );

  const guardLink = useCallback((event: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!dirtyRef.current) return;
    event.preventDefault();
    setPendingDiscard({ kind: 'navigate', to });
  }, []);

  useEffect(() => {
    if (handledSearch.current === location.search) return;
    handledSearch.current = location.search;
    const requestedId = new URLSearchParams(location.search).get('open');
    if (!requestedId) return;
    pinnedIdRef.current = requestedId;
    selectSession(requestedId);
  }, [location.search, selectSession]);

  const changePageTab = useCallback(
    (value: InterviewPageTab) => {
      if (value === 'scheduling') setSchedulingVisited(true);
      else setSessionsVisited(true);
      setPageTab(value);
      writeSearch((params) => {
        if (value === 'scheduling') params.set('tab', 'scheduling');
        else params.delete('tab');
      });
    },
    [writeSearch],
  );

  const openBookedSession = useCallback(
    (id: string) => {
      pinnedIdRef.current = id;
      setSessionsVisited(true);
      setPageTab('sessions');
      setDetailTab('summary');
      if (id === selectedId) {
        writeSearch((params) => params.delete('tab'));
        return;
      }
      if (dirtyRef.current) {
        writeSearch((params) => params.delete('tab'));
        setPendingDiscard({ kind: 'select', id });
        return;
      }
      activeSelectionRef.current = id;
      setSelectedId(id);
      writeSearch((params) => {
        params.delete('tab');
        params.set('open', id);
      });
    },
    [selectedId, writeSearch],
  );

  const exportSessions = useCallback(async () => {
    setExporting(true);
    try {
      const listParams = {
        sort: 'updated_at',
        order: 'desc' as const,
        ...(appliedFilters.query ? { q: appliedFilters.query } : {}),
        ...(appliedFilters.status ? { filters: { status: appliedFilters.status } } : {}),
      };
      const walk = await walkPages((start, end) =>
        listResource('interview_sessions', { ...listParams, start, end }),
      );
      await recordResourceExport('interview_sessions', {
        format: 'csv',
        rows: walk.rows.length,
        ...listParams,
      });
      downloadCsv('interview-sessions', SESSION_CSV_COLUMNS, walk.rows);
      toast(
        walk.truncated
          ? `Exported the first ${walk.rows.length.toLocaleString()} of ${walk.total.toLocaleString()} sessions`
          : `Exported ${walk.rows.length.toLocaleString()} session${walk.rows.length === 1 ? '' : 's'}`,
        walk.truncated ? 'info' : 'good',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Session export failed', 'bad');
    } finally {
      setExporting(false);
    }
  }, [appliedFilters, toast]);

  const notesDirty = detail ? notesDraft !== asStringOrEmpty(detail.notes) : false;
  const recommendationDirty = detail
    ? recommendationDraft !== asStringOrEmpty(detail.recommendation)
    : false;
  const reviewDirty = notesDirty || recommendationDirty;

  useEffect(() => {
    dirtyRef.current = reviewDirty;
  }, [reviewDirty]);
  useUnsavedChangesWarning(reviewDirty);

  const saveReview = useCallback(async () => {
    if (
      !canManage ||
      !selectedId ||
      !detail ||
      cell(detail, 'id') !== selectedId ||
      !reviewDirty ||
      saving
    ) {
      return;
    }
    const targetId = selectedId;
    const submittedNotes = notesDraft;
    const submittedRec = recommendationDraft;
    const reqId = detailReq.begin();
    setSaving(true);
    try {
      const res = await updateInterviewSession(targetId, {
        ...(notesDirty ? { notes: submittedNotes, expected_notes: notesBaseRef.current } : {}),
        ...(recommendationDirty ? { recommendation: submittedRec } : {}),
      });
      applyMutationResult(res, toast, {
        successMessage: 'Session review saved',
        onSuccess: (row) => {
          setRows((current) =>
            current.map((item) => (cell(item, 'id') === targetId ? { ...item, ...row } : item)),
          );
          if (activeSelectionRef.current !== targetId || !detailReq.isLatest(reqId)) return;
          const serverNotes = asStringOrEmpty(row.notes);
          const serverRec = asStringOrEmpty(row.recommendation);
          setDetail(row);
          notesBaseRef.current = serverNotes;
          draftSessionRef.current = targetId;
          // Preserve characters typed while the PATCH was in flight.
          const keepNotesDraft = notesDraftRef.current !== submittedNotes;
          const keepRecDraft = recommendationDraftRef.current !== submittedRec;
          if (!keepNotesDraft) {
            setNotesDraft(serverNotes);
            notesDraftRef.current = serverNotes;
          }
          if (!keepRecDraft) {
            setRecommendationDraft(serverRec);
            recommendationDraftRef.current = serverRec;
          }
          dirtyRef.current =
            (keepNotesDraft && notesDraftRef.current !== serverNotes) ||
            (keepRecDraft && recommendationDraftRef.current !== serverRec);
        },
      });
    } finally {
      setSaving(false);
      if (detailReq.isLatest(reqId)) setDetailLoading(false);
    }
  }, [
    canManage,
    detailReq,
    detail,
    notesDirty,
    notesDraft,
    recommendationDirty,
    recommendationDraft,
    reviewDirty,
    saving,
    selectedId,
    toast,
  ]);

  useAdminSaveShortcut(() => void saveReview(), canManage && reviewDirty && !saving);

  const patchSession = useCallback(
    async (patch: InterviewSessionPatch, successMessage: string): Promise<string | null> => {
      if (!canManage || !selectedId || !detail || cell(detail, 'id') !== selectedId || opBusy) {
        return null;
      }
      const targetId = selectedId;
      const reqId = opReq.begin();
      setOpBusy(true);
      try {
        const res = await updateInterviewSession(targetId, patch);
        if (!res.ok) return mutationErrorMessage(res);
        toast(successMessage, 'good');
        const row = res.data;
        setRows((current) =>
          current.map((item) => (cell(item, 'id') === targetId ? { ...item, ...row } : item)),
        );
        if (activeSelectionRef.current === targetId && opReq.isLatest(reqId)) {
          setDetail(row);
        }
        return null;
      } finally {
        setOpBusy(false);
      }
    },
    [canManage, detail, opBusy, opReq, selectedId, toast],
  );

  const checkedActive = useMemo(
    () =>
      rows.filter(
        (row) =>
          checked.has(cell(row, 'id')) && String(row.status ?? '').toLowerCase() === 'active',
      ),
    [checked, rows],
  );

  const endChecked = useCallback(async () => {
    if (!canManage || opBusy || checkedActive.length === 0) return;
    const reqId = opReq.begin();
    setOpBusy(true);
    try {
      const { ended, failed, updatedById } = await endInterviewSessionsBatched(
        checkedActive.map((row) => cell(row, 'id')),
      );
      if (updatedById.size > 0) {
        setRows((current) =>
          current.map((item) => {
            const next = updatedById.get(cell(item, 'id'));
            return next ? { ...item, ...next } : item;
          }),
        );
        const activeId = activeSelectionRef.current;
        if (activeId && updatedById.has(activeId) && opReq.isLatest(reqId)) {
          const updated = updatedById.get(activeId)!;
          setDetail((current) => {
            if (!current || cell(current, 'id') !== activeId) return current;
            if (dirtyRef.current && draftSessionRef.current === activeId) {
              return {
                ...current,
                ...updated,
                notes: current.notes,
                recommendation: current.recommendation,
              };
            }
            return { ...current, ...updated };
          });
        }
      }
      setChecked(new Set());
      toast(
        `${ended} ended, ${failed} failed`,
        failed === 0 ? 'good' : ended === 0 ? 'bad' : 'info',
      );
    } finally {
      setOpBusy(false);
    }
  }, [canManage, checkedActive, opBusy, opReq, toast]);

  const confirmDiscard = useCallback(
    (next: PendingDiscard) => {
      dirtyRef.current = false;
      if (next.kind === 'navigate') void navigate(next.to);
      else showSession(next.id);
    },
    [navigate, showSession],
  );

  return {
    toast,
    rows,
    total,
    page,
    loading,
    error,
    selectedId,
    detail,
    detailLoading,
    detailError,
    participants,
    participantTotal,
    rosterFailed,
    rosterLimit,
    setRosterWindow,
    clearRevision,
    appliedFilters,
    notesDraft,
    setNotesDraft: (next: string) => {
      notesDraftRef.current = next;
      setNotesDraft(next);
    },
    recommendationDraft,
    setRecommendationDraft: (next: string) => {
      recommendationDraftRef.current = next;
      setRecommendationDraft(next);
    },
    saving,
    opBusy,
    exporting,
    pendingDiscard,
    setPendingDiscard,
    confirmDiscard,
    confirmLifecycle,
    setConfirmLifecycle,
    confirmGuestLink,
    setConfirmGuestLink,
    checked,
    setChecked,
    checkedActive,
    confirmBulkEnd,
    setConfirmBulkEnd,
    pageTab,
    detailTab,
    setDetailTab,
    schedulingVisited,
    reviewDirty,
    loadDetail,
    refresh,
    changePage,
    applyFilters,
    clearFilters,
    selectSession,
    guardLink,
    changePageTab,
    openBookedSession,
    exportSessions,
    saveReview,
    patchSession,
    endChecked,
  };
}
