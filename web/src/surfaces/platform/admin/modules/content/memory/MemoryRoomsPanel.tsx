import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type DragEndEvent } from '@dnd-kit/core';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pullAdminCatalogShared } from '../contentSelection';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { applyMutationResult, mutationErrorMessage } from '@admin/lib/mutationResult';
import { useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { reorderIds } from '@/lib/dnd';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import {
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
  buildProblemDraft,
  cloneDraft,
  draftStateKey,
  rebaseDraft,
  renumber,
  roomLabel,
  type AdminRoomProblem,
  type ProblemDraft,
  type RoomOverrideDraft,
} from './memoryRoomDraft';
import {
  buildManagedMemoryRoomsIndex,
  computeMemoryRoomStatusTotals,
  patchRoomDraftStatus,
} from './memoryRoomsIndex';
import {
  ContentEditorEmpty,
  ContentEditorLoadFailure,
  ContentEditorLoading,
  ContentEditorPagerBar,
  ContentEditorShell,
  editorFailureMessage,
} from '../contentEditorChrome';
import { NO_ROOMS, ProblemRoomsCard, useRoomSensors } from './MemoryRoomCards';
import {
  MemoryRoomsDialogs,
  type PendingDotPlacement,
  type PendingStatusChange,
} from './MemoryRoomsDialogs';
import { MemoryRoomsToolbar } from './MemoryRoomsToolbar';

const PAGE_SIZE = 8;

export function MemoryRoomsPanel() {
  const runtime = useAppRuntime();
  const { toast } = useToast();
  const canEdit = useAdminPermission('content', 'edit');
  const canDelete = useAdminPermission('content', 'delete');
  const request = useLatestRequest();
  const sensors = useRoomSensors();

  const [problems, setProblems] = useState<AdminRoomProblem[] | null>(null);
  const [roomsByItem, setRoomsByItem] = useState<Map<string, readonly ProblemMemoryRoom[]>>(
    new Map(),
  );
  const [savedByItem, setSavedByItem] = useState<Map<string, ProblemDraft>>(new Map());
  const [draftByItem, setDraftByItem] = useState<Record<string, ProblemDraft>>({});
  const draftByItemRef = useRef(draftByItem);
  draftByItemRef.current = draftByItem;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<MemoryRoomPublishStatus | ''>('');
  const [savingItems, setSavingItems] = useState<ReadonlySet<string>>(() => new Set());
  const savingItemsRef = useRef<Set<string>>(new Set());
  const statusSavingRef = useRef(false);
  const resetSavingRef = useRef(false);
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
        pullAdminCatalogShared(runtime, { reuseSettled: true }),
      ]);
      if (!request.isLatest(id)) return;
      if (!courses) throw new Error('Content catalog is unavailable');

      const {
        managedProblems,
        roomsByItem: nextRoomsByItem,
        savedByItem: nextSavedByItem,
      } = buildManagedMemoryRoomsIndex(courses, overrideRows);

      setProblems(managedProblems);
      setRoomsByItem(nextRoomsByItem);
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
  }, [request, runtime]);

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

  const { statusTotals, countsByItem } = useMemo(
    () => computeMemoryRoomStatusTotals(savedByItem),
    [savedByItem],
  );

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

  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1));
  const pageRows = useMemo(
    () => filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    [filtered, currentPage],
  );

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
        statusNote: to === 'published' ? '' : (current.statusNote ?? ''),
      });
    },
    [savedByItem],
  );

  const absorbStatusChange = useCallback((itemId: string, override: AdminMemoryRoomOverride) => {
    setSavedByItem((prev) => {
      const saved = prev.get(itemId);
      return saved ? new Map(prev).set(itemId, patchRoomDraftStatus(saved, override)) : prev;
    });
    setDraftByItem((prev) => {
      const draft = prev[itemId];
      return draft ? { ...prev, [itemId]: patchRoomDraftStatus(draft, override) } : prev;
    });
  }, []);

  const confirmStatusChange = useCallback(async () => {
    if (!pendingStatus || statusSavingRef.current) return;
    const reasonIssue = validateMemoryRoomReason(statusReason);
    if (reasonIssue) {
      setStatusError(reasonIssue);
      return;
    }
    const target = pendingStatus;
    statusSavingRef.current = true;
    setStatusSaving(true);
    setStatusError('');
    try {
      const note = target.statusNote.trim();
      const res = await setAdminMemoryRoomPublishStatus(target.problem.itemId, target.roomId, {
        publishStatus: target.to,
        statusNote: note ? note : null,
        reason: statusReason.trim(),
        expectedVersion: target.expectedVersion,
      });
      if (!res.ok) {
        setStatusError(mutationErrorMessage(res));
        return;
      }
      absorbStatusChange(target.problem.itemId, res.data.override);
      toast(`${target.roomLabel} — ${MEMORY_ROOM_STATUS_LABEL[target.to].toLowerCase()}`, 'good');
      setPendingStatus((current) =>
        current &&
        current.problem.itemId === target.problem.itemId &&
        current.roomId === target.roomId
          ? null
          : current,
      );
    } catch (changeError) {
      setStatusError(editorFailureMessage(changeError, 'Status change failed'));
    } finally {
      statusSavingRef.current = false;
      setStatusSaving(false);
    }
  }, [pendingStatus, statusReason, absorbStatusChange, toast]);

  const setDefault = useCallback(
    (itemId: string, roomId: string) => {
      updateDraft(itemId, (draft) => {
        const target = draft.rooms[roomId];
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

      if (savingItemsRef.current.has(problem.itemId)) return;
      savingItemsRef.current.add(problem.itemId);
      setSavingItems(new Set(savingItemsRef.current));
      try {
        const res = await saveAdminMemoryRoomOverrides(problem.itemId, writes, draft.reason.trim());
        applyMutationResult(res, toast, {
          successMessage: `${problem.title} memory rooms saved`,
          onSuccess: (data) => {
            const rooms = roomsByItem.get(problem.itemId) ?? [];
            const overridesForItem = new Map(data.overrides.map((row) => [row.roomId, row]));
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
        savingItemsRef.current.delete(problem.itemId);
        setSavingItems(new Set(savingItemsRef.current));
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
    if (!pendingReset || resetSavingRef.current) return;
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
    resetSavingRef.current = true;
    setResetSaving(true);
    setResetError('');
    try {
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
      const nextSaved = buildProblemDraft(rooms, emptyOverrides);
      setSavedByItem((prev) => new Map(prev).set(problem.itemId, nextSaved));
      setDraftByItem((prev) => ({ ...prev, [problem.itemId]: cloneDraft(nextSaved) }));
      toast(`${problem.title} memory rooms reset to defaults`, 'good');
      setPendingReset((current) => (current?.itemId === problem.itemId ? null : current));
    } catch (resetFailure) {
      setResetError(editorFailureMessage(resetFailure, 'Reset failed'));
    } finally {
      resetSavingRef.current = false;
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
        <MemoryRoomsToolbar
          error={error}
          query={query}
          onQueryChange={setQuery}
          topic={topic}
          onTopicChange={setTopic}
          topics={topics}
          refreshing={refreshing}
          onRefresh={() => {
            if (hasUnsavedDrafts) setPendingRefresh(true);
            else void load();
          }}
          status={status}
          onToggleStatus={(value) => setStatus((current) => (current === value ? '' : value))}
          statusTotals={statusTotals}
          canEdit={canEdit}
        />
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
        <MemoryRoomsDialogs
          pendingReset={pendingReset}
          resetReason={resetReason}
          resetSaving={resetSaving}
          resetError={resetError}
          onResetReasonChange={setResetReason}
          onCancelReset={() => setPendingReset(null)}
          onConfirmReset={() => void confirmReset()}
          pendingStatus={pendingStatus}
          statusReason={statusReason}
          statusSaving={statusSaving}
          statusError={statusError}
          onStatusReasonChange={setStatusReason}
          onStatusNoteChange={(statusNote) =>
            setPendingStatus((current) => (current ? { ...current, statusNote } : current))
          }
          onCancelStatus={() => setPendingStatus(null)}
          onConfirmStatus={() => void confirmStatusChange()}
          pendingDots={pendingDots}
          canEdit={canEdit}
          canDelete={canDelete}
          onCloseDots={() => setPendingDots(null)}
          pendingRefresh={pendingRefresh}
          onCancelRefresh={() => setPendingRefresh(false)}
          onConfirmRefresh={load}
        />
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
                saving={savingItems.has(problem.itemId)}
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
