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

interface MaxSwapInput {
  num: number;
}

interface MaxSwapState {
  digits: string[]; // current digit chars (mutated after the swap)
  num: number; // original number
  last: number[]; // last[d]! = last index where digit d appears (-1 = absent)
  i: number | null; // current scan position
  d: number | null; // candidate larger digit we are testing (9..cur+1)
  swapWith: number | null; // index we swapped i with (the winning last[d]!)
  result: number | null; // final value once resolved
  done: boolean;
}

function record({ num }: MaxSwapInput): Frame<MaxSwapState>[] {
  const s = String(num).split('');
  const last: number[] = new Array<number>(10).fill(-1);
  for (let i = 0; i < s.length; i++) last[s[i]!.charCodeAt(0) - 48] = i;

  const { emit, frames } = createPrepRecorder<MaxSwapState>(() => ({
    digits: s.slice(),
    num,
    last: last.slice(),
    i: null,
    d: null,
    swapWith: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `num=${num}`,
    `Maximum Swap: swap at most two digits of ${num} to make the largest possible number. Greedy idea — for each position from the left, try to bring in a bigger digit that appears later. Two passes over the d digits: O(d) time, O(d) space for the digit buffer.`,
    {},
  );

  emit(
    'LAST',
    'last[] built',
    `First record last[d] = the rightmost index where digit d appears. When a bigger digit occurs more than once, swapping with its LAST copy sends the smaller digit to the least significant place possible.`,
    {},
  );

  for (let i = 0; i < s.length; i++) {
    const cur = s[i]!.charCodeAt(0) - 48;
    emit(
      'SCAN',
      `pos ${i} = ${cur}`,
      cur === 9
        ? `Position ${i} holds 9 — no digit is larger, so this place cannot improve. Move right.`
        : cur === 8
          ? `Position ${i} holds digit 8. Only a 9 to its right could improve this place.`
          : `Position ${i} holds digit ${cur}. Try digits 9 down to ${cur + 1}: the first one that appears to the right is the biggest improvement for this place.`,
      { i },
    );
    for (let d = 9; d > cur; d--) {
      const hasLater = last[d]! > i;
      emit(
        'TRY',
        `try ${d}`,
        `Is digit ${d} available at an index past ${i}? last[${d}] = ${last[d]! === -1 ? 'none' : last[d]!}${
          hasLater
            ? ` > ${i}, yes — this is the biggest digit we can pull left here.`
            : `, not to the right, skip.`
        }`,
        { i, d },
        hasLater ? 'good' : undefined,
      );
      if (hasLater) {
        const j = last[d]!;
        const tmp = s[i]!;
        s[i]! = s[j!]!;
        s[j!]! = tmp;
        const result = Number(s.join(''));
        emit(
          'SWAP',
          `${i}↔${j}`,
          `Swap position ${i} (${cur}) with position ${j} (${d}). The number becomes ${result}. Because we scan left-to-right and pick the largest later digit, the very first swap we make is optimal — return immediately.`,
          { i, d, swapWith: j, result, done: true },
          'good',
        );
        return frames;
      }
    }
  }

  emit(
    'DONE',
    'already max',
    `No position had a larger digit later on, so ${num} is already the maximum — no swap helps. Answer: ${num}.`,
    { result: num, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MaxSwapState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  if (s.swapWith !== null)
    pointers.push({ i: s.swapWith, label: 'swap', tone: 'good', place: 'below' });
  const tone = (idx: number) => {
    if (s.result !== null && (idx === s.i || idx === s.swapWith)) return 'found';
    if (idx === s.i) return 'match';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        num = <span className="font-mono text-ink">{s.num}</span>
        {s.d !== null && !s.done && (
          <>
            {' · '}looking for digit <span className="font-mono text-ink">{s.d}</span> to the
            right
          </>
        )}
      </div>
      <ArrayRow values={s.digits} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.xs, 'text-ink3')}>
        last[d]:{' '}
        {s.last
          .map((v, d) => (v === -1 ? null : `${d}→${v}`))
          .filter(Boolean)
          .join('  ')}
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ {s.result}</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<MaxSwapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="num" v={s.num} />
      <VizStatRow k="i (pos)" v={s.i ?? '—'} />
      <VizStatRow k="digit at i" v={s.i !== null ? s.digits[s.i]! : '—'} />
      <VizStatRow k="d (target)" v={s.d ?? '—'} />
      <VizStatRow
        k="last[d]"
        v={s.d !== null ? (s.last[s.d]! === -1 ? 'none' : s.last[s.d]!) : '—'}
      />
      <VizStatRow k="result" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-maximum-swap';
export const title = 'Maximum Swap';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-maximum-swap');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ms1', label: '2736', value: { num: 2736 } },
    { id: 'ms2', label: '9973', value: { num: 9973 } },
    {
      id: 'ms3',
      label: '1993 (tied 9s)',
      value: { num: 1993 },
      hint: '9913: the leading 1 must trade with the rightmost 9; taking the first 9 gives only 9193.',
    },
    {
      id: 'ms4',
      label: '98368',
      value: { num: 98368 },
      hint: '98863: 9 and 8 already lead, so the first place to improve is the 3 at index 2, which trades with the 8 at index 4.',
    },
  ] satisfies SampleInput<MaxSwapInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaxSwapState | undefined;
    const v = s?.result ?? null;
    return v !== null ? { ok: true, label: String(v) } : { ok: false, label: 'unresolved' };
  },
};
