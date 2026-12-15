import { groupProblemItems, type ProblemGroup } from '@/content/problemGroups';

export type ProblemRowEntry<T extends { id: string }> =
  | { type: 'item'; item: T }
  | { type: 'stack'; group: ProblemGroup; items: T[] }
  | { type: 'member'; item: T; groupId: string };

/**
 * Flatten a problem list into renderable rows: grouped problems collapse into
 * a single stack row, expanding in place to nested member rows.
 */
export function buildProblemRows<T extends { id: string }>(
  items: readonly T[],
  expandedIds: ReadonlySet<string>,
): Array<ProblemRowEntry<T>> {
  return groupProblemItems(items).flatMap((entry): Array<ProblemRowEntry<T>> =>
    entry.kind === 'single'
      ? [{ type: 'item', item: entry.item }]
      : [
          { type: 'stack', group: entry.group, items: entry.items },
          ...(expandedIds.has(entry.group.id)
            ? entry.items.map((item): ProblemRowEntry<T> => ({
                type: 'member',
                item,
                groupId: entry.group.id,
              }))
            : []),
        ],
  );
}
