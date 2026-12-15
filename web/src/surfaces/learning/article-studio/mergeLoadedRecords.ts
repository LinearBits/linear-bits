/**
 * Folds a library that finished loading into state the user kept editing
 * while it loaded. `opened` is the state the load started from: anything the
 * user added, replaced, or removed since then wins over the loaded copy.
 */
export function mergeLoadedRecords<T>(
  opened: readonly T[],
  current: readonly T[],
  loaded: readonly T[],
  idOf: (item: T) => string,
): T[] {
  const openedById = new Map(opened.map((item) => [idOf(item), item]));
  const currentIds = new Set(current.map(idOf));
  const changed = new Map<string, T>();
  for (const item of current) {
    if (openedById.get(idOf(item)) !== item) changed.set(idOf(item), item);
  }
  const removed = new Set(Array.from(openedById.keys()).filter((id) => !currentIds.has(id)));

  const merged: T[] = [];
  const placed = new Set<string>();
  for (const item of loaded) {
    const id = idOf(item);
    if (removed.has(id)) continue;
    merged.push(changed.get(id) ?? item);
    placed.add(id);
  }
  const added = Array.from(changed.entries())
    .filter(([id]) => !placed.has(id))
    .map(([, item]) => item);
  return [...added, ...merged];
}
