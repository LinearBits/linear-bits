import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  importGuestLearningState,
  takeGuestImportTrimmedSections,
} from '@/store/persistence/guestImportLearning';
import { allSyncs } from '@/store/persistence/sync';

const GUEST_IMPORT_SPENT_COPY = {
  guest_import_used:
    'This account already brought in guest progress once, so this browser’s guest progress was kept here instead.',
  guest_import_closed:
    'Guest progress can be brought into an account only in its first 14 days, so this browser’s guest progress was kept here instead.',
} as const;

const HYDRATE_CONCURRENCY = 3;
/** Progress (0), SRS (1), activity + readings (2) — dashboard and first-run tour. Everything else idles. */
const CRITICAL_HYDRATE_PRIORITY = 2;
export const BACKGROUND_HYDRATE_RETRY_BASE_MS = 5_000;
export const BACKGROUND_HYDRATE_RETRY_MAX_MS = 60_000;
/** Stop retrying eventually rather than polling a dead backend forever for the
 * rest of the tab's life; the next full sign-in/sign-out cycle re-arms this. */
export const BACKGROUND_HYDRATE_MAX_ATTEMPTS = 6;

export function partitionSyncEngines(engines: ReturnType<typeof allSyncs>): {
  critical: ReturnType<typeof allSyncs>;
  background: ReturnType<typeof allSyncs>;
} {
  const ranked = engines.some((engine) => engine.hydratePriority != null);
  if (!ranked) return { critical: engines, background: [] };
  const critical = engines.filter(
    (engine) => (engine.hydratePriority ?? 100) <= CRITICAL_HYDRATE_PRIORITY,
  );
  const background = engines.filter(
    (engine) => (engine.hydratePriority ?? 100) > CRITICAL_HYDRATE_PRIORITY,
  );
  return { critical, background };
}

export function scheduleIdle(task: () => void): () => void {
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(task, { timeout: 2500 });
    return () => {
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(handle);
    };
  }
  if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
    const handle = window.setTimeout(task, 400);
    return () => window.clearTimeout(handle);
  }
  const handle = setTimeout(task, 400);
  return () => clearTimeout(handle);
}

/**
 * A failed background-store hydrate (notes, bookmarks, drafts — anything below
 * `CRITICAL_HYDRATE_PRIORITY`) used to have nothing schedule the retry its own
 * toast promised: `hydratedForRef`/`markLearningHydrated` already fire right
 * after the CRITICAL engines succeed, so nothing about the effect's own
 * re-run gate would ever give a background engine a second attempt. This
 * keeps retrying, with backoff, the engines that are still failing — until
 * they succeed or the bound above is spent. See Learn infra flaw audit item 1.
 */
export function retryBackgroundHydrate(
  engines: ReturnType<typeof allSyncs>,
  isCancelled: () => boolean,
  attempt = 0,
  signal?: AbortSignal,
  onProgress?: (remaining: ReturnType<typeof allSyncs>) => void,
): void {
  if (engines.length === 0 || isCancelled() || signal?.aborted) return;
  if (attempt >= BACKGROUND_HYDRATE_MAX_ATTEMPTS) {
    window.addEventListener(
      'online',
      () => {
        if (!isCancelled() && !signal?.aborted) {
          retryBackgroundHydrate(engines, isCancelled, 0, signal, onProgress);
        }
      },
      signal ? { once: true, signal } : { once: true },
    );
    return;
  }
  const delay = Math.min(
    BACKGROUND_HYDRATE_RETRY_BASE_MS * 2 ** attempt,
    BACKGROUND_HYDRATE_RETRY_MAX_MS,
  );
  const timer = window.setTimeout(() => {
    if (isCancelled() || signal?.aborted) return;
    void hydrateSyncEngines(engines, 'replace').then(
      (results) => {
        if (isCancelled() || signal?.aborted) return;
        const stillFailing = engines.filter((_, index) => !results[index]);
        onProgress?.(stillFailing);
        retryBackgroundHydrate(stillFailing, isCancelled, attempt + 1, signal, onProgress);
      },
      (err: unknown) => {
        reportCrash(err, { where: 'learning-sync-background-retry' });
        if (!isCancelled() && !signal?.aborted) {
          retryBackgroundHydrate(engines, isCancelled, attempt + 1, signal, onProgress);
        }
      },
    );
  }, delay);
  signal?.addEventListener('abort', () => window.clearTimeout(timer), { once: true });
}

export async function runGuestImportBeforeMerge(
  pushToast: (msg: string, variant: 'info') => void,
  isCancelled: () => boolean,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<{
  cancelled: boolean;
  migrationFailed: boolean;
  importRejected: boolean;
  importFailure: { status?: number; code?: string } | null;
}> {
  let migrationFailed = false;
  let importRejected = false;
  let importFailure: { status?: number; code?: string } | null = null;
  try {
    const imported = await importGuestLearningState(runtime);
    const trimmed = takeGuestImportTrimmedSections(runtime);
    if (isCancelled()) {
      return { cancelled: true, migrationFailed, importRejected, importFailure };
    }
    if (trimmed.length > 0) {
      pushToast(
        `Some guest progress was too large to import at once (${trimmed.join(', ')}). We'll finish it on the next sync.`,
        'info',
      );
    }
    if (imported?.code === 'guest_import_used' || imported?.code === 'guest_import_closed') {
      pushToast(GUEST_IMPORT_SPENT_COPY[imported.code], 'info');
    }
    if (imported && imported.ok === false) {
      migrationFailed = true;
      importRejected = imported.retryable === false;
      importFailure = { status: imported.status, code: imported.code };
    }
  } catch (err) {
    migrationFailed = true;
    reportCrash(err, { where: 'guest-migration-import' });
  }
  return { cancelled: false, migrationFailed, importRejected, importFailure };
}

export function reportGuestMigrationIncomplete(
  importFailure: { status?: number; code?: string } | null,
  migrationFailed: boolean,
  criticalResults: boolean[],
  backgroundResults: boolean[],
): void {
  reportCrash(new Error('guest learning migration incomplete'), {
    where: 'guest-migration-hydrate',
    extra: {
      migrationFailed,
      ...(importFailure?.status !== undefined ? { importStatus: importFailure.status } : {}),
      ...(importFailure?.code ? { importCode: importFailure.code } : {}),
      criticalFailedCount: criticalResults.filter((ok) => !ok).length,
      backgroundFailedCount: backgroundResults.filter((ok) => !ok).length,
    },
  });
}

export async function hydrateSyncEngines(
  engines: ReturnType<typeof allSyncs>,
  mode: 'merge' | 'replace',
  concurrency = HYDRATE_CONCURRENCY,
): Promise<boolean[]> {
  const results = new Array<boolean>(engines.length);
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(Math.max(1, concurrency), engines.length) },
    async () => {
      while (cursor < engines.length) {
        const index = cursor++;
        const engine = engines[index]!;
        try {
          results[index] =
            mode === 'merge' ? await engine.hydrate() : await engine.hydrateReplace();
        } catch (error) {
          reportCrash(error, { where: 'learning-sync-hydrate' });
          results[index] = false;
        }
      }
    },
  );
  await Promise.all(workers);
  return results;
}
