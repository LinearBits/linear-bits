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

interface PalinInput {
  n: number;
}

interface PalinState {
  original: number; // the untouched input, for the digit strip
  n: number; // shrinking front half
  rev: number; // growing reversed back half
  digits: string[]; // digit cells of `original`, left→right
  frontCount: number; // how many leading digits still belong to `n`
  revNoMid: number | null; // rev / 10, set on the final comparison
  result: boolean | null; // final verdict once known
  done: boolean;
}

function record({ n: input }: PalinInput): Frame<PalinState>[] {
  const digits = Math.abs(input).toString().split('');
  if (input < 0) digits.unshift('-');

  let n = input;
  let rev = 0;
  let moved = 0; // digits already peeled from n onto rev

  const { emit, frames } = createPrepRecorder<PalinState>(() => ({
    original: input,
    n,
    rev,
    digits,
    frontCount: input < 0 ? digits.length : digits.length - moved,
    revNoMid: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${input}`,
    `Is ${input} a palindrome? We reverse only the back half of the number: build rev by peeling the last digit of n each step, and stop once rev catches up to n. That is O(log n) time and O(1) space — no string conversion.`,
    { frontCount: input < 0 ? digits.length : Math.abs(input).toString().length },
  );

  // Guard: negatives, and any number divisible by 10 (trailing zero) except 0 itself.
  if (input < 0 || (input % 10 === 0 && input !== 0)) {
    const reason =
      input < 0
        ? `${input} is negative — the leading minus sign can never match a trailing digit`
        : `${input} ends in 0, so a mirror would need a leading 0, which numbers do not have`;
    emit(
      'GUARD',
      'reject',
      `Early reject: ${reason}. Answer: not a palindrome.`,
      { result: false, done: true },
      'bad',
    );
    return frames;
  }

  // Reverse the back half while n > rev.
  while (n > rev) {
    const last = n % 10;
    rev = rev * 10 + last;
    n = Math.trunc(n / 10);
    moved++;
    emit(
      'PEEL',
      `rev=${rev}`,
      `Peel the last digit ${last} off n and push it onto rev: rev = rev·10 + ${last} = ${rev}, then drop it from n so n = ${n}. ${
        n > rev
          ? `n (${n}) > rev (${rev}) still holds, so the loop continues.`
          : `Now n (${n}) ≤ rev (${rev}), so the loop stops.`
      }`,
      {},
    );
  }

  // Meet in the middle: even length → n == rev; odd length → n == rev/10 (drop the shared middle digit).
  const revNoMid = Math.trunc(rev / 10);
  const isPalin = n === rev || n === revNoMid;
  const branch =
    input === 0
      ? `0 is a single digit: the loop never ran, and n (0) equals rev (0)`
      : n === rev
      ? `Even digit count: n (${n}) equals rev (${rev}) exactly`
      : n === revNoMid
        ? `Odd digit count: drop rev's shared middle digit → rev/10 = ${revNoMid}, which equals n (${n})`
        : `Neither n (${n}) == rev (${rev}) nor n (${n}) == rev/10 (${revNoMid})`;
  emit(
    'COMPARE',
    isPalin ? 'match' : 'mismatch',
    `The halves met. ${branch}. So ${input} is ${isPalin ? '' : 'not '}a palindrome.`,
    { revNoMid, result: isPalin, done: true },
    isPalin ? 'good' : 'bad',
  );

  return frames;
}

function View({ frame }: PluginViewProps<PalinState>) {
  const s = frame.state;
  // One pointer with one meaning: the digit the next peel takes (n % 10), while the loop runs.
  const pointers: ArrayPointer[] = [];
  if (!s.done && s.n > s.rev && s.frontCount > 0) {
    pointers.push({ i: s.frontCount - 1, label: 'n % 10', tone: 'accent', place: 'above' });
  }
  // Each digit is captioned with the variable that holds it now: still in n, or moved to rev.
  const owner = (i: number) => (i < s.frontCount ? 'n' : 'rev');
  const tone = (i: number) => {
    if (s.result === true) return 'found';
    if (s.result === false) return 'dead';
    return i < s.frontCount ? 'lo' : 'hi';
  };
  const showRevNoMid = s.revNoMid !== null && s.n !== s.rev;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        original = <span className="font-mono text-ink">{s.original}</span>
      </div>
      <ArrayRow
        values={s.digits}
        cellTone={tone}
        pointers={pointers}
        windowRange={null}
        label={owner}
      />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        n = <span className="text-ink">{s.n}</span>
        {' · '}rev = <span className="text-ink">{s.rev}</span>
        {showRevNoMid && (
          <>
            {' · '}rev / 10 = <span className="text-ink">{s.revNoMid}</span>
          </>
        )}
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono', vizText.base, s.result ? 'text-good' : 'text-bad')}>
          → {s.result ? 'palindrome' : 'not a palindrome'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PalinState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="original" v={s.original} />
      <VizStatRow k="n (front half)" v={s.n} />
      <VizStatRow k="rev (reversed back)" v={s.rev} />
      <VizStatRow k="rev / 10" v={Math.trunc(s.rev / 10)} />
      <VizStatRow k="loop while" v={s.done ? 'ended' : `${s.n} > ${s.rev}`} />
      <VizStatRow
        k="result"
        v={s.result === null ? '…' : s.result ? 'palindrome' : 'not palindrome'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-is-palindromic-number';
export const title = 'Is palindromic number';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-is-palindromic-number');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'pn121', label: 'n = 121', value: { n: 121 } },
    { id: 'pn1234', label: 'n = 1234', value: { n: 1234 } },
    {
      id: 'pn1221',
      label: 'n = 1221',
      value: { n: 1221 },
      hint: 'Even digit count: the loop stops with n = 12 and rev = 12, so n == rev answers true.',
    },
    {
      id: 'pn10',
      label: 'n = 10',
      value: { n: 10 },
      hint: 'Reads 01 backwards, so false. Without the trailing-zero guard the loop ends with n = 0, rev = 1 and 0 == 1/10 would wrongly answer true.',
    },
  ] satisfies SampleInput<PalinInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PalinState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'palindrome' : 'not a palindrome' };
  },
};
