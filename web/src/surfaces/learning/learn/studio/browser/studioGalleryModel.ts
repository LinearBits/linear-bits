import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import { problemTagNeedle } from '@/store/persistence/problemTags';

/**
 * Catalog items carrying a learner tag that contains `needle` (a raw query;
 * a leading '#' is dropped, as the store drops it), in tag-store order. Ordering and de-duplication stay with each
 * caller: the typeahead and the committed results present them differently.
 */
export function taggedItemsMatching(
  tagsByItem: Record<string, readonly string[]>,
  needle: string,
  catalog: Pick<Catalog, 'getItem'>,
): Item[] {
  const tagNeedle = problemTagNeedle(needle);
  if (!tagNeedle) return [];
  return Object.entries(tagsByItem)
    .filter(([, tags]) => tags.some((tag) => tag.includes(tagNeedle)))
    .map(([id]) => catalog.getItem(id))
    .filter((item): item is Item => item !== undefined);
}
