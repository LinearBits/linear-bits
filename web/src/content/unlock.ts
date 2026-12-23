import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { getLiveCatalog } from './catalogStore';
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

/** Item-id → prerequisite-item-ids adjacency for the current live catalog. */
export function getUnlockGraph(runtime: AppRuntime = currentAppRuntime()): Map<string, string[]> {
  const live = getLiveCatalog(runtime);
  return buildProblemUnlockGraph(live.items, (id) => live.getItem(id)?.id);
}

/**
 * The graph is keyed on catalog ids, so a legacy alias (saved plans, old links)
 * must resolve to its canonical twin first or it reads as having no prereqs.
 */
function graphKey(itemId: string, runtime: AppRuntime = currentAppRuntime()): string {
  return getLiveCatalog(runtime).getItem(itemId)?.id ?? itemId;
}

/** Item ids blocking `itemId`, given how the caller decides mastery. */
export function unmetPrereqs(
  itemId: string,
  isMastered: MasteryLookup,
  runtime: AppRuntime = currentAppRuntime(),
): string[] {
  return getUnmetPrerequisites(graphKey(itemId, runtime), getUnlockGraph(runtime), isMastered);
}

/** True when every prerequisite of `itemId` is mastered (or there are none). */
export function itemUnlocked(
  itemId: string,
  isMastered: MasteryLookup,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return isItemUnlocked(graphKey(itemId, runtime), getUnlockGraph(runtime), isMastered);
}

export type { MasteryLookup };
