import { loadMemoryRoomAnnotations } from './loadMemoryRoomAnnotations';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { platformFetchResult } from '@/platform';
import { setMemoryRoomOverrides, type MemoryRoomOverride } from '@/lib/memory/memoryRoomOverrides';

type OverridesResponse = { overrides: MemoryRoomOverride[] };

interface MemoryRoomMirrorsState {
  started: boolean;
}

const MEMORY_ROOM_MIRRORS_TOKEN =
  createRuntimeToken<MemoryRoomMirrorsState>('shell/memoryRoomMirrors');

/**
 * Fetch the public memory-room-override mirror once and seed the shared
 * override map. `problemMemoryRooms()` reads that map live on every call, so
 * there is no room-list cache to invalidate here. Fire-and-forget from boot
 * (see `SiteConfigProvider`): a network failure, or a backend that hasn't
 * shipped the endpoint yet, must never block first paint, so every failure
 * mode here is swallowed and simply leaves rooms un-overridden — the safe
 * default. `setMemoryRoomOverrides` re-derives `hidden` from `publishStatus`.
 */
export async function loadMemoryRoomOverrides(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  try {
    const res = await platformFetchResult<OverridesResponse>('/api/memory-room-overrides');
    if (!res.ok || !res.data) return;
    const rows = Array.isArray(res.data.overrides) ? res.data.overrides : [];
    setMemoryRoomOverrides(rows, runtime);
  } catch {
    // Network/parse failure: leave the map exactly as it was (empty on first
    // boot) — rooms render un-overridden, which is the safe default.
  }
}

/** Load override/annotation mirrors only when a Memory Rooms surface mounts. */
export function ensureMemoryRoomMirrorsLoaded(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) {
    const state = runtime.get(MEMORY_ROOM_MIRRORS_TOKEN, () => ({ started: false }));
    if (state.started) return;
    state.started = true;
  }
  void loadMemoryRoomOverrides(runtime);
  void loadMemoryRoomAnnotations(runtime);
}
