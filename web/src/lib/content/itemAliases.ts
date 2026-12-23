import { hasOwn } from '@/lib/runtime/hasOwn';
import { FOUNDATION_ITEM_ALIASES } from '@/lib/_generated/catalogBoot';
import { SAME_PROBLEM_TWINS } from './catalogTwins';
import { packItemAliases } from './courseContinuity';

/**
 * Retired same-problem twins → the primary they merged into. The server holds
 * the same pairs in `public.item_aliases` (migration 375), which moved every
 * learner row onto the primary; the twin stays only as an alias.
 */
export const RETIRED_TWIN_ALIASES: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    SAME_PROBLEM_TWINS.flatMap(({ primary, twins }) => twins.map((twin) => [twin, primary])),
  ),
);

/**
 * Imported duplicates that collapse onto a curated item whose problem content
 * (plugin id) they carry — unlike a retired twin, which has its own content.
 */
const IMPORTED_ITEM_ALIASES: Record<string, string> = {
  ...FOUNDATION_ITEM_ALIASES,
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation-':
    'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
  'imp-26-subsets': 'subsets',
  'imp-7-is-graph-bipartite': 'is-bipartite',
  'imp-24-number-of-islands': 'number-of-islands',
  'imp-0-08-topological-sort-with-dfs': 'topological-sort',
  'imp-20-course-schedule': 'course-schedule',
  'imp-6-find-shortest-path-with-dijkstra-s': 'dijkstra',
  'imp-58-climbing-stairs': 'climbing-stairs',
  'imp-61-edit-distance': 'edit-distance',
};

export const LEGACY_ITEM_ALIASES: Record<string, string> = {
  ...IMPORTED_ITEM_ALIASES,
  ...packItemAliases,
  ...RETIRED_TWIN_ALIASES,
};

export function canonicalItemId(id: string): string {
  return hasOwn(LEGACY_ITEM_ALIASES, id) ? (LEGACY_ITEM_ALIASES[id] ?? id) : id;
}

function buildLegacyIdsByCurated(): ReadonlyMap<string, readonly string[]> {
  const byCurated = new Map<string, string[]>();
  for (const [legacy, curated] of Object.entries(LEGACY_ITEM_ALIASES)) {
    const existing = byCurated.get(curated);
    if (existing) existing.push(legacy);
    else byCurated.set(curated, [legacy]);
  }
  return byCurated;
}

const LEGACY_IDS_BY_CURATED = buildLegacyIdsByCurated();

export function legacyItemIdsFor(id: string): readonly string[] {
  return LEGACY_IDS_BY_CURATED.get(id) ?? [];
}

const LEGACY_PROBLEM_CONTENT_ID_CORRECTIONS: Record<string, string> = {
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation-':
    'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
};

function canonicalProblemContentId(id: string): string {
  return hasOwn(LEGACY_PROBLEM_CONTENT_ID_CORRECTIONS, id)
    ? (LEGACY_PROBLEM_CONTENT_ID_CORRECTIONS[id] ?? id)
    : id;
}

const PROBLEM_CONTENT_IDS: Record<string, string> = Object.fromEntries(
  Object.entries(IMPORTED_ITEM_ALIASES).map(([pluginId, itemId]) => [
    itemId,
    canonicalProblemContentId(pluginId),
  ]),
);

export function problemContentIdForItem(item: { id: string; pluginId?: string }): string {
  const pluginId = item.pluginId?.trim();
  if (pluginId) return canonicalProblemContentId(pluginId);
  const aliased = hasOwn(PROBLEM_CONTENT_IDS, item.id) ? PROBLEM_CONTENT_IDS[item.id] : undefined;
  return canonicalProblemContentId(aliased ?? item.id);
}
