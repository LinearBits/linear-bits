import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBracketGame } from '../BracketGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['p', 'push the incoming opener'],
  ['o', 'pop — only when the closer matches the top'],
  ['x', 'declare the string invalid'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useBracketGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="A closer may only match the top — the bracket opened most recently."
    />
  );
}
