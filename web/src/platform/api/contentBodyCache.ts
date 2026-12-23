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
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { PlatformResult } from './platformClient';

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

interface ContentBodyState {
  readonly itemResultStore: AsyncLruCache<string, PlatformResult<ApiContentItem>>;
  readonly checkpointResultStore: AsyncLruCache<string, PlatformResult<ApiContentCheckpoint>>;
  readonly checkpointFlights: Map<string, AbortController>;
  readonly itemFlights: Map<string, ItemFlight>;
  readonly hoverBodyFlights: Map<string, Promise<unknown>>;
  activeContentAudienceKey: string;
  activeProblemAccessAudienceKey: string;
  readonly audienceClearers: Set<() => void>;
  epoch: number;
  readonly listeners: Set<() => void>;
  notifyScheduled: boolean;
}

const CONTENT_BODY_STATE_TOKEN = createRuntimeToken<ContentBodyState>(
  'platform/api/contentBodyCache',
);

function clearStateEntries(state: ContentBodyState, runtime: AppRuntime): void {
  state.hoverBodyFlights.clear();
  const abandoned = Array.from(state.itemFlights.values());
  state.itemFlights.clear();
  state.itemResultStore.clear();
  for (const flight of abandoned) {
    flight.settled = true;
    for (const detach of flight.detachListeners.splice(0)) detach();
    flight.controller.abort();
  }
  state.checkpointResultStore.clear();
  const staleCheckpoints = Array.from(state.checkpointFlights.values());
  state.checkpointFlights.clear();
  for (const controller of staleCheckpoints) controller.abort();
  clearContentProblemCache(runtime);
  for (const clear of state.audienceClearers) clear();
  bumpEpoch(state);
}

function contentBodyStateFor(runtime: AppRuntime): ContentBodyState {
  return runtime.get(CONTENT_BODY_STATE_TOKEN, (rt) => {
    const state: ContentBodyState = {
      itemResultStore: new AsyncLruCache<string, PlatformResult<ApiContentItem>>({
        keep: (result) => result.ok && result.data != null,
      }),
      checkpointResultStore: new AsyncLruCache<string, PlatformResult<ApiContentCheckpoint>>({
        // A 204 or a 200 with no document is not "this quiz does not exist".
        keep: (result) => result.ok && result.data != null,
      }),
      checkpointFlights: new Map(),
      itemFlights: new Map(),
      hoverBodyFlights: new Map(),
      activeContentAudienceKey: '',
      activeProblemAccessAudienceKey: '',
      audienceClearers: new Set(),
      epoch: 0,
      listeners: new Set(),
      notifyScheduled: false,
    };
    rt.onAccountReset(() => {
      state.activeContentAudienceKey = '';
      state.activeProblemAccessAudienceKey = '';
      clearStateEntries(state, rt);
    });
    return state;
  });
}

function bumpEpoch(state: ContentBodyState): void {
  state.epoch += 1;
  if (state.notifyScheduled) return;
  state.notifyScheduled = true;
  // CatalogProvider clears during render when the audience key changes.
  // Notifying on that stack would update a mounted brief while another
  // component is still rendering.
  queueMicrotask(() => {
    state.notifyScheduled = false;
    for (const listener of state.listeners) listener();
  });
}

/** Painted statements subscribe so a grant does not leave the old body on screen. */
export function subscribeContentBodyCacheEpoch(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const { listeners } = contentBodyStateFor(runtime);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getContentBodyCacheEpoch(runtime: AppRuntime = currentAppRuntime()): number {
  return contentBodyStateFor(runtime).epoch;
}

/** Register another lazily-loaded, viewer-painted payload cache for identity clearing. */
export function registerContentAudienceCacheClearer(
  clear: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const { audienceClearers } = contentBodyStateFor(runtime);
  audienceClearers.add(clear);
  return () => audienceClearers.delete(clear);
}

/**
 * `signal` withdraws only this caller: the shared request is aborted once every
 * waiting caller has withdrawn, and an aborted result is never cached.
 */
export function loadContentItemResult(
  id: string,
  { signal, runtime = currentAppRuntime() }: { signal?: AbortSignal; runtime?: AppRuntime } = {},
): Promise<PlatformResult<ApiContentItem>> {
  const state = contentBodyStateFor(runtime);
  const result = itemResult(state, id);
  const flight = state.itemFlights.get(id);
  if (flight && !flight.settled) joinItemFlight(state, id, flight, signal);
  return result;
}

/** The cached or in-flight body, starting the shared request when there is neither. */
function itemResult(state: ContentBodyState, id: string): Promise<PlatformResult<ApiContentItem>> {
  return state.itemResultStore.getOrLoad(id, () => {
    const flight: ItemFlight = {
      controller: new AbortController(),
      waiters: 0,
      settled: false,
      detachListeners: [],
    };
    const request = pullContentItemResult(id, { signal: flight.controller.signal });
    state.itemFlights.set(id, flight);
    return request.finally(() => {
      flight.settled = true;
      for (const detach of flight.detachListeners.splice(0)) detach();
      if (state.itemFlights.get(id) === flight) state.itemFlights.delete(id);
    });
  });
}

function joinItemFlight(
  state: ContentBodyState,
  id: string,
  flight: ItemFlight,
  signal: AbortSignal | undefined,
): void {
  flight.waiters += 1;
  if (!signal) return;
  const leave = () => {
    flight.waiters -= 1;
    if (flight.waiters > 0) return;
    // Deferred a microtask so a caller re-subscribing in the same task (an effect
    // re-run, StrictMode's remount) rejoins the request instead of refetching it.
    queueMicrotask(() => {
      if (flight.settled || flight.waiters > 0 || flight.controller.signal.aborted) return;
      if (state.itemFlights.get(id) === flight) {
        state.itemFlights.delete(id);
        state.itemResultStore.delete(id);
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

export async function loadContentItem(
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ApiContentItem | null> {
  const result = await loadContentItemResult(id, { runtime });
  return result.ok ? result.data : null;
}

export function invalidateContentItem(id: string, runtime: AppRuntime = currentAppRuntime()): void {
  const state = contentBodyStateFor(runtime);
  state.itemResultStore.delete(id);
  const flight = state.itemFlights.get(id);
  if (!flight) return;
  state.itemFlights.delete(id);
  flight.settled = true;
  for (const detach of flight.detachListeners.splice(0)) detach();
  flight.controller.abort();
}

export function retryContentItem(
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ApiContentItem | null> {
  invalidateContentItem(id, runtime);
  return loadContentItem(id, runtime);
}

function prefetchContentItem(
  id: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!id || !runtime) return;
  void itemResult(contentBodyStateFor(runtime), id).catch(() => undefined);
}

export function loadContentCheckpointResult(
  id: string,
  contentVersion?: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<ApiContentCheckpoint>> {
  const state = contentBodyStateFor(runtime);
  const key = checkpointResultCacheKey(id, contentVersion);
  return state.checkpointResultStore.getOrLoad(key, () => {
    const controller = new AbortController();
    state.checkpointFlights.set(key, controller);
    return pullContentCheckpointResult(id, { signal: controller.signal }).finally(() => {
      if (state.checkpointFlights.get(key) === controller) state.checkpointFlights.delete(key);
    });
  });
}

export function invalidateContentCheckpointResult(
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = contentBodyStateFor(runtime);
  const prefix = checkpointResultCachePrefix(id);
  state.checkpointResultStore.deleteWhere((key) => key.startsWith(prefix));
  for (const [key, controller] of state.checkpointFlights) {
    if (!key.startsWith(prefix)) continue;
    state.checkpointFlights.delete(key);
    controller.abort();
  }
}

export function retryContentCheckpointResult(
  id: string,
  contentVersion?: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<ApiContentCheckpoint>> {
  invalidateContentCheckpointResult(id, runtime);
  return loadContentCheckpointResult(id, contentVersion, runtime);
}

function prefetchContentCheckpointResult(
  id: string | undefined,
  contentVersion?: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (id) void loadContentCheckpointResult(id, contentVersion, runtime).catch(() => undefined);
}

function checkpointResultCachePrefix(id: string): string {
  return `${id.length}:${id}:`;
}

function checkpointResultCacheKey(id: string, contentVersion: string | undefined): string {
  return `${checkpointResultCachePrefix(id)}${contentVersion ?? ''}`;
}

export function prefetchContentProblem(
  id: string | undefined,
  itemId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (id) void pullContentProblem(id, itemId, runtime).catch(() => undefined);
}

export function prefetchContentProblemBrief(
  id: string | undefined,
  itemId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (id) void pullContentProblemBrief(id, itemId, runtime).catch(() => undefined);
}

type Prefetchable =
  { id: string; kind: string; pluginId?: string; contentVersion?: string } | null | undefined;

const MAX_HOVER_BODY_PREFETCHES = 4;

function prefetchHoverBody(
  state: ContentBodyState,
  key: string,
  load: () => Promise<unknown>,
): void {
  if (state.hoverBodyFlights.has(key) || state.hoverBodyFlights.size >= MAX_HOVER_BODY_PREFETCHES) {
    return;
  }
  const flight = load();
  state.hoverBodyFlights.set(key, flight);
  void flight
    .catch(() => undefined)
    .finally(() => {
      if (state.hoverBodyFlights.get(key) === flight) state.hoverBodyFlights.delete(key);
    });
}

/** Bound speculative body reads; deliberate opens use the uncapped loaders. */
export function prefetchStudioHoverBody(
  item: Prefetchable,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!item?.id || !runtime) return;
  const state = contentBodyStateFor(runtime);
  if (item.kind === 'reading') {
    prefetchHoverBody(state, `reading:${item.id}`, () => itemResult(state, item.id));
  } else if (item.kind === 'quiz') {
    prefetchHoverBody(state, `quiz:${checkpointResultCacheKey(item.id, item.contentVersion)}`, () =>
      loadContentCheckpointResult(item.id, item.contentVersion, runtime),
    );
  } else if (item.kind === 'problem') {
    const contentId = item.pluginId?.trim();
    const itemId = item.id.trim() || contentId;
    if (contentId && itemId) {
      prefetchHoverBody(state, `problem:${contentId}\0${itemId}`, () =>
        pullContentProblemBrief(contentId, itemId, runtime),
      );
    }
  }
}

/** Prefetch catalog-omitted API bodies when the caller already knows the kind. */
export function prefetchStudioItem(
  item: Prefetchable,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!item?.id || !runtime) return;
  if (item.kind === 'reading') {
    prefetchContentItem(item.id, runtime);
    return;
  }
  if (item.kind === 'quiz') {
    prefetchContentCheckpointResult(item.id, item.contentVersion, runtime);
    return;
  }
  if (item.kind === 'problem') {
    // Callers must pass the resolved content/plugin id (see problemContentIdForItem).
    // Never fall back to the curated item id — that 404s for twins like dijkstra.
    const contentId = item.pluginId?.trim();
    const itemId = item.id.trim() || contentId;
    if (contentId && itemId) {
      const state = contentBodyStateFor(runtime);
      const audienceEpoch = state.epoch;
      // The statement GET has to finish before the solutions query starts.
      // Firing both together lets the heavy read sit in front of the brief.
      void pullContentProblemBrief(contentId, itemId, runtime)
        .then(() => {
          if (state.epoch !== audienceEpoch) return;
          prefetchContentProblem(contentId, itemId, runtime);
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
export function clearContentBodyCaches(runtime: AppRuntime = currentAppRuntime()): void {
  clearStateEntries(contentBodyStateFor(runtime), runtime);
}

/** Clear viewer-painted bodies before descendants render for another owner/plan. */
export function setContentBodyCacheAudience(
  audienceKey: string,
  options?: { clearOnInitialHydrate?: boolean; runtime?: AppRuntime },
): void {
  const runtime = options?.runtime ?? currentAppRuntime();
  const state = contentBodyStateFor(runtime);
  const next = audienceKey.trim();
  if (next === state.activeContentAudienceKey) return;
  const wasInitialized = state.activeContentAudienceKey !== '';
  state.activeContentAudienceKey = next;
  if (wasInitialized || options?.clearOnInitialHydrate !== false) {
    clearStateEntries(state, runtime);
  }
}

/** A plan or solution grant change must not reuse a previously paid problem body. */
export function setContentProblemAccessAudience(
  audienceKey: string,
  options: { clear?: boolean; runtime?: AppRuntime } = {},
): void {
  const runtime = options.runtime ?? currentAppRuntime();
  const state = contentBodyStateFor(runtime);
  const next = audienceKey.trim();
  if (next === state.activeProblemAccessAudienceKey) return;
  state.activeProblemAccessAudienceKey = next;
  // `clear: false` only retags: the server gated what is cached by the session
  // cookie, so a pending → hydrated entitlements change leaves it valid.
  if (options.clear === false) return;
  clearContentProblemCache(runtime);
  bumpEpoch(state);
}

/** Test-only: drop every body cache between cases. */
export function resetContentBodyCacheForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = contentBodyStateFor(runtime);
  state.activeContentAudienceKey = '';
  state.activeProblemAccessAudienceKey = '';
  clearStateEntries(state, runtime);
}
