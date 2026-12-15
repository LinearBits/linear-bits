import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  CalendarClock,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Square,
  UserRound,
  Users,
  Video,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import {
  getResource,
  listResource,
  recordResourceExport,
  type ResourceRow,
} from '@admin/modules/data/resourceApi';
import { downloadCsv } from '@admin/lib/csv';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Popover } from '@admin/shell/overlays';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { applyMutationResult, mutationErrorMessage } from '@admin/lib/mutationResult';
import { SchedulingAdminPanel } from './SchedulingAdminPanel';
import { SessionDetailPanel, sessionRowLink, type SessionDetailTab } from './SessionDetailPanel';
import {
  endInterviewSessionsBatched,
  updateInterviewSession,
  type InterviewSessionPatch,
} from './interviewOpsApi';
import { INTERVIEW_CSV_CAP, SESSION_CSV_COLUMNS, walkPages } from './interviewCsv';
import { asStringOrEmpty, cell, pillTone } from './sessionFormat';

const sessionKey = (row: ResourceRow) => cell(row, 'id');

const PAGE_SIZE = 50;
const PARTICIPANT_PAGE = 50;

/** A participant seen again between two roster pages moves pages: it is listed once. */
function uniqueParticipants(rows: ResourceRow[]): ResourceRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const id = cell(row, 'profile_id');
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

type InterviewPageTab = 'sessions' | 'scheduling';

const PAGE_TABS: readonly AdminTabOption<InterviewPageTab>[] = [
  {
    id: 'sessions',
    label: 'Sessions',
    icon: Video,
    info: {
      summary:
        'Every durable interview whiteboard session, newest first, with the selected one open in the workspace beside the list.',
      points: [
        'Search by title or room code and filter by status.',
        'Open a row for its summary, join evidence, review and room controls; the open session is kept in the URL as ?open=.',
        'Check active rows and End selected to close several rooms at once (Interview manage).',
        'Export CSV writes an audit row first, then downloads up to 5,000 matching sessions.',
      ],
      note: 'Rows idle for INTERVIEW_IDLE_DAYS (7 by default) are ended by the pad API unless a confirmed booking still covers the room. The page counts cover the loaded page only.',
    },
  },
  {
    id: 'scheduling',
    label: 'Scheduling',
    icon: CalendarClock,
    info: {
      summary:
        'The booking calendar behind interviews: reservations, the bookable event types, and each owner’s weekly availability.',
      points: [
        'Reschedule, complete, mark no-show or cancel a booking with an audited reason.',
        'Create, edit, archive or switch off the public link of an event type.',
        'Edit an owner’s weekly time blocks and date overrides.',
        'Jump from a booking to the interview session it opened.',
      ],
      note: 'Reads need Interview view. Every write needs Interview manage (or Site Config manage) and records before and after values in operation history.',
    },
  },
];

const DETAIL_TABS: readonly AdminTabOption<SessionDetailTab>[] = [
  {
    id: 'summary',
    label: 'Summary',
    icon: UserRound,
    info: {
      summary:
        'The stored session record: owner, room code, brief, questions, rubric, timeline and lifecycle timestamps.',
      points: [
        'Read the duration from creation to end.',
        'Open the raw row in the Database explorer when you hold that grant.',
      ],
    },
  },
  {
    id: 'participants',
    label: 'Participants',
    icon: Users,
    info: {
      summary:
        'Join evidence from interview_participants: who was approved into the room, their role, admission state and when they were last seen.',
      points: [
        'Open a participant in Accounts (Users view).',
        'Load more when the roster is longer than one page — an audit never reads from a truncated list.',
      ],
      note: 'A failed roster read says join evidence is unknown rather than showing an empty room.',
    },
  },
  {
    id: 'review',
    label: 'Review',
    icon: Save,
    info: {
      summary: 'The operator’s decision on this session: a recommendation and free-text notes.',
      points: [
        'Pick a recommendation and write reviewer notes.',
        'Save review (⌘S). Only the fields you edited are sent, so another operator’s newer edit to the other field is kept.',
      ],
      note: 'Writes go through PATCH /api/admin/interview/sessions/{id}, need Interview manage, and are audited.',
    },
  },
  {
    id: 'operations',
    label: 'Operations',
    icon: Lock,
    info: {
      summary:
        'Room controls for this session: the guest link, the canvas lock, and end or reopen.',
      points: [
        'Enable or disable the guest link (enabling asks to confirm — anyone with the link can join).',
        'Lock the canvas so nobody can edit the board.',
        'End the session for everyone, or reopen an ended one.',
      ],
      note: 'Each change needs Interview manage and is written to the audit log.',
    },
  },
];

/** What an unsaved review is being asked to give way to. */
type PendingDiscard = { kind: 'select'; id: string } | { kind: 'navigate'; to: string };

type SessionFilterValues = { query: string; status: string };

export function InterviewWorkbench() {
  const { toast } = useToast();
  // Reads pass with an Interview view (or Database) grant; every session write
  // needs Interview manage.
  const canManage = useAdminModulePermission('interview', 'manage');
  // The handoff links open other modules. Interview ops does not need their
  // grants, so an operator without them is not offered a link that refuses.
  const canOpenDatabase = useAdminModulePermission('database', 'view');
  const canOpenAccounts = useAdminModulePermission('users', 'view');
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
  // Keyed by session so switching sessions resets the roster window without a
  // second fetch at the old limit.
  const [rosterWindow, setRosterWindow] = useState({ id: '', limit: PARTICIPANT_PAGE });
  const [clearRevision, setClearRevision] = useState(0);
  const [appliedFilters, setAppliedFilters] = useState({ query: '', status: '', revision: 0 });
  const [notesDraft, setNotesDraft] = useState('');
  const [recommendationDraft, setRecommendationDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [opBusy, setOpBusy] = useState(false);
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null);
  const [confirmLifecycle, setConfirmLifecycle] = useState(false);
  const [confirmGuestLink, setConfirmGuestLink] = useState(false);
  // Checked session ids for the bulk End; only active rows on this page count.
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [confirmBulkEnd, setConfirmBulkEnd] = useState(false);
  // `?tab=scheduling` is a link into the calendar half, like `?open=` is into a room.
  const [pageTab, setPageTab] = useState<InterviewPageTab>(() =>
    new URLSearchParams(location.search).get('tab') === 'scheduling' ? 'scheduling' : 'sessions',
  );
  const [detailTab, setDetailTab] = useState<SessionDetailTab>('summary');
  const [schedulingVisited, setSchedulingVisited] = useState(pageTab === 'scheduling');
  const rosterLimit = rosterWindow.id === selectedId ? rosterWindow.limit : PARTICIPANT_PAGE;
  // Read by the async loaders: a refresh must not overwrite notes being typed,
  // and a list reload must not drop a session with unsaved review off the page.
  const dirtyRef = useRef(false);
  const draftSessionRef = useRef<string | null>(null);
  // The notes text the draft started from: the server refuses a notes save made
  // against an older text, so the interviewer's live notes are not overwritten.
  const notesBaseRef = useRef('');
  const pinnedIdRef = useRef<string | null>(null);
  const activeSelectionRef = useRef<string | null>(selectedId);
  activeSelectionRef.current = selectedId;
  // The `location.search` this workbench last acted on or wrote itself, so its
  // own URL writes are not mistaken for a new deep link.
  const handledSearch = useRef<string | null>(null);

  /**
   * Mirror view state into the URL (replace, not push), so a reload or a copied
   * link lands on the same session and tab.
   */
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
        // Unsaved review, or a deep-linked session: keep it selected even when the
        // new page does not contain it, so the drafts stay on screen.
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
    void load();
  }, [load]);

  const loadDetail = useCallback(async () => {
    if (!selectedId) {
      setDetail(null);
      setParticipants([]);
      setParticipantTotal(0);
      setRosterFailed(false);
      setDetailError('');
      setNotesDraft('');
      notesBaseRef.current = '';
      setRecommendationDraft('');
      draftSessionRef.current = null;
      return;
    }
    const reqId = detailReq.begin();
    setDetailLoading(true);
    try {
      const [session, roster] = await Promise.all([
        getResource('interview_sessions', selectedId),
        // The list route returns at most 200 rows a request: a longer roster
        // window is read page by page.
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
      // Refreshing the session already on screen must not eat typed notes; a
      // different session always reseeds.
      if (!dirtyRef.current || draftSessionRef.current !== selectedId) {
        setNotesDraft(asStringOrEmpty(session.notes));
        notesBaseRef.current = asStringOrEmpty(session.notes);
        setRecommendationDraft(asStringOrEmpty(session.recommendation));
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
    void loadDetail();
  }, [loadDetail]);

  const refresh = useCallback(() => {
    void load();
    void loadDetail();
  }, [load, loadDetail]);

  const filtersApplied = Boolean(appliedFilters.query || appliedFilters.status);

  const applyFilters = useCallback((next: SessionFilterValues) => {
    setPage(0);
    setAppliedFilters((current) => ({ ...next, revision: current.revision + 1 }));
  }, []);

  const clearFilters = useCallback(() => {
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

  /**
   * The panel's own links leave the module, and `useUnsavedChangesWarning` only
   * covers a browser unload — so a dirty review needs the same confirm a session
   * switch gets. A modified or non-primary click keeps the browser's own
   * open-in-new-tab, which leaves this panel (and the draft) mounted.
   */
  const guardLink = useCallback((event: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!dirtyRef.current) return;
    event.preventDefault();
    setPendingDiscard({ kind: 'navigate', to });
  }, []);

  useEffect(() => {
    // Act on ?open= only when the query itself changes (a new deep link), not when
    // the selection changes — otherwise a manual row click reverts to the deep link.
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
      setPageTab(value);
      writeSearch((params) => {
        if (value === 'scheduling') params.set('tab', 'scheduling');
        else params.delete('tab');
      });
    },
    [writeSearch],
  );

  /** A booking's room, opened from the scheduling calendar. */
  const openBookedSession = useCallback(
    (id: string) => {
      pinnedIdRef.current = id;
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
      setSelectedId(id);
      writeSearch((params) => {
        params.delete('tab');
        params.set('open', id);
      });
    },
    [selectedId, writeSearch],
  );

  const activeCount = rows.filter((r) => String(r.status ?? '').toLowerCase() === 'active').length;
  const endedCount = rows.filter((r) => String(r.status ?? '').toLowerCase() === 'ended').length;

  const sessionColumns = useMemo<AdminColumn<ResourceRow>[]>(() => {
    const columns: AdminColumn<ResourceRow>[] = [
      {
        id: 'title',
        header: 'Title',
        className: 'max-w-[14rem] text-ink',
        cell: (row) => {
          const id = cell(row, 'id');
          const title = cell(row, 'title');
          // The table leaves a click on a control inside the row to that
          // control, so the title selects on its own (mouse, Enter or Space).
          return (
            <button
              type="button"
              className="block w-full cursor-pointer truncate text-left font-medium"
              title={title !== '—' ? title : id}
              onClick={() => selectSession(id)}
            >
              {title !== '—' ? title : `${id.slice(0, 8)}…`}
            </button>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        cell: (row) => (
          <span
            className={cn(
              'rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wider',
              pillTone(cell(row, 'status')),
            )}
          >
            {cell(row, 'status')}
          </span>
        ),
      },
      {
        id: 'updated',
        header: 'Updated',
        className: 'text-ink3',
        cell: (row) => {
          const updated = cell(row, 'updated_at');
          return <span title={updated}>{updated !== '—' ? stampedTime(updated) : '—'}</span>;
        },
      },
    ];
    if (canOpenDatabase) {
      columns.push({
        id: 'explorer',
        header: 'Explorer',
        className: 'py-1',
        cell: (row) => {
          const id = cell(row, 'id');
          return (
            <Link
              className={cn(btnCls, '!min-h-7 !px-2 !py-0.5')}
              to={sessionRowLink(id)}
              onClick={(event) => {
                event.stopPropagation();
                guardLink(event, sessionRowLink(id));
              }}
            >
              <ExternalLink className="h-3 w-3" />
              DB
            </Link>
          );
        },
      });
    }
    return columns;
  }, [canOpenDatabase, guardLink, selectSession]);

  const [exporting, setExporting] = useState(false);
  /** Every session matching the applied filters, newest activity first, as CSV. */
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
      // The file is built here, so the audit row is the server's only trace;
      // no row, no file.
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
  const sessionEnded = detail ? cell(detail, 'status').toLowerCase() === 'ended' : false;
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
    // Claim the detail sequence so an already-running fetch cannot resolve with the
    // pre-save row and revert what we are about to write.
    const reqId = detailReq.begin();
    setSaving(true);
    try {
      // Send only the fields edited in this view. Reasserting the other field can
      // overwrite a newer review saved by another operator after this detail loaded.
      const res = await updateInterviewSession(targetId, {
        ...(notesDirty ? { notes: notesDraft, expected_notes: notesBaseRef.current } : {}),
        ...(recommendationDirty ? { recommendation: recommendationDraft } : {}),
      });
      applyMutationResult(res, toast, {
        successMessage: 'Session review saved',
        onSuccess: (row) => {
          setRows((current) =>
            current.map((item) => (cell(item, 'id') === targetId ? { ...item, ...row } : item)),
          );
          if (activeSelectionRef.current !== targetId || !detailReq.isLatest(reqId)) return;
          setDetail(row);
          setNotesDraft(asStringOrEmpty(row.notes));
          notesBaseRef.current = asStringOrEmpty(row.notes);
          setRecommendationDraft(asStringOrEmpty(row.recommendation));
          draftSessionRef.current = targetId;
          dirtyRef.current = false;
        },
      });
    } finally {
      setSaving(false);
      // A fetch we invalidated will never clear its own spinner flag.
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

  /**
   * One-field session op (guest link, canvas lock, or lifecycle status). Resolves
   * with the failure message, or null, so a confirm dialog can stay open on it.
   */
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

  /**
   * Ends every checked active session one by one through the same PATCH the
   * single End uses. A failure does not stop the loop; the summary toast says
   * how many ended and how many did not.
   */
  const endChecked = useCallback(async () => {
    if (!canManage || opBusy || checkedActive.length === 0) return;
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
        if (activeId && updatedById.has(activeId)) setDetail(updatedById.get(activeId)!);
      }
      setChecked(new Set());
      toast(
        `${ended} ended, ${failed} failed`,
        failed === 0 ? 'good' : ended === 0 ? 'bad' : 'info',
      );
    } finally {
      setOpBusy(false);
    }
  }, [canManage, checkedActive, opBusy, toast]);

  const selectedRow = rows.find((row) => cell(row, 'id') === selectedId);
  const detailMatches = detail !== null && cell(detail, 'id') === selectedId;
  const selectedTitle = detailMatches
    ? cell(detail, 'title')
    : selectedRow
      ? cell(selectedRow, 'title')
      : 'Session workspace';
  const selectedStatus = detailMatches
    ? cell(detail, 'status')
    : selectedRow
      ? cell(selectedRow, 'status')
      : '';
  const appliedFilterSummary = [
    appliedFilters.query ? `Search: ${appliedFilters.query}` : '',
    appliedFilters.status ? `Status: ${appliedFilters.status}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  let detailBody: ReactNode;
  if (!selectedId) {
    detailBody = (
      <p className={consoleChrome.empty}>Select a session to review candidate context.</p>
    );
  } else if (detailError) {
    detailBody = <ErrorRetry message={detailError} onRetry={() => void loadDetail()} />;
  } else if (!detail || !detailMatches) {
    // Refreshing the session already on screen keeps the panel (and its unsaved
    // drafts) mounted; switching sessions still shows the spinner.
    detailBody = <LoadingLine>Loading session detail…</LoadingLine>;
  } else {
    detailBody = (
      <SessionDetailPanel
        detail={detail}
        detailLoading={detailLoading}
        activeTab={detailTab}
        canManage={canManage}
        canOpenDatabase={canOpenDatabase}
        canOpenAccounts={canOpenAccounts}
        participants={participants}
        participantTotal={participantTotal}
        rosterFailed={rosterFailed}
        onLoadMoreParticipants={() =>
          setRosterWindow({ id: selectedId, limit: rosterLimit + PARTICIPANT_PAGE })
        }
        notesDraft={notesDraft}
        onNotesChange={setNotesDraft}
        recommendationDraft={recommendationDraft}
        onRecommendationChange={setRecommendationDraft}
        reviewDirty={reviewDirty}
        saving={saving}
        onSaveReview={() => void saveReview()}
        opBusy={opBusy}
        onPatch={(patch, message) =>
          void patchSession(patch, message).then((error) => {
            if (error) toast(error, 'bad');
          })
        }
        onRequestGuestLink={() => setConfirmGuestLink(true)}
        onRequestLifecycle={() => setConfirmLifecycle(true)}
        guardLink={guardLink}
      />
    );
  }

  return (
    <>
      <div className="admin-interview-page admin-workbench-shell bg-bg" data-admin-layout="panels">
        <ModuleHeader
          icon={Video}
          title="Interview ops"
          meta={
            <span className={cn(consoleChrome.badge, 'tabular-nums')}>
              {total.toLocaleString()} session{total === 1 ? '' : 's'}
            </span>
          }
          tabs={
            <AdminTabs
              id="interview-page"
              label="Interview workspace"
              tabs={PAGE_TABS}
              value={pageTab}
              onValueChange={changePageTab}
            />
          }
          actions={
            <>
              {pageTab === 'sessions' ? (
                <button
                  type="button"
                  className={btnCls}
                  disabled={exporting || loading || Boolean(error) || total === 0}
                  title={`Download the sessions matching the current filters (up to ${INTERVIEW_CSV_CAP.toLocaleString()})`}
                  onClick={() => void exportSessions()}
                >
                  {exporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Export CSV
                </button>
              ) : null}
              <button type="button" className={btnCls} disabled={loading} onClick={refresh}>
                <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
              </button>
            </>
          }
        />
        <div className="admin-workbench-shell__body mx-auto flex w-full max-w-[100rem] flex-col gap-3 p-3">
          <div className="flex min-h-0 flex-1 flex-col">
            <section
              id="interview-page-panel-sessions"
              role="tabpanel"
              aria-labelledby="interview-page-tab-sessions"
              hidden={pageTab !== 'sessions'}
              style={pageTab !== 'sessions' ? { display: 'none' } : undefined}
              className="admin-split-scroll grid min-h-0 flex-1 items-start gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(22rem,0.85fr)]"
            >
              <section
                aria-labelledby="interview-directory-title"
                className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <SessionFilters
                  applied={appliedFilters}
                  appliedSummary={appliedFilterSummary}
                  filtersApplied={filtersApplied}
                  clearRevision={clearRevision}
                  onApply={applyFilters}
                  onClear={clearFilters}
                  onRefresh={refresh}
                />

                {/* Every branch keeps the paging row and a retry: an empty page 2
                    that cannot go back, or a failed list with no reload, strands
                    the operator. */}
                <div
                  data-testid="panel-sessions"
                  className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
                >
                  <div className="flex flex-wrap gap-1.5 text-[10px] uppercase tracking-wider text-ink3">
                    <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 tabular-nums">
                      Page{' '}
                      <strong className="text-ink">
                        {rows.length
                          ? `${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + rows.length}`
                          : '0'}
                      </strong>{' '}
                      of {total}
                    </span>
                    <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 tabular-nums">
                      Page active <strong className="text-ink">{activeCount}</strong>
                    </span>
                    <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 tabular-nums">
                      Page ended <strong className="text-ink">{endedCount}</strong>
                    </span>
                    {canManage ? (
                      <button
                        type="button"
                        className={cn(
                          btnCls,
                          'ms-auto !min-h-7 !px-2 !py-0.5 normal-case tracking-normal',
                        )}
                        disabled={checkedActive.length === 0 || opBusy}
                        title="Ends every checked active session on this page"
                        onClick={() => setConfirmBulkEnd(true)}
                      >
                        <Square className="h-3 w-3" aria-hidden="true" />
                        End selected
                        {checkedActive.length > 0 ? ` (${checkedActive.length})` : ''}
                      </button>
                    ) : null}
                  </div>
                  {loading ? (
                    <LoadingLine>Loading sessions…</LoadingLine>
                  ) : error ? (
                    <ErrorRetry message={error} onRetry={refresh} />
                  ) : !rows.length ? (
                    <div className={consoleChrome.empty}>
                      {filtersApplied ? (
                        <>
                          No sessions match these filters.
                          <button type="button" className={btnCls} onClick={clearFilters}>
                            Clear filters
                          </button>
                        </>
                      ) : (
                        'No interview sessions yet.'
                      )}
                    </div>
                  ) : (
                    <AdminTable
                      label="Interview sessions"
                      rows={rows}
                      columns={sessionColumns}
                      rowKey={sessionKey}
                      activeKey={selectedId}
                      {...(canManage
                        ? { selection: { selected: checked, onChange: setChecked } }
                        : {})}
                      onRowClick={(row) => selectSession(cell(row, 'id'))}
                      minWidth="32rem"
                      className="rounded-lg border border-[color:color-mix(in_srgb,var(--border)_60%,transparent)]"
                    />
                  )}
                  <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
                </div>
              </section>

              <section
                aria-labelledby="interview-session-workspace-title"
                className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <div className="flex flex-col gap-2 border-b border-edge p-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2
                      id="interview-session-workspace-title"
                      className="min-w-0 flex-1 truncate text-sm font-semibold text-ink"
                    >
                      {selectedTitle === '—' ? 'Session workspace' : selectedTitle}
                    </h2>
                    {selectedStatus && selectedStatus !== '—' ? (
                      <span
                        className={cn(
                          'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                          pillTone(selectedStatus),
                        )}
                      >
                        {selectedStatus}
                      </span>
                    ) : null}
                  </div>
                  {selectedId ? (
                    <AdminTabs
                      id="interview-detail"
                      label="Session detail"
                      tabs={DETAIL_TABS}
                      value={detailTab}
                      onValueChange={setDetailTab}
                    />
                  ) : null}
                </div>
                <div data-testid="panel-context" className="min-h-0 flex-1 overflow-y-auto p-3">
                  {detailBody}
                </div>
              </section>
            </section>

            <section
              id="interview-page-panel-scheduling"
              role="tabpanel"
              aria-labelledby="interview-page-tab-scheduling"
              hidden={pageTab !== 'scheduling'}
              style={pageTab !== 'scheduling' ? { display: 'none' } : undefined}
              data-testid="panel-scheduling"
              className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-edge bg-panel p-3"
            >
              {schedulingVisited ? (
                <SchedulingAdminPanel onOpenSession={openBookedSession} />
              ) : null}
            </section>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={pendingDiscard !== null}
        onClose={() => setPendingDiscard(null)}
        title="Discard unsaved review?"
        description="Your reviewer notes or recommendation have not been saved."
        confirmLabel={
          pendingDiscard?.kind === 'navigate' ? 'Discard and leave' : 'Discard and switch'
        }
        destructive
        onConfirm={() => {
          const next = pendingDiscard;
          setPendingDiscard(null);
          if (!next) return;
          dirtyRef.current = false;
          if (next.kind === 'navigate') void navigate(next.to);
          else showSession(next.id);
        }}
      />
      <ConfirmDialog
        open={confirmBulkEnd}
        onClose={() => setConfirmBulkEnd(false)}
        title={`End ${checkedActive.length} session${checkedActive.length === 1 ? '' : 's'}?`}
        description="Each room closes for everyone and is stamped with an end time. Sessions are ended one at a time; a failure does not stop the others."
        confirmLabel="End sessions"
        destructive
        onConfirm={endChecked}
      />
      <ConfirmDialog
        open={confirmGuestLink}
        onClose={() => setConfirmGuestLink(false)}
        title="Enable the guest link?"
        description="Anyone holding the room link can join this session without an invitation."
        confirmLabel="Enable guest link"
        onConfirm={async () => {
          const error = await patchSession({ guest_link_enabled: true }, 'Guest link enabled');
          if (error) throw new Error(error);
        }}
      />
      <ConfirmDialog
        open={confirmLifecycle}
        onClose={() => setConfirmLifecycle(false)}
        title={sessionEnded ? 'Reopen this session?' : 'End this session?'}
        description={
          sessionEnded
            ? 'Participants can rejoin and the canvas becomes live again.'
            : 'The room closes for everyone and the session is stamped with an end time.'
        }
        confirmLabel={sessionEnded ? 'Reopen session' : 'End session'}
        destructive={!sessionEnded}
        onConfirm={async () => {
          const error = await patchSession(
            { status: sessionEnded ? 'active' : 'ended' },
            sessionEnded ? 'Session reopened' : 'Session ended',
          );
          if (error) throw new Error(error);
        }}
      />
    </>
  );
}

function SessionFilters({
  applied,
  appliedSummary,
  filtersApplied,
  clearRevision,
  onApply,
  onClear,
  onRefresh,
}: {
  applied: SessionFilterValues;
  appliedSummary: string;
  filtersApplied: boolean;
  clearRevision: number;
  onApply: (next: SessionFilterValues) => void;
  onClear: () => void;
  onRefresh: () => void;
}) {
  const [query, setQuery] = useState(applied.query);
  const [statusFilter, setStatusFilter] = useState(applied.status);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [seenClearRevision, setSeenClearRevision] = useState(clearRevision);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);
  if (seenClearRevision !== clearRevision) {
    // The sessions empty state clears from outside this form; the drafts reset
    // in place so the search input and the popover trigger keep their nodes.
    setSeenClearRevision(clearRevision);
    setQuery('');
    setStatusFilter('');
  }

  const closeFiltersAndRestoreFocus = useCallback(() => {
    setFiltersOpen(false);
    requestAnimationFrame(() => filtersButtonRef.current?.focus());
  }, []);

  const apply = () => onApply({ query: query.trim(), status: statusFilter });

  return (
    <>
      <div className="space-y-2 border-b border-edge p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="interview-directory-title" className="text-sm font-semibold text-ink">
            Sessions
          </h2>
          <form
            className="flex min-w-0 flex-1 flex-wrap justify-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
          >
            <label className="relative min-w-[10rem] flex-1 sm:max-w-xs">
              <span className="sr-only">Search interview sessions</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
              <input
                className={cn(inputCls, 'pl-8')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Title or room code"
                aria-label="Search interview sessions"
              />
            </label>
            <button type="submit" className={primaryBtnCls}>
              Search
            </button>
            <button
              ref={filtersButtonRef}
              type="button"
              className={cn(
                btnCls,
                applied.status &&
                  'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
              )}
              aria-haspopup="dialog"
              aria-expanded={filtersOpen}
              aria-label={applied.status ? 'Advanced filters, 1 active' : 'Advanced filters'}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
              {applied.status ? (
                <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-contrast">
                  1
                </span>
              ) : null}
            </button>
          </form>
        </div>
        {appliedSummary ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-accent">
              <SlidersHorizontal className="h-3 w-3" /> {appliedSummary}
            </span>
            <button
              type="button"
              className="text-[11px] font-semibold text-ink3 hover:text-accent"
              onClick={onClear}
            >
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      <Popover
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        anchorRef={filtersButtonRef}
        label="Advanced session filters"
        className="w-[min(20rem,calc(100vw-1rem))] p-3"
      >
        <div data-testid="panel-filters">
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              apply();
              closeFiltersAndRestoreFocus();
            }}
          >
            <Field label="Status">
              <select
                className={inputCls}
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                data-popover-autofocus
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="ended">Ended</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2 border-t border-edge pt-2">
              <button type="submit" className={primaryBtnCls}>
                Apply filters
              </button>
              {filtersApplied ? (
                <button
                  type="button"
                  className={btnCls}
                  onClick={() => {
                    onClear();
                    closeFiltersAndRestoreFocus();
                  }}
                >
                  Clear filters
                </button>
              ) : null}
              <button type="button" className={btnCls} onClick={onRefresh}>
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>
          </form>
        </div>
      </Popover>
    </>
  );
}
