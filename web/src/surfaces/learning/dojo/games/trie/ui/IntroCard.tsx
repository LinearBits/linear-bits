import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useGroveGame } from '../GroveGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['a–z', 'walk the next letter of the word'],
  ['↵', 'settle the op — insert, or claim a hit'],
  ['-', 'reject — the path or the word is not there'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useGroveGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Letters live on the edges — a node is only a word when something ends there."
    />
  );
}
