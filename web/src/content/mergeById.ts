/** Fallback order, each entry replaced by its live twin; live-only entries follow. */
export function mergeById<T extends { id: string }>(
  live: readonly T[],
  fallback: readonly T[],
): T[] {
  const liveById = new Map(live.map((entry) => [entry.id, entry]));
  const fallbackIds = new Set(fallback.map((entry) => entry.id));
  return [
    ...fallback.map((entry) => liveById.get(entry.id) ?? entry),
    ...live.filter((entry) => !fallbackIds.has(entry.id)),
  ];
}
