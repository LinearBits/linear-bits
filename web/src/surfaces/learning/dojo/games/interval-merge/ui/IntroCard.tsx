import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { FuseMode } from '../engine/fuse';
import { useFuseGame } from '../IntervalMergeGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['1–9', 'sort a jumbled row: place the bar with the earliest start still standing'],
  ['e', 'extend — fold the next bar into the open interval'],
  ['m', 'emit — stamp the open interval to the tray'],
  ['c', 'copy — pass an untouched bar straight to the tray (insert rows)'],
  ['s', 'sum — count the group just stamped (coverage rows)'],
  ['esc', 'restart the level'],
];

/** What each law actually asks for, so the briefing matches the keys that will be legal. */
const LAW_DETAIL: Record<FuseMode, string> = {
  merge:
    'Merge law: the next bar fuses when its start is at or inside the open end (<=), and the open end becomes the larger of the two ends. Anything else is a gap — stamp and move on.',
  coverage:
    'Coverage law: integer ranges also fuse when the next start is open end + 1, because 3..5 and 6..8 leave no hole. Every stamped group must be counted (end - start + 1) before the sweep continues.',
  insert:
    'Insert law: the row is sorted and disjoint. Bars ending before the new interval are copied; overlappers are absorbed, widening its start and end; then it is stamped and the rest is copied.',
};

export function IntroCard() {
  const game = useFuseGame();
  const { level } = game;
  const detail = level.sorted
    ? LAW_DETAIL[level.mode]
    : `${LAW_DETAIL[level.mode]} This row arrives jumbled: press the number of the bar with the earliest start, repeatedly, before the sweep opens.`;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={detail} />;
}
