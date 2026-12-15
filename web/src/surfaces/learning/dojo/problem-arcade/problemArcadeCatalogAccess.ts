import { problemContentIdForItem, type Catalog } from '@/content/catalog';
import { catalogCacheKey } from '@/content/catalogStore';
import { hasProblemArcadeGame } from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import type { Item } from '@/content/types';
import { memoizeByObject } from '@/lib/utils/pureMemo';

function canonicalRank(item: Item): number {
  if (item.curriculumRole === 'reference') return 2;
  if (item.requiredForCompletion === false) return 1;
  return 0;
}

/**
 * The canonical catalog item per arcade plugin, indexed once per catalog object.
 *
 * Keyed by catalog object (never by id) so a thin→live catalog swap, which
 * reuses ids with new item objects, always rebuilds; catalogCacheKey unwraps the
 * fixed-identity store proxy so a proxy caller cannot pin the boot catalog. The
 * completion cards read this on every game keypress, so the scan must not
 * repeat per render.
 */
const indexOfCatalog = memoizeByObject((catalog: Catalog): Map<string, Item> => {
  const byPluginId = new Map<string, Item>();
  for (const item of catalog.items) {
    if (item.kind !== 'problem') continue;
    const pluginId = problemContentIdForItem(item).trim().toLowerCase();
    if (!pluginId || !hasProblemArcadeGame(pluginId)) continue;
    const current = byPluginId.get(pluginId);
    if (!current || canonicalRank(item) < canonicalRank(current)) byPluginId.set(pluginId, item);
  }
  return byPluginId;
});

function indexFor(ref: Catalog): Map<string, Item> {
  return indexOfCatalog(catalogCacheKey(ref));
}

/** The catalog item that owns a problem's arcade game, one per plugin id. */
export function catalogItemForProblemArcade(
  catalog: Catalog,
  pluginId: string | null | undefined,
): Item | undefined {
  const normalized = pluginId?.trim().toLowerCase();
  if (!normalized) return undefined;
  return indexFor(catalog).get(normalized);
}
