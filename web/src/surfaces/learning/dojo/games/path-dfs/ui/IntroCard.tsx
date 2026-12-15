import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { usePathDfsGame } from '../PathDfsGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['1-4', 'take that exit — push the node it leads into onto the path'],
  ['e', 'record the path here — snapshot at the destination, copy at a leaf'],
  ['u', 'pop back to the parent, once every open exit here is walked'],
  ['↵', 'also records; backspace also pops'],
  ['esc', 'restart the level'],
];

/** What each walk is really for, so the briefing never promises the wrong ending. */
const MODE_DETAIL = {
  paths:
    'Exits are numbered in the order the loop tries them. An exit into a node already on the path is skipped for free; at the destination you record and return, never descend. The level ends when the source pops.',
  first:
    'Exits are numbered right, down, left, up. A cell you back out of stays visited for good. The level ends the moment you record on the destination — true climbs the whole stack.',
  leaves:
    'Exits are numbered left child then right child. Every leaf copies the path; an inner node never records. The level ends when the root pops.',
} as const;

export function IntroCard() {
  const game = usePathDfsGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
