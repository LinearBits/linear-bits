import type { MemoryRoomPayload } from '@/lib/memory/roomSpec';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { EMPTY_RESPONSE_ERROR_MESSAGE } from '@linearbits/shared/api';
import { platformFetchResult, type PlatformResult } from './platformClient';

const MEMORY_ROOM_CACHE_TTL_MS = 5 * 60 * 1_000;
const MEMORY_ROOM_CACHE_MAX_ENTRIES = 16;
const MEMORY_ROOM_CACHE_INVALIDATED_EVENT = 'linearbits:memory-room-cache-invalidated';

type CachedRoom = Readonly<{
  expiresAt: number;
  request: Promise<PlatformResult<MemoryRoomPayload>>;
  settled: boolean;
}>;

/**
 * The HTTP read behind one room. Callers bring their own signals, but the
 * request does not: a StrictMode remount aborts its signal and immediately
 * joins again, and forwarding that signal cancelled the GET.
 */
type RoomFlight = {
  readonly controller: AbortController;
  subscribers: number;
  /** A caller without a signal never withdraws, so the read stays alive. */
  retain: boolean;
  abandoned: boolean;
};

interface MemoryRoomCacheState {
  readonly roomFlights: Map<string, RoomFlight>;
  readonly roomCache: Map<string, CachedRoom>;
  activeAudienceKey: string;
  audienceInvalidationPending: boolean;
  cacheRevision: number;
}

const MEMORY_ROOM_STORE_TOKEN = createRuntimeToken<MemoryRoomCacheState>(
  'platform/api/memoryRoomsApi',
);

function cacheStateOf(runtime: AppRuntime): MemoryRoomCacheState {
  return runtime.get(MEMORY_ROOM_STORE_TOKEN, (rt) => {
    const state: MemoryRoomCacheState = {
      roomFlights: new Map(),
      roomCache: new Map(),
      activeAudienceKey: '',
      audienceInvalidationPending: false,
      cacheRevision: 0,
    };
    rt.onAccountReset(() => {
      clearMemoryRoomCacheState(state);
    });
    return state;
  });
}

function rememberRoom(state: MemoryRoomCacheState, key: string, entry: CachedRoom): void {
  const now = Date.now();
  for (const [cachedKey, cached] of state.roomCache) {
    if (cached.expiresAt <= now) state.roomCache.delete(cachedKey);
  }
  state.roomCache.delete(key);
  state.roomCache.set(key, entry);
  while (state.roomCache.size > MEMORY_ROOM_CACHE_MAX_ENTRIES) {
    const oldest = state.roomCache.keys().next().value;
    if (oldest === undefined) break;
    state.roomCache.delete(oldest);
  }
}

function notifyMemoryRoomCacheInvalidation(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(MEMORY_ROOM_CACHE_INVALIDATED_EVENT));
}

function clearMemoryRoomCacheState(state: MemoryRoomCacheState): void {
  state.cacheRevision += 1;
  state.roomCache.clear();
  for (const flight of state.roomFlights.values()) {
    flight.abandoned = true;
    flight.controller.abort();
  }
  state.roomFlights.clear();
  state.audienceInvalidationPending = false;
  notifyMemoryRoomCacheInvalidation();
}

/**
 * Scope every paid-room cache entry to one resolved auth/billing audience.
 * Called while the auth provider renders so a previous owner's payload is
 * masked before descendants can render on an account switch. React subscribers
 * are notified separately after commit by
 * {@link flushMemoryRoomCacheAudienceInvalidation}.
 */
export function setMemoryRoomCacheAudience(audienceKey: string, runtime: AppRuntime): void {
  const state = cacheStateOf(runtime);
  const next = audienceKey.trim();
  if (next === state.activeAudienceKey) return;
  state.activeAudienceKey = next;
  state.cacheRevision += 1;
  state.roomCache.clear();
  state.audienceInvalidationPending = true;
}

export function memoryRoomCacheAudience(runtime: AppRuntime): string {
  return cacheStateOf(runtime).activeAudienceKey;
}

/** Notify mounted consumers after the render-time audience mask has committed. */
export function flushMemoryRoomCacheAudienceInvalidation(runtime: AppRuntime): void {
  const state = cacheStateOf(runtime);
  if (!state.audienceInvalidationPending) return;
  state.audienceInvalidationPending = false;
  notifyMemoryRoomCacheInvalidation();
}

/** Drop paid authored data whenever the authenticated audience changes. */
export function clearMemoryRoomCache(runtime: AppRuntime): void {
  clearMemoryRoomCacheState(cacheStateOf(runtime));
}

export function subscribeMemoryRoomCacheInvalidation(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(MEMORY_ROOM_CACHE_INVALIDATED_EVENT, handler);
  return () => {
    window.removeEventListener(MEMORY_ROOM_CACHE_INVALIDATED_EVENT, handler);
  };
}

// An active view can stop waiting without cancelling a prefetch shared by the next room.
function observeCachedRoom(
  request: Promise<PlatformResult<MemoryRoomPayload>>,
  signal: AbortSignal,
): Promise<PlatformResult<MemoryRoomPayload>> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener('abort', onAbort);
      resolve({ ok: false, status: 0, error: 'Request aborted', reason: 'aborted' });
    };
    signal.addEventListener('abort', onAbort, { once: true });
    request.then(
      (result) => {
        signal.removeEventListener('abort', onAbort);
        resolve(result);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
    if (signal.aborted) onAbort();
  });
}

/**
 * Fetch one entitled room. Only successful responses are retained briefly;
 * auth, upgrade, unknown-room, and unavailable responses are always retried.
 */
export function pullMemoryRoom(
  itemId: string,
  signal: AbortSignal | undefined,
  runtime: AppRuntime,
): Promise<PlatformResult<MemoryRoomPayload>> {
  const id = itemId.trim();
  if (!id) {
    return Promise.resolve({ ok: false, status: 404, error: 'memory room not found' });
  }

  const state = cacheStateOf(runtime);
  const audienceKey = state.activeAudienceKey;
  const requestRevision = state.cacheRevision;
  const cacheKey = audienceKey ? `${audienceKey}\0${id}` : '';

  if (cacheKey && !signal?.aborted) {
    const cached = state.roomCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      state.roomCache.delete(cacheKey);
      state.roomCache.set(cacheKey, cached);
      const flight = cached.settled ? undefined : state.roomFlights.get(cacheKey);
      if (flight) {
        if (!signal) {
          flight.retain = true;
          return cached.request;
        }
        flight.subscribers += 1;
        return watchRoomFlight(state, flight, cacheKey, cached.request, signal);
      }
      return signal && !cached.settled ? observeCachedRoom(cached.request, signal) : cached.request;
    } else if (cached) state.roomCache.delete(cacheKey);
  }

  if (signal?.aborted) {
    return Promise.resolve({ ok: false, status: 0, error: 'Request aborted', reason: 'aborted' });
  }

  const flight: RoomFlight = {
    controller: new AbortController(),
    subscribers: signal ? 1 : 0,
    retain: !signal,
    abandoned: false,
  };
  if (cacheKey) state.roomFlights.set(cacheKey, flight);

  const request = platformFetchResult<MemoryRoomPayload>(
    `/api/learn/memory-rooms/${encodeURIComponent(id)}`,
    flight.retain ? {} : { signal: flight.controller.signal },
  ).then((result) => {
    const normalized =
      result.ok && result.data == null
        ? { ok: false as const, status: result.status, error: EMPTY_RESPONSE_ERROR_MESSAGE }
        : result;
    const cached = cacheKey ? state.roomCache.get(cacheKey) : undefined;
    const currentFlight = cacheKey ? state.roomFlights.get(cacheKey) : undefined;
    if (currentFlight === flight) state.roomFlights.delete(cacheKey);
    // A 204 or a 200 with no payload used to sit in this cache for five
    // minutes and decode as "room missing", so reopening never asked again.
    // Auth, upgrade, and unknown-room failures were already uncached.
    if (!normalized.ok && cached?.request === request) {
      state.roomCache.delete(cacheKey);
    }
    const stillWanted = flight.retain || flight.subscribers > 0;
    if (
      normalized.ok &&
      normalized.data != null &&
      cacheKey &&
      stillWanted &&
      !flight.abandoned &&
      state.activeAudienceKey === audienceKey &&
      state.cacheRevision === requestRevision
    ) {
      if (!cached || cached.expiresAt <= Date.now() || cached.request === request) {
        rememberRoom(state, cacheKey, {
          expiresAt: Date.now() + MEMORY_ROOM_CACHE_TTL_MS,
          request: Promise.resolve(normalized),
          settled: true,
        });
      }
    }
    return normalized;
  });

  if (cacheKey) {
    rememberRoom(state, cacheKey, {
      expiresAt: Date.now() + MEMORY_ROOM_CACHE_TTL_MS,
      request,
      settled: false,
    });
  }

  if (!signal) return request;
  return watchRoomFlight(state, flight, cacheKey, request, signal);
}

function watchRoomFlight(
  state: MemoryRoomCacheState,
  flight: RoomFlight,
  cacheKey: string,
  request: Promise<PlatformResult<MemoryRoomPayload>>,
  signal: AbortSignal,
): Promise<PlatformResult<MemoryRoomPayload>> {
  const release = () => {
    flight.subscribers = Math.max(0, flight.subscribers - 1);
    queueMicrotask(() => {
      if (
        flight.retain ||
        flight.subscribers > 0 ||
        flight.abandoned ||
        flight.controller.signal.aborted
      ) {
        return;
      }
      flight.abandoned = true;
      if (state.roomFlights.get(cacheKey) === flight) state.roomFlights.delete(cacheKey);
      if (state.roomCache.get(cacheKey)?.request === request) state.roomCache.delete(cacheKey);
      flight.controller.abort();
    });
  };
  signal.addEventListener('abort', release, { once: true });
  return observeCachedRoom(request, signal).finally(() => {
    signal.removeEventListener('abort', release);
  });
}
