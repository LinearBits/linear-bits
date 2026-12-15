import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useHalvesGame } from '../HalvesGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['t', 'take the next reading of your half into the subset'],
  ['s', 'skip it — the other branch of the same node'],
  ['w', 'swap the out-of-order pair the cursor straddles'],
  ['n', 'step the sort cursor on, and end the pass'],
  ['m', 'dial the probe to the middle of the live window'],
  ['↵', 'keep the lower half — or record an exact hit'],
  ['-', 'keep the upper half'],
  ['esc', 'restart the level'],
];

/** What each level actually asks for, so the briefing never promises a phase it skips. */
const PHASE_DETAIL: Record<1 | 2 | 3, string> = {
  1: 'This level stops after the walk: enumerate your half and nothing else.',
  2: 'This level stops after the sort: walk your half, then put the far table in order.',
  3: 'All three phases run: walk your half, sort the far table, then search it once per sum.',
};

export function IntroCard() {
  const game = useHalvesGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={PHASE_DETAIL[level.phases]} />;
}
