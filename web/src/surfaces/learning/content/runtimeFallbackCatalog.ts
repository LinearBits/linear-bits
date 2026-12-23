import { buildCatalog, type Catalog } from '@/content/catalog';
import {
  hasOfflineCatalogSnapshot,
  offlineCatalogSnapshot,
} from '@/content/_generated/offlineCatalogSnapshot';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

/**
 * Offline / API-down catalog, in two stages.
 *
 * The sync seed builds the generated public Free-24 snapshot without paid
 * navigation, lesson bodies, checkpoints, or quest banks. The lazy
 * {@link import('@/content/staticCatalog').staticCatalog} applies the same
 * public boundary through the normal compile-time catalog path; CatalogProvider
 * swaps it in while the session is still on the static source.
 */
interface RuntimeFallbackCatalogState {
  seed: Catalog | null;
  current: Catalog | null;
  enriched: Promise<Catalog> | null;
}

const RUNTIME_FALLBACK_CATALOG_TOKEN = createRuntimeToken<RuntimeFallbackCatalogState>(
  'learning/runtimeFallbackCatalog',
);

function fallbackState(runtime: AppRuntime): RuntimeFallbackCatalogState {
  return runtime.get(RUNTIME_FALLBACK_CATALOG_TOKEN, () => ({
    seed: null,
    current: null,
    enriched: null,
  }));
}

function buildFallbackCatalog(): Catalog {
  return buildCatalog(hasOfflineCatalogSnapshot ? offlineCatalogSnapshot.courses : []);
}

/** The compact sync seed; memoized per runtime when one is supplied. */
export function runtimeFallbackCatalog(runtime?: AppRuntime): Catalog {
  if (!runtime) return buildFallbackCatalog();
  const state = fallbackState(runtime);
  state.seed ??= buildFallbackCatalog();
  return state.seed;
}

/** The best fallback available right now: enriched once it has loaded. */
export function currentFallbackCatalog(runtime?: AppRuntime): Catalog {
  if (!runtime) return buildFallbackCatalog();
  const state = fallbackState(runtime);
  state.current ??= runtimeFallbackCatalog(runtime);
  return state.current;
}

/** Load and cache (per runtime) the fully-built public compile-time catalog. */
export function loadEnrichedFallbackCatalog(runtime?: AppRuntime): Promise<Catalog> {
  if (!runtime) return import('@/content/staticCatalog').then((m) => m.staticCatalog);
  const state = fallbackState(runtime);
  state.enriched ??= import('@/content/staticCatalog')
    .then((m) => {
      state.current = m.staticCatalog;
      return m.staticCatalog;
    })
    .catch((err) => {
      state.enriched = null; // allow a later call to retry a failed chunk load
      throw err;
    });
  return state.enriched;
}
