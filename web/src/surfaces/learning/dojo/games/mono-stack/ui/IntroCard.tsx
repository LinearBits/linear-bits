import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useSkylineGame } from '../SkylineGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['p', 'pop the stack top — only when it is strictly shorter than the incoming bar'],
  ['↵', 'push the incoming bar — only when the top is tall enough (or the stack is empty)'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useSkylineGame();

  return <DojoGameIntro game={game} keys={KEY_LEGEND} />;
}
