import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { PostfixMode } from '../engine/postfix';
import { usePostfixGame } from '../PostfixGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['p', 'push the operand — only operands go on the stack'],
  ['r', 'pop right — the top goes into the RIGHT slot of the incoming operator'],
  ['l', 'pop left — the top goes into the LEFT slot'],
  ['0-9 -', 'type the result of the reduce (evaluate levels only)'],
  ['⌫', 'erase a typed digit'],
  ['↵', 'reduce — push the result back on the stack'],
  ['a', 'hand back — the one item left once the tape is spent'],
  ['esc', 'restart the level'],
];

/** What a reduce actually produces on this level, so the briefing matches the keys. */
const MODE_DETAIL: Record<PostfixMode, string> = {
  evaluate:
    'Evaluate: the scan runs left to right, the top of the stack is the RIGHT operand (r first, then l), and ↵ only pushes the number you typed if it is the true result.',
  tree: 'Build the tree: the scan runs left to right, the top of the stack is the RIGHT child (r first, then l), and ↵ pushes a new operator node holding both.',
  prefix:
    'Prefix to postfix: the scan runs RIGHT to LEFT, so the top of the stack is the LEFT operand (l first, then r), and ↵ pushes left + right + operator as one string.',
};

export function IntroCard() {
  const game = usePostfixGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
