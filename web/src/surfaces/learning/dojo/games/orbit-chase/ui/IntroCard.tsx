import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useOrbitGame } from '../OrbitChaseGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['space / →', 'advance orbit (Phase 1: fast=2x, slow=1x; Phase 2: both 1x)'],
  ['esc', 'restart level'],
];

export function IntroCard() {
  const game = useOrbitGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Floyd's algorithm: First find collision in cycle (Phase 1), then reset slow to head to pinpoint the entrance (Phase 2)."
    />
  );
}
