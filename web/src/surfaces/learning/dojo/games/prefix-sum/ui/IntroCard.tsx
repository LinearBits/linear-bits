import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useLedgerGame } from '../LedgerGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['→', 'extend the pass, or move right on the ledger'],
  ['←', 'move left along the ledger'],
  ['↵', 'pick the entry under the cursor — P[r] first, then P[l−1]'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useLedgerGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="P[0] = 0 is already on the page — the sentinel that keeps l = 1 ordinary."
    />
  );
}
