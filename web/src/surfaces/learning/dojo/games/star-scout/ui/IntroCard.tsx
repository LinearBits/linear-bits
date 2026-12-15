import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useScoutGame } from '../StarScoutGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['space / enter / e', 'expand min-f node from open priority queue'],
  ['esc', 'restart level'],
];

export function IntroCard() {
  const game = useScoutGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="A* Heuristic Search: Always expand the candidate node with the lowest f(n) = g(n) + h(n), where h is the admissible Manhattan distance to the goal."
    />
  );
}
