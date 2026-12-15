import { canonicalItemId } from '@/lib/content/itemAliases';
import { createMemoryStore } from '@/store/createSyncStore';

export type BookTurnDirection = 'next' | 'prev';

interface BookTurn {
  /** Direction of the most recent problem switch, or null before any switch. */
  direction: BookTurnDirection | null;
  /** Monotonic counter so each switch re-triggers the page-turn animation. */
  tick: number;
  /** Problem the pager stepped to; null when the caller did not say. */
  itemId?: string | null;
}

const store = createMemoryStore<BookTurn>({ direction: null, tick: 0, itemId: null });

/**
 * Record a problem switch so the open-book overview can play its page-turn
 * animation. Called from the catalog pager (keys + buttons); the tick bump is
 * what remounts + replays the paper swipe.
 */
export function recordBookTurn(direction: BookTurnDirection, itemId?: string): void {
  store.set({ direction, tick: store.get().tick + 1, itemId: itemId ?? null });
}

/**
 * The pager's direction for the switch to `itemId`, cleared on read. A turn
 * belongs to one pager step: left set, every later open (Library, search,
 * Back) replayed it and re-captured the spread for a page that never turned.
 * A step taken while the book was closed answers only for the problem it
 * opened.
 */
export function takeBookTurnDirection(itemId?: string): BookTurnDirection | null {
  const turn = store.get();
  if (turn.direction === null) return null;
  store.set({ direction: null, tick: turn.tick, itemId: null });
  const target = turn.itemId ?? null;
  if (target === null || itemId === undefined) return turn.direction;
  return canonicalItemId(target) === canonicalItemId(itemId) ? turn.direction : null;
}
