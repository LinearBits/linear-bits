import type { MemoryRoomPayload } from '@/lib/memory/roomSpec';
import { EMPTY_RESPONSE_ERROR_MESSAGE } from '@linearbits/shared/api';
import { platformFetchResult, type PlatformResult } from './platformClient';

const MEMORY_ROOM_CACHE_TTL_MS = 5 * 60 * 1_000;
const MEMORY_ROOM_CACHE_MAX_ENTRIES = 16;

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

const roomFlights = new Map<string, RoomFlight>();

const roomCache = new Map<string, CachedRoom>();
const invalidationListeners = new Set<() => void>();
let activeAudienceKey = '';
let audienceInvalidationPending = false;
let cacheRevision = 0;

function rememberRoom(key: string, entry: CachedRoom): void {
  const now = Date.now();
  for (const [cachedKey, cached] of roomCache) {
    if (cached.expiresAt <= now) roomCache.delete(cachedKey);
  }
  roomCache.delete(key);
  roomCache.set(key, entry);
  while (roomCache.size > MEMORY_ROOM_CACHE_MAX_ENTRIES) {
    const oldest = roomCache.keys().next().value;
    if (oldest === undefined) break;
    roomCache.delete(oldest);
  }
}

function notifyMemoryRoomCacheInvalidation(): void {
  for (const listener of invalidationListeners) listener();
}

/**
 * Scope every paid-room cache entry to one resolved auth/billing audience.
 * Called while the auth provider renders so a previous owner's payload is
 * masked before descendants can render on an account switch. React subscribers
 * are notified separately after commit by
 * {@link flushMemoryRoomCacheAudienceInvalidation}.
 */
export function setMemoryRoomCacheAudience(audienceKey: string): void {
  const next = audienceKey.trim();
  if (next === activeAudienceKey) return;
  activeAudienceKey = next;
  cacheRevision += 1;
  roomCache.clear();
  audienceInvalidationPending = true;
}

export function memoryRoomCacheAudience(): string {
  return activeAudienceKey;
}

/** Notify mounted consumers after the render-time audience mask has committed. */
export function flushMemoryRoomCacheAudienceInvalidation(): void {
  if (!audienceInvalidationPending) return;
  audienceInvalidationPending = false;
  notifyMemoryRoomCacheInvalidation();
}

/** Drop paid authored data whenever the authenticated audience changes. */
export function clearMemoryRoomCache(): void {
  cacheRevision += 1;
  roomCache.clear();
  for (const flight of roomFlights.values()) {
    flight.abandoned = true;
    flight.controller.abort();
  }
  roomFlights.clear();
  audienceInvalidationPending = false;
  notifyMemoryRoomCacheInvalidation();
}

export function subscribeMemoryRoomCacheInvalidation(listener: () => void): () => void {
  invalidationListeners.add(listener);
  return () => invalidationListeners.delete(listener);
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
  signal?: AbortSignal,
): Promise<PlatformResult<MemoryRoomPayload>> {
  const id = itemId.trim();
  if (!id) {
    return Promise.resolve({ ok: false, status: 404, error: 'memory room not found' });
  }

  const audienceKey = activeAudienceKey;
  const requestRevision = cacheRevision;
  const cacheKey = audienceKey ? `${audienceKey}\0${id}` : '';

  if (cacheKey && !signal?.aborted) {
    const cached = roomCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      roomCache.delete(cacheKey);
      roomCache.set(cacheKey, cached);
      const flight = cached.settled ? undefined : roomFlights.get(cacheKey);
      if (flight) {
        if (!signal) {
          flight.retain = true;
          return cached.request;
        }
        flight.subscribers += 1;
        return watchRoomFlight(flight, cacheKey, cached.request, signal);
      }
      return signal && !cached.settled ? observeCachedRoom(cached.request, signal) : cached.request;
    } else if (cached) roomCache.delete(cacheKey);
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
  if (cacheKey) roomFlights.set(cacheKey, flight);

  const request = platformFetchResult<MemoryRoomPayload>(
    `/api/learn/memory-rooms/${encodeURIComponent(id)}`,
    flight.retain ? {} : { signal: flight.controller.signal },
  ).then((result) => {
    const normalized =
      result.ok && result.data == null
        ? { ok: false as const, status: result.status, error: EMPTY_RESPONSE_ERROR_MESSAGE }
        : result;
    const cached = cacheKey ? roomCache.get(cacheKey) : undefined;
    const currentFlight = cacheKey ? roomFlights.get(cacheKey) : undefined;
    if (currentFlight === flight) roomFlights.delete(cacheKey);
    // A 204 or a 200 with no payload used to sit in this cache for five
    // minutes and decode as "room missing", so reopening never asked again.
    // Auth, upgrade, and unknown-room failures were already uncached.
    if (!normalized.ok && cached?.request === request) {
      roomCache.delete(cacheKey);
    }
    const stillWanted = flight.retain || flight.subscribers > 0;
    if (
      normalized.ok &&
      normalized.data != null &&
      cacheKey &&
      stillWanted &&
      !flight.abandoned &&
      activeAudienceKey === audienceKey &&
      cacheRevision === requestRevision
    ) {
      if (!cached || cached.expiresAt <= Date.now() || cached.request === request) {
        rememberRoom(cacheKey, {
          expiresAt: Date.now() + MEMORY_ROOM_CACHE_TTL_MS,
          request: Promise.resolve(normalized),
          settled: true,
        });
      }
    }
    return normalized;
  });

  if (cacheKey) {
    rememberRoom(cacheKey, {
      expiresAt: Date.now() + MEMORY_ROOM_CACHE_TTL_MS,
      request,
      settled: false,
    });
  }

  if (!signal) return request;
  return watchRoomFlight(flight, cacheKey, request, signal);
}

function watchRoomFlight(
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
      if (roomFlights.get(cacheKey) === flight) roomFlights.delete(cacheKey);
      if (roomCache.get(cacheKey)?.request === request) roomCache.delete(cacheKey);
      flight.controller.abort();
    });
  };
  signal.addEventListener('abort', release, { once: true });
  return observeCachedRoom(request, signal).finally(() => {
    signal.removeEventListener('abort', release);
  });
}
