import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { usePulseGame } from '../PulseWaveGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['e / →', 'extend subarray with next number'],
  ['r / ↓', 'reset subarray starting at next number'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = usePulseGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Kadane's invariant: if prior sum > 0, extend; if prior sum < 0, reset!"
    />
  );
}
