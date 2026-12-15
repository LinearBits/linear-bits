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

interface SqrtInput {
  x: number;
}

interface SqrtState {
  x: number;
  // Candidate answers are the integers 1..x/2 laid out as a row.
  // These indices are into that row (candidate value = index + 1).
  lo: number | null;
  mid: number | null;
  hi: number | null;
  ans: number; // best integer whose square is <= x so far
  check: string | null; // "mid <= x/mid ?" line for the current step
  result: number | null; // final floor(sqrt(x))
  done: boolean;
}

// Number of candidate cells to render: the search space is [1, x/2].
function candidateCount(x: number): number {
  return x < 2 ? 0 : Math.floor(x / 2);
}

// Past this many candidates one cell per integer no longer fits (x = 2147395599 has about
// 10⁹), so the board shows only the live stakes.
const ROW_LIMIT = 40;

function record({ x }: SqrtInput): Frame<SqrtState>[] {
  const { emit, frames } = createPrepRecorder<SqrtState>(() => ({
    x,
    lo: null,
    mid: null,
    hi: null,
    ans: 1,
    check: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `x=${x}`,
    `Square Root: compute floor(√${x}) — the largest integer whose square is at most ${x}. Instead of scanning, we binary-search the answer in the range [1, ⌊x/2⌋]. Time O(log x), Space O(1).`,
    {},
  );

  // Base case: for x < 2 the answer is x itself (0 or 1).
  if (x < 2) {
    emit(
      'BASE',
      `√${x}=${x}`,
      `Base case: for x < 2 the floor square root is x itself, so return ${x} before searching — the range [1, ⌊${x}/2⌋] = [1, 0] is empty, and the search would hand back its seed ans = 1${
        x === 0 ? ', which is wrong for 0' : ''
      }. floor(√${x}) = ${x}.`,
      { result: x, ans: x, done: true },
      'good',
    );
    return frames;
  }

  let lo = 1;
  let hi = Math.floor(x / 2);
  let ans = 1;

  emit(
    'RANGE',
    `[1, ${hi}]`,
    `Any integer larger than ⌊${x}/2⌋ = ${hi} squares past ${x}, so the answer lies in [1, ${hi}]. Start with lo=1, hi=${hi}, ans=1.`,
    { lo: lo - 1, hi: hi - 1, ans },
  );

  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    // Compare mid <= x/mid (integer division) — equivalent to mid*mid <= x without overflow.
    const rhs = Math.floor(x / mid);
    const fits = mid <= rhs;
    emit(
      'MID',
      `mid=${mid}`,
      `Pick mid = lo + (hi−lo)/2 = ${mid}. Test whether mid fits: compare mid ≤ ⌊${x}/mid⌋ = ⌊${x}/${mid}⌋ = ${rhs} (an overflow-safe way to ask mid·mid ≤ ${x}).`,
      { lo: lo - 1, mid: mid - 1, hi: hi - 1, ans, check: `${mid} ≤ ⌊${x}/${mid}⌋ = ${rhs} ?` },
    );

    if (fits) {
      ans = mid;
      const prevLo = lo;
      lo = mid + 1;
      emit(
        'FIT',
        `ans=${mid}`,
        `${mid} ≤ ${rhs} is true, so ${mid}·${mid} ≤ ${x}: ${mid} is a valid answer. Record ans=${mid} and search higher — move lo from ${prevLo} to ${lo}.`,
        {
          lo: lo - 1,
          mid: mid - 1,
          hi: hi - 1,
          ans,
          check: `${mid} ≤ ${rhs} ✓ → ans=${mid}, lo=${lo}`,
        },
        'good',
      );
    } else {
      const prevHi = hi;
      hi = mid - 1;
      emit(
        'SHRINK',
        `hi=${hi}`,
        `${mid} ≤ ${rhs} is false, so ${mid}·${mid} > ${x}: ${mid} is too big. Discard it and everything above — move hi from ${prevHi} to ${hi}.`,
        {
          lo: lo - 1,
          mid: mid - 1,
          hi: hi - 1,
          ans,
          check: `${mid} ≤ ${rhs} ✗ → hi=${hi}`,
        },
        'bad',
      );
    }
  }

  emit(
    'DONE',
    `√${x}=${ans}`,
    `lo passed hi, so the search is done. The largest integer whose square is ≤ ${x} is ${ans}. floor(√${x}) = ${ans}.`,
    { ans, result: ans, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SqrtState>) {
  const s = frame.state;
  const n = candidateCount(s.x);
  const compact = n > ROW_LIMIT;
  const val = (i: number | null) => (i !== null && i >= 0 ? i + 1 : '—');
  // Candidate row: cell index i holds the candidate integer i+1.
  const values: number[] = compact ? [] : Array.from({ length: n }, (_, i) => i + 1);

  const pointers: ArrayPointer[] = [];
  if (s.lo !== null && s.lo >= 0 && s.lo < n)
    pointers.push({ i: s.lo, label: 'low', tone: 'good', place: 'below' });
  if (s.hi !== null && s.hi >= 0 && s.hi < n)
    pointers.push({ i: s.hi, label: 'high', tone: 'bad', place: 'below' });
  if (s.mid !== null && s.mid >= 0 && s.mid < n)
    pointers.push({ i: s.mid, label: 'mid', tone: 'accent', place: 'above' });

  const inRange = (i: number) => s.lo !== null && s.hi !== null && i >= s.lo && i <= s.hi;

  const tone = (i: number) => {
    if (s.done && s.result !== null && i === s.result - 1) return 'found';
    if (s.mid === i) return 'mid';
    if (s.lo === i) return 'lo';
    if (s.hi === i) return 'hi';
    // Plain inside the search range: the in-window inset ring would outweigh mid.
    if (!s.done && inRange(i)) return '';
    return 'dead';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        x = <span className="font-mono text-ink">{s.x}</span> · candidates 1..⌊x/2⌋ · best ans ={' '}
        <span className="font-mono text-ink">{s.ans}</span>
      </div>
      {compact ? (
        <div className={cn('mt-1 font-mono text-ink', vizText.base)}>
          low = {val(s.lo)} · mid = {val(s.mid)} · high = {val(s.hi)}
          <div className={cn('text-ink3', vizText.xs)}>
            {n.toLocaleString('en-US')} candidates — too many to draw one cell each
          </div>
        </div>
      ) : n > 0 ? (
        <ArrayRow values={values} cellTone={tone} pointers={pointers} windowRange={null} />
      ) : (
        <div className={cn('font-mono text-ink', vizText.base)}>x &lt; 2 — answer is x itself</div>
      )}
      {s.check && !s.done && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>{s.check}</div>
      )}
      {s.result !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → floor(√{s.x}) = {s.result}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SqrtState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const val = (i: number | null) => (i !== null && i >= 0 ? i + 1 : '—');
  return (
    <VizInspector>
      <VizStatRow k="x" v={s.x} />
      <VizStatRow k="low" v={val(s.lo)} />
      <VizStatRow k="mid" v={val(s.mid)} />
      <VizStatRow k="high" v={val(s.hi)} />
      <VizStatRow k="ans (best)" v={s.ans} />
      <VizStatRow k="result" v={s.result !== null ? s.result : s.done ? s.ans : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-square-root';
export const title = 'Square root';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-square-root');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'sqrt16', label: 'x = 16', value: { x: 16 } },
    { id: 'sqrt8', label: 'x = 8', value: { x: 8 } },
    {
      id: 'sqrt0',
      label: 'x = 0',
      value: { x: 0 },
      hint: '0: answered by the x < 2 guard. Without it the range [1, 0] is empty and the search returns its seed ans = 1.',
    },
    {
      id: 'sqrtBig',
      label: 'x = 2147395599',
      value: { x: 2147395599 },
      hint: '46339: 46339² = 2147302921 ≤ x < 46340² = 2147395600. The first probe, mid = 536848900, squares far past 2³¹ − 1, so compare mid ≤ x / mid.',
    },
  ] satisfies SampleInput<SqrtInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SqrtState | undefined;
    const v = s ? (s.result ?? s.ans) : 0;
    return { ok: true, label: `√ = ${v}` };
  },
};
