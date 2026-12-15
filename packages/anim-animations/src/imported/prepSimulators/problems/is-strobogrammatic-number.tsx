import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface StroboInput {
  s: string;
}

interface StroboState {
  digits: string[];
  lo: number | null; // outer-left pointer
  hi: number | null; // outer-right pointer
  a: string | null; // rotation of digits[lo]!
  b: string | null; // digits[hi]!
  bad: number[]; // indices that failed the check
  done: boolean;
  answer: boolean | null;
}

// A digit rotated 180° must land on this map, else it never maps.
const PAIRS: Record<string, string> = { '0': '0', '1': '1', '6': '9', '8': '8', '9': '6' };

function record({ s }: StroboInput): Frame<StroboState>[] {
  const digits = s.split('');
  const { emit, frames } = createPrepRecorder<StroboState>(() => ({
    digits,
    lo: null,
    hi: null,
    a: null,
    b: null,
    bad: [],
    done: false,
    answer: null,
  }));

  emit(
    'INIT',
    `"${s}"`,
    `Is Strobogrammatic: the number must read the same after rotating the whole string 180°. Walk two pointers inward — each outer digit d[lo] must rotate to exactly d[hi] using the map 0→0, 1→1, 8→8, 6→9, 9→6.`,
    {},
  );

  let lo = 0;
  let hi = digits.length - 1;
  while (lo <= hi) {
    const a = PAIRS[digits[lo]!];
    const okA = a !== undefined;
    const b = digits[hi]!;
    const okB = PAIRS[b] !== undefined;
    const center = lo === hi;
    emit(
      'CHECK',
      `${digits[lo]!}?${digits[hi]!}`,
      `${
        center
          ? `Center digit d[${lo}]="${b}" is paired with itself, so it must rotate onto itself.`
          : `Compare the ${lo === 0 ? 'outer' : 'next inner'} pair: rotating d[${lo}]="${digits[lo]!}" must give d[${hi}]="${b}".`
      } ${okA ? `"${digits[lo]!}" rotates to "${a}".` : `"${digits[lo]!}" is not in the rotation map.`}`,
      { lo, hi, a: okA ? a : null, b },
    );

    if (!okA || a !== b) {
      const reason = !okA
        ? `d[${lo}]="${digits[lo]!}" has no rotation at all`
        : `"${digits[lo]!}" rotates to "${a}", but d[${hi}]="${b}"${okB ? '' : ` (and "${b}" has no rotation at all)`}`;
      emit(
        'FAIL',
        'not strobo',
        `Mismatch: ${reason}. The rotated number would differ here, so the string is NOT strobogrammatic. Return false.`,
        {
          lo,
          hi,
          a: okA ? a : null,
          b,
          bad: lo === hi ? [lo] : [lo, hi],
          done: true,
          answer: false,
        },
        'bad',
      );
      return frames;
    }

    emit(
      'MATCH',
      `${a}=${b} ✓`,
      center
        ? `Match: the center "${b}" rotates onto itself. Stepping both pointers makes them cross.`
        : `Match: rotating "${digits[lo]!}" gives "${a}", which equals d[${hi}]="${b}". This pair survives the turn. Step both pointers inward.`,
      { lo, hi, a, b },
      'good',
    );
    lo++;
    hi--;
  }

  emit(
    'DONE',
    'strobogrammatic',
    `The pointers crossed with every pair rotating onto its partner, so the number looks identical after a 180° rotation. It IS strobogrammatic — return true. The two-pointer sweep reads each of the n digits once: O(n) time and O(1) space.`,
    { lo, hi, done: true, answer: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<StroboState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.lo !== null && s.lo <= s.digits.length - 1) {
    pointers.push({ i: s.lo, label: 'low', tone: 'accent', place: 'above' });
  }
  if (s.hi !== null && s.hi >= 0) {
    pointers.push({ i: s.hi, label: 'high', tone: 'warn', place: 'below' });
  }
  const badSet = new Set(s.bad);
  const tone = (i: number) => {
    if (badSet.has(i)) return 'dead';
    if (s.answer === true && s.done) return 'found';
    if ((s.lo !== null && i === s.lo) || (s.hi !== null && i === s.hi)) return 'match';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        rotate 180° · map <span className="font-mono text-ink">0→0 1→1 8→8 6→9 9→6</span>
      </div>
      <ArrayRow values={s.digits} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {s.a !== null && s.b !== null ? (
          <>
            rotate("{s.digits[s.lo ?? 0]!}") = <span className="text-ink">{s.a}</span> vs d[hi] ={' '}
            <span className="text-ink">{s.b}</span>
          </>
        ) : (
          'two pointers collapse inward'
        )}
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono', vizText.base, s.answer ? 'text-good' : 'text-bad')}>
          → {s.answer ? 'true (strobogrammatic)' : 'false'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<StroboState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="length" v={s.digits.length} />
      <VizStatRow k="low" v={s.lo ?? '—'} />
      <VizStatRow k="high" v={s.hi ?? '—'} />
      <VizStatRow
        k="d[lo]"
        v={s.lo !== null && s.lo < s.digits.length ? s.digits[s.lo]! : '—'}
      />
      <VizStatRow k="d[hi]" v={s.hi !== null && s.hi >= 0 ? s.digits[s.hi]! : '—'} />
      <VizStatRow k="rotate(d[lo])" v={s.a ?? '—'} />
      <VizStatRow k="result" v={s.answer === null ? '…' : s.answer ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-is-strobogrammatic-number';
export const title = 'Is strobogrammatic number';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-is-strobogrammatic-number');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'st1', label: '"69" → true', value: { s: '69' } },
    { id: 'st2', label: '"962" → false', value: { s: '962' } },
    {
      id: 'st3',
      label: '"868" → false (center 6)',
      value: { s: '868' },
      hint: 'false: the outer 8s rotate onto each other, but the center 6 is paired with itself and turns into a 9.',
    },
    {
      id: 'st4',
      label: '"818" → true (center 1)',
      value: { s: '818' },
      hint: 'true: the outer 8s rotate onto each other and the center 1 rotates onto itself.',
    },
  ] satisfies SampleInput<StroboInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as StroboState | undefined;
    const ok = s?.answer === true;
    return { ok, label: ok ? 'true' : 'false' };
  },
};
