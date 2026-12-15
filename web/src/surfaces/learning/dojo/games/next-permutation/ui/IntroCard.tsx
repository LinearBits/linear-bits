import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useNextPermutationGame } from '../NextPermutationGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['h', 'step left — i-- while the tail falls, j-- past values ≤ the dip'],
  ['p', 'pin the dip — the first nums[i] < nums[i+1] from the right'],
  ['x', 'exchange with the successor — the rightmost value bigger than the dip'],
  ['s', 'swap tail ends — swap under lo and hi, then lo++ and hi--'],
  ['↵', 'seal — once lo and hi have met or crossed'],
  ['esc', 'restart the level'],
];

/** One recipe for every level — which of its branches a row takes is the player's to find. */
const DETAIL =
  'Three scans, all from the right. Walk i left while nums[i] ≥ nums[i+1] and pin the first strict rise: the dip. Walk j left past values ≤ the dip and exchange with the first bigger one. Then flip the still-falling tail with swaps and seal. If i walks off the left end there is no dip — flip the whole row.';

export function IntroCard() {
  const game = useNextPermutationGame();

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={DETAIL} />;
}
