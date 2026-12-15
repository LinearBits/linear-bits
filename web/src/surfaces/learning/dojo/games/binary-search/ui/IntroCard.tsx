import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBisectGame } from '../BisectGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['m', 'flip the MIDDLE card of the active range (also ↵ / space)'],
  ['l', 'discard the left half — only after a flip shows a value below the target'],
  ['h', 'discard the right half — only after a flip shows a value above the target'],
  ['x', 'declare "not here" — only once the active range is empty'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useBisectGame();

  return <DojoGameIntro game={game} keys={KEY_LEGEND} />;
}
