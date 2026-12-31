import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { isPlatformConfigured } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  deleteInterviewSession,
  listInterviewSessionsResult,
  setInterviewSessionArchived,
  type InterviewSummary,
} from '@/platform/api/interviewApi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import {
  INTERVIEWS_PER_PAGE,
  SESSION_WINDOW,
  phaseOf,
  searchText,
  windowOffsetFor,
  type BoardFilter,
  type Filter,
} from './InterviewSessionTypes';

function countsTowardCap(session: InterviewSummary): boolean {
  return session.status !== 'ended';
}

export function useInterviewSessions(options?: { enabled?: boolean | undefined }) {
  const runtime = useAppRuntime();
  const enabled = options?.enabled ?? true;
  const auth = useAuthOptional();
  const userId = auth?.userId;
  const isAnonymous = auth?.isAnonymous ?? true;
  const ensureSignedInAccount = auth?.ensureSignedInAccount;
  const configuredQuery = useQuery(
    {
      queryKey: ['platform-configured'],
      enabled,
      staleTime: Infinity,
      queryFn: () => Promise.resolve(isPlatformConfigured()),
    },
    runtime.queryClient,
  );
  const configured = enabled ? (configuredQuery.data ?? null) : null;
  const [items, setItems] = useState<InterviewSummary[]>([]);
  /** Server offset of the rows in `items`. */
  const [windowOffset, setWindowOffset] = useState(0);
  /** Rows the server holds for this account, across every window. */
  const [total, setTotal] = useState(0);
  /** Server allowance count. Null until a response includes `activeCount`. */
  const [reportedActiveCount, setReportedActiveCount] = useState<number | null>(null);
  /**
   * Archived view: the boards the owner filed away. Archiving never ends a
   * room or frees its allowance slot; it only leaves the working list.
   */
  const [archivedView, setArchivedViewState] = useState(false);
  /** Which side of the list `items` holds, so a view switch never shows the other. */
  const [loadedArchived, setLoadedArchived] = useState(false);
  /** Server count of archived boards. Null until a response includes it. */
  const [archivedCount, setArchivedCount] = useState<number | null>(null);
  /** Live rooms in the working list, as last loaded (see `liveCount`). */
  const [workingLiveCount, setWorkingLiveCount] = useState(0);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [boardFilter, setBoardFilter] = useState<BoardFilter>('all');
  const [page, setPage] = useState(0);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [archivingIds, setArchivingIds] = useState<ReadonlySet<string>>(() => new Set());
  // Read inside toggleArchived / removeSession, which must not wait for a render
  // to see a mutation already in flight for the same room.
  const archivingRef = useRef(new Set<string>());
  const deletingRef = useRef(new Set<string>());
  const ownerGenRef = useRef(0);
  const setArchiving = useCallback((id: string, busy: boolean) => {
    if (busy) archivingRef.current.add(id);
    else archivingRef.current.delete(id);
    setArchivingIds(new Set(archivingRef.current));
  }, []);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  // Rows belong to the account that read them. On a shared machine the next
  // account's list must not open on the previous one's candidates while its
  // own read is in flight.
  const [rowsOwner, setRowsOwner] = useState(userId);
  if (rowsOwner !== userId) {
    ownerGenRef.current += 1;
    deletingRef.current.clear();
    archivingRef.current.clear();
    setRowsOwner(userId);
    setItems([]);
    setTotal(0);
    setReportedActiveCount(null);
    setArchivedCount(null);
    setWorkingLiveCount(0);
    setConfirmDeleteId(null);
    setDeletingId(null);
    setArchivingIds(new Set());
  }
  useEffect(
    () => () => {
      ownerGenRef.current += 1;
    },
    [],
  );
  // What is on screen now, for deciding whether a failed re-read may keep it.
  const shownRef = useRef({ count: 0, offset: 0, archived: false });
  shownRef.current = { count: items.length, offset: windowOffset, archived: loadedArchived };

  const filtering = filter !== 'all' || boardFilter !== 'all' || query.trim() !== '';
  // Filters run client-side over the first window; unfiltered paging walks
  // the server windows.
  const neededOffset = filtering ? 0 : windowOffsetFor(page);
  // Read at delete-completion time: the callback that started the delete still
  // closes over the page the click happened on.
  const pageRef = useRef(page);
  pageRef.current = page;
  const filteringRef = useRef(filtering);
  filteringRef.current = filtering;

  /**
   * A failed re-read of the window already on screen (the refill after a delete
   * or archive, a retry) keeps those rows and reports the failure inline: the
   * action itself succeeded, and wiping the list for a transient error hid it.
   */
  const keepShownRows = useCallback(
    (offset: number) => {
      const shown = shownRef.current;
      return shown.count > 0 && shown.offset === offset && shown.archived === archivedView;
    },
    [archivedView],
  );

  // Only the newest read may land: an account switch re-runs refresh, and the
  // previous account's slower list must not overwrite the new account's rows.
  const readGeneration = useRef(0);
  const refresh = useCallback(
    async (offset: number) => {
      const generation = (readGeneration.current += 1);
      setStatus('loading');
      setLoadError(null);
      setNeedsSignIn(false);
      try {
        const accountId = ensureSignedInAccount ? await ensureSignedInAccount() : null;
        if (generation !== readGeneration.current) return;
        if (!accountId) {
          setItems([]);
          setTotal(0);
          setReportedActiveCount(null);
          setNeedsSignIn(true);
          setStatus('ready');
          return;
        }
        const result = await listInterviewSessionsResult({
          limit: SESSION_WINDOW,
          offset,
          ...(archivedView ? { archived: true } : {}),
        });
        if (generation !== readGeneration.current) return;
        if (!result.ok) {
          if (result.status === 401 || result.status === 403) {
            setItems([]);
            setTotal(0);
            setReportedActiveCount(null);
            setNeedsSignIn(true);
            setStatus('ready');
            return;
          }
          if (keepShownRows(offset)) {
            setLoadError(humanizeRequestError(result, 'Could not refresh your boards.'));
            setStatus('ready');
            return;
          }
          setItems([]);
          setTotal(0);
          setReportedActiveCount(null);
          setLoadError(humanizeRequestError(result, 'Could not load your boards.'));
          setStatus('error');
          return;
        }
        setItems(result.items);
        setWindowOffset(offset);
        setLoadedArchived(archivedView);
        setTotal(result.total);
        setReportedActiveCount(typeof result.activeCount === 'number' ? result.activeCount : null);
        setArchivedCount(
          typeof result.archivedCount === 'number'
            ? result.archivedCount
            : archivedView
              ? result.total
              : null,
        );
        setStatus('ready');
      } catch {
        if (generation !== readGeneration.current) return;
        if (keepShownRows(offset)) {
          setLoadError('Boards could not be refreshed.');
          setStatus('ready');
          return;
        }
        setLoadError('Boards could not be loaded.');
        setStatus('error');
      }
    },
    [ensureSignedInAccount, archivedView, keepShownRows],
  );

  // Read when a delete or archive settles: the callback that started it still
  // closes over the view of the click. Refilled through that stale `refresh`,
  // a view switched meanwhile got the other view's rows (its own read was
  // superseded) and sat on the loading skeleton for good.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  const setArchivedView = useCallback((next: boolean) => {
    setArchivedViewState(next);
    setPage(0);
    setFilter('all');
    setConfirmDeleteId(null);
    setDeleteError(null);
    setArchiveError(null);
  }, []);

  useEffect(() => {
    if (configured) void refresh(neededOffset);
  }, [configured, refresh, userId, isAnonymous, neededOffset]);

  const removeSession = useCallback(
    async (session: InterviewSummary) => {
      if (deletingRef.current.has(session.id)) return;
      const gen = ownerGenRef.current;
      deletingRef.current.add(session.id);
      setDeleteError(null);
      setDeletingId(session.id);
      try {
        const result = await deleteInterviewSession(session.id);
        if (gen !== ownerGenRef.current) return;
        if (!result.ok) {
          setDeleteError(
            result.status === 409
              ? 'End this room before deleting it.'
              : humanizeRequestError(result, 'Could not delete this room.'),
          );
          return;
        }
        setConfirmDeleteId(null);
        // The room is gone; its audio takes on this device must not outlive it.
        void import('../console/recording/recordingLibrary')
          .then((library) => library.deleteTakesForSession(session.id, runtime))
          .catch(() => null);
        setItems((current) => current.filter((row) => row.id !== session.id));
        setTotal((current) => Math.max(0, current - 1));
        if (countsTowardCap(session)) {
          setReportedActiveCount((current) =>
            current === null ? current : Math.max(0, current - 1),
          );
        }
        // The window has a hole now; refill the page (and view) the user is on now.
        void refreshRef.current(filteringRef.current ? 0 : windowOffsetFor(pageRef.current));
      } catch {
        if (gen !== ownerGenRef.current) return;
        setDeleteError('Could not delete this room.');
      } finally {
        if (gen === ownerGenRef.current) {
          deletingRef.current.delete(session.id);
          setDeletingId((current) => (current === session.id ? null : current));
        }
      }
    },
    [runtime],
  );

  const toggleArchived = useCallback(
    async (session: InterviewSummary) => {
      if (archivingRef.current.has(session.id)) return;
      const gen = ownerGenRef.current;
      const archive = !session.archivedAt;
      setArchiveError(null);
      setArchiving(session.id, true);
      try {
        const result = await setInterviewSessionArchived(session.id, archive);
        if (gen !== ownerGenRef.current) return;
        if (!result.ok) {
          setArchiveError(
            humanizeRequestError(
              result,
              archive ? 'Could not archive this room.' : 'Could not restore this room.',
            ),
          );
          return;
        }
        // The row leaves this view either way; its status and allowance slot
        // are untouched, so the active count stays as it was.
        setItems((current) => current.filter((row) => row.id !== session.id));
        setTotal((current) => Math.max(0, current - 1));
        setArchivedCount((current) =>
          current === null ? current : Math.max(0, current + (archive ? 1 : -1)),
        );
        void refreshRef.current(filteringRef.current ? 0 : windowOffsetFor(pageRef.current));
      } catch {
        if (gen !== ownerGenRef.current) return;
        setArchiveError(archive ? 'Could not archive this room.' : 'Could not restore this room.');
      } finally {
        if (gen === ownerGenRef.current) setArchiving(session.id, false);
      }
    },
    [setArchiving],
  );

  const normalizedQuery = query.trim().toLowerCase();
  const counts = useMemo(() => {
    const next = { all: 0, live: 0, ended: 0, draft: 0 };
    for (const session of items) {
      if (boardFilter !== 'all' && (session.purpose ?? 'interview') !== boardFilter) continue;
      if (normalizedQuery && !searchText(session).includes(normalizedQuery)) continue;
      next.all += 1;
      next[phaseOf(session)] += 1;
    }
    // The All chip is the account, not whichever 200-row window is loaded.
    if (!normalizedQuery && boardFilter === 'all') next.all = Math.max(total, next.all);
    return next;
  }, [items, boardFilter, normalizedQuery, total]);

  // The hero's live count is the working list's: an archived room can still be
  // live, so the archived view keeps the figure its working list last showed.
  if (!loadedArchived && workingLiveCount !== counts.live) setWorkingLiveCount(counts.live);
  const liveCount = loadedArchived ? workingLiveCount : counts.live;

  const visible = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return items.filter((session) => {
      if (boardFilter !== 'all' && (session.purpose ?? 'interview') !== boardFilter) return false;
      if (filter !== 'all' && phaseOf(session) !== filter) return false;
      return !normalizedQuery || searchText(session).includes(normalizedQuery);
    });
  }, [items, boardFilter, filter, query]);

  const windowReady = windowOffset === neededOffset && loadedArchived === archivedView;
  const pageCount = Math.max(
    1,
    Math.ceil((filtering ? visible.length : total) / INTERVIEWS_PER_PAGE),
  );

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount - 1));
  }, [pageCount]);

  const pageItems = useMemo(() => {
    if (filtering) {
      return visible.slice(page * INTERVIEWS_PER_PAGE, (page + 1) * INTERVIEWS_PER_PAGE);
    }
    if (!windowReady) return [];
    const start = page * INTERVIEWS_PER_PAGE - windowOffset;
    return visible.slice(start, start + INTERVIEWS_PER_PAGE);
  }, [filtering, page, visible, windowOffset, windowReady]);

  // The account holds more than the filterable window: say what search covers.
  const filterScopeNote =
    filtering && total > items.length
      ? `Filters and search cover your ${items.length} most recently updated rooms.`
      : null;

  const busy = status === 'loading';
  const hasItems = items.length > 0 || total > 0;
  const roomCount = boardFilter === 'all' ? Math.max(total, counts.all) : counts.all;
  // What the interview_boards allowance counts (CountActiveInterviewBoards):
  // boards not yet ended, the personal room included. The server count covers
  // every window; the loaded rows are only a fallback for an older response.
  const windowActiveCount = useMemo(
    () => items.filter((session) => countsTowardCap(session)).length,
    [items],
  );
  const activeBoardCount = reportedActiveCount ?? windowActiveCount;

  return {
    configured,
    items,
    status,
    loadError,
    query,
    setQuery,
    filter,
    setFilter,
    boardFilter,
    setBoardFilter,
    page,
    setPage,
    pageCount,
    pageItems,
    counts,
    liveCount,
    total,
    roomCount,
    activeBoardCount,
    hasItems,
    busy,
    windowReady,
    needsSignIn,
    confirmDeleteId,
    setConfirmDeleteId,
    deletingId,
    deleteError,
    setDeleteError,
    filterScopeNote,
    neededOffset,
    refresh,
    removeSession,
    archivedView,
    setArchivedView,
    archivedCount,
    archivingIds,
    archiveError,
    toggleArchived,
  };
}
