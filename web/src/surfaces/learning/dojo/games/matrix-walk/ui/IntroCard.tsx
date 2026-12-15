import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { usePatrolGame } from '../PatrolGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['↑ ↓ ← →', 'step onto the one tile the route law names next'],
  ['↑ / ←', 'diagonal floors: ↑ climbs up-right, ← slides down-left'],
  ['→ / ↓', 'diagonal floors: the straight bounce off an edge'],
  ['esc', 'restart the level'],
];

// Only the spiral ever consults the stamped trail — a detail line that named
// stamped tiles on snake or diagonal floors would teach a turn they don't have.
const LAW_DETAILS = {
  snake: 'Rows alternate direction, and only the wall ever ends one — stamped tiles play no part.',
  spiral:
    'Straight until blocked, then the one legal turn — bounds and stamped tiles are the whole law.',
  diagonal: 'Runs climb and slide between edges — the bounce is decided by the borders alone.',
} as const;

export function IntroCard() {
  const game = usePatrolGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={LAW_DETAILS[level.law]} />;
}
