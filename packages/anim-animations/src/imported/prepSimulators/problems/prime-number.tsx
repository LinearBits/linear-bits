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

interface PrimeInput {
  n: number;
}

interface PrimeState {
  n: number;
  divisors: number[]; // candidate odd divisors 3, 5, 7 … up to sqrt(n)
  i: number | null; // index into divisors currently being tested
  divisor: number | null; // divisors[i]!
  remainder: number | null; // n % divisor for the current test
  result: boolean | null; // final verdict once decided
  done: boolean;
}

// Faithful port of primeNumber(n int) bool:
//   n<2 -> false; n even -> n==2; test odd i from 3 while i*i<=n; n%i==0 -> false; else true.
function record({ n }: PrimeInput): Frame<PrimeState>[] {
  // Precompute the odd divisor candidates 3,5,7… while i*i<=n so the board can show them all.
  const divisors: number[] = [];
  for (let i = 3; i * i <= n; i += 2) divisors.push(i);

  const { emit, frames } = createPrepRecorder<PrimeState>(() => ({
    n,
    divisors,
    i: null,
    divisor: null,
    remainder: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    n < 2
      ? `Primality test by trial division: is ${n} prime? A prime is an integer ≥ 2 whose only divisors are 1 and itself, so the small cases are answered before any division. Time O(√n), space O(1).`
      : `Primality test by trial division: is ${n} prime? We only need to test divisors up to √${n}, because any factor larger than √${n} pairs with a smaller one we'd already have found. Time O(√n), space O(1).`,
    {},
  );

  // Guard 1: n < 2 is never prime (0 and 1, and negatives).
  if (n < 2) {
    emit(
      'GUARD',
      'n<2',
      `${n} is less than 2, and primes are defined to be ≥ 2. So ${n} is not prime.`,
      { result: false, done: true },
      'bad',
    );
    return frames;
  }

  // Guard 2: even numbers. Only 2 is an even prime.
  if (n % 2 === 0) {
    const isTwo = n === 2;
    emit(
      'EVEN',
      isTwo ? 'n==2' : 'even',
      isTwo
        ? `${n} is even, but 2 is the one and only even prime. So ${n} is prime.`
        : `${n} is even and larger than 2, so it is divisible by 2. So ${n} is not prime.`,
      { result: isTwo, done: true },
      isTwo ? 'good' : 'bad',
    );
    return frames;
  }

  emit(
    'ODD',
    'test odds',
    `${n} is odd and ≥ 3, so 2 is not a factor. Now test only the odd divisors 3, 5, 7 … while divisor² ≤ ${n}. If none divides ${n} evenly, ${n} is prime.`,
    {},
  );

  // Trial-divide by each odd candidate.
  for (let idx = 0; idx < divisors.length; idx++) {
    const d = divisors[idx]!;
    const rem = n % d!;
    emit(
      'TEST',
      `${n}%${d}=${rem}`,
      `Try divisor ${d}: ${d}² = ${d! * d!} ≤ ${n}, so it is still in range${
        d * d === n ? ' (the bound must be ≤, or a perfect square never tests its own root)' : ''
      }. ${n} % ${d} = ${rem}. ${
        rem === 0
          ? `That's 0, so ${d} divides ${n}.`
          : `Not 0, so ${d} is not a factor — keep going.`
      }`,
      { i: idx, divisor: d, remainder: rem },
      rem === 0 ? 'bad' : undefined,
    );
    if (rem === 0) {
      emit(
        'COMPOSITE',
        `${d} | ${n}`,
        `${n} = ${d} × ${n / d!}, so ${n} has a divisor other than 1 and itself. ${n} is not prime.`,
        { i: idx, divisor: d, remainder: 0, result: false, done: true },
        'bad',
      );
      return frames;
    }
  }

  const next = divisors.length > 0 ? divisors[divisors.length - 1]! + 2 : 3;
  emit(
    'PRIME',
    'no factor',
    `The next odd candidate ${next} has ${next}² = ${next * next} > ${n}, so the loop stops. No odd divisor up to √${n} ≈ ${Math.sqrt(n).toFixed(2)} divides ${n} evenly, so ${n} has no factors besides 1 and itself. ${n} is prime.`,
    { result: true, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<PrimeState>) {
  const s = frame.state;
  const hasDivisors = s.divisors.length > 0;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null)
    pointers.push({
      i: s.i,
      label: 'i',
      tone: s.result === false ? 'bad' : 'accent',
      place: 'above',
    });

  const tone = (i: number) => {
    if (s.i === i) return s.remainder === 0 ? 'dead' : 'match';
    return '';
  };

  const verdict =
    s.result === null ? '…testing' : s.result ? `${s.n} is PRIME` : `${s.n} is NOT prime`;

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.n}</span>
        {s.divisor !== null && !s.done && (
          <>
            {' · '}test{' '}
            <span className="font-mono text-ink">
              {s.n} % {s.divisor}
            </span>{' '}
            = <span className="font-mono text-ink">{s.remainder}</span>
          </>
        )}
      </div>

      {hasDivisors ? (
        <>
          <div className={cn('mt-1', vizText.xs, 'text-ink3')}>
            odd divisor candidates (while d² ≤ n)
          </div>
          <ArrayRow values={s.divisors} cellTone={tone} pointers={pointers} windowRange={null} />
        </>
      ) : (
        <div className={cn('mt-2 font-mono', vizText.sm, 'text-ink3')}>
          no odd divisors to test (√{s.n} &lt; 3)
        </div>
      )}

      <div
        className={cn(
          'mt-2 font-mono',
          vizText.base,
          s.result === true ? 'text-good' : s.result === false ? 'text-bad' : 'text-ink3',
        )}
      >
        → {verdict}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PrimeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="divisor (i)" v={s.divisor ?? '—'} />
      <VizStatRow k="divisor²" v={s.divisor !== null ? s.divisor * s.divisor : '—'} />
      <VizStatRow k="n % divisor" v={s.remainder ?? '—'} />
      <VizStatRow k="candidates" v={s.divisors.length} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'prime' : 'not prime'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-prime-number';
export const title = 'Prime number';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-prime-number');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'pn29', label: 'n = 29', value: { n: 29 } },
    { id: 'pn91', label: 'n = 91', value: { n: 91 } },
    {
      id: 'pn49',
      label: 'n = 49 (perfect square)',
      value: { n: 49 },
      hint: 'false: 49 = 7 × 7. The loop must still test 7 because 7 × 7 ≤ 49; a bound written i * i < n stops at 5 and wrongly calls 49 prime.',
    },
    {
      id: 'pn1',
      label: 'n = 1',
      value: { n: 1 },
      hint: 'false: primes start at 2. Without the n < 2 guard the loop never runs and 1 would come back prime.',
    },
  ] satisfies SampleInput<PrimeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PrimeState | undefined;
    if (!s || s.result === null) return { ok: false, label: 'undecided' };
    return { ok: s.result, label: s.result ? `${s.n} is prime` : `${s.n} is not prime` };
  },
};
