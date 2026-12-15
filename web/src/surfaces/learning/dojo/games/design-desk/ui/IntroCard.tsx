import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useDeskGame } from '../DeskGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['←/→', 'walk the desk — moving is free'],
  ['↵', 'settle the call — check in, check out, or confirm a vacancy'],
  ['-', 'turn a guest away, or answer a vacancy call with “full”'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useDeskGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="One rule runs the desk: an arrival always takes the lowest-numbered free slot."
    />
  );
}
