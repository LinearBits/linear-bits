import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useWallsGame } from '../ShorterWallGameProvider';

/** Verb first: the dock keeps only the clause before the dash, capped at 16 characters. */
export const KEY_LEGEND: [string, string][] = [
  ['l', 'left wall moves in — press it when the left wall is the shorter (rain: opens it)'],
  ['h', 'right wall moves in — press it when the right wall is the shorter (rain: opens it)'],
  ['s', 'stamp the pair as the new best — container levels, only when it beats the best'],
  ['f', 'fill the open wall to its side max — rain levels, when it sits under that max'],
  ['u', 'raise the side max to the open wall — rain levels, when it stands at or above'],
  ['esc', 'restart the level'],
];

/** What each mode actually asks for, so the briefing never promises the other's keys. */
const MODE_DETAIL = {
  area: 'Container level: the pair the pointers stand on holds (r − l) × min(h[l], h[r]). Stamp it with s only when that beats the best, then move the shorter wall (l or h). On a tie either wall may go.',
  rain: 'Rain level: name the shorter wall (l or h), then judge it against its side max — under it, f fills; at or above it, u raises the max. The pointer moves on its own after the verdict. On a tie either wall may go.',
} as const;

export function IntroCard() {
  const game = useWallsGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
