import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FeatureFlagKey } from '@/lib/featureFlags';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  fetchAdminFeatureFlags,
  flagStoreHealth,
  patchAdminFeatureFlags,
  type AdminFeatureFlagSnapshot,
} from '@admin/modules/flags/featureFlagsApi';
import { conflictRows, type ConflictRow } from './flagConflict';
import {
  buildFlagChanges,
  pruneDrafts,
  reasonError,
  revertDrafts,
  revertReason,
  stagedChanges,
  FLAG_BATCH_LIMIT,
  type FlagDraft,
  type StagedChange,
} from './flagDrafts';
import {
  auditRowTouchesFlag,
  fetchFlagHistory,
  fetchFlagHistoryEntry,
  type FlagAuditState,
} from './flagsHistoryApi';
import type { AuditRow } from '@admin/modules/dashboard/metricsApi';

export const HISTORY_PAGE_SIZE = 25;

/** A history row's `before` snapshot, read on demand for Revert. */
export type HistoryEntryState =
  | { status: 'loading' }
  | { status: 'error'; error: string; retryable: boolean }
  | { status: 'ready'; before: FlagAuditState[] };

/**
 * What a history row's Revert would do against the current snapshot.
 * `unknown` is a row whose snapshot has not been read yet — it is read on the
 * first hover, focus or click, never eagerly for the whole page.
 */
export type RevertPlan =
  | { state: 'unknown' }
  | { state: 'loading' }
  /** `retryable`: the snapshot read failed, and the next click reads it again. */
  | { state: 'unavailable'; reason: string; retryable?: boolean }
  | { state: 'ready'; count: number };

/** Ids of later loaded history rows that touched any of `keys`. */
function laterChangesTouching(
  history: readonly AuditRow[],
  entryId: number,
  keys: readonly string[],
): number[] {
  return history
    .filter((row) => row.id > entryId && keys.some((key) => auditRowTouchesFlag(row, key)))
    .map((row) => row.id)
    .sort((a, b) => a - b);
}

export function useFlagsModel() {
  const { toast } = useToast();
  const { refresh: refreshSiteConfig } = useSiteConfig();

  const [snapshot, setSnapshot] = useState<AdminFeatureFlagSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<ReadonlyMap<FeatureFlagKey, FlagDraft>>(new Map());
  const [reason, setReason] = useState('');
  const [conflicts, setConflicts] = useState<ConflictRow[] | null>(null);
  // A 409 whose re-read failed: the snapshot is known stale, so Publish is held
  // and Refresh (normally locked behind drafts) retries the re-base.
  const [conflictUnresolved, setConflictUnresolved] = useState(false);
  const [saveNote, setSaveNote] = useState('');

  const [history, setHistory] = useState<AuditRow[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyStart, setHistoryStart] = useState(0);
  const [historyRetryStart, setHistoryRetryStart] = useState(0);
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyEntries, setHistoryEntries] = useState<ReadonlyMap<number, HistoryEntryState>>(
    new Map(),
  );
  const entryRequestsRef = useRef(new Map<number, Promise<HistoryEntryState>>());
  // Per staged key: which history change put it there, for the staged rows.
  const [revertNotes, setRevertNotes] = useState<ReadonlyMap<FeatureFlagKey, string>>(new Map());

  // One flag guarding every async setState: this module is opened during an
  // incident, so a request in flight when the operator navigates away must not
  // resurrect state on an unmounted tree.
  const aliveRef = useRef(true);
  const loadRequestRef = useRef(0);
  const historyRequestRef = useRef(0);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  /**
   * Adopt a newer server snapshot and re-base the drafts on it.
   *
   * A draft only means something relative to the snapshot it was made against.
   * Replacing the snapshot without re-basing left drafts that `stagedChanges`
   * no longer reports but the map still holds — armed, invisible, and waiting
   * for the snapshot to move again. Every replacement goes through here.
   */
  const applySnapshot = useCallback((next: AdminFeatureFlagSnapshot) => {
    setSnapshot(next);
    setDrafts((previous) => pruneDrafts(next.flags, previous));
  }, []);

  const load = useCallback(async () => {
    const request = ++loadRequestRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = await fetchAdminFeatureFlags();
      if (!aliveRef.current || request !== loadRequestRef.current) return;
      if (result.ok) applySnapshot(result.data);
      else setLoadError(result.error || 'Feature flags could not be loaded.');
    } catch (loadFailure) {
      if (!aliveRef.current || request !== loadRequestRef.current) return;
      setLoadError(
        loadFailure instanceof Error ? loadFailure.message : 'Feature flags could not be loaded.',
      );
    } finally {
      if (aliveRef.current && request === loadRequestRef.current) setLoading(false);
    }
  }, [applySnapshot]);

  const loadHistory = useCallback(async (start: number) => {
    const request = ++historyRequestRef.current;
    setHistoryRetryStart(start);
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await fetchFlagHistory(start, HISTORY_PAGE_SIZE);
      if (!aliveRef.current || request !== historyRequestRef.current) return;
      if (result.ok) {
        setHistory(result.data.rows);
        setHistoryTotal(result.data.total);
        setHistoryStart(start);
      } else {
        setHistoryError(result.error || 'Change history could not be loaded.');
      }
    } catch (loadFailure) {
      if (!aliveRef.current || request !== historyRequestRef.current) return;
      setHistoryError(
        loadFailure instanceof Error ? loadFailure.message : 'Change history could not be loaded.',
      );
    } finally {
      if (aliveRef.current && request === historyRequestRef.current) setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Its own request: a failing audit read must never take down the switches an
  // operator opened this module to reach.
  useEffect(() => {
    void loadHistory(0);
  }, [loadHistory]);

  const states = useMemo(() => snapshot?.flags ?? [], [snapshot]);
  const staged = useMemo<StagedChange[]>(() => stagedChanges(states, drafts), [states, drafts]);

  // The reason belongs to the staged list, and the list can empty without the
  // operator touching anything — a conflict re-read or a refresh prunes the last
  // draft. A reason that outlived its batch would be attached to whatever the
  // operator staged next, minutes later and about something else.
  useEffect(() => {
    if (staged.length === 0 && reason !== '') setReason('');
  }, [staged.length, reason]);

  const reasonProblem = staged.length > 0 ? reasonError(reason) : null;
  const overBatchLimit = staged.length > FLAG_BATCH_LIMIT;
  // Publishing gates on `storeAvailable` alone, deliberately: it is the
  // availability the server already resolved every fail-closed flag against.
  // A degraded read is a staleness warning, not a lockout.
  const storeReady = snapshot?.storeAvailable === true;
  // The PATCH route needs `manage`; a view grant reads the flags and history only.
  const canManage = useAdminModulePermission('flags', 'manage');
  const editable = storeReady && canManage;
  const storeHealth = flagStoreHealth(snapshot);
  const unresolvedConflicts = conflicts?.length ?? 0;
  const canPublish =
    staged.length > 0 &&
    !saving &&
    !loading &&
    editable &&
    !reasonProblem &&
    !overBatchLimit &&
    // The conflict panel tells the operator to decide about each key, so the
    // Publish button must not stay live behind it. The drafts are already
    // re-based against the fresh snapshot, so this is about being shown what
    // moved, not about the write being unsafe.
    unresolvedConflicts === 0 &&
    !conflictUnresolved;

  const setDraft = useCallback(
    (key: FeatureFlagKey, draft: FlagDraft | null) => {
      setDrafts((previous) => {
        const next = new Map(previous);
        if (draft === null) next.delete(key);
        else next.set(key, draft);
        // The same predicate every snapshot replacement runs: a draft that is
        // not a change is dropped rather than stored, because `stagedChanges`
        // would hide it while the map kept it armed.
        return pruneDrafts(states, next);
      });
    },
    [states],
  );

  /**
   * Reads one entry's `before` snapshot, once. Only a manager can revert, so a
   * view-only operator never sends these reads at all. A transient failure is
   * forgotten so the next hover retries it.
   */
  const loadEntry = useCallback(
    (entryId: number): Promise<HistoryEntryState> | null => {
      if (!canManage) return null;
      const known = entryRequestsRef.current.get(entryId);
      if (known) return known;
      setHistoryEntries((previous) => new Map(previous).set(entryId, { status: 'loading' }));
      const request = (async (): Promise<HistoryEntryState> => {
        let entry: HistoryEntryState;
        try {
          const result = await fetchFlagHistoryEntry(entryId);
          entry = result.ok
            ? { status: 'ready', before: result.data.before }
            : { status: 'error', error: result.error, retryable: result.transient };
        } catch (failure) {
          entry = {
            status: 'error',
            error: failure instanceof Error ? failure.message : 'Change could not be read.',
            retryable: true,
          };
        }
        // A missing or malformed entry will read the same way again; keep it.
        if (entry.status === 'error' && entry.retryable) entryRequestsRef.current.delete(entryId);
        if (aliveRef.current) {
          setHistoryEntries((previous) => new Map(previous).set(entryId, entry));
        }
        return entry;
      })();
      entryRequestsRef.current.set(entryId, request);
      return request;
    },
    [canManage],
  );

  const planFor = useCallback(
    (entry: HistoryEntryState | undefined): RevertPlan => {
      if (!canManage) {
        return { state: 'unavailable', reason: 'Reverting needs manage access to Feature Flags.' };
      }
      if (!entry) return { state: 'unknown' };
      if (entry.status === 'loading') return { state: 'loading' };
      if (entry.status === 'error') {
        return { state: 'unavailable', reason: entry.error, retryable: entry.retryable };
      }
      if (entry.before.length === 0) {
        return { state: 'unavailable', reason: 'No snapshot recorded for this change.' };
      }
      const count = revertDrafts(states, entry.before).size;
      return count === 0
        ? {
            state: 'unavailable',
            reason: 'Every flag in this change is already at its previous value.',
          }
        : { state: 'ready', count };
    },
    [canManage, states],
  );

  const revertPlan = useCallback(
    (entryId: number): RevertPlan => planFor(historyEntries.get(entryId)),
    [historyEntries, planFor],
  );

  /** Hover/focus warm-up so the button can say what it will do before a click. */
  const prepareRevert = useCallback(
    (entryId: number) => {
      void loadEntry(entryId);
    },
    [loadEntry],
  );

  /**
   * Stages the values an entry found into the ordinary batch — nothing is
   * written until the operator reviews the staged list and publishes, with the
   * reason pre-filled and still required. Reads the snapshot first when the
   * click is the first touch.
   */
  const stageRevert = useCallback(
    async (entryId: number): Promise<number> => {
      if (!editable) return 0;
      const entry = await loadEntry(entryId);
      if (!entry || !aliveRef.current) return 0;
      const plan = planFor(entry);
      if (plan.state !== 'ready' || entry.status !== 'ready') {
        if (plan.state === 'unavailable') toast(plan.reason, 'info');
        return 0;
      }
      const reverts = revertDrafts(states, entry.before);
      const keys = [...reverts.keys()];
      const later = laterChangesTouching(history, entryId, keys);
      const alsoUndoes = later.length
        ? ` — also undoes change${later.length === 1 ? '' : 's'} ${later.map((id) => `#${id}`).join(', ')}`
        : '';
      setDrafts((previous) => pruneDrafts(states, new Map([...previous, ...reverts])));
      setReason((current) => revertReason(current, entryId));
      setRevertNotes((previous) => {
        const next = new Map(previous);
        for (const key of keys) {
          const touched = laterChangesTouching(history, entryId, [key]);
          next.set(
            key,
            `Reverts #${entryId}${touched.length ? ` · also undoes ${touched.map((id) => `#${id}`).join(', ')}` : ''}`,
          );
        }
        return next;
      });
      toast(
        `Staged a revert of change #${entryId} (${reverts.size} flag${reverts.size === 1 ? '' : 's'})${alsoUndoes} — review and publish`,
        'info',
      );
      return reverts.size;
    },
    [editable, history, loadEntry, planFor, states, toast],
  );

  // A note only describes a draft that is still staged.
  const stagedRevertNotes = useMemo(() => {
    const out = new Map<FeatureFlagKey, string>();
    for (const [key, note] of revertNotes) if (drafts.has(key)) out.set(key, note);
    return out;
  }, [drafts, revertNotes]);

  const discard = useCallback(() => {
    setDrafts(new Map());
    setRevertNotes(new Map());
    setReason('');
    setConflicts(null);
    setConflictUnresolved(false);
    setSaveNote('');
  }, []);

  /**
   * `conflict` is distinct from `failed` because the two want different UI: an
   * ordinary error belongs in the confirm dialog, where the click happened,
   * while a conflict has to hand the operator back to the panel listing what
   * moved — which is behind that dialog.
   */
  // Conflicts are diffed against the drafts as they were, so the panel can
  // still say "they already made the change you staged" — but the stored map is
  // re-based, so acknowledging that row leaves nothing behind.
  const rebaseAfterConflict = useCallback(async (): Promise<boolean> => {
    let fresh: Awaited<ReturnType<typeof fetchAdminFeatureFlags>>;
    try {
      fresh = await fetchAdminFeatureFlags();
    } catch {
      if (aliveRef.current) setConflictUnresolved(true);
      return false;
    }
    if (!aliveRef.current) return false;
    if (!fresh.ok) {
      setConflictUnresolved(true);
      return false;
    }
    setConflicts(conflictRows(states, fresh.data.flags, drafts));
    applySnapshot(fresh.data);
    setConflictUnresolved(false);
    return true;
  }, [applySnapshot, drafts, states]);

  const retryConflictRebase = useCallback(async () => {
    if (await rebaseAfterConflict()) setSaveNote('');
  }, [rebaseAfterConflict]);

  const publish = useCallback(async (): Promise<'published' | 'conflict' | 'failed'> => {
    if (!snapshot || !canPublish) return 'failed';
    setSaving(true);
    setSaveNote('');
    try {
      const result = await patchAdminFeatureFlags(reason.trim(), buildFlagChanges(states, staged));
      if (!aliveRef.current) return 'failed';
      if (result.ok) {
        setSnapshot(result.data);
        setDrafts(new Map());
        setRevertNotes(new Map());
        setReason('');
        setConflicts(null);
        // The toast says it worked. saveNote renders as a red alert and would
        // greet the next publish dialog as if this one had failed.
        setSaveNote('');
        toast(`${staged.length} flag change${staged.length === 1 ? '' : 's'} published`, 'good');
        void refreshSiteConfig();
        void loadHistory(0);
        return 'published';
      }
      if (result.status === 409) {
        // Nothing was written — the handler runs the whole batch in one
        // transaction and rolls back on the first version mismatch. So every
        // draft survives; they only need re-basing against what is there now.
        if (await rebaseAfterConflict()) {
          if (!aliveRef.current) return 'failed';
          setSaveNote(result.error);
          toast('Someone else changed these flags — nothing was published.', 'bad');
          return 'conflict';
        }
        if (!aliveRef.current) return 'failed';
      }
      setSaveNote(result.error);
      toast(result.error, 'bad');
      return 'failed';
    } finally {
      if (aliveRef.current) setSaving(false);
    }
  }, [
    canPublish,
    loadHistory,
    reason,
    rebaseAfterConflict,
    refreshSiteConfig,
    snapshot,
    staged,
    states,
    toast,
  ]);

  /**
   * Keep this console's intent for one conflicted key.
   *
   * No re-basing of versions to do here: `publish` already replaced the snapshot
   * with the fresh one, so the next `buildFlagChanges` reads the new
   * `expectedVersion`. The prune is the part that used to be missing — if the
   * other operator already made this exact change, keeping "mine" must drop the
   * draft outright rather than acknowledge the row and leave it armed.
   */
  const keepMine = useCallback(
    (key: FeatureFlagKey) => {
      setConflicts((previous) => previous?.filter((row) => row.key !== key) ?? null);
      setDrafts((previous) => pruneDrafts(states, previous));
    },
    [states],
  );

  const takeTheirs = useCallback(
    (key: FeatureFlagKey) => {
      setDraft(key, null);
      setConflicts((previous) => previous?.filter((row) => row.key !== key) ?? null);
    },
    [setDraft],
  );

  const keepAllMine = useCallback(() => {
    setConflicts(null);
    setDrafts((previous) => pruneDrafts(states, previous));
  }, [states]);

  const takeAllTheirs = useCallback(() => {
    setDrafts((previous) => {
      const next = new Map(previous);
      for (const row of conflicts ?? []) next.delete(row.key);
      return next;
    });
    setConflicts(null);
  }, [conflicts]);

  return {
    snapshot,
    states,
    loading,
    loadError,
    saving,
    saveNote,
    drafts,
    setDraft,
    staged,
    reason,
    setReason,
    reasonProblem,
    overBatchLimit,
    storeReady,
    canManage,
    editable,
    storeHealth,
    canPublish,
    conflicts,
    unresolvedConflicts,
    keepMine,
    takeTheirs,
    keepAllMine,
    takeAllTheirs,
    discard,
    publish,
    reload: load,
    conflictUnresolved,
    retryConflictRebase,
    history,
    historyTotal,
    historyStart,
    historyRetryStart,
    historyError,
    historyLoading,
    loadHistory,
    revertPlan,
    prepareRevert,
    stageRevert,
    revertNotes: stagedRevertNotes,
  };
}
