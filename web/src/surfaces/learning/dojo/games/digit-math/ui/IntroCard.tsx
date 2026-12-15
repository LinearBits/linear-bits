import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useDigitsGame } from '../DigitsGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['0–9', 'type the digit the mill needs next'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useDigitsGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Two lines run everything here — n mod 10 claims a digit, n / 10 drops it."
    />
  );
}
