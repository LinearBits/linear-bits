import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { usePressGame } from '../PressGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['→', 'absorb the next tile into the open run'],
  ['↵', 'stamp the run — or claim a proved mirror'],
  ['=', 'match the pair under the two pointers'],
  ['-', 'record a mismatch — not a mirror'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = usePressGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="One pass, one open run or two pointers — the press never re-reads a tile."
    />
  );
}
