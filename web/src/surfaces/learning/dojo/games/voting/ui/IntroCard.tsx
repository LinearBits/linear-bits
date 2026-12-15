import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBallotGame } from '../BallotGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['↵', 'adopt — an empty dial hands the card to this ballot'],
  ['+', 'support — the ballot matches the candidate'],
  ['-', 'against — the ballot differs, cancel one supporter'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useBallotGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="The card is a hypothesis and the dial is its life — the strict majority is the only party that cannot be cancelled away."
    />
  );
}
