import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useHorizonGame } from '../HorizonGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['+ / o', 'open — the next event is a start, so raise the count'],
  ['− / c', 'close — the next event is an end, so lower the count'],
  ['! / p', 'record the running count as the new best'],
  ['← →', 'walk the marker along the event axis'],
  ['↵', 'settle where the peak first appeared'],
  ['esc', 'restart the sweep'],
];

export function IntroCard() {
  const game = useHorizonGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Ends are read before starts at a shared coordinate — a span closing at x never overlaps one opening at x."
    />
  );
}
