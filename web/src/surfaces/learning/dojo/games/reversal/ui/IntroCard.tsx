import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useReversalGame } from '../ReversalGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['s', 'swap the two tiles under i and j'],
  ['.', 'close in — i++ and j-- (c also works)'],
  ['↵', 'seal the segment once i and j have met or crossed'],
  ['esc', 'restart the level'],
];

/** What each mode actually asks for, so the briefing never promises a segment it lacks. */
const MODE_DETAIL = {
  reverse:
    'One segment: the whole row. Swap, close, swap, close — and seal once the markers meet or cross. A one-tile middle is never swapped.',
  rotate:
    'Three segments, in the recipe order: reverse everything, then reverse the first k tiles, then the last n-k. Seal each one to move on to the next.',
  words:
    'The whole string first, then every word span of the mirrored string. A one-letter word is a one-tile segment: seal it without swapping.',
} as const;

export function IntroCard() {
  const game = useReversalGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
