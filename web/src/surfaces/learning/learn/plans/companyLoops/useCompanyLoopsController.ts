import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentAccountSession } from '@/lib/session/accountSession';
import { useAuthOptional } from '@/platform/session/authContext';
import { accountStandingKey } from '@/platform/session/accountStanding';
import {
  saveCompanyLoopProgress,
  type CompanyInterviewPlaybook,
  type CompanyLoopLevel,
  type CompanyLoopProgress,
  type CompanyLoopsPayload,
} from '@/platform/api/companyLoopsApi';
import { companyLoopsQuery } from '@/platform/api/queries/companyLoopsQueries';
import {
  cancelAccountQuery,
  coalesceAccountTask,
  invalidateAccountQueries,
  readAccountQueryData,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { COMPANY_LOOPS, usePremiumFeature } from '../../premium/premiumFeatures';
import {
  createSaveQueue,
  mergeNotes,
  useAccountSave,
  type AccountSaveStatus,
  type SaveQueue,
} from '../../tech/accountSaveMode';
import { useViewerCopy } from '../../tech/useViewerCopy';
import {
  claimGuestCompanyLoopCopy,
  companyLoopCopyKey,
  MAX_LOOP_NOTE_CHARS,
  mergeCompanyLoopProgress,
  readCompanyLoopCopy,
  sameCompanyLoopProgress,
  sendableProgress,
  writeCompanyLoopCopy,
  type CompanyLoopDeviceCopy,
} from './companyLoopDeviceCopy';

export interface CompanyLoopsController {
  readonly viewerScope: string;
  readonly playbooks: readonly CompanyInterviewPlaybook[];
  readonly loading: boolean;
  readonly error: boolean;
  readonly refetch: () => void;
  readonly hasProLoops: boolean;
  /** Progress reaches the account: its saved state is loaded and nothing is left unsent. */
  readonly canSyncCloud: boolean;
  readonly saveStatus: AccountSaveStatus;
  /** Re-reads the plan or the saved state, then sends what is still on this device. */
  readonly retrySave: () => Promise<void>;
  readonly signedIn: boolean;
  readonly progressFor: (companyId: string) => CompanyLoopProgress | undefined;
  readonly setTargetLevel: (companyId: string, level: CompanyLoopLevel) => void;
  readonly toggleRoundCompleted: (
    companyId: string,
    roundId: string,
    activeLevel: CompanyLoopLevel,
  ) => void;
  /** `baseNotes` is the text the edit started from, so notes loaded meanwhile are kept. */
  readonly saveNotes: (
    companyId: string,
    notes: string,
    activeLevel: CompanyLoopLevel,
    baseNotes?: string,
  ) => void;
}

const COPY_STORE = {
  key: companyLoopCopyKey,
  read: readCompanyLoopCopy,
  write: writeCompanyLoopCopy,
};

function withProgress(payload: CompanyLoopsPayload, row: CompanyLoopProgress): CompanyLoopsPayload {
  return { ...payload, progress: { ...payload.progress, [row.companyId]: row } };
}

function putRow(
  copy: CompanyLoopDeviceCopy,
  companyId: string,
  row: CompanyLoopProgress | null,
): CompanyLoopDeviceCopy {
  const next = { ...copy };
  if (row) next[companyId] = row;
  else delete next[companyId];
  return next;
}

function sendProgress(row: CompanyLoopProgress) {
  return saveCompanyLoopProgress(row.companyId, {
    targetLevel: row.targetLevel,
    completedRoundIds: row.completedRoundIds,
    notes: row.notes,
  });
}

/** What a device row still holds after `saved` took in everything it could. */
function remainder(
  saved: CompanyLoopProgress | undefined,
  device: CompanyLoopProgress,
  playbook: CompanyInterviewPlaybook,
  hasProLoops: boolean,
): CompanyLoopProgress | null {
  const { leftover } = mergeCompanyLoopProgress(saved, device);
  const { lockedRoundIds } = sendableProgress(device, playbook, hasProLoops);
  if (!leftover && lockedRoundIds.length === 0) return null;
  return {
    ...device,
    targetLevel: 'junior',
    completedRoundIds: lockedRoundIds,
    notes: leftover?.notes ?? '',
  };
}

/**
 * Company playbooks plus the viewer's loop progress. Where progress lives
 * follows the same rule as the Tech Hub (`useTechPrepController`): the device
 * for guests, Free learners and device-only accounts; the account once its
 * saved progress has loaded, with device work merged up first.
 */
export function useCompanyLoopsController(options?: { enabled?: boolean }): CompanyLoopsController {
  const enabled = options?.enabled ?? true;
  const auth = useAuthOptional();
  const account = useAccountSave();
  const { mode, accountId, signedIn, viewerKey, viewerScope, sessionReady, canAdopt, recheckPlan } =
    account;
  const loopsGate = usePremiumFeature(COMPANY_LOOPS);
  const standingKey = accountStandingKey(auth?.profile ?? null);
  const savesToAccount = mode === 'account';

  // Keyed on the mode too: an answer read as Free carries no progress, and must
  // not pass for an account with nothing saved once the plan is confirmed.
  const query = useMemo(
    () =>
      enabled && mode !== 'checking'
        ? companyLoopsQuery(savesToAccount ? `${standingKey}:account` : standingKey)
        : null,
    [enabled, mode, savesToAccount, standingKey],
  );
  const { data, isLoading, isError, refetch } = useAccountQuery(query);
  const ready = savesToAccount && sessionReady && data !== undefined;

  const { local, updateLocal, refreshLocal, syncRequest, requestSync } = useViewerCopy(
    viewerKey,
    COPY_STORE,
  );

  // Authoritative server entitlement wins once the payload has loaded.
  const hasProLoops = data !== undefined ? data.hasProLoops : signedIn && loopsGate.allowed;

  const [unsent, setUnsent] = useState<{ viewerScope: string; kind: 'unsent' | 'overflow' } | null>(
    null,
  );
  const queueRef = useRef<SaveQueue | null>(null);
  queueRef.current ??= createSaveQueue();
  const queue = queueRef.current;

  const patchSaved = useCallback(
    (identity: string, row: CompanyLoopProgress) => {
      const payload = query ? readAccountQueryData(query) : undefined;
      if (query && payload) setAccountQueryData(identity, query, withProgress(payload, row));
    },
    [query],
  );

  const uploadDeviceCopy = useCallback(async () => {
    const identity = currentAccountSession().identity;
    const departed = () => identity !== currentAccountSession().identity;
    const left: { kind: 'unsent' | 'overflow' | null } = { kind: null };
    for (const companyId of Object.keys(readCompanyLoopCopy(viewerKey))) {
      if (departed()) return;
      const done = await queue.run(companyId, async () => {
        const device = readCompanyLoopCopy(viewerKey)[companyId];
        const payload = query ? readAccountQueryData(query) : undefined;
        const playbook = payload?.playbooks.find((item) => item.companyId === companyId);
        if (departed() || !payload || !device || !playbook) return;
        const saved = payload.progress[companyId];
        const { progress } = sendableProgress(
          mergeCompanyLoopProgress(saved, device).progress,
          playbook,
          payload.hasProLoops,
        );
        const rest = remainder(saved, device, playbook, payload.hasProLoops);
        const newest = queue.watch(companyId);
        if (!sameCompanyLoopProgress(saved, progress)) {
          const res = await sendProgress(progress);
          if (departed()) return;
          if (!res.ok || !res.data) {
            left.kind = 'unsent';
            return;
          }
          if (newest()) patchSaved(identity, res.data.progress);
        }
        if (rest?.notes) left.kind ??= 'overflow';
        updateLocal((copy) =>
          JSON.stringify(copy[companyId]) === JSON.stringify(device)
            ? putRow(copy, companyId, rest)
            : copy,
        );
      });
      if (!done) left.kind = 'unsent';
    }
    if (departed()) return;
    setUnsent(left.kind ? { viewerScope, kind: left.kind } : null);
  }, [patchSaved, query, queue, updateLocal, viewerKey, viewerScope]);

  useEffect(() => {
    if (!accountId || !canAdopt || (mode !== 'device' && mode !== 'account')) return;
    if (claimGuestCompanyLoopCopy(viewerKey)) refreshLocal();
    if (!ready) return;
    coalesceAccountTask(accountId, ['learning', 'company-loops-upload'], uploadDeviceCopy, () => {
      refreshLocal();
      requestSync();
    });
  }, [
    accountId,
    canAdopt,
    mode,
    ready,
    refreshLocal,
    requestSync,
    syncRequest,
    uploadDeviceCopy,
    viewerKey,
  ]);

  // Leaving the account plan stops the server from returning saved progress, so
  // what it returned earlier in this session stays usable on the device.
  const lastSaved = useRef<{ viewerKey: string; progress: CompanyLoopDeviceCopy } | null>(null);
  useEffect(() => {
    if (ready && data) {
      lastSaved.current = { viewerKey, progress: data.progress };
      return;
    }
    const last = lastSaved.current;
    if (last && last.viewerKey !== viewerKey) lastSaved.current = null;
    else if (last && mode === 'device') {
      lastSaved.current = null;
      updateLocal((copy) => {
        const next = { ...copy };
        for (const [companyId, row] of Object.entries(last.progress)) {
          const own = copy[companyId];
          next[companyId] = own ? mergeCompanyLoopProgress(row, own, Infinity).progress : row;
        }
        return next;
      });
    }
  }, [data, mode, ready, updateLocal, viewerKey]);

  // Work still on the device shows over the loaded progress until it is merged.
  const progressFor = useCallback(
    (companyId: string): CompanyLoopProgress | undefined => {
      const own = local[companyId];
      const saved = ready ? data?.progress[companyId] : undefined;
      return own ? mergeCompanyLoopProgress(saved, own).progress : saved;
    },
    [data, local, ready],
  );

  const persistProgress = useCallback(
    (row: CompanyLoopProgress) => {
      const { companyId } = row;
      const playbook = data?.playbooks.find((item) => item.companyId === companyId);
      if (!ready || !playbook) {
        const kept = local[companyId]?.completedRoundIds ?? [];
        const sendable = playbook ? sendableProgress(row, playbook, hasProLoops) : null;
        // Rounds finished while on Pro stay recorded; they are only locked now.
        const next = sendable
          ? {
              ...sendable.progress,
              completedRoundIds: [
                ...sendable.progress.completedRoundIds,
                ...sendable.lockedRoundIds.filter((id) => kept.includes(id)),
              ],
            }
          : { ...row, targetLevel: hasProLoops ? row.targetLevel : ('junior' as const) };
        updateLocal((copy) => putRow(copy, companyId, next));
        return;
      }

      const next = sendableProgress(row, playbook, hasProLoops).progress;
      const identity = currentAccountSession().identity;
      const before = data?.progress[companyId];
      const newest = queue.supersede(companyId);
      if (query) void cancelAccountQuery(identity, query);
      patchSaved(identity, next);
      void queue.run(companyId, async () => {
        if (identity !== currentAccountSession().identity) return;
        const res = await sendProgress(next);
        if (identity !== currentAccountSession().identity) return;
        if (!res.ok || !res.data) {
          if (newest()) updateLocal((copy) => putRow(copy, companyId, next));
          setUnsent({ viewerScope, kind: 'unsent' });
          void invalidateAccountQueries(['learning', 'company-loops']);
          return;
        }
        if (newest()) patchSaved(identity, res.data.progress);
        // The save carried the merged row, so only what never fitted stays here.
        updateLocal((copy) => {
          const own = copy[companyId];
          return own
            ? putRow(copy, companyId, remainder(before ?? next, own, playbook, hasProLoops))
            : copy;
        });
      });
    },
    [data, hasProLoops, local, patchSaved, query, queue, ready, updateLocal, viewerScope],
  );

  const setTargetLevel = useCallback(
    (companyId: string, level: CompanyLoopLevel) => {
      if ((level === 'mid' || level === 'senior') && !hasProLoops) return;
      const existing = progressFor(companyId);
      persistProgress({
        companyId,
        targetLevel: level,
        completedRoundIds: existing?.completedRoundIds ?? [],
        notes: existing?.notes ?? '',
        updatedAt: new Date().toISOString(),
      });
    },
    [hasProLoops, persistProgress, progressFor],
  );

  const toggleRoundCompleted = useCallback(
    (companyId: string, roundId: string, activeLevel: CompanyLoopLevel) => {
      if ((activeLevel === 'mid' || activeLevel === 'senior') && !hasProLoops) return;
      const existing = progressFor(companyId);
      const current = existing?.completedRoundIds ?? [];
      const nextIds = current.includes(roundId)
        ? current.filter((id) => id !== roundId)
        : [...current, roundId];
      persistProgress({
        companyId,
        targetLevel: hasProLoops ? activeLevel : 'junior',
        completedRoundIds: nextIds,
        notes: existing?.notes ?? '',
        updatedAt: new Date().toISOString(),
      });
    },
    [hasProLoops, persistProgress, progressFor],
  );

  const saveNotes = useCallback(
    (companyId: string, notes: string, activeLevel: CompanyLoopLevel, baseNotes?: string) => {
      const existing = progressFor(companyId);
      const current = existing?.notes ?? '';
      const row: CompanyLoopProgress = {
        companyId,
        targetLevel: hasProLoops ? (existing?.targetLevel ?? activeLevel) : 'junior',
        completedRoundIds: existing?.completedRoundIds ?? [],
        notes,
        updatedAt: new Date().toISOString(),
      };
      if (baseNotes === undefined || baseNotes === current) {
        persistProgress(row);
        return;
      }
      const merged = mergeNotes(current, notes, MAX_LOOP_NOTE_CHARS);
      if (merged !== null) {
        persistProgress({ ...row, notes: merged });
        return;
      }
      updateLocal((copy) => putRow(copy, companyId, row));
      setUnsent({ viewerScope, kind: 'overflow' });
    },
    [hasProLoops, persistProgress, progressFor, updateLocal, viewerScope],
  );

  const retrySave = useCallback(async () => {
    if (mode !== 'account') {
      await recheckPlan();
      return;
    }
    const result = await refetch();
    if (result.isSuccess) requestSync();
  }, [mode, recheckPlan, refetch, requestSync]);

  let saveStatus: AccountSaveStatus = 'device';
  if (mode === 'checking') saveStatus = 'loading';
  else if (mode === 'unconfirmed') saveStatus = 'unconfirmed';
  else if (savesToAccount && !ready) saveStatus = isError ? 'error' : 'loading';
  else if (savesToAccount) {
    saveStatus = unsent?.viewerScope === viewerScope ? unsent.kind : 'saved';
  }

  return {
    viewerScope,
    playbooks: data?.playbooks ?? [],
    loading: isLoading || (enabled && mode === 'checking'),
    error: isError,
    refetch: () => void refetch(),
    hasProLoops,
    canSyncCloud: saveStatus === 'saved',
    saveStatus,
    retrySave,
    signedIn,
    progressFor,
    setTargetLevel,
    toggleRoundCompleted,
    saveNotes,
  };
}
