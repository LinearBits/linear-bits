import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, cn, vizText, type ArrayPointer } from '@linear-anim/runtime';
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

interface EqualSumInput {
  nums1: number[];
  nums2: number[];
}

interface EqualSumState {
  nums1: number[];
  nums2: number[];
  bucketed: boolean; // contributions have been tallied into the buckets
  used: number[]; // used[c] = dice taken from bucket c so far
  // contrib[c]! = how many dice can change the smaller-sum side toward the
  // larger side by exactly `c` (for c in 1..5). Index 0 is unused.
  contrib: number[];
  c: number | null; // contribution bucket currently being processed (5..1)
  diff: number; // remaining gap to close
  ops: number; // operations used so far
  taken: number; // how many were taken from the current bucket this step
  sum1: number;
  sum2: number;
  result: number | null; // final answer, or null while running
  failed: boolean; // diff could not be closed (impossible)
  done: boolean;
}

const FULL = 6; // a six-sided die: values 1..6

function record({ nums1, nums2 }: EqualSumInput): Frame<EqualSumState>[] {
  // contrib is always shown as 6 buckets (indices 0..5); slot c holds dice that
  // can shift the gap by exactly c. We snapshot a copy in every frame.
  const buildContrib = (smaller: number[], larger: number[]): number[] => {
    const c = new Array<number>(FULL).fill(0);
    // Each die in the SMALLER-sum array can grow by up to (6 - x).
    for (const x of smaller) c[FULL - x]!++;
    // Each die in the LARGER-sum array can shrink by up to (x - 1).
    for (const x of larger) c[x - 1]!++;
    return c;
  };

  const sumOf = (a: number[]) => a.reduce((t, x) => t + x, 0);

  const { emit, frames } = createPrepRecorder<EqualSumState>(() => ({
    nums1,
    nums2,
    bucketed: false,
    used: new Array<number>(FULL).fill(0),
    contrib: new Array<number>(FULL).fill(0),
    c: null,
    diff: 0,
    ops: 0,
    taken: 0,
    sum1: sumOf(nums1),
    sum2: sumOf(nums2),
    result: null,
    failed: false,
    done: false,
  }));

  // Base state used before contributions are computed.
  let st: EqualSumState = {
    nums1,
    nums2,
    bucketed: false,
    used: new Array<number>(FULL).fill(0),
    contrib: new Array<number>(FULL).fill(0),
    c: null,
    diff: 0,
    ops: 0,
    taken: 0,
    sum1: sumOf(nums1),
    sum2: sumOf(nums2),
    result: null,
    failed: false,
    done: false,
  };

  // Feasibility guard: each die ranges 1..6, so one array can never reach the
  // other's sum if it is more than 6x longer (all 1s vs all 6s extreme).
  emit(
    'INIT',
    `sum1=${st.sum1} sum2=${st.sum2}`,
    'Close the sum gap with the largest die change first. More than six times as many dice makes the answer -1.',
    st,
  );
  emit(
    'SETUP',
    `len ${nums1.length} vs ${nums2.length}`,
    `Compare array lengths before tallying contributions: nums1 has ${nums1.length} dice, nums2 has ${nums2.length}.`,
    st,
  );
  if (nums1.length > nums2.length * FULL || nums2.length > nums1.length * FULL) {
    emit(
      'IMPOSSIBLE',
      'length gap too big',
      `One array has more than 6x the dice of the other (${nums1.length} vs ${nums2.length}). Even all 6s against all 1s cannot equalize the sums, so the answer is -1.`,
      { ...st, result: -1, failed: true, done: true },
      'bad',
    );
    return frames;
  }

  // Make nums1 the smaller-sum side so every useful move closes the gap.
  let smaller = nums1;
  let larger = nums2;
  let small = st.sum1;
  let large = st.sum2;
  if (small > large) {
    [smaller, larger] = [larger, smaller];
    [small, large] = [large, small];
    emit(
      'SWAP',
      'smaller side first',
      `nums1 has the larger sum, so treat the smaller-sum array as the one we raise and the larger-sum array as the one we lower. Smaller sum=${small}, larger sum=${large}.`,
      st,
    );
  }

  const diff = large - small;
  st = { ...st, diff };
  emit(
    'DIFF',
    `diff=${diff}`,
    `The gap to close is diff = ${large} − ${small} = ${diff}. A useful operation shrinks this gap by 1 to 5.`,
    st,
  );

  if (diff === 0) {
    emit(
      'DONE',
      '0 ops',
      `The sums are already equal (diff = 0), so zero operations are needed.`,
      { ...st, result: 0, done: true },
      'good',
    );
    return frames;
  }

  // Bucket every die by how much it can move the gap. This is a counting sort by
  // contribution value — no comparisons, just tallies into 5 slots.
  const contrib = buildContrib(smaller, larger);
  st = { ...st, contrib, bucketed: true };
  emit(
    'BUCKET',
    'count contributions',
    `Counting sort by contribution: a smaller-side die x can rise by 6−x; a larger-side die x can drop by x−1. Tally each die into bucket 1..5 (a gain of 0 is never worth a move). Bucket c now counts the dice whose best move shrinks the gap by c.`,
    st,
  );

  // Greedy: spend the biggest contributions first to use the fewest operations.
  let ops = 0;
  let rem = diff;
  const used = new Array<number>(FULL).fill(0);
  for (let c = 5; c >= 1 && rem > 0; c--) {
    const available = contrib[c]!;
    if (available === 0) {
      emit(
        'SKIP',
        `bucket ${c} empty`,
        `Bucket ${c} is empty — no die can move the gap by ${c}. Drop to the next-smaller contribution.`,
        { ...st, c, taken: 0, ops, diff: rem },
      );
      continue;
    }
    // We only need ceil(rem / c) moves of size c; never take more than that.
    const need = Math.ceil(rem / c);
    const take = Math.min(available!, need);
    const before = rem;
    ops += take;
    rem -= take * c;
    if (rem < 0) rem = 0;
    used[c] = take;
    st = { ...st, contrib, used: used.slice(), c, taken: take, ops, diff: rem };
    const moves = `move${available === 1 ? '' : 's'}`;
    const effect =
      take * c > before
        ? `${take} × ${c} = ${take * c} covers the gap of ${before} (the last die only needs to move ${before - (take - 1) * c}), so the gap is 0.`
        : `Each closes ${c}, so the gap drops by ${take * c} to ${rem}.`;
    emit(
      'TAKE',
      `take ${take}×${c}`,
      `Bucket ${c} has ${available} ${moves}; we need at most ⌈gap/${c}⌉ = ${need}, so take ${take}. ${effect} Total ops = ${ops}.`,
      st,
      'good',
    );
    if (rem === 0) break;
  }

  if (rem > 0) {
    emit(
      'FAIL',
      'gap not closed',
      `All buckets are exhausted but the gap is still ${rem}. The sums cannot be equalized, so the answer is -1.`,
      { ...st, result: -1, failed: true, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'DONE',
    `${ops} op${ops === 1 ? '' : 's'}`,
    `The gap is fully closed using the largest contributions first. Minimum operations = ${ops}.`,
    { ...st, c: null, taken: 0, result: ops, done: true },
    'good',
  );
  return frames;
}

/** Buckets in the order the greedy spends them: the largest gap change first. */
const BUCKETS = [5, 4, 3, 2, 1];

function View({ frame }: PluginViewProps<EqualSumState>) {
  const s = frame.state;
  const gapKnown = !['INIT', 'SETUP', 'SWAP', 'IMPOSSIBLE'].includes(frame.move.type);
  // The smaller-sum array is raised (a die x can rise by 6 − x), the larger one
  // lowered (x − 1); that change is the die's bucket.
  const raise1 = s.sum1 < s.sum2;
  const gainOf = (x: number, raise: boolean) => (raise ? FULL - x : x - 1);
  // The greedy only counts dice per bucket; draw the first used[c] dice of each
  // bucket (smaller-sum array first) as the ones it changes.
  const left = s.used.slice();
  const pick = (arr: number[], raise: boolean) =>
    arr.map((x) => {
      const c = gainOf(x, raise);
      if (c > 0 && left[c]! > 0) {
        left[c]!--;
        return true;
      }
      return false;
    });
  const changedSmall = pick(raise1 ? s.nums1 : s.nums2, true);
  const changedLarge = pick(raise1 ? s.nums2 : s.nums1, false);
  const changed1 = raise1 ? changedSmall : changedLarge;
  const changed2 = raise1 ? changedLarge : changedSmall;

  const diceRow = (
    arr: number[],
    raise: boolean,
    changed: boolean[],
    name: string,
    sum: number,
  ) => (
    <>
      <div className={cn('mt-2 font-mono', vizText.xs, 'text-ink3')}>
        {name} · sum {sum}
        {s.bucketed && (raise ? ' · raised (↑ = room to rise)' : ' · lowered (↓ = room to fall)')}
      </div>
      <ArrayRow
        values={arr}
        cellTone={(i) => {
          if (!s.bucketed) return '';
          const c = gainOf(arr[i]!, raise);
          if (changed[i]) return 'found';
          if (c === 0) return 'dead';
          return s.c === c ? 'lo' : '';
        }}
        pointers={[]}
        windowRange={null}
        label={(i) => (s.bucketed ? `${raise ? '↑' : '↓'}${gainOf(arr[i]!, raise)}` : i)}
      />
    </>
  );

  const bucketPointers: ArrayPointer[] = [];
  const at = s.c !== null ? BUCKETS.indexOf(s.c) : -1;
  if (at >= 0)
    bucketPointers.push(
      s.taken > 0
        ? { i: at, label: `take ${s.taken}`, tone: 'good', place: 'above' }
        : { i: at, label: 'empty', tone: 'warn', place: 'above' },
    );
  const spent = BUCKETS.filter((c) => s.used[c]! > 0)
    .map((c) => `${s.used[c]!}×${c}`)
    .join(' + ');

  const rail = (
    <>
      <RailGroup label="sums">
        <RailStat k="sum1" v={s.sum1} />
        <RailStat k="sum2" v={s.sum2} />
      </RailGroup>
      <RailGroup label="scan">
        <RailStat k="gap" v={s.diff} tone={s.diff === 0 ? 'good' : 'accent'} />
        <RailStat k="bucket" v={s.c ?? '—'} />
        <RailStat k="taken" v={s.taken} />
        <RailStat k="ops" v={s.ops} />
      </RailGroup>
      {s.result !== null && (
        <RailResult
          label="answer"
          value={s.result === -1 ? 'impossible' : `${s.result} op${s.result === 1 ? '' : 's'}`}
          tone={s.result === -1 ? 'bad' : 'good'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail} railWidth={140}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        gap = <span className="font-mono text-ink">{gapKnown ? s.diff : '—'}</span>
        {' · '}ops = <span className="font-mono text-ink">{s.ops}</span>
        {spent && <span className="font-mono"> ({spent})</span>}
      </div>
      {diceRow(s.nums1, raise1, changed1, 'nums1', s.sum1)}
      {diceRow(s.nums2, !raise1, changed2, 'nums2', s.sum2)}
      <div className={cn('mt-2 font-mono', vizText.xs, 'text-ink3')}>
        buckets · dice that close the gap by c
      </div>
      <ArrayRow
        values={BUCKETS.map((c) => (s.bucketed ? s.contrib[c]! : '—'))}
        cellTone={(i) => (s.used[BUCKETS[i]!]! > 0 ? 'found' : '')}
        pointers={bucketPointers}
        windowRange={null}
        label={(i) => `c=${BUCKETS[i]!}`}
      />
      {s.result !== null && (
        <div
          className={cn('mt-1 font-mono', vizText.sm, s.result === -1 ? 'text-bad' : 'text-good')}
        >
          → {s.result === -1 ? '-1 (impossible)' : `${s.result} op${s.result === 1 ? '' : 's'}`}
        </div>
      )}
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<EqualSumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="sum1" v={s.sum1} />
      <VizStatRow k="sum2" v={s.sum2} />
      <VizStatRow k="gap (diff)" v={s.diff} />
      <VizStatRow k="bucket c" v={s.c ?? '—'} />
      <VizStatRow k="taken this step" v={s.taken} />
      <VizStatRow k="ops" v={s.ops} />
      <VizStatRow k="result" v={s.result !== null ? (s.result === -1 ? '-1' : s.result) : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations';
export const title = 'Equal Sum Arrays with Minimum Number of Operations';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The arrays are [1,2,3,4,5,6] and [1,1,2,2,2,2]. How many changes equalize the sums?',
    choices: [
      {
        label: '3. The sums are 21 and 10, and three gains of 5 cover the gap of 11',
        correct: true,
      },
      { label: '11. Each operation closes the gap by 1' },
      { label: '2. Two gains of 5 are 10, and that is close enough' },
      { label: '-1. The sums differ, so they cannot meet' },
    ],
    explain:
      'The two 1s can each rise by 5, and the 6 can fall by 5. Three of those moves cover 11.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The gap is 11 and bucket 5 has 3 dice. How many are taken?',
    choices: [
      { label: 'Take 3. Three times 5 covers 11', correct: true },
      { label: 'Take 2. A leftover gap of 1 is ignored' },
      { label: 'Skip bucket 5 and start with the gains of 4' },
      { label: 'Take 1. One die changed to 6 is enough' },
    ],
    explain:
      'The fewest moves come from the largest gains. Ceiling of 11 divided by 5 is 3, and the bucket has 3.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Before any die changes, what is the gap between [1,2,3,4,5,6] and [1,1,2,2,2,2]?',
    choices: [
      { label: '11. The sums are 21 and 10', correct: true },
      { label: '6. A gain of 5 has already been spent' },
      { label: 'There is no larger sum. Both arrays are raised' },
      { label: '0. Both arrays have 6 dice' },
    ],
    explain: '21 minus 10 is 11. The side with sum 10 can rise, and the side with sum 21 can fall.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'One array is seven 1s and the other is [6]. What is the answer, and what about six 6s against [5]?',
    choices: [
      { label: 'Return -1. Six 6s against [5] is still possible and returns 7', correct: true },
      { label: 'Return 7. Seven 1s can each become 6 and match the single 6' },
      { label: 'Also return -1 for six 6s vs [5], assuming 6x as many dice is invalid' },
      { label: 'Return 1. Changing the 6 into a 1 matches the seven 1s' },
    ],
    explain:
      '7 is more than 6 times 1. Six dice against one can still meet: six drops of 5 plus one rise of 1 close a gap of 31.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each die is counted once into a fixed set of gain buckets. What is the cost?',
    choices: [
      { label: 'O(n+m) time and O(1) space', correct: true },
      { label: 'O(6^(n+m)) time and O(n+m) space — every face of every die is tried' },
      { label: 'O(n+m) time and O(n+m) space — one bucket is stored per die' },
      { label: 'O(n log n + m log m) time and O(1) space — both arrays are sorted' },
    ],
    explain: 'There are five gain sizes, and each die increments one of them.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'es1',
      label: '[1,2,3,4,5,6] vs [1,1,2,2,2,2]',
      value: { nums1: [1, 2, 3, 4, 5, 6], nums2: [1, 1, 2, 2, 2, 2] },
    },
    {
      id: 'es2',
      label: '[1,1,1,1,1,1,1] vs [6]',
      value: { nums1: [1, 1, 1, 1, 1, 1, 1], nums2: [6] },
    },
    {
      id: 'es3',
      label: '[6,6,6] vs [4,4]',
      value: { nums1: [6, 6, 6], nums2: [4, 4] },
      hint: 'Answer 2: the gap is 10 and each 4 can rise by only 2, so the 6s must drop too; two gains of 5 close it, and the third 6 is never touched.',
    },
    {
      id: 'es4',
      label: '[6,6,6,6,6,6] vs [5]',
      value: { nums1: [6, 6, 6, 6, 6, 6], nums2: [5] },
      hint: 'Answer 7: six dice against one is still feasible (the -1 test is "more than 6×"); the gap of 31 needs all six 6s dropped to 1 (+30) and the 5 raised to 6 (+1).',
    },
  ] satisfies SampleInput<EqualSumInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as EqualSumState | undefined;
    if (!s || s.result === null) return { ok: false, label: 'no result' };
    if (s.result === -1) return { ok: true, label: '-1 (impossible)' };
    return { ok: true, label: `${s.result} op${s.result === 1 ? '' : 's'}` };
  },
};
