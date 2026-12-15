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
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface SingleNumberInput {
  nums: number[];
}

interface SingleNumberState {
  nums: number[];
  i: number | null; // index of the value being folded in this frame
  prevAcc: number | null; // accumulator before this XOR
  v: number | null; // nums[i]!
  acc: number; // running XOR accumulator
  bits: number; // how many bit columns to render
  done: boolean;
  answer: number | null;
}

// Fixed width so the bit board reads the same on every frame.
const BITS = 5;

function toBits(n: number, width: number): string[] {
  const out: string[] = [];
  for (let b = width - 1; b >= 0; b--) out.push(((n >> b) & 1).toString());
  return out;
}

function record({ nums }: SingleNumberInput): Frame<SingleNumberState>[] {
  const { emit, frames } = createPrepRecorder<SingleNumberState>(() => ({
    nums,
    i: null,
    prevAcc: null,
    v: null,
    acc: 0,
    bits: BITS,
    done: false,
    answer: null,
  }));

  let acc = 0;

  emit(
    'INIT',
    'acc=0',
    `Find Single Number: every value appears twice except one. XOR is its own inverse (x ^ x = 0) and order-independent, so folding all values together cancels the pairs and leaves the lonely one. Start with acc = 0.`,
    { acc: 0 },
  );

  for (let i = 0; i < nums.length; i++) {
    const v = nums[i]!;
    const prev = acc;
    acc ^= v!;
    const canceled = acc === 0;
    const twinSeen = nums.slice(0, i).includes(v);
    emit(
      'XOR',
      `acc^=${v}`,
      `Fold in nums[${i}] = ${v}: acc = ${prev} ^ ${v} = ${acc}. XOR compares bit by bit — matching bits become 0, differing bits become 1.${
        canceled
          ? twinSeen
            ? ` The accumulator is back to 0: this ${v} canceled the ${v} folded earlier.`
            : ` The values folded so far happen to XOR to 0; the rest of the array still changes acc.`
          : ''
      }`,
      { i, v, prevAcc: prev, acc },
    );
  }

  emit(
    'DONE',
    `${acc}`,
    `Every duplicate paired off to 0, so what remains is the single number: ${acc}. This ran in O(n) time and O(1) space — one accumulator, one pass.`,
    { acc, done: true, answer: acc },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<SingleNumberState>) {
  const s = frame.state;

  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });

  const tone = (i: number) => (s.done ? '' : s.i === i ? 'match' : '');

  const accBits = toBits(s.acc, s.bits);
  const prevBits = s.prevAcc !== null ? toBits(s.prevAcc, s.bits) : null;
  const vBits = s.v !== null ? toBits(s.v, s.bits) : null;

  const bitCell = (val: string, changed: boolean, key: number) => (
    <span
      key={key}
      className={cn(
        'inline-block w-5 text-center font-mono',
        vizText.sm,
        changed ? 'text-accent' : 'text-ink',
      )}
    >
      {val}
    </span>
  );

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        acc = <span className="font-mono text-ink">{s.acc}</span>
        {s.v !== null && !s.done && (
          <>
            {' · '}folding nums[{s.i}] = <span className="font-mono text-ink">{s.v}</span>
          </>
        )}
      </div>

      <ArrayRow values={s.nums} cellTone={tone} pointers={pointers} windowRange={null} />

      <div
        className={cn('mt-2 grid gap-x-3 gap-y-1', vizText.sm)}
        style={{ gridTemplateColumns: 'auto auto' }}
      >
        {prevBits && vBits && (
          <>
            <span className="text-ink3">prev acc</span>
            <span>{prevBits.map((b, k) => bitCell(b, false, k))}</span>
            <span className="text-ink3">^ {s.v}</span>
            <span>{vBits.map((b, k) => bitCell(b, false, k))}</span>
          </>
        )}
        <span className={cn(s.done ? 'text-good' : 'text-ink3')}>{s.done ? 'single' : 'acc'}</span>
        <span>{accBits.map((b, k) => bitCell(b, prevBits !== null && prevBits[k]! !== b, k))}</span>
      </div>

      <div className={cn('mt-1', vizText.xs, 'text-ink3')}>
        bits (MSB→LSB); matching bits cancel to 0
      </div>

      {s.answer !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ {s.answer}</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SingleNumberState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.v ?? '—'} />
      <VizStatRow k="prev acc" v={s.prevAcc ?? '—'} />
      <VizStatRow k="acc (XOR)" v={s.acc} />
      <VizStatRow k="acc bits" v={toBits(s.acc, s.bits).join('')} />
      <VizStatRow k="answer" v={s.answer ?? (s.done ? '—' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-find-single-number';
export const title = 'Find single number';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-find-single-number');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'sn1', label: '[4,1,2,1,2] → 4', value: { nums: [4, 1, 2, 1, 2] } },
    { id: 'sn2', label: '[7,3,5,3,7] → 5', value: { nums: [7, 3, 5, 3, 7] } },
    {
      id: 'sn3',
      label: '[6,0,6] → 0',
      value: { nums: [6, 0, 6] },
      hint: '0 can be the lonely value: 6 ^ 0 ^ 6 = 0, so an accumulator of 0 is a real answer, not a "not found" signal.',
    },
  ] satisfies SampleInput<SingleNumberInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SingleNumberState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: true, label: `single = ${s.acc}` };
  },
};
