/**
 * Boot keeps the thin `offlineCatalogSnapshot` (courses only) on the critical
 * path. The public offline snapshot may contain bodies only for canonical Free
 * items and never contains checkpoint answer keys. It loads on demand via
 * {@link loadOfflineSnapshot}; do not static-import it from catalog bootstrap.
 */
type OfflineSnapshot = (typeof import('./_generated/offlineSnapshot'))['offlineSnapshot'];

let cached: OfflineSnapshot | null = null;
let loadPromise: Promise<OfflineSnapshot | null> | null = null;

/** Already-loaded snapshot, or null until {@link loadOfflineSnapshot} resolves. */
export function getOfflineSnapshotSync(): OfflineSnapshot | null {
  return cached;
}

/** Dynamically import the public offline snapshot. Idempotent. */
export async function loadOfflineSnapshot(): Promise<OfflineSnapshot | null> {
  if (cached) return cached;
  if (!loadPromise) {
    loadPromise = import('./_generated/offlineSnapshot')
      .then((m) => {
        if (!m.hasOfflineSnapshot) {
          cached = null;
          return null;
        }
        cached = m.offlineSnapshot;
        return cached;
      })
      .catch(() => {
        cached = null;
        // Drop the memo so a later call retries a failed chunk load — a network
        // blip must not blank snapshot-only bodies for the rest of the tab.
        loadPromise = null;
        return null;
      });
  }
  return loadPromise;
}
