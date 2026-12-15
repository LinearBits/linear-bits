import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useFaultLineGame } from '../FaultLineGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['d', 'descend — enter the next cavern and stamp its arrival'],
  ['b', 'back edge — that tunnel leads to a cavern already numbered'],
  ['u', 'unwind — climb out once every tunnel here is checked'],
  ['↵', 'fault line — the tunnel you just climbed is the only way in'],
  ['-', 'safe — the cave holds together without that tunnel'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useFaultLineGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Each cavern shows arrival/low-link. The crew always takes its lowest-numbered unchecked tunnel, so the route is never a guess — the verdicts are."
    />
  );
}
