import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  PERSONALIZATION,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import {
  setLearningStorageMode,
  useLearningStorageMode,
  type LearningStorageMode,
} from '@/store/user-prefs/learningStoragePrefs';
import {
  getSyncStatus,
  subscribeSyncStatus,
  type SyncStatus,
} from '@/store/persistence/sync/syncStatus';
import { useSyncActive } from '@/store/persistence/sync/syncSession';

/**
 * Where this viewer's learning (progress, notes, drafts, plans, review
 * history) is saved right now:
 * - `pending`: auth or the plan has not settled; say nothing yet.
 * - `guest`: nobody is signed in, so it lives in this browser.
 * - `device`: a signed-in account keeps it in this browser — on Free because
 *   saving to the account is Pro (`reason: 'free'`), on Pro because the
 *   learner chose to (`reason: 'chosen'`).
 * - `account`: Pro, saved to the account and synced across devices.
 */
type LearningStorageWhere = 'pending' | 'guest' | 'device' | 'account';

export interface LearningStorageState {
  where: LearningStorageWhere;
  reason: 'free' | 'chosen' | null;
  /** The plan saves learning to the account (Pro, or legacy Starter). */
  canSaveToAccount: boolean;
  /** This account's choice on this browser. */
  mode: LearningStorageMode;
  setMode: (mode: LearningStorageMode) => void;
  accountId: string | null;
  /** Sync is live for this tab (account mode, backend reachable, hydrate under way or done). */
  syncing: boolean;
  /** Worst health across the sync engines; meaningful only in `account`. */
  health: SyncStatus['health'];
  /** Impersonation is read-only: never let staff move a learner's data. */
  readOnly: boolean;
}

function useSyncHealth(): SyncStatus['health'] {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (onChange: () => void) => subscribeSyncStatus(() => onChange(), runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => getSyncStatus(runtime).health, [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => 'idle' as const);
}

export function useLearningStorage(): LearningStorageState {
  const auth = useAuthOptional();
  const saved = usePremiumFeature(PERSONALIZATION);
  const accountPresent = Boolean(auth && !auth.isAnonymous && auth.userId);
  const accountId = accountPresent ? (auth?.profile?.id ?? auth?.userId ?? null) : null;
  const mode = useLearningStorageMode(accountId);
  const syncing = useSyncActive();
  const health = useSyncHealth();
  const authPending = Boolean(auth?.loading);
  const canSaveToAccount = accountPresent && saved.allowed;
  const readOnly = Boolean(auth?.impersonating);

  const setMode = useCallback(
    (next: LearningStorageMode) => {
      if (!accountId || readOnly) return;
      setLearningStorageMode(accountId, next);
    },
    [accountId, readOnly],
  );

  return useMemo(() => {
    let where: LearningStorageWhere;
    let reason: LearningStorageState['reason'] = null;
    if (authPending) where = 'pending';
    else if (!accountPresent) where = 'guest';
    else if (!saved.resolved) where = 'pending';
    else if (!saved.allowed) {
      where = 'device';
      reason = 'free';
    } else if (mode === 'device') {
      where = 'device';
      reason = 'chosen';
    } else where = 'account';
    return {
      where,
      reason,
      canSaveToAccount,
      mode,
      setMode,
      accountId,
      syncing,
      health,
      readOnly,
    };
  }, [
    authPending,
    accountPresent,
    saved.resolved,
    saved.allowed,
    mode,
    canSaveToAccount,
    setMode,
    accountId,
    syncing,
    health,
    readOnly,
  ]);
}
