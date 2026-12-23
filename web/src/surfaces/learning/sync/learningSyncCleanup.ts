import {
  clearLearningEventQueue,
  drainLearningEventQueue,
  learningEventQueueSize,
} from '@/store/persistence/learningEventQueue';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { allSyncs } from '@/store/persistence/sync';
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
  clearAccountOnlyBrowserState,
  stashAccountLearningState,
} from '@/hooks/accountCleanupGate';
import { localLearningOwner } from '@/store/persistence/localLearningOwner';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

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

/**
 * Learning data another account's Free session left here (or that two
 * accounts mixed) never shows to this viewer, a guest included.
 */
export function setAsideOtherAccountLearningState(
  viewer: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const owner = localLearningOwner();
  if (!owner || owner === viewer) return;
  stashAccountLearningState(owner);
  resetAccountLocalStateWithRuntime(runtime);
}

/** Reset account-owned state without trying to flush it under a changed identity. */
export function resetAccountLocalStateWithRuntime(
  runtime: AppRuntime | undefined,
  accountId?: string | null,
  keepUnsent?: boolean,
): void {
  for (const engine of allSyncs()) engine.reset();
  clearAccountOnlyBrowserState(accountId, keepUnsent);
  clearLearningEventQueue();
  clearTypeAlongRecords();
  clearRunStudioLocalState();
  clearDojoProgress(runtime);
  clearMockAssessmentForAccountCleanup(runtime);
  planActivePointer.clear();
  resetPrepDraft(undefined, runtime);
  setStudioLaunchConfig(null, runtime);
  clearDebriefSession(runtime);
  setDebriefMode(false, runtime);
  exitPractice(runtime);
  setMultiScratchScope(null);
}

/** Backwards-compatible cleanup entry point (used directly by `registerAccountCleanup`). */
export function resetAccountLocalState(accountId?: string | null, keepUnsent?: boolean): void {
  resetAccountLocalStateWithRuntime(undefined, accountId, keepUnsent);
}

/**
 * Sign-out of an account that saved learning to the account. Its synced
 * stores are in the account already, but scratch pads, run history and other
 * device-only work exist nowhere else: set the browser's copy aside under the
 * account (back at its next sign-in here, where the hydrate keeps only what the
 * server lacks) instead of wiping it. A deferred cleanup cannot name the
 * account, so it clears as before.
 */
export function resetSyncedLocalState(
  accountId?: string | null,
  keepUnsent?: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (accountId?.trim()) {
    for (const engine of allSyncs()) engine.flushPersist?.();
    stashAccountLearningState(accountId);
  }
  resetAccountLocalStateWithRuntime(runtime, accountId, keepUnsent);
}
