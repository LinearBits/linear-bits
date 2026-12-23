import { useEffect, useRef } from 'react';
import { useToast } from '@linearbits/shared/ui/toast';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuth } from '@/platform/session/authContext';
import {
  PERSONALIZATION,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import { isArcadeConfigured, replayOversizedUnloadFlushes } from '@/platform/api/platformClient';
import {
  clearLearningEventQueue,
  learningEventQueueScope,
  resumeLearningEventFlush,
  setLearningEventQueueScope,
  transferLearningEventQueue,
} from '@/store/persistence/learningEventQueue';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { useOnPageHidden } from '@/lib/utils/onPageHidden';
import { allSyncs, marksSyncs, setMarksSyncActive, setSyncActive } from '@/store/persistence/sync';
import {
  clearLearningHydration,
  markLearningHydrated,
} from '@/store/persistence/sync/learningHydration';
import { retainReviewSessionForOwner } from '@/store/study/reviewSession';
import { setMultiScratchScope } from '@/store/persistence/multiScratchStore';
import {
  armGuestMigrationGate,
  consumePendingGuestMigration,
  clearGuestMigrationRetry,
  markGuestMigrationRetry,
  waitForGuestMigrationGate,
} from '@/hooks/guestMigrationGate';
import {
  consumePendingAccountCleanup,
  registerAccountCleanup,
  restoreAccountLearningState,
  stashAccountLearningState,
} from '@/hooks/accountCleanupGate';
import {
  clearLocalLearningOwner,
  localLearningOwner,
  setLocalLearningOwner,
  setLocalLearningWriter,
} from '@/store/persistence/localLearningOwner';
import { useLearningStorageMode } from '@/store/user-prefs/learningStoragePrefs';
import { transferSuppressedMistakes } from '@/store/persistence/progress';
import './learningSyncStores';

import {
  hydrateSyncEngines,
  partitionSyncEngines,
  reportGuestMigrationIncomplete,
  runGuestImportBeforeMerge,
} from '@/hooks/learningSyncHydrator';
import { useHydrateRetry } from '@/hooks/useHydrateRetry';
import { startLearningBackgroundHydrate } from './learningSyncBackground';
import {
  flushAccountLocalState,
  resetAccountLocalState,
  resetAccountLocalStateWithRuntime,
  resetSyncedLocalState,
  setAsideOtherAccountLearningState,
} from './learningSyncCleanup';

interface LearningSyncState {
  /** Live `useLearningSync` mounts — see the teardown effect at the end of the hook. */
  activeConsumers: number;
  marksMigrateByUser: Map<string, boolean>;
  /**
   * `full` once this browser has signed into Pro personalization. A later lapse
   * stays `full` so sign-out still wipes notes and progress hydrated from that
   * account. `marks` is a Free or Starter session that never had it. `done` means
   * this sign-out already ran, so the hook and the auth gate do not wipe twice.
   */
  accountCleanupScope: 'full' | 'marks' | 'done' | null;
}

const LEARNING_SYNC_TOKEN = createRuntimeToken<LearningSyncState>('learning/useLearningSync');

function learningSyncState(runtime: AppRuntime): LearningSyncState {
  return runtime.get(LEARNING_SYNC_TOKEN, (rt) => {
    const state: LearningSyncState = {
      activeConsumers: 0,
      marksMigrateByUser: new Map(),
      accountCleanupScope: null,
    };
    const cleanup = (accountId?: string | null, deferred = false, keepUnsent = false) =>
      cleanupSignedOutAccount(state, accountId, deferred, keepUnsent);
    // Sign-out can happen on a route that never mounts this hook (the header's
    // user menu is everywhere) — AuthProvider reaches the cleanup through the gate.
    registerAccountCleanup(cleanup, flushAccountLocalState, rt);
    rt.onAccountReset(() => {
      state.marksMigrateByUser.clear();
      state.accountCleanupScope = null;
    });
    return state;
  });
}

export { flushAccountLocalState, resetAccountLocalState };

/**
 * Sign-out of an account that only synced bookmarks and tags. Push those two
 * engines; `flush` captures the store before `reset` bumps the epoch, so the
 * push still leaves with the account's last edits. Its learning data never
 * left this browser, so it is set aside under the account — back at its next
 * sign-in here — and the browser is cleared like any sign-out, so neither the
 * next guest nor the next account sees (or converge-pushes) it.
 */
function resetMarksLocalState(
  deferred = false,
  accountId?: string | null,
  keepUnsent?: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const marks = marksSyncs();
  // A deferred cleanup runs under whoever is signed in now: never flush for them.
  if (!deferred) for (const engine of marks) engine.flush(true);
  for (const engine of allSyncs()) engine.flushPersist?.();
  stashAccountLearningState(accountId);
  resetAccountLocalStateWithRuntime(runtime, accountId, keepUnsent);
}

function cleanupSignedOutAccount(
  state: LearningSyncState,
  accountId?: string | null,
  deferred = false,
  keepUnsent = false,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (state.accountCleanupScope === 'done') return;
  const owner = localLearningOwner();
  const marksOnly =
    state.accountCleanupScope === 'marks' || (state.accountCleanupScope === null && owner !== null);
  state.accountCleanupScope = 'done';
  state.marksMigrateByUser.clear();
  setLocalLearningWriter(null);
  if (marksOnly) resetMarksLocalState(deferred, owner ?? accountId, keepUnsent, runtime);
  else resetSyncedLocalState(deferred ? null : accountId, keepUnsent, runtime);
}

/** Tests share this module. A signed-in case must not leak its scope into the next one. */
export function resetLearningSyncSessionForTests(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) {
    const state = learningSyncState(runtime);
    state.accountCleanupScope = null;
    state.marksMigrateByUser.clear();
  }
  setMultiScratchScope(null);
  setLocalLearningWriter(null);
}

export { hydrateSyncEngines };

/**
 * Drives offline-first server sync for the learner-state stores (progress, SRS,
 * readings, assessments, activity). Mirrors useUserSettingsSync: runs once per
 * signed-in userId, hydrating each registered sync engine (pull → merge → apply
 * → converge-push). For guests / signed-out / no-backend it deactivates sync so
 * every store stays purely local.
 *
 * A Pro sign-in merges guest progress up into the account. Every signed-in
 * account syncs bookmarks and tags; a Free or Starter account merges only those.
 *
 * Must be called inside <AuthProvider>.
 */
export function useLearningSync(opts?: { enabled?: boolean }): void {
  const runtime = useAppRuntime();
  const syncState = learningSyncState(runtime);
  const enabled = opts?.enabled !== false;
  const { push } = useToast();
  const { userId, isAnonymous, loading, configured: authConfigured, impersonating } = useAuth();
  const { allowed: canSaveLearning, resolved: personalizationResolved } =
    usePremiumFeature(PERSONALIZATION);
  // A Pro account may still keep its learning on this device only.
  const keepOnDevice = useLearningStorageMode(userId) === 'device';
  const hydratedForRef = useRef<string | null>(null);
  const pendingBackgroundRef = useRef<ReturnType<typeof allSyncs>>([]);
  const backgroundWarnedRef = useRef(false);
  // Not gated on `enabled`: a sign-out on a non-sync route wipes local state
  // while the effect below is idle. Without this the ref still named the
  // account, and signing back in as the same learner skipped the hydrate and
  // showed an empty account.
  useEffect(() => {
    if (!loading && !(userId && !isAnonymous)) {
      hydratedForRef.current = null;
      pendingBackgroundRef.current = [];
    }
  }, [loading, userId, isAnonymous]);
  const inFlightRef = useRef<string | null>(null);
  // Tri-state: null until the first resolved session. Starting as `true` made a
  // cold signed-in load look like anonymous→auth and merge leftover guest localStorage.
  const prevAnonRef = useRef<boolean | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const marksHydratedForRef = useRef<string | null>(null);
  const marksInFlightRef = useRef<string | null>(null);
  const marksRunGenRef = useRef(0);
  const hydrateRunGenRef = useRef(0);
  /** True after a resolved guest session, until the next account records its merge decision. */
  const sawGuestRef = useRef(false);
  const { hydrateRetryTick, scheduleHydrateRetry, resetHydrateRetryAttempts } = useHydrateRetry();
  const wasFullSyncRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (loading || !personalizationResolved || impersonating) {
      setSyncActive(false);
      setMarksSyncActive(false);
      return;
    }
    const priorResolvedUser = prevUserIdRef.current;
    if (priorResolvedUser !== userId) {
      // A failed load for the new account must not repeat the previous account's
      // cleanup or restart the backoff on every retry.
      hydratedForRef.current = null;
      marksHydratedForRef.current = null;
      pendingBackgroundRef.current = [];
    }

    // A real account signed out on a route with no sync hooks mounted, and the
    // cleanup was deferred to us. Run it before any migration bookkeeping so
    // the leftover state can neither read as a guest's work nor be batch-
    // uploaded into whichever account signs in next.
    if (consumePendingAccountCleanup())
      cleanupSignedOutAccount(syncState, null, true, false, runtime);

    const accountPresent = !!userId && !isAnonymous;
    // A sign-out this run is about to clean up sets its own data aside below.
    if (
      accountPresent ||
      (syncState.accountCleanupScope !== 'full' && syncState.accountCleanupScope !== 'marks')
    ) {
      setAsideOtherAccountLearningState(accountPresent ? userId : null, runtime);
    }
    setMultiScratchScope(accountPresent ? userId : null);
    const signedIn = accountPresent && canSaveLearning && !keepOnDevice;
    if (priorResolvedUser !== userId || wasFullSyncRef.current !== signedIn) {
      wasFullSyncRef.current = signedIn;
      resetHydrateRetryAttempts();
    }
    const localOwner = localLearningOwner();
    const foreignLocal = Boolean(userId && localOwner !== null && localOwner !== userId);
    if (foreignLocal) prevAnonRef.current = false;
    // First resolved session is already signed-in: normally record anon state
    // without migrating — unless this load is continuing an OAuth redirect that
    // started from a guest session (see markPendingGuestMigration). Resolved
    // before the queue block below, which branches on `prevAnonRef`. The flag is
    // consumed on every signed-in run, not only the first: an in-page sign-in
    // this hook did witness must not leave it in sessionStorage for the next
    // reload in this tab to replay as a guest migration.
    if (signedIn) {
      const pending = consumePendingGuestMigration(runtime);
      if (prevAnonRef.current === null) prevAnonRef.current = pending && !foreignLocal;
    } else if (accountPresent && userId && !syncState.marksMigrateByUser.has(userId)) {
      const pending = consumePendingGuestMigration(runtime);
      syncState.marksMigrateByUser.set(userId, (sawGuestRef.current || pending) && !foreignLocal);
      sawGuestRef.current = false;
    }

    // Scope the offline learning-event queue to the current profile (guest or account).
    let deferScopeSwitchToUser: string | null = null;
    if (userId) {
      // A guest with no anonymous session never set this ref, so their events sit
      // in the boot-default scope — fall back to it or signing up orphans them.
      const prevId = priorResolvedUser ?? learningEventQueueScope();
      if (
        prevId &&
        prevId !== userId &&
        isAnonymous === false &&
        prevAnonRef.current === true &&
        !foreignLocal
      ) {
        // Guest → account: carry queued impressions into the new scope.
        transferLearningEventQueue(prevId, userId);
        // Resolved-mistake ids are scoped the same way; leave them behind and
        // hydrate pulls the log straight back after signup.
        transferSuppressedMistakes(prevId, userId);
      } else if (prevId && prevId !== userId) {
        clearLearningEventQueue();
        deferScopeSwitchToUser = userId;
      } else {
        setLearningEventQueueScope(userId);
      }
      prevUserIdRef.current = userId;
    }

    if (signedIn) syncState.accountCleanupScope = 'full';
    if (accountPresent && !signedIn) {
      if (syncState.accountCleanupScope !== 'full' || keepOnDevice) {
        syncState.accountCleanupScope = 'marks';
      }
      if (keepOnDevice && userId && localLearningOwner() === null) setLocalLearningOwner(userId);
      if (prevAnonRef.current !== false) prevAnonRef.current = true;
    }
    // Local-only learning writes of a Free session are tagged with its account.
    setLocalLearningWriter(
      syncState.accountCleanupScope === 'marks' && accountPresent ? userId : null,
    );
    if (!accountPresent) {
      if (syncState.accountCleanupScope === 'full' || syncState.accountCleanupScope === 'marks') {
        cleanupSignedOutAccount(syncState, priorResolvedUser);
      }
      setSyncActive(false);
      setMarksSyncActive(false);
      hydratedForRef.current = null;
      pendingBackgroundRef.current = [];
      marksHydratedForRef.current = null;
      clearLearningHydration(runtime);
      prevAnonRef.current = true;
      sawGuestRef.current = true;
      prevUserIdRef.current = userId;
      clearGuestMigrationRetry('learning', runtime);
      if (userId) setLearningEventQueueScope(userId);
      else setLearningEventQueueScope(null);
      return;
    }

    if (!signedIn && userId) {
      setSyncActive(false);
      const migrateMarks = syncState.marksMigrateByUser.get(userId) === true;
      if (marksHydratedForRef.current === userId) {
        if (deferScopeSwitchToUser) setLearningEventQueueScope(deferScopeSwitchToUser);
        setMarksSyncActive(true);
        return;
      }
      if (marksInFlightRef.current === userId) {
        if (deferScopeSwitchToUser) setLearningEventQueueScope(deferScopeSwitchToUser);
        return;
      }
      const previousMarksUser = marksHydratedForRef.current ?? priorResolvedUser;
      marksInFlightRef.current = userId;
      retainReviewSessionForOwner(userId);
      if (!migrateMarks && ((previousMarksUser && previousMarksUser !== userId) || foreignLocal)) {
        resetAccountLocalStateWithRuntime(runtime);
        setLearningEventQueueScope(userId);
        setMultiScratchScope(userId);
        setLocalLearningWriter(
          syncState.accountCleanupScope === 'marks' && accountPresent ? userId : null,
        );
      } else if (deferScopeSwitchToUser) {
        setLearningEventQueueScope(deferScopeSwitchToUser);
      }
      // What this account's last sign-out here set aside comes back.
      restoreAccountLearningState(userId);
      const marksGen = ++marksRunGenRef.current;
      const isMarksCurrent = () => marksRunGenRef.current === marksGen;
      const retryMarks = () =>
        scheduleHydrateRetry({
          notify: () => push('Bookmarks and tags didn’t sync. Retrying…', 'warn'),
        });
      void (async () => {
        const configured = await isArcadeConfigured();
        if (!isMarksCurrent()) {
          marksInFlightRef.current = null;
          return;
        }
        if (!configured) {
          setMarksSyncActive(false);
          marksInFlightRef.current = null;
          scheduleHydrateRetry();
          return;
        }
        await replayOversizedUnloadFlushes('marks');
        if (!isMarksCurrent()) return;
        setMarksSyncActive(true);
        const results = await hydrateSyncEngines(marksSyncs(), migrateMarks ? 'merge' : 'replace');
        if (!isMarksCurrent()) {
          marksInFlightRef.current = null;
          return;
        }
        if (results.some((ok) => !ok)) {
          marksInFlightRef.current = null;
          retryMarks();
          return;
        }
        marksHydratedForRef.current = userId;
        resetHydrateRetryAttempts();
        marksInFlightRef.current = null;
      })().catch((err: unknown) => {
        reportCrash(err, { where: 'marks-sync-hydrate' });
        if (marksInFlightRef.current === userId) marksInFlightRef.current = null;
        if (isMarksCurrent()) retryMarks();
      });
      return () => {
        marksRunGenRef.current += 1;
        if (marksInFlightRef.current === userId) marksInFlightRef.current = null;
      };
    }

    const startBackgroundHydrate = (engines: ReturnType<typeof allSyncs>) =>
      startLearningBackgroundHydrate(engines, pendingBackgroundRef, backgroundWarnedRef, push);

    if (hydratedForRef.current === userId) {
      if (deferScopeSwitchToUser) setLearningEventQueueScope(deferScopeSwitchToUser);
      if (localLearningOwner() === userId) clearLocalLearningOwner();
      setSyncActive(true);
      setMarksSyncActive(false);
      for (const engine of allSyncs()) {
        if (!pendingBackgroundRef.current.includes(engine)) engine.resumeUnpushed?.();
      }
      if (pendingBackgroundRef.current.length === 0) return;
      return startBackgroundHydrate(pendingBackgroundRef.current);
    }
    if (inFlightRef.current === userId) {
      if (deferScopeSwitchToUser) setLearningEventQueueScope(deferScopeSwitchToUser);
      return;
    }
    setMarksSyncActive(false);
    const migrate = prevAnonRef.current === true;
    const previousUser = hydratedForRef.current ?? priorResolvedUser;
    inFlightRef.current = userId;
    retainReviewSessionForOwner(userId);
    if (!migrate && ((previousUser && previousUser !== userId) || foreignLocal)) {
      resetAccountLocalStateWithRuntime(runtime);
      setLearningEventQueueScope(userId);
      setMultiScratchScope(userId);
    } else if (deferScopeSwitchToUser) {
      setLearningEventQueueScope(deferScopeSwitchToUser);
    }
    if (restoreAccountLearningState(userId) || localOwner === userId) clearLocalLearningOwner();

    const hydrateGen = ++hydrateRunGenRef.current;
    const isHydrateStale = () => hydrateRunGenRef.current !== hydrateGen;
    let cancelBackgroundHydrate: (() => void) | null = null;
    const retryLearning = (immediate = false) =>
      scheduleHydrateRetry({
        immediate,
        notify: () =>
          push(
            migrate
              ? 'Some practice progress hasn’t synced to your account.'
              : 'Learning progress didn’t load. Retrying…',
            immediate ? 'bad' : 'warn',
          ),
      });
    backgroundWarnedRef.current = false;
    pendingBackgroundRef.current = [];
    void (async () => {
      if (migrate) {
        armGuestMigrationGate(userId, runtime);
        await waitForGuestMigrationGate(userId, undefined, runtime);
      }
      if (isHydrateStale()) {
        inFlightRef.current = null;
        return;
      }
      const configured = await isArcadeConfigured();
      if (isHydrateStale()) {
        inFlightRef.current = null;
        return;
      }
      setSyncActive(configured);
      if (!configured) {
        inFlightRef.current = null;
        scheduleHydrateRetry();
        return;
      }
      await import('@/store/persistence/memoryLanguageQuizProgress');
      if (isHydrateStale()) {
        inFlightRef.current = null;
        return;
      }
      const { critical, background } = partitionSyncEngines(allSyncs());
      let migrationFailed = false;
      let importRejected = false;
      let importFailure: { status?: number; code?: string } | null = null;
      if (migrate) {
        const importOutcome = await runGuestImportBeforeMerge(push, isHydrateStale, runtime);
        if (importOutcome.cancelled) return;
        migrationFailed = importOutcome.migrationFailed;
        importRejected = importOutcome.importRejected;
        importFailure = importOutcome.importFailure;
      }
      if (isHydrateStale()) {
        inFlightRef.current = null;
        return;
      }
      if (migrate) {
        const [criticalResults, backgroundResults] = await Promise.all([
          hydrateSyncEngines(critical, 'merge'),
          hydrateSyncEngines(background, 'merge'),
        ]);
        if (isHydrateStale()) {
          inFlightRef.current = null;
          return;
        }
        const results = [...criticalResults, ...backgroundResults];
        if (migrationFailed || results.some((ok) => !ok)) {
          reportGuestMigrationIncomplete(
            importFailure,
            migrationFailed,
            criticalResults,
            backgroundResults,
          );
          markGuestMigrationRetry('learning', runtime);
          inFlightRef.current = null;
          retryLearning(importRejected);
          return;
        }
      } else {
        const criticalResults = await hydrateSyncEngines(critical, 'replace');
        if (isHydrateStale()) {
          inFlightRef.current = null;
          return;
        }
        if (criticalResults.some((ok) => !ok)) {
          inFlightRef.current = null;
          retryLearning();
          return;
        }
        if (background.length > 0) {
          cancelBackgroundHydrate = startBackgroundHydrate(background);
        }
      }
      if (isHydrateStale()) {
        inFlightRef.current = null;
        return;
      }
      resumeLearningEventFlush();
      if (migrate) clearGuestMigrationRetry('learning', runtime);
      hydratedForRef.current = userId;
      resetHydrateRetryAttempts();
      markLearningHydrated(userId, runtime);
      prevAnonRef.current = false;
      inFlightRef.current = null;
    })().catch((err: unknown) => {
      reportCrash(err, { where: 'learning-sync-hydrate' });
      if (inFlightRef.current === userId) inFlightRef.current = null;
      if (!isHydrateStale()) retryLearning();
    });
    return () => {
      hydrateRunGenRef.current += 1;
      cancelBackgroundHydrate?.();
      if (inFlightRef.current === userId) inFlightRef.current = null;
    };
  }, [
    enabled,
    loading,
    isAnonymous,
    userId,
    authConfigured,
    impersonating,
    push,
    hydrateRetryTick,
    canSaveLearning,
    keepOnDevice,
    personalizationResolved,
    resetHydrateRetryAttempts,
    scheduleHydrateRetry,
    syncState,
    runtime,
  ]);

  useEffect(() => {
    if (!enabled) return;
    syncState.activeConsumers += 1;
    return () => {
      syncState.activeConsumers -= 1;
      if (syncState.activeConsumers > 0) return;
      for (const engine of allSyncs()) engine.flush();
      setSyncActive(false);
      setMarksSyncActive(false);
    };
  }, [enabled, syncState]);

  useOnPageHidden(() => {
    for (const engine of allSyncs()) engine.flush();
  });
}
