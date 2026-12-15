/**
 * Admin-authored overrides on the memory rooms a problem offers: withhold a
 * room that is not published, pin its position, or promote one as the default.
 * The rows themselves come
 * from the public, unauthenticated mirror of the admin table (the same rows
 * the Memory Rooms admin panel edits, without the audit fields) — but the
 * fetch itself lives one layer up, in `src/shell/config/loadMemoryRoomOverrides.ts`:
 * `lib` cannot import `platform` (for the request), so this module only holds
 * the map and the pure operations on it. Readers (`problemMemoryRooms` and
 * guest preview) consult the map live on every call; `bumpMemoryRoomOverlays`
 * tells React to re-render them after a replace.
 */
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

let overridesByItem = new Map<string, Map<string, MemoryRoomOverride>>();
/**
 * Rows this tab wrote for one item (a staff publish, unpublish, or default
 * change). A mirror fetch that lands later, or a shared cache still holding the
 * copy from before the write, must not put the old state back on screen.
 */
const localItemRows = new Map<string, readonly MemoryRoomOverride[]>();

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

export function memoryRoomOverride(itemId: string, roomId: string): MemoryRoomOverride | undefined {
  return overridesByItem.get(itemId)?.get(roomId);
}

/**
 * Replace the whole override map. Called by the boot loader after a
 * successful fetch of the public mirror — never by anything with I/O of its
 * own. Readers pick up the new rows on the next call; `bumpMemoryRoomOverlays`
 * is what makes mounted walks and previews re-read.
 */
export function setMemoryRoomOverrides(rows: readonly MemoryRoomOverride[]): void {
  let next = indexOverrides(rows);
  for (const [itemId, itemRows] of localItemRows) next = withItemRows(next, itemId, itemRows);
  overridesByItem = next;
  bumpMemoryRoomOverlays();
}

/** One item's rows as the staff desk just reported them; they outlive later mirror fetches. */
export function replaceMemoryRoomOverridesForItem(
  itemId: string,
  rows: readonly MemoryRoomOverride[],
): void {
  localItemRows.set(itemId, rows);
  overridesByItem = withItemRows(overridesByItem, itemId, rows);
  bumpMemoryRoomOverlays();
}

/** Re-seed the override map directly, bypassing the network. Test utility. */
export function resetMemoryRoomOverridesForTests(overrides?: readonly MemoryRoomOverride[]): void {
  localItemRows.clear();
  overridesByItem = indexOverrides(overrides ?? []);
  bumpMemoryRoomOverlays();
}
