import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useThresholdGame } from '../ThresholdGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['m', 'dial to the midpoint and run the check'],
  ['↵', 'keep the lower half (l also works)'],
  ['-', 'keep the upper half (u also works)'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useThresholdGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="The dial always rounds toward the half that would keep the value it just checked."
    />
  );
}
