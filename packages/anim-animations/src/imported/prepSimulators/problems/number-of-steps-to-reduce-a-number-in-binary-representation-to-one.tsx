import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface StepsInput {
  s: string;
}

interface StepsState {
  chars: string[];
  i: number | null; // current bit being processed (right-to-left, stops before index 0)
  bit: number | null; // raw digit at i (0/1)
  carry: number; // carry coming into this bit
  val: number | null; // bit + carry for this position
  steps: number; // steps accumulated so far
  done: boolean;
}

function record({ s }: StepsInput): Frame<StepsState>[] {
  const chars = s.split('');
  let steps = 0;
  let carry = 0;

  const { emit, frames } = createPrepRecorder<StepsState>(() => ({
    chars,
    i: null,
    bit: null,
    carry,
    val: null,
    steps,
    done: false,
  }));

  emit(
    'INIT',
    `s=${s}`,
    `Reduce the binary number ${s} to 1. Rule: if the number is even, halve it (drop the last bit — 1 step); if odd, add 1 (2 steps to also halve). We simulate this bit-by-bit from the right, carrying a +1 when needed. Time O(n), Space O(1).`,
    { i: chars.length - 1 },
  );

  for (let i = chars.length - 1; i > 0; i--) {
    const bit = Number(chars[i]!);
    const val = bit + carry;
    if (val % 2 === 1) {
      steps += 2;
      carry = 1;
      emit(
        'ODD',
        `+2 (carry=1)`,
        `Bit at index ${i} is ${bit}; with incoming carry ${val - bit} the value is ${val}, which is odd. Adding 1 makes it even, then halving — 2 steps. The +1 propagates left, so carry becomes 1.`,
        { i, bit, val, carry, steps },
      );
    } else {
      steps += 1;
      emit(
        'EVEN',
        `+1`,
        val === 2
          ? `Bit at index ${i} is 1; with incoming carry 1 the value is 2 (binary 10), so this bit becomes 0, which is even. Just halve it — 1 step. The carry of 1 keeps moving left.`
          : `Bit at index ${i} is 0 with no incoming carry, so the number is even. Just halve it — 1 step. Carry stays 0.`,
        { i, bit, val, carry, steps },
      );
    }
  }

  steps += carry;
  emit(
    'DONE',
    `${steps} step${steps === 1 ? '' : 's'}`,
    carry === 1
      ? `Reached the leading bit (index 0). The carry of 1 turns that leading 1 into 10, which costs one final halving. Total steps = ${steps}.`
      : `Reached the leading bit (index 0). No carry reaches it, so only the leading 1 remains. Total steps = ${steps}.`,
    { i: 0, done: true, steps },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<StepsState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null && !s.done)
    pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  const tone = (i: number): string => {
    if (s.done && i === 0) return 'found';
    if (s.i === i && !s.done) return 'match';
    if (s.i !== null && i > s.i) return 'dead';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        carry = <span className="font-mono text-ink">{s.carry}</span>
        {s.val !== null && !s.done && (
          <>
            {' · '}bit + carry = <span className="font-mono text-ink">{s.val}</span>
          </>
        )}
      </div>
      <ArrayRow values={s.chars} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', s.done ? 'text-good' : 'text-ink3', vizText.base)}>
        steps = {s.steps}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<StepsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="bit s[i]" v={s.bit ?? '—'} />
      <VizStatRow k="carry" v={s.carry} />
      <VizStatRow k="bit + carry" v={s.val ?? '—'} />
      <VizStatRow
        k="parity"
        v={s.val === null ? '—' : s.val % 2 === 1 ? 'odd (+2)' : 'even (+1)'}
      />
      <VizStatRow k="steps" v={s.steps} />
    </VizInspector>
  );
}

function numSteps(s: string): number {
  let steps = 0;
  let carry = 0;
  for (let i = s.length - 1; i > 0; i--) {
    const val = Number(s[i]!) + carry;
    if (val % 2 === 1) {
      steps += 2;
      carry = 1;
    } else {
      steps += 1;
    }
  }
  return steps + carry;
}

export const manifestId =
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation';
export const title = 'Number of Steps to Reduce a Number in Binary to One';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The binary string "10" is 2. How many operations reduce it to 1?',
    choices: [
      { label: 'Zero: the leading 1 means it is already finished.' },
      { label: 'One: divide the even number 2 by 2.', correct: true },
      { label: 'Two: add 1 before dividing.' },
      { label: 'Three: process each character separately.' },
    ],
    explain: 'Binary 10 is even. One division removes its trailing zero and leaves binary 1.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Starting from binary "11" (3), which sequence reaches 1?',
    choices: [
      { label: '3 → 2 → 1: divide the odd 3 directly.' },
      { label: '3 → 4 → 1: skip a required division.' },
      { label: '3 → 2: stop before reaching 1.' },
      { label: '3 → 4 → 2 → 1: add 1, then divide twice.', correct: true },
    ],
    explain: 'Three is odd, so add 1 to make 4. Divide 4 to 2, then 2 to 1: three operations.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'While scanning "1101" from the right, a trailing 1 creates carry=1. What does the next raw bit 0 cost?',
    choices: [
      { label: 'Two steps: 0+carry is odd, so add 1 then halve.', correct: true },
      { label: 'One step: the raw 0 is even regardless of carry.' },
      { label: 'Zero steps: a carry skips the next bit.' },
      { label: 'Three steps: the carry must be added twice.' },
    ],
    explain:
      'The next effective bit is 0+1=1, which is odd. It costs an addition and a halving, and the carry continues left.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt: 'How many operations does the single-bit input "1" need?',
    choices: [
      { label: 'One: halve the leading 1.' },
      { label: 'Two: add 1 and halve.' },
      { label: 'Three: every binary string needs three steps.' },
      { label: 'Zero: it already equals the target.', correct: true },
    ],
    explain:
      'The right-to-left scan stops before index 0. With no carry, the leading 1 is already the destination.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'How many operations reduce binary "1101" (13) to 1?',
    choices: [
      { label: 'Four: count only divisions and ignore additions.' },
      { label: 'Five: forget the final halving caused by carry.' },
      { label: 'Six: 13 → 14 → 7 → 8 → 4 → 2 → 1.', correct: true },
      { label: 'Seven: add an operation after reaching 1.' },
    ],
    explain:
      'The trailing 1 costs two steps, the next 0 with carry costs two, the next 1 with carry costs one, and the leading carry costs one: six total.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ns1', label: '"1101" → 6', value: { s: '1101' } },
    { id: 'ns2', label: '"10" → 1', value: { s: '10' } },
    {
      id: 'ns3',
      label: '"1001" → 7',
      value: { s: '1001' },
      hint: 'Expected 7 (9 → 10 → 5 → 6 → 3 → 4 → 2 → 1): the carry from the last bit makes both zeros odd, so each costs 2. Testing the raw digit without the carry would count them as even and answer 5.',
    },
    {
      id: 'ns4',
      label: '"1" → 0',
      value: { s: '1' },
      hint: 'Expected 0: the number is already 1, so the loop never runs and no carry reaches the leading bit.',
    },
  ] satisfies SampleInput<StepsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as StepsState | undefined;
    const expected = s ? numSteps(s.chars.join('')) : 0;
    const ok = s ? s.steps === expected : false;
    const n = s?.steps ?? 0;
    return { ok, label: `${n} step${n === 1 ? '' : 's'}` };
  },
};
