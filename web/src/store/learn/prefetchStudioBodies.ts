/**
 * Catalog-aware studio body + plugin prefetch (store may import content + platform).
 * Surface chunk warmup is registered by shell via {@link registerStudioSurfaceWarmer}
 * so store stays free of shell imports.
 */

import { getLiveCatalog, getLiveCatalogSource, subscribeCatalog } from '@/content/catalogStore';
import { isPositionallyPremium } from '@/content/catalogLock';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { prefetchPlugin } from '@/core/prefetchPlugin';
import type { Item, ItemKind } from '@/content/types';
import {
  prefetchStudioHoverBody,
  prefetchStudioItem as prefetchStudioBody,
} from '@/platform/api/contentBodyCache';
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

type PrefetchableItem = { id: string; kind: ItemKind; pluginId?: string };

interface PrefetchStudioBodiesState {
  warmSurface: SurfaceWarmer | undefined;
  warmProblemBook: (() => void) | undefined;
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
      warmProblemBook: undefined,
      pendingStudioPrefetch: new Set(),
    };
    subscribeCatalog(() => flushPendingStudioPrefetch(state, rt), rt);
    rt.onAccountReset(() => {
      state.pendingStudioPrefetch.clear();
    });
    return state;
  });
}

/** Shell registers lazy Lesson/Checkpoint surface importers here. */
export function registerStudioSurfaceWarmer(
  warmer: SurfaceWarmer,
  runtime: AppRuntime = currentAppRuntime(),
  problemBookWarmer?: () => void,
): void {
  const state = stateOf(runtime);
  state.warmSurface = warmer;
  state.warmProblemBook = problemBookWarmer;
}

/**
 * Whether warming `item` would only fetch a refusal. `viewerEntitled` says the
 * viewer holds Pro content (a plan, a comp, staff). A static catalog, or one
 * painted before the viewer upgraded, still carries the item's Pro wall, so
 * for that viewer only a sign-in, a different entitlement, or an offer-only
 * purchase still stands between them and the body.
 */
function neighborIsPaywalled(
  item: Item,
  viewerEntitled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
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
  const liveCatalog = getLiveCatalog(runtime);
  if (getLiveCatalogSource(runtime) !== 'static' || !liveCatalog.topics) return false;
  return isPositionallyPremium(liveCatalog, item.id);
}

/**
 * The page prints the statement from the public brief shards. Left to its first
 * render, they are requested only after the page's own chunk has arrived.
 */
export function warmProblemStatement(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const item = getLiveCatalog(runtime).getItem(itemId);
  if (item?.kind !== 'problem') return;
  void import('@/content/loadProblemBrief')
    .then((module) => module.preloadPublicProblemBrief(item))
    .catch(() => undefined);
}

function warmStudioItem(
  item: PrefetchableItem | null | undefined,
  warmPlugin = true,
  state?: PrefetchStudioBodiesState,
  runtime: AppRuntime = currentAppRuntime(),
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
      warmProblemStatement(item.id, runtime);
      try {
        prefetchProblemSourceAvailability(problemSourceLookupId(item), runtime);
      } catch {
        // Prefetch hints must never block the navigation they are warming.
      }
      // Same reason panels/prefetchStudioSurfaces.ts defers this: a static import of
      // content/catalog.ts pulls the whole catalog + taxonomy graph (~22 KiB gzip)
      // into the boot chunk of every pageview — including marketing pages that
      // never open a problem — for what is only a prefetch *hint*. By the time a
      // learner is about to open a problem the module is already evaluated, so this
      // resolves from cache rather than costing a fetch.
      void import('@/content/catalog')
        .then(({ problemContentIdForItem }) => {
          const contentId = problemContentIdForItem(item);
          prefetchStudioBody({ id: item.id, kind: item.kind, pluginId: contentId });
          if (warmPlugin) prefetchPlugin(contentId);
        })
        .catch(() => undefined);
      return;
    }
    prefetchStudioBody(item);
    state?.warmSurface?.(item.kind, item.id);
  } catch {
    // Hostile catalog payloads (throwing getters, bad plugin ids) must not
    // take down the navigation that asked for a prefetch hint.
  }
}

/** Prefetch body + surface/plugin chunk for a catalog item the learner is about to open. */
export function prefetchStudioItem(
  item: PrefetchableItem | null | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  warmStudioItem(item, true, stateOf(runtime), runtime);
}

/**
 * Problem hover warms the statement and the page every problem opens in; plugin
 * chunks and full bodies wait for open.
 */
export function prefetchStudioHoverItem(
  item: PrefetchableItem | null | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!item) return;
  const state = stateOf(runtime);
  if (OFFLINE_LESSON_IDS.includes(item.id)) {
    warmStudioItem(item, true, state, runtime);
    return;
  }
  if (item.kind !== 'problem') {
    prefetchStudioHoverBody(item);
    state.warmSurface?.(item.kind, item.id);
    return;
  }
  state.warmProblemBook?.();
  warmProblemStatement(item.id, runtime);
  void import('@/content/catalog')
    .then(({ problemContentIdForItem }) => {
      prefetchStudioHoverBody({ ...item, pluginId: problemContentIdForItem(item) });
    })
    .catch(() => undefined);
}

function addPendingStudioPrefetch(state: PrefetchStudioBodiesState, id: string): void {
  state.pendingStudioPrefetch.delete(id);
  state.pendingStudioPrefetch.add(id);
  if (state.pendingStudioPrefetch.size <= MAX_PENDING_STUDIO_PREFETCH) return;
  const oldest = state.pendingStudioPrefetch.values().next().value;
  if (oldest !== undefined) state.pendingStudioPrefetch.delete(oldest);
}

function authoritativeCatalogInstalled(runtime: AppRuntime): boolean {
  const items = getLiveCatalog(runtime).items;
  return getLiveCatalogSource(runtime) === 'api' && Array.isArray(items) && items.length > 0;
}

function flushPendingStudioPrefetch(state: PrefetchStudioBodiesState, runtime: AppRuntime): void {
  if (state.pendingStudioPrefetch.size === 0) return;
  const pending = [...state.pendingStudioPrefetch];
  state.pendingStudioPrefetch.clear();
  const liveCatalog = getLiveCatalog(runtime);
  for (const id of pending) {
    const item = liveCatalog.getItem(id);
    if (item) {
      warmStudioItem(item, true, state, runtime);
      continue;
    }
    if (!authoritativeCatalogInstalled(runtime)) addPendingStudioPrefetch(state, id);
  }
}

/** Prefetch by id using the live catalog kind for a deliberate open. */
export function prefetchStudioItemById(
  itemId: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const id = itemId?.trim();
  if (!id) return;
  const state = stateOf(runtime);
  const item = getLiveCatalog(runtime).getItem(id);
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
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const { next } = getLiveCatalog(runtime).curriculumAdjacent(itemId);
  if (!next || neighborIsPaywalled(next, viewerEntitled, runtime)) return;
  warmStudioItem(next, true, stateOf(runtime), runtime);
}

/** After a problem paints, warm the next body without retaining an unused plugin chunk. */
export function prefetchProblemNeighbors(
  itemId: string,
  viewerEntitled = false,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const { next } = getLiveCatalog(runtime).adjacent(itemId);
  if (!next || neighborIsPaywalled(next, viewerEntitled, runtime)) return;
  warmStudioItem(next, false, stateOf(runtime), runtime);
}

/** Test-only: clear the shell-registered surface warmer on the given runtime. */
export function resetStudioSurfaceWarmerForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  state.warmSurface = undefined;
  state.warmProblemBook = undefined;
  state.pendingStudioPrefetch.clear();
}
