import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useSentinelGame } from '../SentinelGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['h', 'move the ring back one tower — aiming is free'],
  ['l', 'move the ring on one tower — aiming is free'],
  ['u', 'raise the ringed tower from the two beneath it'],
  ['t', 'take this tower whole — it fits inside the range'],
  ['s', 'split — descend into the halves that still touch the range'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useSentinelGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="A tower's width is the stretch it guards. A tower reading — has no total yet, and u only ever raises one whose two children already do. Towers wholly outside a query's range are skipped for you."
    />
  );
}
