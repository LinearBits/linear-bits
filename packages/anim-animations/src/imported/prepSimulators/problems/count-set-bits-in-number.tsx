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
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
interface CountBitsInput {
  n: number;
}

interface CountBitsState {
  width: number; // bit columns rendered (most-significant first)
  original: number; // the number we started with (for the header)
  bits: string[]; // current value's bits, MSB-first, as '0' / '1'
  cur: string; // current value of n during the loop, as Go's signed 64-bit int
  lowIndex: number | null; // array index (MSB-first) of the lowest set bit being cleared
  count: number; // set bits counted so far
  done: boolean;
}

// The reference counts the bits of Go's 64-bit int, so a negative n is its
// 64-bit two's-complement pattern (-1 is 64 ones). BigInt keeps that exact;
// JS bitwise operators would silently truncate to 32 bits.
const WORD = 64;
const ZERO = BigInt(0);
const ONE = BigInt(1);

function wordOf(n: number): bigint {
  return BigInt.asUintN(WORD, BigInt(n));
}

function signedText(word: bigint): string {
  return BigInt.asIntN(WORD, word).toString();
}

/** MSB-first bit array of length `width`. */
function bitsOf(word: bigint, width: number): string[] {
  return word.toString(2).padStart(width, '0').slice(-width).split('');
}

/** Array index (MSB-first) of the lowest set bit, or null if the word is 0. */
function lowestSetIndex(word: bigint, width: number): number | null {
  if (word === ZERO) return null;
  let b = 0;
  while (((word >> BigInt(b)) & ONE) === ZERO) b++;
  return width - 1 - b;
}

function record({ n }: CountBitsInput): Frame<CountBitsState>[] {
  const width = n < 0 ? WORD : Math.max(8, n.toString(2).length);
  let cur = wordOf(n);
  let count = 0;
  const { emit, frames } = createPrepRecorder<CountBitsState>(() => ({
    width,
    original: n,
    bits: bitsOf(cur, width),
    cur: signedText(cur),
    lowIndex: null,
    count: 0,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    'While n is not 0, replace n with n & (n - 1). That clears the lowest 1, so each pass counts one. Zero returns 0. A negative value is its 64-bit pattern, so -1 counts 64.',
    {
      bits: bitsOf(cur, width),
      cur: signedText(cur),
      lowIndex: lowestSetIndex(cur, width),
      count,
      done: false,
    },
  );

  // for n != 0 { n &= n - 1; count++ }
  while (cur !== ZERO) {
    const low = lowestSetIndex(cur, width);
    emit(
      'SELECT',
      `low bit @2^${width - 1 - (low ?? 0)}`,
      `n = ${signedText(cur)} is not 0, so at least one bit is set. Its lowest 1 is the highlighted bit. Applying n &= n − 1 will flip exactly that bit to 0.`,
      { bits: bitsOf(cur, width), cur: signedText(cur), lowIndex: low, count, done: false },
    );
    const below = BigInt.asUintN(WORD, cur - ONE);
    const next = cur & below;
    count++;
    emit(
      'CLEAR',
      `n=${signedText(next)}, count=${count}`,
      `n & (n − 1) = ${signedText(cur)} & ${signedText(below)} = ${signedText(next)}${BigInt.asIntN(WORD, below) > BigInt.asIntN(WORD, cur) ? ' (n − 1 wraps around in 64 bits)' : ''}: the lowest 1 is gone. Increment count to ${count}. ${next === ZERO ? 'n is now 0, so the loop ends.' : 'Continue while n is still non-zero.'}`,
      {
        bits: bitsOf(next, width),
        cur: signedText(next),
        lowIndex: lowestSetIndex(next, width),
        count,
        done: false,
      },
      'good',
    );
    cur = next;
  }

  emit(
    'DONE',
    `${count} set bits`,
    `n has reached 0, so every 1 bit has been cleared and counted. ${n} has ${count} set bit${count === 1 ? '' : 's'}. Time O(bits set), Space O(1).`,
    { bits: bitsOf(ZERO, width), cur: '0', lowIndex: null, count, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<CountBitsState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.lowIndex !== null) {
    pointers.push({ i: s.lowIndex, label: 'low', tone: 'accent', place: 'above' });
  }
  const tone = (i: number) => {
    if (s.lowIndex === i) return 'match';
    return s.bits[i]! === '1' ? 'in-window' : '';
  };
  // Show the power-of-two exponent under each column instead of the raw index.
  const powerLabel = (i: number) => `2^${s.width - 1 - i}`;

  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="n" v={s.cur} tone={s.cur === '0' ? 'bad' : 'accent'} />
        <RailStat k="count" v={s.count} tone={s.count > 0 ? 'good' : undefined} />
      </RailGroup>
      {s.done && <RailResult label="set bits" value={s.count} tone="good" />}
    </>
  );

  return (
    <VizStage rail={rail}>
      <ArrayRow
        values={s.bits}
        cellTone={tone}
        pointers={pointers}
        windowRange={null}
        label={powerLabel}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CountBitsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="original n" v={s.original} />
      <VizStatRow k="n (current)" v={s.cur} />
      <VizStatRow k="n binary" v={s.bits.join('')} />
      <VizStatRow
        k="lowest set bit"
        v={s.lowIndex !== null ? `2^${s.width - 1 - s.lowIndex}` : '—'}
      />
      <VizStatRow k="count" v={s.count} />
      <VizStatRow k="status" v={s.done ? 'done' : s.cur === '0' ? 'zero' : 'looping'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-count-set-bits-in-number';
export const title = 'Count set bits in number';









const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The value is 13 (1101). How many set bits does the clear loop count?',
    choices: [
      { label: '3. 1101 clears as 13 to 12, 12 to 8, and 8 to 0', correct: true },
      { label: '4. Every column of 1101 is counted, including the zero' },
      { label: '1. Only the lowest 1 is counted' },
      { label: '13. The value itself is the count' },
    ],
    explain: '1101 has ones in three columns. Each n & (n - 1) removes exactly one of them.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '13 has become 12, and the count is 1. What happens next?',
    choices: [
      { label: '12 & 11 is 8, then 8 & 7 is 0. The count ends at 3', correct: true },
      { label: '12 shifts right to 6, then to 3' },
      { label: 'Stop at 12. A multiple of 4 has no more ones' },
      { label: 'Both remaining ones clear in one pass, so the count ends at 2' },
    ],
    explain: '12 is 1100 and 8 is 1000. The third pass clears the last 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after the first clear of 13, what is n?',
    choices: [
      { label: '12 (1100), and the count is 1', correct: true },
      { label: '0. One clear removes every 1' },
      { label: '6. The value is halved' },
      { label: '13. Only the count changes' },
    ],
    explain: '13 & 12 clears the ones column and leaves 1100. The other two ones are still set.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The value is -1, and the plan is to shift right until n is 0. What is missed?',
    choices: [
      { label: 'n & (n - 1) clears one of 64 ones per pass and then reaches 0', correct: true },
      { label: 'Nothing. A negative value has one sign flag, so the count is 1' },
      { label: 'Nothing. Shifting -1 right reaches 0 after 64 steps' },
      { label: 'A negative value has no ones, so the count is 0' },
    ],
    explain: 'n & (n - 1) still clears one 1 in the 64-column pattern. A signed right shift of -1 stays -1.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each pass clears one 1, and only n and the count are kept. What is the cost?',
    choices: [
      { label: 'O(bits set) time and O(1) space', correct: true },
      { label: 'O(1) time and O(1) space — all 64 columns are always scanned' },
      { label: 'O(bits set) time and O(bits set) space — the pattern is stored' },
      { label: 'O(n) time and O(1) space — the loop runs n times' },
    ],
    explain: 'The loop runs once per 1. A power of two finishes in one pass.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'csb1', label: 'n = 13 (1101)', value: { n: 13 } },
    { id: 'csb2', label: 'n = 23 (10111)', value: { n: 23 } },
    {
      id: 'csb3',
      label: 'n = -1 (64 ones)',
      value: { n: -1 },
      hint: "Expected 64: a negative int is stored in 64-bit two's complement, and -1 has every bit set. Kernighan's loop still ends after 64 passes; a signed n >>= 1 loop never reaches 0.",
    },
  ] satisfies SampleInput<CountBitsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CountBitsState | undefined;
    const count = s?.count ?? 0;
    return { ok: true, label: `${count} set bit${count === 1 ? '' : 's'}` };
  },
};
