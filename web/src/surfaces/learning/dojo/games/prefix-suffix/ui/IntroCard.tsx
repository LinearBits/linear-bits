import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { usePrefixSuffixGame } from '../PrefixSuffixGameProvider';
import type { SidesLevel } from '../engine/sides';

export const KEY_LEGEND: [string, string][] = [
  ['w', 'write — pass 1: out[i] = pre; pass 2: out[i] ×= suf'],
  ['m', 'fold — multiply nums[i] into the register, then step i'],
  ['↵', 'turn around — once pass 1 has walked off the right end'],
  ['esc', 'restart the level'],
];

/**
 * The one rule this row adds, read off its values so the briefing never
 * promises a zero or a sign the board does not have.
 */
function detailFor(level: SidesLevel): string {
  const zeros = level.nums.filter((value) => value === 0).length;
  const negatives = level.nums.some((value) => value < 0);
  if (zeros >= 2)
    return 'Two zeros: every slot’s other values still hold a 0, so every slot ends 0 — and the loop still never divides.';
  if (zeros === 1)
    return 'Write before you fold: the 0 reaches pre only after its own slot is written, and suf only after its own slot is multiplied — that is why its slot keeps the product of the others.';
  if (negatives)
    return 'Signs need no special case: a negative folds in like any value and flips the register, and the slots pick the sign up as they read it.';
  return 'Pass 1 walks right: w writes out[i] = pre, m folds nums[i] into pre. Turn with ↵ off the end, then walk left: w multiplies out[i] by suf, m folds nums[i] into suf.';
}

export function IntroCard() {
  const game = usePrefixSuffixGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={detailFor(level)} />;
}
