/**
 * Catalog-aware studio body + plugin prefetch (store may import content + platform).
 * Surface chunk warmup is registered by shell via {@link registerStudioSurfaceWarmer}
 * so store stays free of shell imports.
 */

import { catalog, getLiveCatalogSource, subscribeCatalog } from '@/content/catalogStore';
import { isPositionallyPremium } from '@/content/catalogLock';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { prefetchPlugin } from '@/core/prefetchPlugin';
import type { Item, ItemKind } from '@/content/types';
import { prefetchStudioItem } from '@/platform/api/contentBodyCache';
import { OFFLINE_LESSON_IDS } from '@/content/_generated/offlineLessonIds';
import { loadOfflineSnapshot } from '@/content/loadOfflineSnapshot';
import {
  prefetchProblemSourceAvailability,
  problemSourceLookupId,
} from '@/lib/run/problemSourceAvailability';

type SurfaceWarmer = (kind: ItemKind | undefined, itemId?: string) => void;

/** The entitlement behind every Pro content wall (the plan's, not an offer's). */
const PREMIUM_CONTENT_ENTITLEMENT = 'premium_content';

/** Only the latest opens are worth warming; an offline session must not grow this forever. */
const MAX_PENDING_STUDIO_PREFETCH = 50;

interface PrefetchStudioBodiesState {
  warmSurface: SurfaceWarmer | undefined;
  /**
   * Ids opened before the compact boot catalog can classify them. A reading-body
   * guess hits GET /api/content/items/{id} for problems such as Two Sum and can
   * sit behind the catalog fill until the 15s client deadline. The retry runs
   * when a later catalog install can name the kind.
   */
  readonly pendingStudioPrefetch: Set<string>;
}

const PREFETCH_STUDIO_BODIES_TOKEN = createRuntimeToken<PrefetchStudioBodiesState>(
  'store/learn/prefetchStudioBodies',
);

function stateOf(runtime: AppRuntime): PrefetchStudioBodiesState {
  return runtime.get(PREFETCH_STUDIO_BODIES_TOKEN, (rt) => {
    const state: PrefetchStudioBodiesState = {
      warmSurface: undefined,
      pendingStudioPrefetch: new Set(),
    };
    subscribeCatalog(() => flushPendingStudioPrefetch(state, rt));
    rt.onAccountReset(() => {
      state.pendingStudioPrefetch.clear();
    });
    return state;
  });
}

/** Shell registers lazy Lesson/Checkpoint surface importers here. */
export function registerStudioSurfaceWarmer(warmer: SurfaceWarmer, runtime?: AppRuntime): void {
  if (!runtime) return;
  stateOf(runtime).warmSurface = warmer;
}

/**
 * Whether warming `item` would only fetch a refusal. `viewerEntitled` says the
 * viewer holds Pro content (a plan, a comp, staff). A static catalog, or one
 * painted before the viewer upgraded, still carries the item's Pro wall, so
 * for that viewer only a sign-in, a different entitlement, or an offer-only
 * purchase still stands between them and the body.
 */
function neighborIsPaywalled(item: Item, viewerEntitled: boolean): boolean {
  if (item.unlock?.requires_auth) return true;
  if (viewerEntitled) {
    const needs = item.unlock?.required_entitlement;
    if (needs) return needs !== PREMIUM_CONTENT_ENTITLEMENT;
    return Boolean(item.unlock?.required_offer_id);
  }
  if (item.locked === true) return true;
  if (item.unlock?.min_plan || item.unlock?.required_plan) {
    return true;
  }
  if (getLiveCatalogSource() !== 'static' || !catalog.topics) return false;
  return isPositionallyPremium(catalog, item.id);
}

/**
 * The page prints the statement from the public brief shards. Left to its first
 * render, they are requested only after the page's own chunk has arrived.
 */
export function warmProblemStatement(itemId: string): void {
  const item = catalog.getItem(itemId);
  if (item?.kind !== 'problem') return;
  void import('@/content/loadProblemBrief')
    .then((module) => module.preloadPublicProblemBrief(item))
    .catch(() => undefined);
}

function warmStudioItem(
  item: Item | null | undefined,
  warmPlugin = true,
  state?: PrefetchStudioBodiesState,
  runtime?: AppRuntime,
): void {
  if (!item) return;
  try {
    if (OFFLINE_LESSON_IDS.includes(item.id)) {
      void loadOfflineSnapshot();
      state?.warmSurface?.(item.kind, item.id);
      return;
    }
    if (item.kind === 'problem') {
      state?.warmSurface?.(item.kind, item.id);
      warmProblemStatement(item.id);
      try {
        prefetchProblemSourceAvailability(problemSourceLookupId(item), runtime);
      } catch {
        // Prefetch hints must never block the navigation they are warming.
      }
      // Same reason prefetchStudioSurfaces.ts defers this: a static import of
      // content/catalog.ts pulls the whole catalog + taxonomy graph (~22 KiB gzip)
      // into the boot chunk of every pageview — including marketing pages that
      // never open a problem — for what is only a prefetch *hint*. By the time a
      // learner is about to open a problem the module is already evaluated, so this
      // resolves from cache rather than costing a fetch.
      void import('@/content/catalog')
        .then(({ problemContentIdForItem }) => {
          const contentId = problemContentIdForItem(item);
          prefetchStudioItem({ id: item.id, kind: item.kind, pluginId: contentId });
          if (warmPlugin) prefetchPlugin(contentId);
        })
        .catch(() => undefined);
      return;
    }
    prefetchStudioItem(item);
    state?.warmSurface?.(item.kind, item.id);
  } catch {
    // Hostile catalog payloads (throwing getters, bad plugin ids) must not
    // take down the navigation that asked for a prefetch hint.
  }
}

function addPendingStudioPrefetch(state: PrefetchStudioBodiesState, id: string): void {
  state.pendingStudioPrefetch.delete(id);
  state.pendingStudioPrefetch.add(id);
  if (state.pendingStudioPrefetch.size <= MAX_PENDING_STUDIO_PREFETCH) return;
  const oldest = state.pendingStudioPrefetch.values().next().value;
  if (oldest !== undefined) state.pendingStudioPrefetch.delete(oldest);
}

function authoritativeCatalogInstalled(): boolean {
  const items = catalog.items;
  return getLiveCatalogSource() === 'api' && Array.isArray(items) && items.length > 0;
}

function flushPendingStudioPrefetch(state: PrefetchStudioBodiesState, runtime: AppRuntime): void {
  if (state.pendingStudioPrefetch.size === 0) return;
  const pending = [...state.pendingStudioPrefetch];
  state.pendingStudioPrefetch.clear();
  for (const id of pending) {
    const item = catalog.getItem(id);
    if (item) {
      warmStudioItem(item, true, state, runtime);
      continue;
    }
    if (!authoritativeCatalogInstalled()) addPendingStudioPrefetch(state, id);
  }
}

/** Prefetch by id using the live catalog kind for a deliberate open. */
export function prefetchStudioItemById(itemId: string | undefined, runtime?: AppRuntime): void {
  const id = itemId?.trim();
  if (!id) return;
  const state = runtime ? stateOf(runtime) : undefined;
  const item = catalog.getItem(id);
  if (item) {
    warmStudioItem(item, true, state, runtime);
    return;
  }
  // Legacy aliases name archived duplicate problems; the API 404s their item id.
  if (canonicalItemId(id) !== id) return;
  if (OFFLINE_LESSON_IDS.includes(id)) {
    void loadOfflineSnapshot();
    return;
  }
  if (state) addPendingStudioPrefetch(state, id);
}

/** After a lesson/checkpoint paints, warm the next curriculum neighbor body + surface. */
export function prefetchCurriculumBodyNeighbors(
  itemId: string,
  viewerEntitled = false,
  runtime?: AppRuntime,
): void {
  const { next } = catalog.curriculumAdjacent(itemId);
  if (!next || neighborIsPaywalled(next, viewerEntitled)) return;
  warmStudioItem(next, true, runtime ? stateOf(runtime) : undefined, runtime);
}

/** After a problem paints, warm the next body without retaining an unused plugin chunk. */
export function prefetchProblemNeighbors(
  itemId: string,
  viewerEntitled = false,
  runtime?: AppRuntime,
): void {
  const { next } = catalog.adjacent(itemId);
  if (!next || neighborIsPaywalled(next, viewerEntitled)) return;
  warmStudioItem(next, false, runtime ? stateOf(runtime) : undefined, runtime);
}

/** Test-only: clear the shell-registered surface warmer on the given runtime. */
export function resetStudioSurfaceWarmerForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const state = stateOf(runtime);
  state.warmSurface = undefined;
  state.pendingStudioPrefetch.clear();
}
