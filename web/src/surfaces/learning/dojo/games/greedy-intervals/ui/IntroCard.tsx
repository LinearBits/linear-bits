import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useScheduleGame } from '../ScheduleGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['1–9', 'book that meeting — the compatible one that ends earliest'],
  ['?', 'toggle hints — the best pick pulses'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useScheduleGame();

  return <DojoGameIntro game={game} keys={KEY_LEGEND} />;
}
