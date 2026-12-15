import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useMaskGame } from '../MaskGameProvider';

/**
 * The digit row names the dials THIS vault has — a three-dial vault has no dial
 * 4 to press — and dial 1 is bit 0, the way the board labels them.
 */
export function keyLegend(n: number): [string, string][] {
  return [
    [n > 1 ? `1–${n}` : '1', 'dial that item into the subset, or type a count'],
    ['n', 'next submask — sub = (sub − 1) & mask'],
    ['↵', 'yes on a membership test, or settle a finished walk'],
    ['-', 'no — that item is not in this mask'],
    ['esc', 'restart the level'],
  ];
}

export function IntroCard() {
  const game = useMaskGame();
  const { level } = game;

  return (
    <DojoGameIntro
      game={game}
      keys={keyLegend(level.n)}
      detail="Dial 1 is bit 0, so dial i + 1 is bit i: the whole subset is the one number the register shows."
    />
  );
}
