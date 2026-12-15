import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useNeedleGame } from '../HashNeedleGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['s / →', 'slide window (rolling hash in O(1))'],
  ['v / ↵', 'verify character match when hashes align'],
  ['esc', 'restart level'],
];

export function IntroCard() {
  const game = useNeedleGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Rabin-Karp Rolling Hash: Slide window while hashes differ. Only verify characters when window hash matches pattern hash!"
    />
  );
}
