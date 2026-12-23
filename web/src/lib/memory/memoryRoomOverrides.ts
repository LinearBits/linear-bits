/**
 * Admin-authored overrides on the memory rooms a problem offers: withhold a
 * room that is not published, pin its position, or promote one as the default.
 * Stored on `AppRuntime`; the fetch lives one layer up in
 * `src/shell/config/loadMemoryRoomOverrides.ts`.
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { bumpMemoryRoomOverlays } from './memoryRoomOverlayStore';
import {
  memoryRoomHiddenFromOverride,
  type MemoryRoomPublishStatus,
} from './memoryRoomPublishStatus';

export type MemoryRoomOverride = {
  itemId: string;
  roomId: string;
  /**
   * Where the room sits in the admin publication lifecycle. `hidden` is
   * re-derived from this via `memoryRoomHiddenFromOverride` on every write, so
   * a stale flag cannot disagree with the review desk. Absent on a response
   * from a backend that predates the review desk.
   */
  publishStatus?: MemoryRoomPublishStatus;
  hidden: boolean;
  isDefault: boolean;
  sortOrder: number | null;
};

interface MemoryRoomOverridesState {
  overridesByItem: Map<string, Map<string, MemoryRoomOverride>>;
  /**
   * Rows this tab wrote for one item (a staff publish, unpublish, or default
   * change). Cleared on account reset so staff writes never leak across accounts.
   */
  localItemRows: Map<string, readonly MemoryRoomOverride[]>;
}

const MEMORY_ROOM_OVERRIDES_TOKEN = createRuntimeToken<MemoryRoomOverridesState>(
  'lib/memory/memoryRoomOverrides',
);

function overridesState(runtime: AppRuntime): MemoryRoomOverridesState {
  return runtime.get(MEMORY_ROOM_OVERRIDES_TOKEN, (rt) => {
    const state: MemoryRoomOverridesState = {
      overridesByItem: new Map(),
      localItemRows: new Map(),
    };
    rt.onAccountReset(() => {
      state.localItemRows.clear();
    });
    return state;
  });
}

function normalizeOverride(row: MemoryRoomOverride): MemoryRoomOverride {
  return { ...row, hidden: memoryRoomHiddenFromOverride(row) };
}

function indexOverrides(
  rows: readonly MemoryRoomOverride[],
): Map<string, Map<string, MemoryRoomOverride>> {
  const byItem = new Map<string, Map<string, MemoryRoomOverride>>();
  for (const row of rows) {
    const normalized = normalizeOverride(row);
    let byRoom = byItem.get(normalized.itemId);
    if (!byRoom) {
      byRoom = new Map();
      byItem.set(normalized.itemId, byRoom);
    }
    byRoom.set(normalized.roomId, normalized);
  }
  return byItem;
}

function withItemRows(
  base: Map<string, Map<string, MemoryRoomOverride>>,
  itemId: string,
  rows: readonly MemoryRoomOverride[],
): Map<string, Map<string, MemoryRoomOverride>> {
  const next = new Map(base);
  const itemRows = rows.filter((row) => row.itemId === itemId);
  if (itemRows.length === 0) next.delete(itemId);
  else next.set(itemId, indexOverrides(itemRows).get(itemId)!);
  return next;
}

export function memoryRoomOverride(
  itemId: string,
  roomId: string,
  runtime: AppRuntime = currentAppRuntime(),
): MemoryRoomOverride | undefined {
  return overridesState(runtime).overridesByItem.get(itemId)?.get(roomId);
}

/**
 * Replace the whole override map. Called by the boot loader after a
 * successful fetch of the public mirror — never by anything with I/O of its
 * own. Readers pick up the new rows on the next call; `bumpMemoryRoomOverlays`
 * is what makes mounted walks and previews re-read.
 */
export function setMemoryRoomOverrides(
  rows: readonly MemoryRoomOverride[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = overridesState(runtime);
  let next = indexOverrides(rows);
  for (const [itemId, itemRows] of state.localItemRows) next = withItemRows(next, itemId, itemRows);
  state.overridesByItem = next;
  bumpMemoryRoomOverlays(runtime);
}

/** One item's rows as the staff desk just reported them; they outlive later mirror fetches. */
export function replaceMemoryRoomOverridesForItem(
  itemId: string,
  rows: readonly MemoryRoomOverride[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = overridesState(runtime);
  state.localItemRows.set(itemId, rows);
  state.overridesByItem = withItemRows(state.overridesByItem, itemId, rows);
  bumpMemoryRoomOverlays(runtime);
}

/** Re-seed the override map directly, bypassing the network. Test utility. */
export function resetMemoryRoomOverridesForTests(
  overrides?: readonly MemoryRoomOverride[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = overridesState(runtime);
  state.localItemRows.clear();
  state.overridesByItem = indexOverrides(overrides ?? []);
  bumpMemoryRoomOverlays(runtime);
}
