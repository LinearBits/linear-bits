import type { SceneBookEntry } from './sceneBookTypes';

const ENTRIES_PER_SPREAD = 2;

/**
 * Facing pages are the book's comparison unit, so a spread never straddles two
 * algorithm families — an odd family simply ends on a single page rather than
 * pairing (say) Next Permutation against a sliding window.
 */
export function buildSceneSpreads(
  entries: readonly SceneBookEntry[],
): readonly (readonly SceneBookEntry[])[] {
  const spreads: SceneBookEntry[][] = [];
  let current: SceneBookEntry[] = [];
  for (const entry of entries) {
    const openFamily = current[0]?.problem.family;
    if (
      current.length === ENTRIES_PER_SPREAD ||
      (openFamily && openFamily !== entry.problem.family)
    ) {
      spreads.push(current);
      current = [];
    }
    current.push(entry);
  }
  if (current.length) spreads.push(current);
  return spreads;
}
