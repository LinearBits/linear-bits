import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { RippleMode } from '../engine/ripple';
import { useRippleGame } from '../ElementarySortsGameProvider';

/**
 * The keys of ONE sort. A problem's arcade ladder never changes mode, and the
 * control dock keeps only the clause before the em dash — so a legend that
 * listed all five keys with "(selection)" qualifiers advertised, in the dock,
 * keys that are illegal on every rung and cost an action to discover.
 */
const KEY_LEGEND_BY_MODE: Readonly<Record<RippleMode, readonly [string, string][]>> = {
  bubble: [
    ['n', 'walk on — this adjacent pair already reads low to high'],
    ['s', 'swap the pair — it is inverted, and the swap undoes one inversion'],
    ['p', 'seal the pass — every pair of this pass has its verdict'],
    ['esc', 'restart the level'],
  ],
  insertion: [
    ['t', 'take a key — lift the next tile of the unsorted part'],
    ['s', 'shift the key left — the neighbour on its left is larger'],
    ['p', 'place the key — its left neighbour is not larger, or it is at the edge'],
    ['esc', 'restart the level'],
  ],
  selection: [
    ['n', 'walk on — this tile is not below the running minimum'],
    ['m', 'mark the minimum — this tile is below the running one'],
    ['p', 'end the scan — place the running minimum on the first unsorted slot'],
    ['esc', 'restart the level'],
  ],
};

export function keyLegendFor(mode: RippleMode): [string, string][] {
  return KEY_LEGEND_BY_MODE[mode].map(([key, help]) => [key, help]);
}

/** What each sort asks of the player, so the briefing names only the keys this level uses. */
const MODE_DETAIL: Record<RippleMode, string> = {
  bubble:
    'Bubble sort: the cursor straddles one adjacent pair — n if it is in order, s if it is inverted. Once every pair has its verdict, p seals the pass; a pass with zero swaps seals the whole strip.',
  insertion:
    'Insertion sort: t lifts the next key, s shifts it left while the tile on its left is larger, p places it at the first tile that is not larger (or at the edge).',
  selection:
    'Selection sort: the cursor walks the unsorted suffix — n if the tile is not below the running minimum, m if it is. When the scan reaches the end, p places the minimum on the first unsorted slot: one swap, or none when it is already there.',
};

export function IntroCard() {
  const game = useRippleGame();
  const { level } = game;

  return (
    <DojoGameIntro game={game} keys={keyLegendFor(level.mode)} detail={MODE_DETAIL[level.mode]} />
  );
}
