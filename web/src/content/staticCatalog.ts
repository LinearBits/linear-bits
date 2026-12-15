import { buildCatalog } from './catalog';
import { offlineCatalogSnapshot } from './_generated/offlineCatalogSnapshot';
import { publicOfflineCourses } from './publicOfflineCatalog';

/**
 * Compile-time catalog — offline / PWA fallback when the API is unavailable.
 *
 * Uses the public courses-only snapshot: exactly the canonical Free 24, with
 * no paid navigation, lesson body, checkpoint, or full plugin metadata bank.
 *
 * A missing generated snapshot is an empty offline catalog. Authoring sources
 * are intentionally excluded from the production browser graph.
 */
export const staticCatalog = buildCatalog(
  publicOfflineCourses(offlineCatalogSnapshot.courses),
  undefined,
);
