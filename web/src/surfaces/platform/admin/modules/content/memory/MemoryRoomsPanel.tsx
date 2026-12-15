import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, DoorOpen, Loader2, RefreshCw, Search } from 'lucide-react';
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { pullAdminCatalogShared } from '../contentSelection';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { applyMutationResult, mutationErrorMessage } from '@admin/lib/mutationResult';
import {
  btnCls,
  dangerCls,
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { ConfirmDialog, Dialog } from '@admin/shell/overlays';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { reorderIds } from '@/lib/dnd';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { listProblemMemoryRoomsForAdmin } from './listProblemMemoryRoomsForAdmin';
import {
  ContentEditorEmpty,
  ContentEditorLoadFailure,
  ContentEditorLoading,
  ContentEditorPagerBar,
  ContentEditorShell,
  ContentEditorToolbar,
  editorFailureMessage,
} from '../contentEditorChrome';
import { MemoryRoomDotsDialog } from './MemoryRoomDotsDialog';
import { ProblemMemoryRoomsBookDownload } from './ProblemMemoryRoomsBookDownload';
import {
  MEMORY_ROOM_PUBLISH_STATUSES,
  MEMORY_ROOM_STATUS_ACTION,
  MEMORY_ROOM_STATUS_LABEL,
  fetchAdminMemoryRoomOverrides,
  resetAdminMemoryRoomOverrides,
  saveAdminMemoryRoomOverrides,
  setAdminMemoryRoomPublishStatus,
  validateMemoryRoomReason,
  type AdminMemoryRoomOverride,
  type AdminMemoryRoomWrite,
  type MemoryRoomPublishStatus,
} from './memoryRoomsApi';
import {
  STATUS_CONSEQUENCE,
  STATUS_ICON,
  STATUS_TONE,
  buildProblemDraft,
  cloneDraft,
  countByStatus,
  draftStateKey,
  rebaseDraft,
  renumber,
  roomLabel,
  type AdminRoomProblem,
  type ProblemDraft,
  type RoomOverrideDraft,
} from './memoryRoomDraft';
import { ProblemRoomsCard } from './MemoryRoomCards';

const PAGE_SIZE = 8;

/** The plate whose decode dots are open in the placement tool. */
type PendingDotPlacement = {
  problem: AdminRoomProblem;
  room: ProblemMemoryRoom;
  label: string;
};

/** The room a lifecycle transition is being confirmed for. */
type PendingStatusChange = {
  problem: AdminRoomProblem;
  roomId: string;
  roomLabel: string;
  from: MemoryRoomPublishStatus;
  to: MemoryRoomPublishStatus;
  expectedVersion: number;
  statusNote: string;
};

// A stable fallback, so a card without rooms does not defeat its memo.
const NO_ROOMS: readonly ProblemMemoryRoom[] = [];

// dnd-kit memoizes a sensor on its options' identity, so inline literals
// handed every card a fresh `sensors` array per render.
const POINTER_SENSOR_OPTIONS = { activationConstraint: { distance: 6 } };
const KEYBOARD_SENSOR_OPTIONS = { coordinateGetter: sortableKeyboardCoordinates };

function useRoomSensors() {
  return useSensors(
    useSensor(PointerSensor, POINTER_SENSOR_OPTIONS),
    useSensor(KeyboardSensor, KEYBOARD_SENSOR_OPTIONS),
  );
}

export function MemoryRoomsPanel() {
  const { toast } = useToast();
  const canEdit = useAdminPermission('content', 'edit');
  const canDelete = useAdminPermission('content', 'delete');
  const request = useLatestRequest();
  const sensors = useRoomSensors();

  const [problems, setProblems] = useState<AdminRoomProblem[] | null>(null);
  const [roomsByItem, setRoomsByItem] = useState<Map<string, readonly ProblemMemoryRoom[]>>(
    new Map(),
  );
  // Only the setter is used: every read derives `savedByItem`/`draftByItem`
  // directly from a freshly built map at the same call site instead.
  const [, setOverridesByItem] = useState<Map<string, Map<string, AdminMemoryRoomOverride>>>(
    new Map(),
  );
  const [savedByItem, setSavedByItem] = useState<Map<string, ProblemDraft>>(new Map());
  const [draftByItem, setDraftByItem] = useState<Record<string, ProblemDraft>>({});
  // Read by the click-time callbacks below so typing in one card does not
  // hand every card new handlers.
  const draftByItemRef = useRef(draftByItem);
  draftByItemRef.current = draftByItem;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<MemoryRoomPublishStatus | ''>('');
  const [savingItem, setSavingItem] = useState('');
  const [pendingReset, setPendingReset] = useState<AdminRoomProblem | null>(null);
  const [pendingRefresh, setPendingRefresh] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<PendingStatusChange | null>(null);
  const [pendingDots, setPendingDots] = useState<PendingDotPlacement | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState('');

  const hasUnsavedDrafts = useMemo(
    () =>
      Object.entries(draftByItem).some(([itemId, draft]) => {
        const saved = savedByItem.get(itemId);
        return Boolean(
          draft.reason.trim() || (saved && draftStateKey(draft) !== draftStateKey(saved)),
        );
      }),
    [draftByItem, savedByItem],
  );
  useUnsavedChangesWarning(hasUnsavedDrafts);

  const load = useCallback(async () => {
    const id = request.begin();
    setRefreshing(true);
    try {
      const [overrideRows, courses] = await Promise.all([
        fetchAdminMemoryRoomOverrides(),
        pullAdminCatalogShared({ reuseSettled: true }),
      ]);
      if (!request.isLatest(id)) return;
      if (!courses) throw new Error('Content catalog is unavailable');

      const nextProblems: AdminRoomProblem[] = [];
      for (const course of courses) {
        for (const topicEntry of course.topics ?? []) {
          for (const item of topicEntry.items ?? []) {
            if (item.kind !== 'problem') continue;
            nextProblems.push({
              itemId: item.id,
              title: item.title,
              ...(item.pluginId ? { pluginId: item.pluginId } : {}),
              courseId: course.id,
              topicId: topicEntry.id,
              topicTitle: topicEntry.title,
            });
          }
        }
      }

      // Deliberately `rawProblemMemoryRooms`, not `problemMemoryRooms`: this
      // admin view must see every room a problem HAS — including ones a
      // previous edit hid — to manage them, so it reads the unfiltered list
      // and overlays the just-fetched override rows itself for display state.
      const nextRoomsByItem = new Map<string, readonly ProblemMemoryRoom[]>();
      for (const problem of nextProblems) {
        nextRoomsByItem.set(
          problem.itemId,
          listProblemMemoryRoomsForAdmin({
            itemId: problem.itemId,
            label: problem.title,
            pluginId: problem.pluginId,
            courseId: problem.courseId,
          }),
        );
      }

      const nextOverridesByItem = new Map<string, Map<string, AdminMemoryRoomOverride>>();
      for (const row of overrideRows) {
        let byRoom = nextOverridesByItem.get(row.itemId);
        if (!byRoom) {
          byRoom = new Map();
          nextOverridesByItem.set(row.itemId, byRoom);
        }
        byRoom.set(row.roomId, row);
      }

      const nextSavedByItem = new Map<string, ProblemDraft>();
      const managedProblems: AdminRoomProblem[] = [];
      for (const problem of nextProblems) {
        const rooms = nextRoomsByItem.get(problem.itemId) ?? [];
        if (!rooms.length) continue;
        managedProblems.push(problem);
        nextSavedByItem.set(
          problem.itemId,
          buildProblemDraft(rooms, nextOverridesByItem.get(problem.itemId) ?? new Map()),
        );
      }

      setProblems(managedProblems);
      setRoomsByItem(nextRoomsByItem);
      setOverridesByItem(nextOverridesByItem);
      setSavedByItem(nextSavedByItem);
      setDraftByItem({});
      setError('');
    } catch (loadError) {
      if (!request.isLatest(id)) return;
      setError(loadError instanceof Error ? loadError.message : 'Memory rooms could not be loaded');
    } finally {
      if (request.isLatest(id)) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [request]);

  useEffect(() => {
    void load();
    return () => {
      request.begin();
    };
  }, [load, request]);

  useEffect(() => setPage(0), [query, topic, status]);

  const topics = useMemo(() => {
    const values = new Map<string, string>();
    for (const problem of problems ?? []) values.set(problem.topicId, problem.topicTitle);
    return [...values].sort((a, b) => a[1].localeCompare(b[1]));
  }, [problems]);

  // Counted from `savedByItem`, not the drafts: an operator filtering for the
  // review queue is asking what the SERVER holds, and a draft is only ever
  // dirty in ways (order, default pin) that cannot change a status anyway.
  // Counted once per load rather than per row per render — the status filter
  // reads the same map the chips are summed from.
  const { statusTotals, countsByItem } = useMemo(() => {
    const totals: Record<MemoryRoomPublishStatus, number> = {
      published: 0,
      in_review: 0,
      unpublished: 0,
    };
    const byItem = new Map<string, Readonly<Record<MemoryRoomPublishStatus, number>>>();
    for (const [itemId, draft] of savedByItem) {
      const counts = countByStatus(draft);
      byItem.set(itemId, counts);
      for (const key of MEMORY_ROOM_PUBLISH_STATUSES) totals[key] += counts[key];
    }
    return { statusTotals: totals, countsByItem: byItem };
  }, [savedByItem]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (problems ?? []).filter((problem) => {
      if (topic && problem.topicId !== topic) return false;
      if (status && !countsByItem.get(problem.itemId)?.[status]) return false;
      if (!q) return true;
      return [problem.itemId, problem.title, problem.topicTitle].some((value) =>
        value.toLowerCase().includes(q),
      );
    });
  }, [problems, query, topic, status, countsByItem]);

  // Clamped, not stored: a write can shrink the filtered list under the
  // operator (publishing the last unpublished scene on the final page of an
  // "unpublished" filter), and an unclamped page then rendered "no matches"
  // over a list that still had rows on the pages before it.
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1));
  const pageRows = useMemo(
    () => filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    [filtered, currentPage],
  );

  // Lazily materialize a draft for every problem the page brings into view,
  // without clobbering one already dirty from an earlier page visit.
  useEffect(() => {
    setDraftByItem((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const problem of pageRows) {
        if (next[problem.itemId]) continue;
        const saved = savedByItem.get(problem.itemId);
        if (!saved) continue;
        next[problem.itemId] = cloneDraft(saved);
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [pageRows, savedByItem]);

  const updateDraft = useCallback(
    (itemId: string, updater: (draft: ProblemDraft) => ProblemDraft) => {
      setDraftByItem((prev) => {
        const saved = savedByItem.get(itemId);
        const current = prev[itemId] ?? (saved ? cloneDraft(saved) : null);
        if (!current) return prev;
        return { ...prev, [itemId]: updater(current) };
      });
    },
    [savedByItem],
  );

  const requestStatusChange = useCallback(
    (problem: AdminRoomProblem, room: ProblemMemoryRoom, to: MemoryRoomPublishStatus) => {
      const draft = draftByItemRef.current[problem.itemId] ?? savedByItem.get(problem.itemId);
      const current = draft?.rooms[room.id];
      if (!current || current.publishStatus === to) return;
      setStatusReason('');
      setStatusError('');
      setPendingStatus({
        problem,
        roomId: room.id,
        roomLabel: roomLabel(room),
        from: current.publishStatus,
        to,
        expectedVersion: current.version,
        // Publishing resolves the hold, so it starts from a blank note rather
        // than inheriting "check the beam" onto a room that is now live. The
        // other two transitions carry the note forward to amend.
        statusNote: to === 'published' ? '' : (current.statusNote ?? ''),
      });
    },
    [savedByItem],
  );

  /**
   * Applies a lifecycle transition to both the saved snapshot and the working
   * draft. A transition writes immediately and bumps the row's version, so a
   * draft still holding the old one would 409 on its next Save — the two have
   * to move together even when the draft is dirty with unrelated reordering.
   */
  const absorbStatusChange = useCallback((itemId: string, override: AdminMemoryRoomOverride) => {
    const patch = (draft: ProblemDraft): ProblemDraft => {
      const current = draft.rooms[override.roomId];
      if (!current) return draft;
      return {
        ...draft,
        rooms: {
          ...draft.rooms,
          [override.roomId]: {
            ...current,
            publishStatus: override.publishStatus,
            statusNote: override.statusNote,
            statusChangedAt: override.statusChangedAt,
            statusBy: override.updatedBy,
            isDefault: override.isDefault,
            version: override.version,
          },
        },
      };
    };
    setSavedByItem((prev) => {
      const saved = prev.get(itemId);
      return saved ? new Map(prev).set(itemId, patch(saved)) : prev;
    });
    setDraftByItem((prev) => {
      const draft = prev[itemId];
      return draft ? { ...prev, [itemId]: patch(draft) } : prev;
    });
  }, []);

  const confirmStatusChange = useCallback(async () => {
    if (!pendingStatus) return;
    const reasonIssue = validateMemoryRoomReason(statusReason);
    if (reasonIssue) {
      setStatusError(reasonIssue);
      return;
    }
    setStatusSaving(true);
    setStatusError('');
    try {
      const note = pendingStatus.statusNote.trim();
      const res = await setAdminMemoryRoomPublishStatus(
        pendingStatus.problem.itemId,
        pendingStatus.roomId,
        {
          publishStatus: pendingStatus.to,
          statusNote: note ? note : null,
          reason: statusReason.trim(),
          expectedVersion: pendingStatus.expectedVersion,
        },
      );
      if (!res.ok) {
        setStatusError(mutationErrorMessage(res));
        return;
      }
      absorbStatusChange(pendingStatus.problem.itemId, res.data.override);
      toast(
        `${pendingStatus.roomLabel} — ${MEMORY_ROOM_STATUS_LABEL[pendingStatus.to].toLowerCase()}`,
        'good',
      );
      setPendingStatus(null);
    } catch (changeError) {
      setStatusError(editorFailureMessage(changeError, 'Status change failed'));
    } finally {
      setStatusSaving(false);
    }
  }, [pendingStatus, statusReason, absorbStatusChange, toast]);

  const setDefault = useCallback(
    (itemId: string, roomId: string) => {
      updateDraft(itemId, (draft) => {
        const target = draft.rooms[roomId];
        // Only a published room can be the cover: the database refuses a
        // default that learners cannot see.
        if (!target || target.publishStatus !== 'published') return draft;
        const rooms: Record<string, RoomOverrideDraft> = {};
        for (const [id, room] of Object.entries(draft.rooms)) {
          rooms[id] = { ...room, isDefault: id === roomId };
        }
        return { ...draft, rooms };
      });
    },
    [updateDraft],
  );

  const moveRoom = useCallback(
    (itemId: string, roomId: string, delta: number) => {
      updateDraft(itemId, (draft) => {
        const from = draft.order.indexOf(roomId);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= draft.order.length) return draft;
        const order = draft.order.slice();
        const moved = order[from]!;
        order[from] = order[to]!;
        order[to] = moved;
        return { ...draft, order, rooms: renumber(order, draft.rooms) };
      });
    },
    [updateDraft],
  );

  const reorderDraft = useCallback(
    (itemId: string, event: DragEndEvent) => {
      updateDraft(itemId, (draft) => {
        const order = reorderIds(draft.order, event);
        if (order === draft.order) return draft;
        return { ...draft, order, rooms: renumber(order, draft.rooms) };
      });
    },
    [updateDraft],
  );

  const setReason = useCallback(
    (itemId: string, reason: string) => {
      updateDraft(itemId, (draft) => ({ ...draft, reason }));
    },
    [updateDraft],
  );

  const saveProblem = useCallback(
    async (problem: AdminRoomProblem) => {
      const draft = draftByItemRef.current[problem.itemId];
      const saved = savedByItem.get(problem.itemId);
      if (!draft || !saved) return;
      const reasonIssue = validateMemoryRoomReason(draft.reason);
      if (reasonIssue) {
        toast(reasonIssue, 'bad');
        return;
      }

      const writes: AdminMemoryRoomWrite[] = [];
      for (const roomId of draft.order) {
        const current = draft.rooms[roomId];
        const before = saved.rooms[roomId];
        if (!current || !before) continue;
        if (current.isDefault === before.isDefault && current.sortOrder === before.sortOrder) {
          continue;
        }
        writes.push({
          roomId,
          // Carried, not edited: a Save only ever moves order and the default
          // pin. Sending the room's current status back keeps this write from
          // silently republishing something the review desk pulled.
          publishStatus: current.publishStatus,
          statusNote: current.statusNote,
          isDefault: current.isDefault,
          sortOrder: current.sortOrder,
          expectedVersion: current.version,
        });
      }
      if (!writes.length) {
        toast('Nothing changed', 'bad');
        return;
      }

      setSavingItem(problem.itemId);
      try {
        const res = await saveAdminMemoryRoomOverrides(problem.itemId, writes, draft.reason.trim());
        applyMutationResult(res, toast, {
          successMessage: `${problem.title} memory rooms saved`,
          onSuccess: (data) => {
            const rooms = roomsByItem.get(problem.itemId) ?? [];
            const overridesForItem = new Map(data.overrides.map((row) => [row.roomId, row]));
            setOverridesByItem((prev) => new Map(prev).set(problem.itemId, overridesForItem));
            const nextSaved = buildProblemDraft(rooms, overridesForItem);
            setSavedByItem((prev) => new Map(prev).set(problem.itemId, nextSaved));
            setDraftByItem((prev) => {
              const current = prev[problem.itemId];
              const next =
                current && current !== draft
                  ? rebaseDraft(current, draft, nextSaved)
                  : cloneDraft(nextSaved);
              return { ...prev, [problem.itemId]: next };
            });
          },
        });
      } catch (saveError) {
        toast(editorFailureMessage(saveError, 'Memory rooms could not be saved'), 'bad');
      } finally {
        setSavingItem((current) => (current === problem.itemId ? '' : current));
      }
    },
    [savedByItem, roomsByItem, toast],
  );

  const placeDots = useCallback(
    (problem: AdminRoomProblem, room: ProblemMemoryRoom) =>
      setPendingDots({ problem, room, label: roomLabel(room) }),
    [],
  );

  const discardDraft = useCallback(
    (itemId: string) => {
      const saved = savedByItem.get(itemId);
      if (!saved) return;
      setDraftByItem((prev) => ({ ...prev, [itemId]: cloneDraft(saved) }));
    },
    [savedByItem],
  );

  const requestReset = useCallback((problem: AdminRoomProblem) => {
    setResetReason('');
    setResetError('');
    setPendingReset(problem);
  }, []);

  const confirmReset = useCallback(async () => {
    if (!pendingReset) return;
    const reasonIssue = validateMemoryRoomReason(resetReason);
    if (reasonIssue) {
      setResetError(reasonIssue);
      return;
    }
    const problem = pendingReset;
    const saved = savedByItem.get(problem.itemId);
    const expectedVersions: Record<string, number> = {};
    for (const [roomId, row] of Object.entries(saved?.rooms ?? {})) {
      if (row.version > 0) expectedVersions[roomId] = row.version;
    }
    setResetSaving(true);
    setResetError('');
    try {
      // The server refuses a reset whose versions drifted; re-reading this
      // item's rows first turns that 409 into a message before anything is sent.
      const live = new Map(
        (await fetchAdminMemoryRoomOverrides())
          .filter((row) => row.itemId === problem.itemId)
          .map((row) => [row.roomId, row.version]),
      );
      const moved = Object.keys(saved?.rooms ?? {}).some(
        (roomId) => (live.get(roomId) ?? 0) !== (expectedVersions[roomId] ?? 0),
      );
      if (moved) {
        setResetError(
          'These rooms changed since this panel loaded. Refresh to see the change, then reset again.',
        );
        return;
      }
      const res = await resetAdminMemoryRoomOverrides(problem.itemId, {
        reason: resetReason.trim(),
        expectedVersions,
      });
      if (!res.ok) {
        setResetError(mutationErrorMessage(res));
        return;
      }
      const rooms = roomsByItem.get(problem.itemId) ?? [];
      const emptyOverrides = new Map<string, AdminMemoryRoomOverride>();
      setOverridesByItem((prev) => new Map(prev).set(problem.itemId, emptyOverrides));
      const nextSaved = buildProblemDraft(rooms, emptyOverrides);
      setSavedByItem((prev) => new Map(prev).set(problem.itemId, nextSaved));
      setDraftByItem((prev) => ({ ...prev, [problem.itemId]: cloneDraft(nextSaved) }));
      toast(`${problem.title} memory rooms reset to defaults`, 'good');
      setPendingReset(null);
    } catch (resetFailure) {
      setResetError(editorFailureMessage(resetFailure, 'Reset failed'));
    } finally {
      setResetSaving(false);
    }
  }, [pendingReset, resetReason, savedByItem, roomsByItem, toast]);

  if (loading && !problems) {
    return <ContentEditorLoading label="Loading memory rooms…" />;
  }

  if (!problems) {
    return (
      <ContentEditorLoadFailure
        error={error}
        fallback="Memory rooms are unavailable."
        onRetry={() => void load()}
      />
    );
  }

  return (
    <ContentEditorShell
      toolbar={
        <ContentEditorToolbar error={error}>
          <ProblemMemoryRoomsBookDownload />
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
            <label className="relative block">
              <span className="sr-only">Search memory rooms</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
              <input
                type="search"
                className={cn(inputCls, 'pl-9')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Problem id or title"
              />
            </label>
            <label>
              <span className="sr-only">Filter by topic</span>
              <select
                className={inputCls}
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
              >
                <option value="">All topics</option>
                {topics.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={btnCls}
              disabled={refreshing}
              onClick={() => {
                if (hasUnsavedDrafts) setPendingRefresh(true);
                else void load();
              }}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} /> Refresh
            </button>
          </div>
          <div
            className="flex flex-wrap items-center gap-2 text-[11px] text-ink3"
            role="group"
            aria-label="Filter by publication status"
          >
            <InfoButton
              label="About memory room status"
              icon={DoorOpen}
              className="-my-1"
              info={{
                title: 'Memory room status',
                summary:
                  'Published by default; review or unpublish withholds a room from learners.',
                points: [
                  'Click a status to show only rooms in it; click it again to clear the filter.',
                  'Edit a room’s overrides or place its dots, then save or discard the problem’s draft.',
                  'Reset returns a problem’s rooms to their authored defaults.',
                ],
                note: 'Every change is audited. Room edits need Content Studio edit.',
              }}
            />
            <span>Status</span>
            {MEMORY_ROOM_PUBLISH_STATUSES.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={status === value}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                  status === value ? STATUS_TONE[value] : 'border-edge text-ink3',
                )}
                onClick={() => setStatus((current) => (current === value ? '' : value))}
              >
                {MEMORY_ROOM_STATUS_LABEL[value]} {statusTotals[value]}
              </button>
            ))}
          </div>
          {!canEdit ? (
            <p className="text-[11px] text-ink3">
              Content edit access is required to change memory rooms.
            </p>
          ) : null}
        </ContentEditorToolbar>
      }
      pager={
        <ContentEditorPagerBar
          total={filtered.length}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onPage={setPage}
        />
      }
      footer={
        <>
          {pendingReset ? (
            <Dialog
              open
              onClose={() => setPendingReset(null)}
              confirmDismiss={() => !resetSaving}
              title={`Reset ${pendingReset.title} memory rooms?`}
              description="Clears every publication state, reorder, and default override for this problem. Every room goes back to published, in the natural catalog order."
              footer={
                <>
                  <button
                    type="button"
                    className={btnCls}
                    disabled={resetSaving}
                    onClick={() => setPendingReset(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={dangerCls}
                    disabled={resetSaving || Boolean(validateMemoryRoomReason(resetReason))}
                    onClick={() => void confirmReset()}
                  >
                    {resetSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Reset to defaults
                  </button>
                </>
              }
            >
              <div className="space-y-3">
                <Field label="Operation reason" hint="3-500 characters.">
                  <input
                    className={inputCls}
                    value={resetReason}
                    maxLength={500}
                    autoFocus
                    placeholder="Why: reset to defaults"
                    disabled={resetSaving}
                    onChange={(event) => setResetReason(event.target.value)}
                  />
                </Field>
                {resetError ? (
                  <p role="alert" className="text-xs text-bad">
                    {resetError}
                  </p>
                ) : null}
              </div>
            </Dialog>
          ) : null}
          {pendingStatus ? (
            <Dialog
              open
              onClose={() => setPendingStatus(null)}
              confirmDismiss={() => !statusSaving}
              icon={STATUS_ICON[pendingStatus.to]}
              title={`${MEMORY_ROOM_STATUS_ACTION[pendingStatus.to]} ${pendingStatus.roomLabel}?`}
              description={`${pendingStatus.problem.title} — ${STATUS_CONSEQUENCE[pendingStatus.to]}`}
              footer={
                <>
                  <button
                    type="button"
                    className={btnCls}
                    disabled={statusSaving}
                    onClick={() => setPendingStatus(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={primaryBtnCls}
                    disabled={statusSaving || Boolean(validateMemoryRoomReason(statusReason))}
                    onClick={() => void confirmStatusChange()}
                  >
                    {statusSaving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BadgeCheck className="h-3.5 w-3.5" />
                    )}
                    {MEMORY_ROOM_STATUS_ACTION[pendingStatus.to]}
                  </button>
                </>
              }
            >
              <div className="space-y-3">
                <p className="text-[11px] text-ink3">
                  {MEMORY_ROOM_STATUS_LABEL[pendingStatus.from]} →{' '}
                  {MEMORY_ROOM_STATUS_LABEL[pendingStatus.to]}
                </p>
                <Field label="Operation reason" hint="3-500 characters, recorded in the audit log.">
                  <input
                    className={inputCls}
                    value={statusReason}
                    maxLength={500}
                    autoFocus
                    // `MEMORY_ROOM_STATUS_LABEL` holds STATES ("In review"), so the
                    // sentence read "Why this room is being in review". The ACTION
                    // map is the verb form.
                    placeholder={`Why: ${MEMORY_ROOM_STATUS_ACTION[pendingStatus.to].toLowerCase()}`}
                    disabled={statusSaving}
                    onChange={(event) => setStatusReason(event.target.value)}
                  />
                </Field>
                <Field
                  label="Status note (optional)"
                  hint="Stays on the room for the next operator. Never shown to learners."
                >
                  <input
                    className={inputCls}
                    value={pendingStatus.statusNote}
                    maxLength={500}
                    placeholder="What a reviewer should look at, or why it was pulled"
                    disabled={statusSaving}
                    onChange={(event) =>
                      setPendingStatus((current) =>
                        current ? { ...current, statusNote: event.target.value } : current,
                      )
                    }
                  />
                </Field>
                {statusError ? (
                  <p role="alert" className="text-xs text-bad">
                    {statusError}
                  </p>
                ) : null}
              </div>
            </Dialog>
          ) : null}
          {pendingDots ? (
            <MemoryRoomDotsDialog
              itemId={pendingDots.problem.itemId}
              problemTitle={pendingDots.problem.title}
              pluginId={pendingDots.problem.pluginId}
              room={pendingDots.room}
              roomLabel={pendingDots.label}
              canEdit={canEdit}
              canDelete={canDelete}
              onClose={() => setPendingDots(null)}
            />
          ) : null}
          {pendingRefresh ? (
            <ConfirmDialog
              open
              onClose={() => setPendingRefresh(false)}
              title="Discard unsaved memory-room changes?"
              description="Refreshing reloads the server values and discards every unsaved room edit and operation reason."
              confirmLabel="Discard and refresh"
              destructive
              onConfirm={load}
            />
          ) : null}
        </>
      }
    >
      {pageRows.length === 0 ? (
        <ContentEditorEmpty>No problems match these filters.</ContentEditorEmpty>
      ) : (
        <div className="space-y-3">
          {pageRows.map((problem) => {
            const rooms = roomsByItem.get(problem.itemId) ?? NO_ROOMS;
            const saved = savedByItem.get(problem.itemId);
            const draft = draftByItem[problem.itemId] ?? saved;
            if (!saved || !draft) return null;
            const dirty = draftStateKey(draft) !== draftStateKey(saved);
            return (
              <ProblemRoomsCard
                key={problem.itemId}
                problem={problem}
                rooms={rooms}
                draft={draft}
                dirty={dirty}
                canEdit={canEdit}
                canDelete={canDelete}
                saving={savingItem === problem.itemId}
                sensors={sensors}
                onStatusChange={requestStatusChange}
                onPlaceDots={placeDots}
                onSetDefault={setDefault}
                onMove={moveRoom}
                onDragEnd={reorderDraft}
                onReasonChange={setReason}
                onSave={saveProblem}
                onDiscard={discardDraft}
                onResetRequest={requestReset}
              />
            );
          })}
        </div>
      )}
    </ContentEditorShell>
  );
}
