import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useFenwickGame } from '../FenwickLoomGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['space / →', 'hop to next LSB index (query drops LSB, update adds LSB)'],
  ['esc', 'restart level'],
];

export function IntroCard() {
  const game = useFenwickGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="The power of Least Significant Bit (i & -i): Prefix query removes LSB (i -= i & -i), Point update propagates up by adding LSB (i += i & -i)."
    />
  );
}
