import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { LAW_INFO } from '../engine/verge';
import { useBoundarySearchGame } from '../BoundarySearchGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['m', 'flip the middle card of the live range and read its lamp'],
  ['r', 'file the flipped card into the slot — only when its lamp is lit'],
  ['h', 'drop the right half (hi = mid − 1) — the side the lamp rules out'],
  ['l', 'drop the left half (lo = mid + 1) — the side the lamp rules out'],
  ['e', 'emit the slot as the answer — only once the range is empty (also ↵)'],
  ['x', 'declare no boundary — only once the range is empty with a bare slot'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useBoundarySearchGame();
  const { level } = game;
  const info = LAW_INFO[level.law];
  const detail =
    info.end === 'first'
      ? `Lamp: ${info.rule}. Lamps run dark…lit, so a lit card files (r) then h; a dark card sends you right with l.`
      : `Lamp: ${info.rule}. Lamps run lit…dark, so a lit card files (r) then l; a dark card sends you left with h.`;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={detail} />;
}
