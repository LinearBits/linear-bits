import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { isArcadeConfigured } from '@/platform/api/platformClient';
import { PLATFORM_STORAGE_KEYS, readText, writeText } from '../../lib/persistence/platformStorage';

/**
 * Games' slice of the platform client. HTTP, health probing, the 401 session
 * signal and retries all live in `@/platform/api/platformClient`; this file
 * keeps only what is specific to Games: the guest-derived personal room code.
 */
export { platformFetch, platformFetchResult } from '@/platform/api/platformClient';

/** Whether the pad API answers with the arcade (Postgres-backed stats) enabled. */
export function isPlatformConfigured(runtime: AppRuntime): Promise<boolean> {
  return isArcadeConfigured(runtime);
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
