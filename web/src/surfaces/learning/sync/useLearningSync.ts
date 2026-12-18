import { useEffect, useRef } from 'react';
import { useToast } from '@linearbits/shared/ui/toast';
import { useAuth } from '@/platform/session/authContext';
import {
  PERSONALIZATION,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import { isArcadeConfigured, replayOversizedUnloadFlushes } from '@/platform/api/platformClient';
import {
  clearLearningEventQueue,
  drainLearningEventQueue,
  learningEventQueueScope,
  learningEventQueueSize,
  resumeLearningEventFlush,
  setLearningEventQueueScope,
  transferLearningEventQueue,
} from '@/store/persistence/learningEventQueue';
import {
  importGuestLearningState,
  takeGuestImportTrimmedSections,
} from '@/store/persistence/guestImportLearning';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { useOnPageHidden } from '@/lib/utils/onPageHidden';
import { allSyncs, marksSyncs, setMarksSyncActive, setSyncActive } from '@/store/persistence/sync';
import {
  clearLearningHydration,
  markLearningHydrated,
} from '@/store/persistence/sync/learningHydration';
import { retainReviewSessionForOwner } from '@/store/study/reviewSession';
import { clearTypeAlongRecords } from '@/store/typealong/typeAlongStats';
import { clearRunStudioLocalState } from '@/hooks/clearRunStudioLocalState';
import { clearDojoProgress } from '@/store/dojo/dojoProgress';
import { setMultiScratchScope } from '@/store/persistence/multiScratchStore';
import { clearMockAssessmentForAccountCleanup } from '@/store/interview/mockAssessmentStore';
import { resetPrepDraft } from '@/store/interview/prepDraftStore';
import { clearDebriefSession } from '@/store/interview/debriefSession';
import { exitPractice, setDebriefMode, setStudioLaunchConfig } from '@/store/interview/studioStore';
import { planActivePointer } from '@/store/study/planActivePointer';
import {
  armGuestMigrationGate,
  consumePendingGuestMigration,
  clearGuestMigrationRetry,
  markGuestMigrationRetry,
  waitForGuestMigrationGate,
} from '@/hooks/guestMigrationGate';
import {
  clearAccountOnlyBrowserState,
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
// Eager side-effect imports — each module registers its createServerSync engine
// at load time. Without these, hydrate can run before Workspace lazy-loads the
// stores and permanently skip with an empty allSyncs() set.
import { transferSuppressedMistakes } from '@/store/persistence/progress';
import '@/store/persistence/srs';
import '@/store/persistence/reading';
import '@/store/persistence/assessments';
import '@/store/persistence/activity';
import '@/store/persistence/problemMemoryCards';
import '@/store/persistence/memoryRoomChoices';
import '@/store/persistence/scenePreferences';
import '@/store/persistence/notes';
import '@/store/persistence/bookmarks';
import '@/store/persistence/problemTags';
import '@/store/persistence/enrollments';
import '@/store/persistence/typeAlongProgress';
import '@/store/persistence/typeAlongPrefs';
import '@/store/persistence/codeDrafts';
import '@/store/persistence/learnProfile';
import '@/store/persistence/dailyChallenge';
import '@/store/persistence/xp';
// Scratch pads, run history and type-along records: born in the browser,
// saved to the account for Pro.
import '@/store/persistence/syncedRecords';
// Memory-room study state (room notes, recall log, drill scores) keeps its
// browser copy beside the study UI; its engine registers here like the rest.
import '@/surfaces/learning/learn/memory-room/study/studySync';

import {
  hydrateSyncEngines,
  partitionSyncEngines,
  reportGuestMigrationIncomplete,
  retryBackgroundHydrate,
  scheduleIdle,
} from '@/hooks/learningSyncHydrator';
import { useHydrateRetry } from '@/hooks/useHydrateRetry';

/** Live `useLearningSync` mounts — see the teardown effect at the end of the hook. */
let activeConsumers = 0;
const LOGOUT_FLUSH_TIMEOUT_MS = 10_000;

/** Push pending writes before an explicit logout invalidates the session cookie. */
export async function flushAccountLocalState(): Promise<boolean> {
  const syncs = allSyncs();
  const activeEngines = syncs.filter((engine) =>
    engine.hasPendingWrites ? engine.hasPendingWrites() : true,
  );
  const pending = activeEngines.map((engine) => {
    if (engine.flushAndWait) return engine.flushAndWait();
    engine.flush();
    return Promise.resolve(true);
  });
  // The attempt queue is not a sync engine; the cleanup after this deletes it.
  if (learningEventQueueSize() > 0) pending.push(drainLearningEventQueue());
  if (pending.length === 0) return true;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  const timedOut = new Promise<'timeout'>((resolve) => {
    timeout = setTimeout(() => resolve('timeout'), LOGOUT_FLUSH_TIMEOUT_MS);
  });
  const settled = Promise.all(pending).then(
    (results) => results.every(Boolean),
    (error: unknown) => {
      reportCrash(error, { where: 'account-logout-flush' });
      return false;
    },
  );
  const result = await Promise.race([settled, timedOut]);
  if (timeout !== null) clearTimeout(timeout);
  if (result === 'timeout') {
    reportCrash(new Error('Account sync flush timed out before logout'), {
      where: 'account-logout-flush',
    });
    return false;
  }
  return result;
}

const marksMigrateByUser = new Map<string, boolean>();

/**
 * Sign-out of an account that only synced bookmarks and tags. Push those two
 * engines; `flush` captures the store before `reset` bumps the epoch, so the
 * push still leaves with the account's last edits. Its learning data never
 * left this browser, so it is set aside under the account — back at its next
 * sign-in here — and the browser is cleared like any sign-out, so neither the
 * next guest nor the next account sees (or converge-pushes) it.
 */
function resetMarksLocalState(deferred = false, accountId?: string | null): void {
  const marks = marksSyncs();
  // A deferred cleanup runs under whoever is signed in now: never flush for them.
  if (!deferred) for (const engine of marks) engine.flush(true);
  for (const engine of allSyncs()) engine.flushPersist?.();
  stashAccountLearningState(accountId);
  resetAccountLocalState(accountId);
}

/**
 * Learning data another account's Free session left here (or that two
 * accounts mixed) never shows to this viewer, a guest included.
 */
function setAsideOtherAccountLearningState(viewer: string | null): void {
  const owner = localLearningOwner();
  if (!owner || owner === viewer) return;
  stashAccountLearningState(owner);
  resetAccountLocalState();
}

/** Reset account-owned state without trying to flush it under a changed identity. */
export function resetAccountLocalState(accountId?: string | null): void {
  for (const engine of allSyncs()) engine.reset();
  clearAccountOnlyBrowserState(accountId);
  clearLearningEventQueue();
  // Type-along WPM/history records keep a browser copy on every plan (Pro also
  // saves them to the account); progress sync resets via clearTypeAlongRecords
  // → clearTypeAlongProgress.
  clearTypeAlongRecords();
  // Same for Run Studio code drafts, stdin and run history, and for Dojo
  // level progress — left behind, the next account sees this one's cleared
  // levels and converge-pushes them up as their own.
  clearRunStudioLocalState();
  clearDojoProgress();
  // An in-flight mock assessment and the active-plan run pointer also
  // persist outside the sync engines — left behind, the next (guest)
  // session resumes the signed-out account's timed run.
  clearMockAssessmentForAccountCleanup();
  planActivePointer.clear();
  // The interview prep draft is the only local store holding named personal
  // data — candidate name, target company, role — so leaving it behind on a
  // shared browser hands the next person the previous account's details.
  resetPrepDraft();
  setStudioLaunchConfig(null);
  clearDebriefSession();
  setDebriefMode(false);
  exitPractice();
  setMultiScratchScope(null);
}

/**
 * `full` once this browser has signed into Pro personalization. A later lapse
 * stays `full` so sign-out still wipes notes and progress hydrated from that
 * account. `marks` is a Free or Starter session that never had it. `done` means
 * this sign-out already ran, so the hook and the auth gate do not wipe twice.
 * Null (module just loaded) wipes everything for a deferred sign-out, unless a
 * Free session tagged the local learning data, which a Free sign-out sets
 * aside under its account.
 */
let accountCleanupScope: 'full' | 'marks' | 'done' | null = null;

function cleanupSignedOutAccount(accountId?: string | null, deferred = false): void {
  if (accountCleanupScope === 'done') return;
  const owner = localLearningOwner();
  const marksOnly =
    accountCleanupScope === 'marks' || (accountCleanupScope === null && owner !== null);
  accountCleanupScope = 'done';
  marksMigrateByUser.clear();
  setLocalLearningWriter(null);
  if (marksOnly) resetMarksLocalState(deferred, owner ?? accountId);
  else resetSyncedLocalState(deferred ? null : accountId);
}

/**
 * Sign-out of an account that saved learning to the account. Its synced
 * stores are in the account already, but scratch pads, run history and other
 * device-only work exist nowhere else: set the browser's copy aside under the
 * account (back at its next sign-in here, where the hydrate keeps only what the
 * server lacks) instead of wiping it. A deferred cleanup cannot name the
 * account, so it clears as before.
 */
function resetSyncedLocalState(accountId?: string | null): void {
  if (accountId?.trim()) {
    for (const engine of allSyncs()) engine.flushPersist?.();
    stashAccountLearningState(accountId);
  }
  resetAccountLocalState(accountId);
}

/** Tests share this module. A signed-in case must not leak its scope into the next one. */
export function resetLearningSyncSessionForTests(): void {
  accountCleanupScope = null;
  marksMigrateByUser.clear();
  setMultiScratchScope(null);
  setLocalLearningWriter(null);
}

// Sign-out can happen on a route that never mounts this hook (the header's
// user menu is everywhere) — AuthProvider reaches the cleanup through the gate.
registerAccountCleanup(cleanupSignedOutAccount, flushAccountLocalState);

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
const GUEST_IMPORT_SPENT_COPY = {
  guest_import_used:
    'This account already brought in guest progress once, so this browser’s guest progress was kept here instead.',
  guest_import_closed:
    'Guest progress can be brought into an account only in its first 14 days, so this browser’s guest progress was kept here instead.',
} as const;

export function useLearningSync(opts?: { enabled?: boolean }): void {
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
    if (consumePendingAccountCleanup()) cleanupSignedOutAccount(null, true);

    const accountPresent = !!userId && !isAnonymous;
    // A sign-out this run is about to clean up sets its own data aside below.
    if (accountPresent || (accountCleanupScope !== 'full' && accountCleanupScope !== 'marks')) {
      setAsideOtherAccountLearningState(accountPresent ? userId : null);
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
      const pending = consumePendingGuestMigration();
      if (prevAnonRef.current === null) prevAnonRef.current = pending && !foreignLocal;
    } else if (accountPresent && userId && !marksMigrateByUser.has(userId)) {
      const pending = consumePendingGuestMigration();
      marksMigrateByUser.set(userId, (sawGuestRef.current || pending) && !foreignLocal);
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

    if (signedIn) accountCleanupScope = 'full';
    if (accountPresent && !signedIn) {
      // A Pro session that lapsed still owns hydrated notes and progress.
      // One that chose to keep learning on this device owns it the way a Free
      // session does: its sign-out sets the copy aside rather than wiping work
      // that now lives nowhere else.
      if (accountCleanupScope !== 'full' || keepOnDevice) accountCleanupScope = 'marks';
      if (keepOnDevice && userId && localLearningOwner() === null) setLocalLearningOwner(userId);
      // Keep a later Pro upgrade on the merge path for progress and notes.
      // A finished Pro hydrate is the only thing that sets this false.
      if (prevAnonRef.current !== false) prevAnonRef.current = true;
    }
    // Local-only learning writes of a Free session are tagged with its account.
    setLocalLearningWriter(accountCleanupScope === 'marks' && accountPresent ? userId : null);
    if (!accountPresent) {
      // The auth gate may already have cleaned this sign-out. A guest session
      // (scope still null) keeps its local marks.
      if (accountCleanupScope === 'full' || accountCleanupScope === 'marks') {
        cleanupSignedOutAccount(priorResolvedUser);
      }
      setSyncActive(false);
      setMarksSyncActive(false);
      hydratedForRef.current = null;
      pendingBackgroundRef.current = [];
      marksHydratedForRef.current = null;
      clearLearningHydration();
      // First resolved session as guest, or after sign-out → anonymous.
      prevAnonRef.current = true;
      sawGuestRef.current = true;
      // Forget the account that left. Its queue was cleared above; the guest's
      // events now queue under the guest scope, and the next sign-in must carry
      // THAT scope, not the departed account's, into the new account.
      prevUserIdRef.current = userId;
      clearGuestMigrationRetry('learning');
      if (userId) setLearningEventQueueScope(userId);
      else setLearningEventQueueScope(null);
      return;
    }

    if (!signedIn && userId) {
      setSyncActive(false);
      const migrateMarks = marksMigrateByUser.get(userId) === true;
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
        resetAccountLocalState();
        setLearningEventQueueScope(userId);
        setMultiScratchScope(userId);
        setLocalLearningWriter(accountCleanupScope === 'marks' && accountPresent ? userId : null);
      } else if (deferScopeSwitchToUser) {
        setLearningEventQueueScope(deferScopeSwitchToUser);
      }
      // What this account's last sign-out here set aside comes back.
      restoreAccountLearningState(userId);
      let marksCancelled = false;
      const retryMarks = () =>
        scheduleHydrateRetry({
          notify: () => push('Bookmarks and tags didn’t sync. Retrying…', 'warn'),
        });
      void (async () => {
        const configured = await isArcadeConfigured();
        if (marksCancelled) {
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
        if (marksCancelled) return;
        setMarksSyncActive(true);
        const results = await hydrateSyncEngines(marksSyncs(), migrateMarks ? 'merge' : 'replace');
        if (marksCancelled) {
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
        // A thrown hydrate left marksInFlightRef pinned to this user, so every
        // later run returned early and the marks never hydrated this session.
        reportCrash(err, { where: 'marks-sync-hydrate' });
        if (marksInFlightRef.current === userId) marksInFlightRef.current = null;
        if (!marksCancelled) retryMarks();
      });
      return () => {
        marksCancelled = true;
        if (marksInFlightRef.current === userId) marksInFlightRef.current = null;
      };
    }

    const startBackgroundHydrate = (engines: ReturnType<typeof allSyncs>) => {
      const controller = new AbortController();
      const { signal } = controller;
      pendingBackgroundRef.current = engines;

      const retryFailed = (failed: ReturnType<typeof allSyncs>) => {
        if (signal.aborted) return;
        pendingBackgroundRef.current = failed;
        retryBackgroundHydrate(
          failed,
          () => signal.aborted,
          0,
          signal,
          (remaining) => {
            pendingBackgroundRef.current = remaining;
            if (remaining.length > 0 && !backgroundWarnedRef.current) {
              backgroundWarnedRef.current = true;
              push('Some saved work didn’t load. Retrying…', 'warn');
            }
          },
        );
      };

      const cancelIdle = scheduleIdle(() => {
        if (signal.aborted) return;
        void hydrateSyncEngines(engines, 'replace').then(
          (results) => retryFailed(engines.filter((_, index) => !results[index])),
          (err: unknown) => {
            reportCrash(err, { where: 'learning-sync-background-hydrate' });
            retryFailed(engines);
          },
        );
      });
      return () => {
        controller.abort();
        cancelIdle();
      };
    };

    if (hydratedForRef.current === userId) {
      // Already hydrated, so this is a re-run — typically `enabled` coming back
      // on when the learner returns to a sync route. The teardown effect below
      // switched sync off on the way out and nothing else turns it back on, so
      // every later edit was saved locally with no push and no unpushed marker,
      // and the next load's replace-hydrate overwrote it with the server copy.
      if (deferScopeSwitchToUser) setLearningEventQueueScope(deferScopeSwitchToUser);
      // Back from keep-on-device: what it saved here is pushed below, so the
      // local set is the account's synced copy again, not a device-only one.
      if (localLearningOwner() === userId) clearLocalLearningOwner();
      setSyncActive(true);
      setMarksSyncActive(false);
      // Saves made while sync was off (an integrity re-check, a non-sync route)
      // only wrote the local marker; push them now rather than on the next edit.
      // Engines still awaiting their background hydrate are excluded: pushing
      // before that replace-hydrate would overwrite the server copy.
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
    // Merge local up only when arriving from a guest session (the anonymous→auth
    // migration). Any other sign-in (account switch, or a real account after another
    // real account) REPLACES local with the account's server state.
    const migrate = prevAnonRef.current === true;
    // `hydratedForRef` stays null when account A was offline or its pull failed.
    // The resolved identity still changed, so use it as the isolation fallback;
    // otherwise account B can inherit A's local stores precisely on that failure path.
    const previousUser = hydratedForRef.current ?? priorResolvedUser;
    inFlightRef.current = userId;
    // Preserve an exact same-account queue across reload/relogin, but never expose
    // a prior account's queue after an identity change on this browser.
    retainReviewSessionForOwner(userId);
    // Account switch: clear local before replace so a failed pull cannot leak the
    // previous account's deck. Guest→auth keeps local for merge.
    if (!migrate && ((previousUser && previousUser !== userId) || foreignLocal)) {
      resetAccountLocalState();
      setLearningEventQueueScope(userId);
      setMultiScratchScope(userId);
    } else if (deferScopeSwitchToUser) {
      setLearningEventQueueScope(deferScopeSwitchToUser);
    }
    // This account's own Free-era data — still here, or set aside at its last
    // sign-out — merges up now; from here it is synced.
    if (restoreAccountLearningState(userId) || localOwner === userId) clearLocalLearningOwner();

    let cancelled = false;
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
      // Guest product migration (plans/resumes) and learning hydrate must not diverge.
      if (migrate) {
        armGuestMigrationGate(userId);
        await waitForGuestMigrationGate(userId);
      }
      if (cancelled) {
        inFlightRef.current = null;
        return;
      }
      const configured = await isArcadeConfigured();
      if (cancelled) {
        inFlightRef.current = null;
        return;
      }
      setSyncActive(configured);
      if (!configured) {
        // Offline: stay local-only, but do NOT mark hydrated — when arcade/auth
        // becomes configured later we still need to pull/merge.
        inFlightRef.current = null;
        scheduleHydrateRetry();
        return;
      }
      // Keep the public quiz code split for guests, but register its account sync
      // before guest import and the allSyncs() hydrate snapshot for signed-in users.
      await import('@/store/persistence/memoryLanguageQuizProgress');
      if (cancelled) {
        inFlightRef.current = null;
        return;
      }
      const { critical, background } = partitionSyncEngines(allSyncs());
      // Guest→auth: batch-import local learner state before pull/merge so the
      // account gets an atomic upsert instead of only N debounced converge-pushes.
      let migrationFailed = false;
      let importRejected = false;
      let importFailure: { status?: number; code?: string } | null = null;
      if (migrate) {
        try {
          const imported = await importGuestLearningState();
          // A non-ok import is a failed migration, not a no-op. Guest-import
          // is the atomic path for every learning table it carries. The four
          // engines exempt from that payload each carry the guest's work on
          // the hydrate below instead — chunked converge push (code drafts),
          // the settings patch (learn profile), a replayed completion POST
          // (daily challenge) — or are server-derived (XP). See
          // engineCoverage.test.ts, which holds each of those routes in place.
          const trimmed = takeGuestImportTrimmedSections();
          if (cancelled) return;
          if (trimmed.length > 0) {
            push(
              `Some guest progress was too large to import at once (${trimmed.join(', ')}). We'll finish it on the next sync.`,
              'info',
            );
          }
          if (imported?.code === 'guest_import_used' || imported?.code === 'guest_import_closed') {
            push(GUEST_IMPORT_SPENT_COPY[imported.code], 'info');
          }
          if (imported && imported.ok === false) {
            migrationFailed = true;
            importRejected = imported.retryable === false;
            importFailure = { status: imported.status, code: imported.code };
          }
        } catch (err) {
          // Was swallowed entirely. A guest who used the app for weeks and then
          // signed up got a partial migration with no signal to them or to us.
          migrationFailed = true;
          reportCrash(err, { where: 'guest-migration-import' });
        }
      }
      if (cancelled) {
        inFlightRef.current = null;
        return;
      }
      if (migrate) {
        // Guest merge must finish every engine before we mark the migration
        // complete. Idle-deferring notes/bookmarks here would let a reload take
        // the replace path and wipe still-local guest work. Both groups are
        // independent and can hydrate concurrently.
        const [criticalResults, backgroundResults] = await Promise.all([
          hydrateSyncEngines(critical, 'merge'),
          hydrateSyncEngines(background, 'merge'),
        ]);
        if (cancelled) {
          inFlightRef.current = null;
          return;
        }
        const results = [...criticalResults, ...backgroundResults];
        // Same rule the account-switch branch below has always had, and it
        // matters more here: leaving the migration unmarked retries it, whereas
        // recording it complete sends the next load down the hydrateReplace path,
        // which overwrites the guest's still-unmigrated local work with the
        // account's empty state (notes are pruned from the device outright).
        if (migrationFailed || results.some((ok) => !ok)) {
          reportGuestMigrationIncomplete(
            importFailure,
            migrationFailed,
            criticalResults,
            backgroundResults,
          );
          markGuestMigrationRetry('learning');
          inFlightRef.current = null;
          retryLearning(importRejected);
          return;
        }
      } else {
        const criticalResults = await hydrateSyncEngines(critical, 'replace');
        if (cancelled) {
          inFlightRef.current = null;
          return;
        }
        // Pull failure after account switch must not mark hydrate complete — empty
        // local would otherwise look like a finished sync (blank deck forever).
        if (criticalResults.some((ok) => !ok)) {
          inFlightRef.current = null;
          retryLearning();
          return;
        }
        if (background.length > 0) {
          cancelBackgroundHydrate = startBackgroundHydrate(background);
        }
      }
      if (cancelled) {
        inFlightRef.current = null;
        return;
      }
      // Learning events queue independently of store sync; resume after sign-in so
      // a prior guest 401 pause does not leave impressions stuck forever.
      resumeLearningEventFlush();
      if (migrate) clearGuestMigrationRetry('learning');
      hydratedForRef.current = userId;
      resetHydrateRetryAttempts();
      markLearningHydrated(userId);
      prevAnonRef.current = false;
      inFlightRef.current = null;
    })().catch((err: unknown) => {
      // A rejected step (a stale-deploy chunk 404 on the quiz store import, a
      // throwing engine hydrate) used to leave inFlightRef pinned to this user:
      // every later run returned early and the account never hydrated.
      reportCrash(err, { where: 'learning-sync-hydrate' });
      if (inFlightRef.current === userId) inFlightRef.current = null;
      if (!cancelled) retryLearning();
    });
    return () => {
      cancelled = true;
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
  ]);

  // `setSyncActive` drives a module-level singleton, so leaving it `true` after the
  // last consumer unmounts lets the engines keep pushing for a session the app has
  // torn down. Reference-count the mounts: one instance unmounting (a remount, or a
  // second surface that also drives sync) must not switch sync off underneath the
  // instance that is still live. Pending pushes are flushed before the switch so the
  // teardown does not strand an unacknowledged edit.
  useEffect(() => {
    if (!enabled) return;
    activeConsumers += 1;
    return () => {
      activeConsumers -= 1;
      if (activeConsumers > 0) return;
      for (const engine of allSyncs()) engine.flush();
      setSyncActive(false);
      setMarksSyncActive(false);
    };
  }, [enabled]);

  // Flush any pending debounced push on tab hide / unload so an in-flight edit is
  // not lost.
  useOnPageHidden(() => {
    for (const engine of allSyncs()) engine.flush();
  });
}
