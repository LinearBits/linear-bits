import type { Item } from '@/content/types';

/**
 * A random row to start on, so "Pick one" is a real next step: an unsolved
 * problem the viewer can practice first, then any unsolved row they can open,
 * then anything they can open, then anything at all. Null only for an empty list.
 */
export function pickLibraryItem(
  items: readonly Item[],
  marks: { isSolved: (item: Item) => boolean; isBlocked?: (item: Item) => boolean },
  random: () => number = Math.random,
): Item | null {
  const playable = (item: Item) => !marks.isBlocked?.(item);
  const tiers: readonly ((item: Item) => boolean)[] = [
    (item) => item.kind === 'problem' && !marks.isSolved(item) && playable(item),
    (item) => !marks.isSolved(item) && playable(item),
    playable,
    () => true,
  ];
  for (const tier of tiers) {
    const pool = items.filter(tier);
    if (pool.length === 0) continue;
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] ?? null;
  }
  return null;
}
