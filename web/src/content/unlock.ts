import { getCatalogGeneration, getLiveCatalog, subscribeCatalog } from './catalogStore';
import {
  buildProblemUnlockGraph,
  getUnmetPrerequisites,
  isItemUnlocked,
  type MasteryLookup,
} from './taxonomy';

/**
 * Activates the (previously dormant) prerequisite unlock graph. `content` cannot
 * import `store`, so callers inject a `MasteryLookup` built from the progress store
 * (and, later, read lessons). Gating is SOFT — consumers dim/tooltip locked items
 * but keep them clickable; the lookup indirection means a future server-synced
 * progress source swaps in without touching call sites.
 */

let cached: Map<string, string[]> | null = null;
let cachedGeneration = -1;

/** Invalidate when the live catalog is swapped (API bootstrap / admin refresh). */
subscribeCatalog(() => {
  cached = null;
  cachedGeneration = -1;
});

/** Memoized item-id → prerequisite-item-ids adjacency for the whole catalog. */
export function getUnlockGraph(): Map<string, string[]> {
  const gen = getCatalogGeneration();
  if (cached && cachedGeneration === gen) return cached;
  const live = getLiveCatalog();
  cached = buildProblemUnlockGraph(live.items, (id) => live.getItem(id)?.id);
  cachedGeneration = gen;
  return cached;
}

/**
 * The graph is keyed on catalog ids, so a legacy alias (saved plans, old links)
 * must resolve to its canonical twin first or it reads as having no prereqs.
 */
function graphKey(itemId: string): string {
  return getLiveCatalog().getItem(itemId)?.id ?? itemId;
}

/** Item ids blocking `itemId`, given how the caller decides mastery. */
export function unmetPrereqs(itemId: string, isMastered: MasteryLookup): string[] {
  return getUnmetPrerequisites(graphKey(itemId), getUnlockGraph(), isMastered);
}

/** True when every prerequisite of `itemId` is mastered (or there are none). */
export function itemUnlocked(itemId: string, isMastered: MasteryLookup): boolean {
  return isItemUnlocked(graphKey(itemId), getUnlockGraph(), isMastered);
}

export type { MasteryLookup };
