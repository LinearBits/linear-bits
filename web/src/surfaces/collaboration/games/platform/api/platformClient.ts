import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { PLATFORM_STORAGE_KEYS, readText, writeText } from '../../lib/persistence/platformStorage';
import { apiServerHttpBase } from '@linearbits/shared';

interface PlatformHealthState {
  available: boolean | null;
  checkedAt: number;
}

const PLATFORM_HEALTH_TOKEN = createRuntimeToken<PlatformHealthState>(
  'collaboration/games-platform-health',
);

const PLATFORM_FAILURE_TTL_MS = 30_000;
const PLATFORM_SUCCESS_TTL_MS = 5 * 60_000;

type PlatformFetchInit = RequestInit & { auth?: boolean | undefined };

function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${apiServerHttpBase()}${normalizedPath}`;
}

async function readJson<T>(res: Response): Promise<T | null> {
  return (await res.json().catch(() => null)) as T | null;
}

function makeLocalId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const buf = new Uint32Array(4);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => n.toString(16).padStart(8, '0')).join('-');
}

function getOrCreateLocalGuestId(): string {
  const existing = readText(PLATFORM_STORAGE_KEYS.GUEST_ID);
  if (existing) return existing;
  const id = makeLocalId();
  writeText(PLATFORM_STORAGE_KEYS.GUEST_ID, id);
  return id;
}

function derivePersonalRoomCode(guestId: string): string {
  let hash = 2166136261;
  for (let i = 0; i < guestId.length; i++) {
    hash ^= guestId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(6, '0').slice(0, 6);
}

export function getPersonalRoomCode(): string {
  const saved = readText(PLATFORM_STORAGE_KEYS.PERSONAL_ROOM);
  if (saved) return saved;
  const code = derivePersonalRoomCode(getOrCreateLocalGuestId());
  writeText(PLATFORM_STORAGE_KEYS.PERSONAL_ROOM, code);
  return code;
}

export async function isPlatformConfigured(runtime: AppRuntime): Promise<boolean> {
  const health = runtime.get(PLATFORM_HEALTH_TOKEN, () => ({ available: null, checkedAt: 0 }));
  if (health.available !== null) {
    const ttl = health.available ? PLATFORM_SUCCESS_TTL_MS : PLATFORM_FAILURE_TTL_MS;
    if (Date.now() - health.checkedAt < ttl) return health.available;
  }
  const probe = async (path: string): Promise<boolean | null> => {
    try {
      const res = await fetch(apiUrl(path));
      if (!res.ok) return null;
      const body = (await res.json()) as { arcade?: boolean } | null;
      return body?.arcade === undefined ? null : Boolean(body.arcade);
    } catch {
      return null;
    }
  };
  health.available = (await probe('/api/healthz')) ?? (await probe('/healthz')) ?? false;
  health.checkedAt = Date.now();
  return health.available;
}

export async function platformFetch<T>(
  path: string,
  init: PlatformFetchInit = {},
): Promise<T | null> {
  const { auth: _auth, ...requestInit } = init;
  void _auth;
  const headers = new Headers(requestInit.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  try {
    const res = await fetch(apiUrl(path), {
      ...requestInit,
      headers,
      credentials: requestInit.credentials ?? 'include',
    });
    if (!res.ok) return null;
    if (res.status === 204) return null;
    return readJson<T>(res);
  } catch {
    return null;
  }
}
