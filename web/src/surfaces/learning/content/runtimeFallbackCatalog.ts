import { buildCatalog, type Catalog } from '@/content/catalog';
import {
  hasOfflineCatalogSnapshot,
  offlineCatalogSnapshot,
} from '@/content/_generated/offlineCatalogSnapshot';

/**
 * Offline / API-down catalog, in two stages.
 *
 * The sync seed builds the generated public Free-24 snapshot without paid
 * navigation, lesson bodies, checkpoints, or quest banks. The lazy
 * {@link import('@/content/staticCatalog').staticCatalog} applies the same
 * public boundary through the normal compile-time catalog path; CatalogProvider
 * swaps it in while the session is still on the static source.
 */
let runtimeFallbackCatalogCache: Catalog | null = null;
let current: Catalog | null = null;
let enriched: Promise<Catalog> | null = null;

function buildFallbackCatalog() {
  return buildCatalog(hasOfflineCatalogSnapshot ? offlineCatalogSnapshot.courses : []);
}

/** The compact sync seed; built on first use so module startup can paint chrome first. */
export function runtimeFallbackCatalog(): Catalog {
  runtimeFallbackCatalogCache ??= buildFallbackCatalog();
  return runtimeFallbackCatalogCache;
}

/** The best fallback available right now: enriched once it has loaded. */
export function currentFallbackCatalog(): Catalog {
  if (current == null) current = runtimeFallbackCatalog();
  return current;
}

/** Load and cache the fully-built public compile-time catalog. */
export function loadEnrichedFallbackCatalog(): Promise<Catalog> {
  enriched ??= import('@/content/staticCatalog')
    .then((m) => {
      current = m.staticCatalog;
      return current;
    })
    .catch((err) => {
      enriched = null; // allow a later call to retry a failed chunk load
      throw err;
    });
  return enriched;
}
