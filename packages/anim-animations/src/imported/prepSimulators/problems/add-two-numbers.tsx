import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface AddTwoInput {
  // Digits are stored least-significant-first, exactly like the linked lists
  // in the Go solution (number 342 -> [2,4,3]).
  l1: number[];
  l2: number[];
}

interface AddTwoState {
  l1: number[];
  l2: number[];
  pos: number | null; // current digit position being added
  carry: number; // carry going INTO this position
  sum: number | null; // carry + d1 + d2 at this position
  digit: number | null; // sum % 10, the digit written to the result
  result: number[]; // result chain built so far (least-significant-first)
  done: boolean;
}

function readDigit(list: number[], pos: number): number | null {
  return pos < list.length ? list[pos]! : null;
}

function record({ l1, l2 }: AddTwoInput): Frame<AddTwoState>[] {
  const result: number[] = [];
  let carry = 0;

  const { emit, frames } = createPrepRecorder<AddTwoState>(() => ({
    l1,
    l2,
    pos: null,
    carry,
    sum: null,
    digit: null,
    result: result.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `${l1.length} + ${l2.length} digits`,
    'Add ones-first. Write sum % 10 and keep sum / 10 as carry. A leftover carry is one more node.',
    {},
  );

  let pos = 0;
  while (pos < l1.length || pos < l2.length || carry > 0) {
    const d1 = readDigit(l1, pos);
    const d2 = readDigit(l2, pos);
    const sum = carry + (d1 ?? 0) + (d2 ?? 0);
    const digit = sum % 10;
    const nextCarry = Math.floor(sum / 10);

    const d1Txt = d1 === null ? 'exhausted → 0' : `${d1}`;
    const d2Txt = d2 === null ? 'exhausted → 0' : `${d2}`;
    emit(
      'ADD',
      `${carry}+${d1 ?? 0}+${d2 ?? 0}=${sum}`,
      `Position ${pos}: sum = carry(${carry}) + l1(${d1Txt}) + l2(${d2Txt}) = ${sum}.`,
      { pos, sum, carry, digit: null },
    );

    result.push(digit);
    carry = nextCarry;
    emit(
      'WRITE',
      `node ${digit}, carry ${carry}`,
      `Write sum % 10 = ${digit} as the new node at position ${pos}, and carry = ${sum} / 10 = ${carry} into the next position.`,
      { pos, sum, digit, carry },
    );

    pos += 1;
  }

  emit(
    'DONE',
    `result ${result.join('')}`,
    `Both chains are exhausted and the carry is 0, so the result is complete. Reading the digits low-to-high gives the chain [${result.join(', ')}].`,
    { done: true, pos: null, sum: null, digit: null },
    'good',
  );

  return frames;
}

// Render a number stored least-significant-first as a human-readable value.
function listToNumber(list: number[]): number {
  let value = 0;
  for (let i = list.length - 1; i >= 0; i--) value = value * 10 + list[i]!;
  return value;
}

function View({ frame }: PluginViewProps<AddTwoState>) {
  const s = frame.state;

  const ptr = (pos: number | null, label: string, place: 'above' | 'below'): ArrayPointer[] =>
    pos !== null && pos >= 0 ? [{ i: pos, label, tone: 'accent', place }] : [];

  const activeTone = (pos: number | null) => (i: number) =>
    s.pos === pos && pos === i ? 'match' : '';
  const resultTone = (i: number) => (s.done ? 'found' : i === s.result.length - 1 ? 'match' : '');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        carry = <span className="font-mono text-ink">{s.carry}</span>
        {s.sum !== null && (
          <>
            {' · '}sum = <span className="font-mono text-ink">{s.sum}</span>
          </>
        )}
      </div>

      <div className={cn('mt-2', vizText.xs, 'text-ink3')}>l1 (low → high)</div>
      <ArrayRow
        values={s.l1}
        cellTone={activeTone(s.pos)}
        pointers={ptr(s.pos !== null && s.pos < s.l1.length ? s.pos : null, 'l1', 'above')}
        windowRange={null}
      />

      <div className={cn('mt-2', vizText.xs, 'text-ink3')}>l2 (low → high)</div>
      <ArrayRow
        values={s.l2}
        cellTone={activeTone(s.pos)}
        pointers={ptr(s.pos !== null && s.pos < s.l2.length ? s.pos : null, 'l2', 'above')}
        windowRange={null}
      />

      <div className={cn('mt-2', vizText.xs, 'text-ink3')}>sum chain (low → high)</div>
      {s.result.length > 0 ? (
        <ArrayRow values={s.result} cellTone={resultTone} pointers={[]} windowRange={null} />
      ) : (
        <div className={cn('font-mono', vizText.sm, 'text-ink3')}>·</div>
      )}

      <div className={cn('mt-2 font-mono', s.done ? 'text-good' : 'text-ink3', vizText.base)}>
        {listToNumber(s.l1)} + {listToNumber(s.l2)} = {s.done ? listToNumber(s.result) : '…'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<AddTwoState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="pos" v={s.pos ?? '—'} />
      <VizStatRow k="l1[pos]" v={s.pos !== null && s.pos < s.l1.length ? s.l1[s.pos]! : '0/—'} />
      <VizStatRow k="l2[pos]" v={s.pos !== null && s.pos < s.l2.length ? s.l2[s.pos]! : '0/—'} />
      <VizStatRow k="carry" v={s.carry} />
      <VizStatRow k="sum" v={s.sum ?? '—'} />
      <VizStatRow k="digit (sum%10)" v={s.digit ?? '—'} />
      <VizStatRow k="result" v={s.result.length ? `[${s.result.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-add-two-numbers';
export const title = 'Add two numbers';










const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: '[2, 4, 3] + [5, 6, 4] is 342 + 465. What chain is written?',
    choices: [
      { label: '[7, 0, 8]. The tens column carries 1', correct: true },
      { label: '[8, 0, 7]. Digits are stored most-significant first' },
      { label: '[7, 10, 7]. The tens column stays 10' },
      { label: '[7, 0]. The hundreds place is dropped' },
    ],
    explain: '2+5 writes 7. 4+6 writes 0 and carries 1. 3+4+1 writes 8.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Position 1 is 4 and 6. Which node is written?',
    choices: [
      { label: '0, and the carry becomes 1', correct: true },
      { label: '10, the raw sum' },
      { label: '4, because that list is longer' },
      { label: '1, and the walk stops' },
    ],
    explain: 'sum = 10. The node is 10 % 10 and the carry is 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '[9, 9] + [1] finishes as [0, 0, 1]. Why is there a third node?',
    choices: [
      { label: 'The leftover carry is a new node', correct: true },
      { label: 'The shorter list is padded with a 9 first' },
      { label: 'The digits are reversed after the walk' },
      { label: 'A zero node is always appended' },
    ],
    explain: 'Both nines write 0 and carry 1. The last carry is the node 1.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: '[0] + [0]. A rebuild that loops while the integer is greater than 0 returns what?',
    choices: [
      { label: 'An empty list. The sum 0 still needs the node [0]', correct: true },
      { label: '[0, 0]. Both input nodes are copied' },
      { label: 'null. A zero sum is not a list' },
      { label: '[1]. The carry is forced' },
    ],
    explain: 'The column 0+0 writes one node. The answer is never empty.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each position is visited once and only the carry is stored besides the output. What is the cost?',
    choices: [
      { label: 'O(max(n,m)) time and O(1) space', correct: true },
      { label: 'O(n*m) time and O(1) space' },
      { label: 'O(max(n,m)) time and O(n+m) space — both lists are copied first' },
      { label: 'O(1) time — the lists are converted to integers' },
    ],
    explain: 'The walk follows the longer list. The carry is the only extra value.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // 342 + 465 = 807  ->  [2,4,3] + [5,6,4] = [7,0,8]
    { id: 'atn1', label: '342 + 465', value: { l1: [2, 4, 3], l2: [5, 6, 4] } },
    // 99 + 1 = 100  ->  [9,9] + [1] = [0,0,1] (carry chain grows the result)
    { id: 'atn2', label: '99 + 1', value: { l1: [9, 9], l2: [1] } },
    {
      id: 'atn3',
      label: '0 + 0',
      value: { l1: [0], l2: [0] },
      hint: 'Returns [0]: a zero sum is still one node. Rebuilding the answer from an integer with a while n > 0 loop wrongly returns an empty list.',
    },
  ] satisfies SampleInput<AddTwoInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AddTwoState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const value = listToNumber(s.result);
    return { ok: true, label: `[${s.result.join(',')}] = ${value}` };
  },
};
