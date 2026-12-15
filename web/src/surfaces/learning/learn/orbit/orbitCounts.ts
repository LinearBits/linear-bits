import type { OrbitSnapshot } from '@/platform';
import type { ReactionCounts } from '@/surfaces/learning/reactions/ReactionChips';

/** The snapshot's shells as the chip row's counts; zeros before the first read. */
export function orbitReactionCounts(snapshot: OrbitSnapshot | null): ReactionCounts {
  const counts = { 'locks-in': 0, 'over-the-top': 0, 'hard-to-picture': 0 };
  for (const level of snapshot?.levels ?? []) counts[level.reaction] = level.count;
  return counts;
}
