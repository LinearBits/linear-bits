import { loadMemoryRoomAnnotations } from './loadMemoryRoomAnnotations';
import { platformFetchResult } from '@/platform';
import { setMemoryRoomOverrides, type MemoryRoomOverride } from '@/lib/memory/memoryRoomOverrides';

type OverridesResponse = { overrides: MemoryRoomOverride[] };

/**
 * Fetch the public memory-room-override mirror once and seed the shared
 * override map. `problemMemoryRooms()` reads that map live on every call, so
 * there is no room-list cache to invalidate here. Fire-and-forget from boot
 * (see `SiteConfigProvider`): a network failure, or a backend that hasn't
 * shipped the endpoint yet, must never block first paint, so every failure
 * mode here is swallowed and simply leaves rooms un-overridden — the safe
 * default. `setMemoryRoomOverrides` re-derives `hidden` from `publishStatus`.
 */
export async function loadMemoryRoomOverrides(): Promise<void> {
  try {
    const res = await platformFetchResult<OverridesResponse>('/api/memory-room-overrides');
    if (!res.ok || !res.data) return;
    const rows = Array.isArray(res.data.overrides) ? res.data.overrides : [];
    setMemoryRoomOverrides(rows);
  } catch {
    // Network/parse failure: leave the map exactly as it was (empty on first
    // boot) — rooms render un-overridden, which is the safe default.
  }
}

let memoryRoomMirrorsStarted = false;

/** Load override/annotation mirrors only when a Memory Rooms surface mounts. */
export function ensureMemoryRoomMirrorsLoaded(): void {
  if (memoryRoomMirrorsStarted) return;
  memoryRoomMirrorsStarted = true;
  void loadMemoryRoomOverrides();
  void loadMemoryRoomAnnotations();
}
