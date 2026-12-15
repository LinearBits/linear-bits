import { useMemo } from 'react';
import type { Catalog } from '@/content/catalog';
import { useCatalog } from '@/content/catalogLive';
import { isProOnlyProblem, type CatalogAccessVerdict } from '@/content/catalogLock';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';

export interface PlanItemsAccess {
  /** Steps the current viewer can open right now. */
  openCount: number;
  /** Steps that stay locked for them. */
  lockedCount: number;
  /** First locked step, for the affordance that opens the wall. */
  firstLockedId: string | null;
  /** True when a free ACCOUNT clears every one of those locks (no upgrade). */
  signInUnlocks: boolean;
}

/**
 * How much of a plan the current viewer can open.
 *
 * Plans no longer drop the steps a viewer cannot reach — they render locked —
 * so every surface that describes one needs this to stay honest: the real size
 * of the list, and how many of its steps are waiting behind a sign-in or an
 * upgrade.
 */
export function usePlanItemsAccess(itemIds: readonly string[]): PlanItemsAccess {
  const { catalog } = useCatalog();
  const currentViewerVerdict = useCatalogItemVerdict();
  return useMemo(
    () => planItemsAccessFor(itemIds, catalog, currentViewerVerdict),
    [itemIds, catalog, currentViewerVerdict],
  );
}

/**
 * Pure form of {@link usePlanItemsAccess} for hosts that resolve the catalog and
 * the viewer verdict once and describe many plans with them (the hub grid).
 */
export function planItemsAccessFor(
  itemIds: readonly string[],
  catalog: Pick<Catalog, 'getItem'>,
  currentViewerVerdict: (itemId: string) => CatalogAccessVerdict,
): PlanItemsAccess {
  let lockedCount = 0;
  let signInLocks = 0;
  let firstLockedId: string | null = null;
  for (const id of itemIds) {
    const item = catalog.getItem(id);
    if (!item) {
      lockedCount += 1;
      firstLockedId ??= id;
      continue;
    }
    const verdict = currentViewerVerdict(id);
    if (!verdict.locked && verdict.reason === undefined) continue;
    lockedCount += 1;
    // A guest's ask on a Pro-library problem is sign-in first, but the free
    // account it names does not open it.
    if (verdict.reason !== 'plan' && !isProOnlyProblem(item)) signInLocks += 1;
    firstLockedId ??= id;
  }
  return {
    openCount: itemIds.length - lockedCount,
    lockedCount,
    firstLockedId,
    signInUnlocks: lockedCount > 0 && signInLocks === lockedCount,
  };
}
