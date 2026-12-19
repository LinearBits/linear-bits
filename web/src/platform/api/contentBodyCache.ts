/**
 * Persistent in-flight + resolved caches for catalog-omitted bodies.
 *
 * Public catalog intentionally strips lesson_body; readings/quizzes pay a
 * per-open GET. Caching the promise (and prefetching on hover / open / next)
 * collapses that latency without bloating the catalog payload.
 *
 * Catalog lookups stay outside platform (platform ⇏ content). Callers that
 * know an item kind should call prefetchStudioItem; id-only warmup belongs in
 * store/shell helpers that may read the catalog.
 */

import {
  clearContentProblemCache,
  pullContentCheckpointResult,
  pullContentItemResult,
  pullContentProblem,
  pullContentProblemBrief,
  type ApiContentCheckpoint,
  type ApiContentItem,
} from './contentApi';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import type { PlatformResult } from './platformClient';

const itemResultCache = new AsyncLruCache<string, PlatformResult<ApiContentItem>>({
  keep: (result) => result.ok && result.data != null,
});
const checkpointResultCache = new AsyncLruCache<string, PlatformResult<ApiContentCheckpoint>>({
  // A 204 or a 200 with no document is not "this quiz does not exist". Caching
  // it made every later open in the session skip the server. Same rule as
  // lesson bodies above. See Learn infra flaw audit item 23.
  keep: (result) => result.ok && result.data != null,
});
const checkpointFlights = new Map<string, AbortController>();
let activeContentAudienceKey = '';
let activeProblemAccessAudienceKey = '';
const audienceCacheClearers = new Set<() => void>();
let contentBodyCacheEpoch = 0;
const contentBodyCacheListeners = new Set<() => void>();
let contentBodyCacheNotifyScheduled = false;

function bumpContentBodyCacheEpoch(): void {
  contentBodyCacheEpoch += 1;
  if (contentBodyCacheNotifyScheduled) return;
  contentBodyCacheNotifyScheduled = true;
  // CatalogProvider clears during render when the audience key changes.
  // Notifying on that stack would update a mounted brief while another
  // component is still rendering.
  queueMicrotask(() => {
    contentBodyCacheNotifyScheduled = false;
    for (const listener of contentBodyCacheListeners) listener();
  });
}

/** Painted statements subscribe so a grant does not leave the old body on screen. */
export function subscribeContentBodyCacheEpoch(listener: () => void): () => void {
  contentBodyCacheListeners.add(listener);
  return () => contentBodyCacheListeners.delete(listener);
}

export function getContentBodyCacheEpoch(): number {
  return contentBodyCacheEpoch;
}

/** Register another lazily-loaded, viewer-painted payload cache for identity clearing. */
export function registerContentAudienceCacheClearer(clear: () => void): () => void {
  audienceCacheClearers.add(clear);
  return () => audienceCacheClearers.delete(clear);
}

/**
 * The one request behind an in-flight item body. It carries its own signal, not
 * a caller's, because every caller shares its promise. It is aborted once every
 * reader that joined it has withdrawn: a reader without a signal never does, and
 * prefetch hints never join, or the lesson host's own warm-up would pin the GET
 * of every page a reader leaves mid-load.
 */
interface ItemFlight {
  readonly controller: AbortController;
  waiters: number;
  settled: boolean;
  readonly detachListeners: (() => void)[];
}

const itemFlights = new Map<string, ItemFlight>();

/**
 * `signal` withdraws only this caller: the shared request is aborted once every
 * waiting caller has withdrawn, and an aborted result is never cached.
 */
export function loadContentItemResult(
  id: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<PlatformResult<ApiContentItem>> {
  const result = itemResult(id);
  const flight = itemFlights.get(id);
  if (flight && !flight.settled) joinItemFlight(id, flight, signal);
  return result;
}

/** The cached or in-flight body, starting the shared request when there is neither. */
function itemResult(id: string): Promise<PlatformResult<ApiContentItem>> {
  return itemResultCache.getOrLoad(id, () => {
    const flight: ItemFlight = {
      controller: new AbortController(),
      waiters: 0,
      settled: false,
      detachListeners: [],
    };
    const request = pullContentItemResult(id, { signal: flight.controller.signal });
    itemFlights.set(id, flight);
    return request.finally(() => {
      flight.settled = true;
      for (const detach of flight.detachListeners.splice(0)) detach();
      if (itemFlights.get(id) === flight) itemFlights.delete(id);
    });
  });
}

function joinItemFlight(id: string, flight: ItemFlight, signal: AbortSignal | undefined): void {
  flight.waiters += 1;
  if (!signal) return;
  const leave = () => {
    flight.waiters -= 1;
    if (flight.waiters > 0) return;
    // Deferred a microtask so a caller re-subscribing in the same task (an effect
    // re-run, StrictMode's remount) rejoins the request instead of refetching it.
    queueMicrotask(() => {
      if (flight.settled || flight.waiters > 0 || flight.controller.signal.aborted) return;
      if (itemFlights.get(id) === flight) {
        itemFlights.delete(id);
        itemResultCache.delete(id);
      }
      flight.controller.abort();
    });
  };
  if (signal.aborted) {
    leave();
    return;
  }
  signal.addEventListener('abort', leave, { once: true });
  flight.detachListeners.push(() => signal.removeEventListener('abort', leave));
}

export async function loadContentItem(id: string): Promise<ApiContentItem | null> {
  const result = await loadContentItemResult(id);
  return result.ok ? result.data : null;
}

export function invalidateContentItem(id: string): void {
  itemResultCache.delete(id);
  const flight = itemFlights.get(id);
  if (!flight) return;
  itemFlights.delete(id);
  flight.settled = true;
  for (const detach of flight.detachListeners.splice(0)) detach();
  flight.controller.abort();
}

export function retryContentItem(id: string): Promise<ApiContentItem | null> {
  invalidateContentItem(id);
  return loadContentItem(id);
}

function prefetchContentItem(id: string | undefined): void {
  if (id) void itemResult(id).catch(() => undefined);
}

export function loadContentCheckpointResult(
  id: string,
  contentVersion?: string,
): Promise<PlatformResult<ApiContentCheckpoint>> {
  const key = checkpointResultCacheKey(id, contentVersion);
  return checkpointResultCache.getOrLoad(key, () => {
    const controller = new AbortController();
    checkpointFlights.set(key, controller);
    return pullContentCheckpointResult(id, { signal: controller.signal }).finally(() => {
      if (checkpointFlights.get(key) === controller) checkpointFlights.delete(key);
    });
  });
}

export function invalidateContentCheckpointResult(id: string): void {
  const prefix = checkpointResultCachePrefix(id);
  checkpointResultCache.deleteWhere((key) => key.startsWith(prefix));
  for (const [key, controller] of checkpointFlights) {
    if (!key.startsWith(prefix)) continue;
    checkpointFlights.delete(key);
    controller.abort();
  }
}

export function retryContentCheckpointResult(
  id: string,
  contentVersion?: string,
): Promise<PlatformResult<ApiContentCheckpoint>> {
  invalidateContentCheckpointResult(id);
  return loadContentCheckpointResult(id, contentVersion);
}

function prefetchContentCheckpointResult(id: string | undefined, contentVersion?: string): void {
  if (id) void loadContentCheckpointResult(id, contentVersion).catch(() => undefined);
}

function checkpointResultCachePrefix(id: string): string {
  return `${id.length}:${id}:`;
}

function checkpointResultCacheKey(id: string, contentVersion: string | undefined): string {
  return `${checkpointResultCachePrefix(id)}${contentVersion ?? ''}`;
}

export function prefetchContentProblem(id: string | undefined, itemId?: string): void {
  if (id) void pullContentProblem(id, itemId).catch(() => undefined);
}

export function prefetchContentProblemBrief(id: string | undefined, itemId?: string): void {
  if (id) void pullContentProblemBrief(id, itemId).catch(() => undefined);
}

type Prefetchable =
  | { id: string; kind: string; pluginId?: string; contentVersion?: string }
  | null
  | undefined;

const MAX_HOVER_BODY_PREFETCHES = 4;
const hoverBodyFlights = new Map<string, Promise<unknown>>();

function prefetchHoverBody(key: string, load: () => Promise<unknown>): void {
  if (hoverBodyFlights.has(key) || hoverBodyFlights.size >= MAX_HOVER_BODY_PREFETCHES) return;
  const flight = load();
  hoverBodyFlights.set(key, flight);
  void flight
    .catch(() => undefined)
    .finally(() => {
      if (hoverBodyFlights.get(key) === flight) hoverBodyFlights.delete(key);
    });
}

/** Bound speculative body reads; deliberate opens use the uncapped loaders. */
export function prefetchStudioHoverBody(item: Prefetchable): void {
  if (!item?.id) return;
  if (item.kind === 'reading') {
    prefetchHoverBody(`reading:${item.id}`, () => itemResult(item.id));
  } else if (item.kind === 'quiz') {
    prefetchHoverBody(`quiz:${checkpointResultCacheKey(item.id, item.contentVersion)}`, () =>
      loadContentCheckpointResult(item.id, item.contentVersion),
    );
  } else if (item.kind === 'problem') {
    const contentId = item.pluginId?.trim();
    const itemId = item.id.trim() || contentId;
    if (contentId && itemId) {
      prefetchHoverBody(`problem:${contentId}\0${itemId}`, () =>
        pullContentProblemBrief(contentId, itemId),
      );
    }
  }
}

/** Prefetch catalog-omitted API bodies when the caller already knows the kind. */
export function prefetchStudioItem(item: Prefetchable): void {
  if (!item?.id) return;
  if (item.kind === 'reading') {
    prefetchContentItem(item.id);
    return;
  }
  if (item.kind === 'quiz') {
    prefetchContentCheckpointResult(item.id, item.contentVersion);
    return;
  }
  if (item.kind === 'problem') {
    // Callers must pass the resolved content/plugin id (see problemContentIdForItem).
    // Never fall back to the curated item id — that 404s for twins like dijkstra.
    const contentId = item.pluginId?.trim();
    const itemId = item.id.trim() || contentId;
    if (contentId && itemId) {
      const audienceEpoch = contentBodyCacheEpoch;
      // The statement GET has to finish before the solutions query starts.
      // Firing both together lets the heavy read sit in front of the brief.
      void pullContentProblemBrief(contentId, itemId)
        .then(() => {
          if (contentBodyCacheEpoch !== audienceEpoch) return;
          prefetchContentProblem(contentId, itemId);
        })
        .catch(() => undefined);
    }
  }
}

/**
 * Drop every cached body (problem/item/checkpoint) — bodies are painted per
 * viewer, so CatalogProvider calls this when the viewer identity changes.
 * Without it, the in-place sign-in flow keeps serving guest-stripped payloads
 * to a just-signed-in (even Pro) user until a full reload.
 */
export function clearContentBodyCaches(): void {
  hoverBodyFlights.clear();
  const abandoned = Array.from(itemFlights.values());
  itemFlights.clear();
  itemResultCache.clear();
  for (const flight of abandoned) {
    flight.settled = true;
    for (const detach of flight.detachListeners.splice(0)) detach();
    flight.controller.abort();
  }
  checkpointResultCache.clear();
  const staleCheckpoints = Array.from(checkpointFlights.values());
  checkpointFlights.clear();
  for (const controller of staleCheckpoints) controller.abort();
  clearContentProblemCache();
  for (const clear of audienceCacheClearers) clear();
  bumpContentBodyCacheEpoch();
}

/** Clear viewer-painted bodies before descendants render for another owner/plan. */
export function setContentBodyCacheAudience(
  audienceKey: string,
  options?: { clearOnInitialHydrate?: boolean },
): void {
  const next = audienceKey.trim();
  if (next === activeContentAudienceKey) return;
  const wasInitialized = activeContentAudienceKey !== '';
  activeContentAudienceKey = next;
  if (wasInitialized || options?.clearOnInitialHydrate !== false) {
    clearContentBodyCaches();
  }
}

/** A plan or solution grant change must not reuse a previously paid problem body. */
export function setContentProblemAccessAudience(
  audienceKey: string,
  options: { clear?: boolean } = {},
): void {
  const next = audienceKey.trim();
  if (next === activeProblemAccessAudienceKey) return;
  activeProblemAccessAudienceKey = next;
  // `clear: false` only retags: the server gated what is cached by the session
  // cookie, so a pending → hydrated entitlements change leaves it valid.
  if (options.clear === false) return;
  clearContentProblemCache();
  bumpContentBodyCacheEpoch();
}

/** Test-only: drop every body cache between cases. */
export function resetContentBodyCacheForTests(): void {
  activeContentAudienceKey = '';
  activeProblemAccessAudienceKey = '';
  clearContentBodyCaches();
}
