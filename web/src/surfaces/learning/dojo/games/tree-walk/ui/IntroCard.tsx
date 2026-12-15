import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { ORDER_LABEL, useCanopyGame } from '../CanopyGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['h', 'walk to the left child'],
  ['l', 'walk to the right child'],
  ['u', 'climb back to the parent'],
  ['↵', 'visit this node — only when the order allows it'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useCanopyGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={ORDER_LABEL[level.order]} />;
}
