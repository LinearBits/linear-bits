import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArchiveIcon, AlertTriangleIcon, Loader2Icon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import { useWorkspaceCanvasProject } from '@/store/workspace';
import { chromeText } from '@/shell/chromeUi';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import { isPlatformConfigured } from '@/platform';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  SavedCanvasEmpty,
  SavedCanvasRow,
  SavedCanvasSearch,
  SavedCanvasSort,
  SavedCanvasSaveSection,
  type SavedCanvasOpenTarget,
} from './SavedCanvasRow';
import {
  CANVAS_LIST_PAGE,
  createCanvasResult,
  deleteCanvasResult,
  fetchCanvasResult,
  listCanvasesResult,
  setCanvasArchivedResult,
  updateCanvasResult,
  type SavedCanvasSummary,
} from './sync/canvasStore';

const SIGN_IN_MESSAGE = 'Sign in to save canvases to your account.';
const PRO_MESSAGE = 'Saved canvases are part of Pro.';

function canvasErrorMessage(result: { status: number; error?: string }, fallback: string): string {
  if (result.status === 401 || result.status === 403) return SIGN_IN_MESSAGE;
  if (result.status === 402) return PRO_MESSAGE;
  return result.error ?? fallback;
}

type OpenCanvas = SavedCanvasOpenTarget;

function SavedCanvasesBody() {
  const runtime = useAppRuntime();
  const canvasProject = useWorkspaceCanvasProject();
  const { ensureSignedInAccount, userId, loading: authLoading } = useAuth();
  const access = usePersonalizationAccess({
    source: 'saved-canvases',
    title: 'Save your canvases with Pro',
    lede: 'Pro keeps your saved canvases on your account, ready to reopen on any device.',
  });
  // Allow account access to settle before requesting the saved canvas list.
  const hasSession = !authLoading && !!userId;
  const canList = hasSession && access.canMark && !access.pending;
  const gateMessage = access.needsSignIn ? SIGN_IN_MESSAGE : PRO_MESSAGE;
  const { requireAccount } = access;
  const configuredQuery = useQuery(
    {
      queryKey: ['platform-configured'],
      staleTime: Infinity,
      queryFn: () => Promise.resolve(isPlatformConfigured()),
    },
    runtime.queryClient,
  );
  const configured = configuredQuery.data ?? null;
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<SavedCanvasSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // The canvas currently loaded into the workspace, so Save overwrites it
  // instead of leaving a fresh duplicate row behind on every press.
  const [openCanvas, setOpenCanvas] = useState<OpenCanvas | null>(null);
  const openId = openCanvas?.id ?? null;
  // A save refused because the open canvas was saved elsewhere since it was
  // opened: the learner picks reload or keep mine instead of silently losing one.
  const [conflict, setConflict] = useState<OpenCanvas | null>(null);
  const [busy, setBusy] = useState(false);
  // Row-level in-flight guard: open/delete are one click each, and a double
  // click used to fire the second request against a row already being deleted.
  const [pendingId, setPendingId] = useState<string | null>(null);
  const pendingIdRef = useRef<string | null>(null);
  pendingIdRef.current = pendingId;
  // Delete is a permanent server-side delete with no undo, so it takes two clicks.
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Archived canvases leave the working list but stay openable under Archived.
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');
  const searchRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  /** Voids list reads: a newer read, a gated list, another account, unmount. */
  const listGenRef = useRef(0);
  /** Voids open/save/delete/archive: another account or unmount only, never a refresh. */
  const ownerGenRef = useRef(0);
  const prevUserIdRef = useRef(userId);
  if (prevUserIdRef.current !== userId) {
    prevUserIdRef.current = userId;
    listGenRef.current += 1;
    ownerGenRef.current += 1;
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listGenRef.current += 1;
      ownerGenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    setTitle('');
    setSort('recent');
    setOpenCanvas(null);
    setConflict(null);
    setConfirmId(null);
    setPendingId(null);
    pendingIdRef.current = null;
    setLoadingMore(false);
    setBusy(false);
    setShowArchived(false);
    setItems([]);
    setHasMore(false);
    setQuery('');
    setError(null);
  }, [userId]);

  // Moving to another board detaches the open canvas: Save used to PUT the new
  // board over the one opened earlier (another problem's notes, say).
  const boardKey = canvasProject?.boardKey;
  useEffect(() => {
    if (!boardKey) return;
    setOpenCanvas((current) =>
      current?.boardKey && current.boardKey !== boardKey ? null : current,
    );
    setConflict((current) => (current?.boardKey && current.boardKey !== boardKey ? null : current));
  }, [boardKey]);

  const refresh = useCallback(async () => {
    const gen = ++listGenRef.current;
    setLoadingMore(false);
    const result = await listCanvasesResult();
    if (!mountedRef.current || gen !== listGenRef.current) return;
    if (!result.ok) {
      setItems([]);
      setHasMore(false);
      setError(canvasErrorMessage(result, 'Saved canvases could not be loaded.'));
      return;
    }
    setError(null);
    setItems(result.items);
    setHasMore(result.items.length >= CANVAS_LIST_PAGE);
  }, []);

  const loadMore = useCallback(async () => {
    const last = items[items.length - 1];
    if (!last) return;
    const gen = listGenRef.current;
    setLoadingMore(true);
    try {
      const result = await listCanvasesResult(last);
      if (!mountedRef.current || gen !== listGenRef.current) return;
      if (!result.ok) {
        setError(canvasErrorMessage(result, 'Older canvases could not be loaded.'));
        return;
      }
      setItems((current) => {
        const seen = new Set(current.map((c) => c.id));
        return [...current, ...result.items.filter((c) => !seen.has(c.id))];
      });
      setHasMore(result.items.length >= CANVAS_LIST_PAGE);
    } finally {
      if (mountedRef.current && gen === listGenRef.current) {
        setLoadingMore(false);
      }
    }
  }, [items]);

  useEffect(() => {
    if (!configured) return;
    if (authLoading || access.pending) return;
    if (!canList) {
      listGenRef.current += 1;
      setItems([]);
      setHasMore(false);
      setError(gateMessage);
      return;
    }
    void refresh();
  }, [configured, authLoading, access.pending, canList, gateMessage, refresh, userId]);

  const save = useCallback(
    async (opts?: { overwrite?: boolean }) => {
      if (!canvasProject) return;
      if (!requireAccount()) return;
      const gen = ownerGenRef.current;
      setBusy(true);
      setError(null);
      setConflict(null);
      try {
        const accountId = await ensureSignedInAccount();
        if (!mountedRef.current || gen !== ownerGenRef.current) return;
        if (!accountId) {
          openAuthDialog({ tab: 'signup', source: 'saved-canvases' });
          setError(SIGN_IN_MESSAGE);
          return;
        }
        const doc = canvasProject.getProjectState();
        const nextTitle = title.trim();
        const target = openCanvas;
        let targetId = target?.id ?? null;
        let saved = target
          ? await updateCanvasResult(target.id, doc, {
              ...(nextTitle ? { title: nextTitle } : {}),
              ...(target.updatedAt && !opts?.overwrite
                ? { expectedUpdatedAt: target.updatedAt }
                : {}),
            })
          : null;
        if (!mountedRef.current || gen !== ownerGenRef.current) return;
        if (target && saved && !saved.ok && saved.status === 409) {
          setConflict(target);
          return;
        }
        // The open row is gone (deleted in another tab, or a different account is
        // signed in now): every later PUT would 404 too, so save it as a new row.
        if (!saved || (!saved.ok && saved.status === 404)) {
          targetId = null;
          saved = await createCanvasResult(nextTitle || 'Untitled canvas', doc);
        }
        if (!mountedRef.current || gen !== ownerGenRef.current) return;
        // Another canvas opened while this save was in flight is the one on the
        // board now. Pointing the widget back at `target` made the next Save
        // write that board over `target`, with a fresh version that passed.
        const stillTarget = (current: OpenCanvas | null) =>
          (current?.id ?? null) === (target?.id ?? null);
        if (!saved.ok) {
          if (!targetId) setOpenCanvas((current) => (stillTarget(current) ? null : current));
          setError(canvasErrorMessage(saved, 'Canvas could not be saved. Try again.'));
          return;
        }
        const data = saved.data as { id?: string; title?: string; updatedAt?: string } | null;
        const savedAt = data?.updatedAt ?? '';
        if (target && targetId) {
          const next = { ...target, title: nextTitle || target.title, updatedAt: savedAt };
          setOpenCanvas((current) => (stillTarget(current) ? next : current));
        } else if (data?.id) {
          const next = {
            id: data.id,
            title: data.title ?? (nextTitle || 'Untitled canvas'),
            updatedAt: savedAt,
            boardKey: canvasProject.boardKey,
          };
          setOpenCanvas((current) => (stillTarget(current) ? next : current));
        }
        setTitle('');
        await refresh();
      } finally {
        if (mountedRef.current) setBusy(false);
      }
    },
    [canvasProject, requireAccount, ensureSignedInAccount, title, refresh, openCanvas],
  );

  const open = useCallback(
    async (id: string) => {
      if (!canvasProject || pendingIdRef.current) return;
      const gen = ownerGenRef.current;
      setError(null);
      setPendingId(id);
      pendingIdRef.current = id;
      try {
        const saved = await fetchCanvasResult(id);
        if (!mountedRef.current || gen !== ownerGenRef.current) return;
        if (!saved.ok || !saved.data) {
          setError(canvasErrorMessage(saved, 'Canvas could not be opened.'));
          return;
        }
        // Rows saved before the server refused them can still hold a null doc.
        const doc = saved.data.doc;
        if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
          setError('Canvas could not be opened.');
          return;
        }
        if (
          canvasProject.applyProjectState(
            doc as ReturnType<typeof canvasProject.getProjectState>,
          ) === false
        ) {
          setError('Leave the live session to open a saved canvas.');
          return;
        }
        setConflict(null);
        setOpenCanvas({
          id,
          title: saved.data.title,
          updatedAt: saved.data.updatedAt ?? '',
          boardKey: canvasProject.boardKey,
        });
      } finally {
        if (mountedRef.current && pendingIdRef.current === id) {
          setPendingId(null);
          pendingIdRef.current = null;
        }
      }
    },
    [canvasProject],
  );

  const remove = useCallback(
    async (id: string) => {
      if (pendingIdRef.current) return;
      const gen = ownerGenRef.current;
      setError(null);
      setPendingId(id);
      pendingIdRef.current = id;
      try {
        const removed = await deleteCanvasResult(id);
        if (!mountedRef.current || gen !== ownerGenRef.current) return;
        if (!removed.ok) {
          setError(canvasErrorMessage(removed, 'Canvas could not be deleted.'));
          return;
        }
        // Deleting the open canvas leaves nothing to update — the next save must
        // create a row rather than PUT to a dead id.
        if (id === openId) {
          setOpenCanvas(null);
          setConflict(null);
        }
        await refresh();
      } finally {
        if (mountedRef.current && pendingIdRef.current === id) {
          setPendingId(null);
          setConfirmId(null);
          pendingIdRef.current = null;
        }
      }
    },
    [refresh, openId],
  );

  const setArchived = useCallback(async (id: string, archived: boolean) => {
    if (pendingIdRef.current) return;
    const gen = ownerGenRef.current;
    setError(null);
    setPendingId(id);
    pendingIdRef.current = id;
    try {
      const result = await setCanvasArchivedResult(id, archived);
      if (!mountedRef.current || gen !== ownerGenRef.current) return;
      if (!result.ok) {
        setError(
          canvasErrorMessage(
            result,
            archived ? 'Canvas could not be archived.' : 'Canvas could not be restored.',
          ),
        );
        return;
      }
      const archivedAt = archived ? (result.data?.archivedAt ?? new Date().toISOString()) : null;
      // Patched in place rather than refetched: archive leaves updatedAt alone,
      // so the row keeps its spot, and a refetch would drop loaded older pages.
      setItems((current) => current.map((c) => (c.id === id ? { ...c, archivedAt } : c)));
    } finally {
      if (mountedRef.current && pendingIdRef.current === id) {
        setPendingId(null);
        pendingIdRef.current = null;
      }
    }
  }, []);

  const search = query.trim().toLowerCase();
  const matches = useMemo(
    () => (search ? items.filter((c) => c.title.toLowerCase().includes(search)) : items),
    [items, search],
  );
  const archivedCount = useMemo(() => matches.filter((c) => c.archivedAt).length, [matches]);
  const hasArchive = showArchived || hasMore || items.some((c) => c.archivedAt);
  const visibleItems = useMemo(() => {
    const visible = matches.filter((c) => Boolean(c.archivedAt) === showArchived);
    if (sort === 'title') visible.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'oldest') visible.reverse();
    return visible;
  }, [matches, showArchived, sort]);
  const changeQuery = (value: string) => {
    setConfirmId(null);
    setQuery(value);
  };
  const clearQuery = () => {
    changeQuery('');
    searchRef.current?.focus();
  };

  if (configured === null || authLoading || access.pending) {
    return (
      <div className="saved-canvases-loading flex items-center gap-2 p-3 text-ink3" role="status">
        <Loader2Icon aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
        <span className={chromeText.sm}>Loading…</span>
      </div>
    );
  }

  if (!configured) {
    return (
      <p className={cn('saved-canvases-unavailable p-3 text-ink3', chromeText.sm)}>
        Sign-in / server not available. Saved canvases are unavailable in this environment.
      </p>
    );
  }

  const disabled = !canvasProject || busy;
  const saveLocked = !access.canMark && !access.planUnresolved && !access.needsSignIn;

  return (
    <div className="saved-canvases flex flex-col gap-2 p-2.5">
      {error ? (
        <div
          role="alert"
          className={cn(
            'saved-canvases__error flex items-start gap-1.5 rounded-md border border-bad/30 bg-bad/10 px-2 py-1.5 text-bad',
            chromeText.xs,
          )}
        >
          <AlertTriangleIcon className="mt-0.5 h-3 w-3 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
            <span>{error}</span>
            {error === SIGN_IN_MESSAGE || error === PRO_MESSAGE ? (
              <button
                tabIndex={0}
                type="button"
                className="rounded border border-edge bg-panel px-2 py-1 font-semibold text-ink hover:border-accent/50 hover:text-accent"
                onClick={() =>
                  access.needsSignIn
                    ? openAuthDialog({ tab: 'signup', source: 'saved-canvases' })
                    : requireAccount()
                }
              >
                {access.needsSignIn ? 'Sign in' : 'Get Pro'}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {conflict ? (
        <div
          role="alert"
          className={cn(
            'saved-canvases__conflict flex flex-col items-start gap-1.5 rounded-md border border-warn/30 bg-warn/10 px-2 py-1.5 text-ink',
            chromeText.xs,
          )}
        >
          <span>{`“${conflict.title}” was saved somewhere else after you opened it.`}</span>
          <div className="flex items-center gap-1.5">
            <button
              tabIndex={0}
              type="button"
              disabled={busy || pendingId != null}
              onClick={() => void open(conflict.id)}
              className="rounded border border-edge bg-panel px-2 py-1 font-semibold text-ink hover:border-accent/50 hover:text-accent disabled:opacity-50"
            >
              Reload saved
            </button>
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              disabled={busy}
              onClick={() => void save({ overwrite: true })}
              className="rounded border border-edge bg-panel px-2 py-1 text-ink2 hover:border-accent/50 hover:text-accent disabled:opacity-50"
            >
              Keep mine
            </button>
          </div>
        </div>
      ) : null}

      <SavedCanvasSaveSection
        title={title}
        onTitleChange={setTitle}
        onSave={() => void save()}
        disabled={disabled}
        busy={busy}
        saveLocked={saveLocked}
        openCanvas={openCanvas}
        onResetTarget={() => {
          setOpenCanvas(null);
          setConflict(null);
        }}
      />

      <div className="saved-canvases__list flex flex-col gap-1.5 border-t border-edge pt-2.5">
        {items.length > 0 ? (
          <SavedCanvasSearch
            inputRef={searchRef}
            query={query}
            onChange={changeQuery}
            onClear={clearQuery}
          />
        ) : null}
        {/* Counts cover loaded pages only; unloaded pages may hold more archived canvases. */}
        {hasArchive || items.length > 0 ? (
          <div className="saved-canvases__filters flex flex-wrap items-center justify-between gap-1.5">
            <span
              role="status"
              aria-atomic="true"
              className={cn('tabular-nums text-ink2', chromeText.xs)}
            >
              {visibleItems.length} shown · {items.length} loaded
            </span>
            {items.length > 1 ? (
              <SavedCanvasSort
                value={sort}
                onChange={(next) => {
                  setConfirmId(null);
                  setSort(next);
                }}
              />
            ) : null}
            {hasArchive ? (
              <button
                tabIndex={0}
                type="button"
                aria-pressed={showArchived}
                onClick={() => {
                  setConfirmId(null);
                  setShowArchived((prev) => !prev);
                }}
                data-testid="saved-canvases-filter-archived"
                className={cn(
                  'saved-canvases__filter flex min-h-8 items-center gap-1 rounded-md border px-2 py-0.5 pointer-coarse:min-h-11',
                  showArchived
                    ? 'saved-canvases__filter--active border-accent/50 bg-accent/10 text-accent'
                    : 'border-edge text-ink2 hover:bg-panel',
                  chromeText.xs,
                )}
              >
                <ArchiveIcon className="h-3 w-3" aria-hidden />
                <span>Archived</span>
                <span className="saved-canvases__filter-count tabular-nums">
                  {archivedCount}
                  {hasMore ? '+' : ''}
                </span>
              </button>
            ) : null}
          </div>
        ) : null}
        {visibleItems.length === 0 && !error ? (
          <SavedCanvasEmpty
            searching={Boolean(search)}
            hasMore={hasMore}
            archived={showArchived}
            loaded={items.length}
            onClear={clearQuery}
          />
        ) : (
          visibleItems.map((c) => (
            <SavedCanvasRow
              key={c.id}
              canvas={c}
              current={openId === c.id}
              canOpen={Boolean(canvasProject)}
              pending={pendingId != null}
              confirmArmed={confirmId === c.id}
              onArmConfirm={() => setConfirmId(c.id)}
              onDisarmConfirm={() => setConfirmId((current) => (current === c.id ? null : current))}
              onOpen={() => void open(c.id)}
              onToggleArchive={() => void setArchived(c.id, !c.archivedAt)}
              onDelete={() => void remove(c.id)}
            />
          ))
        )}
        {hasMore && items.length > 0 ? (
          <button
            tabIndex={loadingMore ? -1 : 0}
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className={cn(
              'saved-canvases__more min-h-9 rounded-md border border-edge px-2 py-1 text-ink2 hover:bg-panel disabled:opacity-50 pointer-coarse:min-h-11',
              chromeText.xs,
            )}
          >
            {loadingMore ? 'Loading…' : 'Load older canvases'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export const SAVED_CANVASES_WIDGET: CanvasWidget = {
  id: 'saved-canvases',
  title: 'Saved canvases',
  icon: <ArchiveIcon className="h-3 w-3" />,
  tab: 'more',
  order: 50,
  Body: SavedCanvasesBody,
};
