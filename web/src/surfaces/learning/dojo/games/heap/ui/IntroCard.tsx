import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useHeapGame } from '../HeapGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['u', 'sift up — swap with the parent, only while the parent is bigger'],
  ['h', 'sift down-left — swap with the left child, only if it is the smaller child'],
  ['l', 'sift down-right — swap with the right child, only if it is the smaller child'],
  ['↵', 'settle — only when the invariant holds at this slot'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useHeapGame();

  return <DojoGameIntro game={game} keys={KEY_LEGEND} />;
}
