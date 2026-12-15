/**
 * Tonight's walk: which rooms to open in one sitting, and in what order.
 *
 * Everything else on the page is a thing you CAN do. This is the one thing
 * that answers "what should I do now", so it has to be defensible rather than
 * clever — three bands, in the order a memory system earns its keep:
 *
 *  1. DUE first, in house order. A due room is the only kind with a deadline;
 *     the Leitner box already decided it, and walking them in route order
 *     keeps the queue a walk rather than a shuffled list (grammar §5b).
 *  2. SHAKY next, weakest first. The drills have measured these and found them
 *     wanting, so the worst-held room is the one tonight should buy the most.
 *  3. FRESH last, nearest the door you are standing at. Proximity is a real
 *     cue and not a tidiness preference: neighbouring doors share a hallway,
 *     and the room you just left is the strongest handle on the next one.
 *
 * Pure and walk-relative on purpose. Every id it returns is a door THIS walk
 * carries, so a plan built under one scope or one entitlement can never send
 * the pager somewhere the viewer cannot go.
 */
import { canonicalItemId } from '@/lib/content/itemAliases';
import type { MemoryRoomDoor, MemoryRoomWalk } from './useMemoryRoomWalk';

/** Why a room made tonight's list. */
export type TonightSource = 'due' | 'weak' | 'fresh';

export type TonightRoom = Readonly<{ itemId: string; source: TonightSource }>;

const NO_ROOMS: readonly TonightRoom[] = [];

export function buildTonightsWalk(
  walk: MemoryRoomWalk,
  input: {
    dueIds: ReadonlySet<string>;
    /** itemId → 0 (solid) .. 1 (shaky), from `drillWeakness`. */
    weakness: ReadonlyMap<string, number>;
    /** Rooms with any recall attempt or drill score — anything but never-opened. */
    visited: ReadonlySet<string>;
    size: number;
    /** The door the learner is standing at, for the proximity cue. */
    startAt?: string | undefined;
  },
): readonly TonightRoom[] {
  const size = Math.floor(input.size);
  if (!Number.isFinite(size) || size <= 0) return NO_ROOMS;

  const picked: TonightRoom[] = [];
  const taken = new Set<string>();
  const take = (door: MemoryRoomDoor, source: TonightSource) => {
    if (picked.length >= size || taken.has(door.itemId)) return;
    taken.add(door.itemId);
    picked.push({ itemId: door.itemId, source });
  };

  for (const door of walk.doors) {
    if (picked.length >= size) break;
    if (input.dueIds.has(door.itemId)) take(door, 'due');
  }
  if (picked.length >= size) return picked;

  // The logs are keyed by canonical id; a door may still carry an alias.
  const shakiness = (door: MemoryRoomDoor) => input.weakness.get(canonicalItemId(door.itemId)) ?? 0;
  const weak: MemoryRoomDoor[] = [];
  const fresh: MemoryRoomDoor[] = [];
  for (const door of walk.doors) {
    if (taken.has(door.itemId)) continue;
    const shaky = shakiness(door);
    // Any imperfect drill counts as shaky, and the ordering below decides how
    // much it matters. A threshold here would silently drop the rooms that are
    // only a little wrong, which are exactly the cheap ones to repair.
    if (shaky > 0) weak.push(door);
    else if (!input.visited.has(canonicalItemId(door.itemId))) fresh.push(door);
  }

  weak.sort((a, b) => shakiness(b) - shakiness(a) || a.ordinal - b.ordinal);

  // The walk is a loop, so distance is too: the door before this one is as
  // near as the door after it, and the last door neighbours the first.
  const from = walk.door(input.startAt)?.ordinal;
  const count = walk.doors.length;
  const distance = (door: MemoryRoomDoor) => {
    if (from === undefined) return door.ordinal;
    const gap = Math.abs(door.ordinal - from);
    return Math.min(gap, count - gap);
  };
  fresh.sort((a, b) => distance(a) - distance(b) || a.ordinal - b.ordinal);

  for (const door of weak) take(door, 'weak');
  for (const door of fresh) take(door, 'fresh');
  return picked;
}
