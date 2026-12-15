import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useSignalGame } from '../SignalGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['1–9', 'settle that node — only legal on the closest unsettled node'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useSignalGame();

  return <DojoGameIntro game={game} keys={KEY_LEGEND} />;
}
