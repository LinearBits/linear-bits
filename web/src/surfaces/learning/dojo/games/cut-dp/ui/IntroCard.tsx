import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useCutDpGame } from '../CutDpGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['g', 'grow the bracket one item further from the cell — refused if the segment no longer fits'],
  ['← →', 'grow the same way — in the direction this table fills'],
  ['0–9', 'seal the cell with that cut — it must be priced, and it must win'],
  ['x', 'seal the cell ✗ — word break only, once no fitting cut is a witness'],
  ['esc', 'restart the level'],
];

const MODE_DETAIL = {
  or: 'dp[j] ✓ and s[j:i] in the dictionary makes cut j a witness; the first witness seals the cell (OR short-circuits). No witness after the longest word: x.',
  'min-max':
    'A shelf costs its tallest book. Grow over every cut whose books still fit the width, then seal the cheapest dp[j] + tallest — sealing early is refused.',
  'min-slack':
    'Every line but the last costs its slack squared, spaces included — the last line’s trailing space ends the paragraph, so it costs 0. This table fills from the right: dp[i] prices every line starting at word i and next[i] keeps the cut that won.',
} as const;

export function IntroCard() {
  const game = useCutDpGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
