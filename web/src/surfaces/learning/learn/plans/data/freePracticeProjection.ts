import type { Catalog } from '@/content/catalog';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { isFreeSetPracticeMember, type CatalogFreeSet } from '@/content/catalogLock';
import type { Item } from '@/content/types';
import type { PrepPlan } from './prepPlansApi';

export const FREE_PRACTICE_TEMPLATE_ID = 'free-practice';

/**
 * Free Practice is a curated starter set, not the boundary of free content.
 * Keep its published membership independent of the current viewer.
 */
export function freePracticeItemsForFreeAccount(
  itemIds: readonly string[],
  catalog: Catalog,
  freeSet: CatalogFreeSet,
): Item[] {
  return itemIds
    .map((id) => catalog.getItem(id))
    .filter((item): item is Item => item?.kind === 'problem')
    .filter((item) => isFreeSetPracticeMember(catalog, item, freeSet));
}

/**
 * Runtime-only view of a Free Practice clone; the repository row stays intact.
 * The ceiling is the Free account's: a viewer who opens the Pro library keeps
 * every published step, Pro ones included.
 */
export function projectFreePracticePlan(
  plan: PrepPlan,
  catalog: Catalog,
  freeSet: CatalogFreeSet,
  opensProLibrary = false,
): PrepPlan {
  if (opensProLibrary || plan.sourceTemplateId !== FREE_PRACTICE_TEMPLATE_ID) return plan;
  const eligibleIds = new Set(
    freePracticeItemsForFreeAccount(
      plan.items.map((item) => item.itemId),
      catalog,
      freeSet,
    ).map((item) => item.id),
  );
  const items = plan.items
    .filter((item) => eligibleIds.has(canonicalItemId(item.itemId)))
    .map((item, position) => (item.position === position ? item : { ...item, position }));
  return items.length === plan.items.length ? plan : { ...plan, items };
}
