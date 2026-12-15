export interface AuthoredCourseBank<T> {
  entries: T[];
  order: Record<string, number>;
  groups: Record<string, string[]>;
}

export function authoredCourseGroup<T extends { id: string }>(
  banks: readonly AuthoredCourseBank<T>[],
  name: string,
): T[] {
  return banks
    .flatMap(({ entries, groups, order }) => {
      const ids = new Set(groups[name] ?? []);
      return entries
        .filter(({ id }) => ids.has(id))
        .map((entry) => ({ entry, order: order[entry.id]! }));
    })
    .sort((a, b) => a.order - b.order)
    .map(({ entry }) => entry);
}
