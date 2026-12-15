import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { CompactMode } from '../engine/compact';
import { useReadWriteGame } from '../ReadWriteGameProvider';

/**
 * The keys of ONE mode. Move zeroes has a fill and no return; remove
 * duplicates has a return and no fill — a flat legend would put a key on the
 * controller that every level of the other problem refuses.
 */
const KEY_LEGEND_BY_MODE: Readonly<Record<CompactMode, readonly [string, string][]>> = {
  zeros: [
    ['k', 'keep — nums[w] = nums[r], then w++ and r++ (a non-zero only)'],
    ['s', 'skip — r++ past a zero; w stays where it is'],
    ['z', 'zero-fill — nums[w] = 0, w++, once r has read every slot'],
    ['esc', 'restart the level'],
  ],
  dedupe: [
    ['k', 'keep — nums[w] = nums[r], then w++ and r++ (only when nums[r] ≠ nums[r − 1])'],
    ['s', 'skip — r++ past a repeat; w stays where it is'],
    ['↵', 'return k — k = w, once r has read every slot'],
    ['esc', 'restart the level'],
  ],
};

export function keyLegendFor(mode: CompactMode): [string, string][] {
  return KEY_LEGEND_BY_MODE[mode].map(([key, help]) => [key, help]);
}

/** What each mode actually asks for, so the briefing never promises a key it lacks. */
const MODE_DETAIL = {
  zeros:
    'Move zeroes: r reads every slot once. A non-zero is a keeper — k writes it at w and moves both pointers; a zero is skipped with s, so only r moves. Negatives are keepers too. Once r is past the end, z writes zeros from w until w reaches the end.',
  dedupe:
    'Remove duplicates: slot 0 is always kept, so w and r both start at 1. Compare nums[r] with nums[r − 1]: a new value is a keeper (k), a repeat is skipped (s). Once r is past the end, ↵ returns k = w — the slots from k on do not matter.',
} as const;

export function IntroCard() {
  const game = useReadWriteGame();
  const { level } = game;

  return (
    <DojoGameIntro game={game} keys={keyLegendFor(level.mode)} detail={MODE_DETAIL[level.mode]} />
  );
}
