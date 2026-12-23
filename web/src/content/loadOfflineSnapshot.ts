import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * Boot keeps the thin `offlineCatalogSnapshot` (courses only) on the critical
 * path. The public offline snapshot may contain bodies only for canonical Free
 * items and never contains checkpoint answer keys. It loads on demand via
 * {@link loadOfflineSnapshot}; do not static-import it from catalog bootstrap.
 */
type OfflineSnapshot = (typeof import('./_generated/offlineSnapshot'))['offlineSnapshot'];

interface OfflineSnapshotState {
  cached: OfflineSnapshot | null;
  loadPromise: Promise<OfflineSnapshot | null> | null;
}

const OFFLINE_SNAPSHOT_TOKEN = createRuntimeToken<OfflineSnapshotState>(
  'content/loadOfflineSnapshot',
);

function offlineSnapshotStateFor(runtime: AppRuntime): OfflineSnapshotState {
  return runtime.get(OFFLINE_SNAPSHOT_TOKEN, () => ({ cached: null, loadPromise: null }));
}

/** Already-loaded snapshot, or null until {@link loadOfflineSnapshot} resolves. */
export function getOfflineSnapshotSync(
  runtime: AppRuntime = currentAppRuntime(),
): OfflineSnapshot | null {
  return offlineSnapshotStateFor(runtime).cached;
}

/** Dynamically import the public offline snapshot. Idempotent per runtime. */
export async function loadOfflineSnapshot(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<OfflineSnapshot | null> {
  const state = offlineSnapshotStateFor(runtime);
  if (state.cached) return state.cached;
  if (!state.loadPromise) {
    state.loadPromise = import('./_generated/offlineSnapshot')
      .then((m) => {
        if (!m.hasOfflineSnapshot) {
          state.cached = null;
          return null;
        }
        state.cached = m.offlineSnapshot;
        return state.cached;
      })
      .catch(() => {
        state.cached = null;
        // Drop the memo so a later call retries a failed chunk load — a network
        // blip must not blank snapshot-only bodies for the rest of the tab.
        state.loadPromise = null;
        return null;
      });
  }
  return state.loadPromise;
}
