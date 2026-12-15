import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useStairGame } from '../StaircaseGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['h / ←', 'step left — the cell is bigger than the key (or is a 1): its column retires'],
  ['j / ↓', 'step down — the cell is smaller than the key (or is a 0): its row retires'],
  ['↵', 'settle the search — claim the key under the cursor, or commit the leftmost column seen'],
  ['x', 'declare absent — only once the cursor has walked off the grid'],
  ['esc', 'restart the level'],
];

/** What each mode actually asks for, so the briefing never promises the wrong ending. */
const MODE_DETAIL = {
  key: 'Rows rise left to right and columns rise top to bottom. Read the cell against the key: bigger means left, smaller means down, equal means claim. If the cursor walks off the grid, the key was never there.',
  ones: 'Every row is its zeros first, then its ones. A 1 means this column holds a 1, so record it and try further left; a 0 means this row has no 1 further left, so drop a row. Off the grid, commit the leftmost column recorded — or declare none if no 1 was ever seen.',
} as const;

export function IntroCard() {
  const game = useStairGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
