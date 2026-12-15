import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useTrailGame } from '../WordSearchGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['s', 'hand the next viable start cell to the walk (row-major scan)'],
  ['k', 'step north — only if that cell fits and comes first in order'],
  ['l', 'step east'],
  ['j', 'step south'],
  ['h', 'step west'],
  ['u', 'restore the head cell and step back — only when no direction still fits'],
  ['e', 'claim the word the trail spells (base case)'],
  ['esc', 'restart the level'],
];

/** What each mode actually asks for, so the briefing never promises a stop it does not make. */
const MODE_DETAIL = {
  single:
    'One word: the search returns the moment the trail spells it. If it is not there, the only proof is every start walked dry and the scan run off the board.',
  trie: 'A dictionary: claiming a word cuts it from the trie and the walk keeps going. The level ends only when s finds no cell that can still begin a word.',
} as const;

export function IntroCard() {
  const game = useTrailGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
