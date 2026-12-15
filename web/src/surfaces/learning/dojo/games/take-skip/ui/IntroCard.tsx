import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { ChooseMode } from '../engine/choose';
import { useTakeSkipGame } from '../TakeSkipGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['t', 'take the item under the pointer — push it, start the next call after it'],
  ['s', 'skip it — only when a rule forbids it (twin, over budget, too few left)'],
  ['e', 'record the path in the ledger — when the level’s record rule holds'],
  ['u', 'pop the last taken item — the pointer lands just past it'],
  ['esc', 'restart the level'],
];

/** What each mode actually asks for, so the briefing names the rule it plays by. */
const MODE_DETAIL: Record<ChooseMode, string> = {
  subsets:
    'Subsets: every call records its path first (e), then takes each item from the pointer on. No item is ever skipped — popping is what moves the loop along.',
  choose:
    'Combinations: record (e) only when the path is k long, and that node takes nothing more. A start that leaves too few items behind is a break (s).',
  budget:
    'Combination sum: items are sorted. Record (e) when the remainder is 0; an item over the remainder breaks the loop (s), and a twin of the value just tried is skipped one slot (s).',
};

export function IntroCard() {
  const game = useTakeSkipGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
