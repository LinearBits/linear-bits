import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  vizText,
} from '@linear-anim/runtime';

interface PartInput {
  nums: number[];
}

/** One subset of a half: its sum and the positions in nums it takes. */
interface HalfPick {
  sum: number;
  picks: number[];
}

type Phase = 'start' | 'split' | 'left' | 'right' | 'search' | 'done';

interface PartState {
  nums: number[];
  n: number; // numbers per group = half of nums.length
  total: number;
  target: number; // total / 2 rounded toward zero, as the reference computes it
  phase: Phase;
  leftBuckets: HalfPick[][]; // left-half subset sums filed by subset size
  rightBuckets: HalfPick[][]; // right-half subset sums by size, each bucket sorted
  size: number | null; // k = size of the left pick being paired
  leftPick: number[] | null; // positions of that left pick
  leftSum: number | null; // L
  want: number | null; // target − L, the ideal right sum
  probe: number | null; // first index in right bucket n − k whose sum ≥ want
  best: number | null;
  bestPicks: number[] | null; // positions of group A in the best split so far
}

function subsetBuckets(values: number[], offset: number): HalfPick[][] {
  const buckets: HalfPick[][] = Array.from({ length: values.length + 1 }, () => []);
  for (let mask = 0; mask < 1 << values.length; mask++) {
    let sum = 0;
    const picks: number[] = [];
    for (let i = 0; i < values.length; i++) {
      if (mask & (1 << i)) {
        sum += values[i]!;
        picks.push(offset + i);
      }
    }
    buckets[picks.length]!.push({ sum, picks });
  }
  return buckets;
}

function lowerBound(bucket: HalfPick[], want: number): number {
  let lo = 0;
  let hi = bucket.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (bucket[mid]!.sum >= want) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

const sums = (bucket: HalfPick[]) => `[${bucket.map((p) => p.sum).join(', ')}]`;
const listBuckets = (buckets: HalfPick[][]) =>
  buckets.map((bucket, size) => `size ${size} → ${sums(bucket)}`).join(', ');
const paren = (x: number) => (x < 0 ? `(${x})` : `${x}`);
const samePicks = (a: number[] | null, b: number[] | null) =>
  a !== null && b !== null && a.join(',') === b.join(',');

function record({ nums }: PartInput): Frame<PartState>[] {
  const n = Math.floor(nums.length / 2);
  const total = nums.reduce((acc, x) => acc + x, 0);
  const target = Math.trunc(total / 2);
  const left = nums.slice(0, n);
  const right = nums.slice(n);
  const leftBuckets = subsetBuckets(left, 0);
  const rightBuckets = subsetBuckets(right, n).map((bucket) =>
    bucket.slice().sort((a, b) => a.sum - b.sum),
  );
  const valuesAt = (picks: number[]) => `{${picks.map((i) => nums[i]).join(', ')}}`;
  const pickText = (picks: number[]) =>
    picks.length === 0
      ? '{}'
      : `${valuesAt(picks)} (index${picks.length === 1 ? '' : 'es'} ${picks.join(', ')})`;

  const idle = {
    size: null,
    leftPick: null,
    leftSum: null,
    want: null,
    probe: null,
  };
  const { emit, frames } = createRecorder<PartState>(() => ({
    nums,
    n,
    total,
    target,
    phase: 'start',
    leftBuckets: [],
    rightBuckets: [],
    ...idle,
    best: null,
    bestPicks: null,
  }));

  emit(
    'INIT',
    `total=${total}`,
    `Split [${nums.join(', ')}] into two groups of exactly ${n} numbers each so |sum(A) − sum(B)| is as small as possible. The total is ${total}, so the gap is |${total} − 2·sum(A)|: choosing group A decides everything.`,
    {},
  );

  emit(
    'SPLIT',
    `halves of ${n}`,
    `Every group A of the whole array is too many (2^30 when n = 15), so meet in the middle: left half [${left.join(', ')}], right half [${right.join(', ')}]. If A takes k from the left, it takes ${n} − k from the right.`,
    { phase: 'split' },
  );

  emit(
    'LEFT',
    `2^${n} left sums`,
    `List all 2^${n} subsets of the left half and file each sum under its size: ${listBuckets(leftBuckets)}.`,
    { phase: 'left', leftBuckets },
  );

  emit(
    'RIGHT',
    `2^${n} right sums`,
    `Do the same for the right half and sort every bucket so it can be binary searched: ${listBuckets(rightBuckets)}. Half the total, rounded toward zero, is ${target}.`,
    { phase: 'right', leftBuckets, rightBuckets },
  );

  let best: number | null = null;
  let bestPicks: number[] | null = null;
  for (let k = 0; k <= n; k++) {
    const bucket = rightBuckets[n - k]!;
    for (const pick of leftBuckets[k]!) {
      const L = pick.sum;
      const want = target - L;
      const probe = lowerBound(bucket, want);
      const checks: string[] = [];
      const candidates: [number, string][] = [];
      if (probe < bucket.length) candidates.push([probe, `first ≥ ${want} is`]);
      else checks.push(`nothing ≥ ${want}`);
      if (probe > 0) candidates.push([probe - 1, `largest below is`]);
      let improved = false;
      for (const [index, role] of candidates) {
        const partner = bucket[index]!;
        const gap = Math.abs(total - 2 * (L + partner.sum));
        checks.push(`${role} ${partner.sum}, gap ${gap}`);
        if (best === null || gap < best) {
          best = gap;
          bestPicks = [...pick.picks, ...partner.picks];
          improved = true;
        }
      }
      emit(
        'PAIR',
        `k=${k} L=${L}`,
        `k = ${k}: left ${pickText(pick.picks)} has L = ${L}, so binary search right size-${n - k} ${sums(bucket)} for ${target} − ${paren(L)} = ${want}: ${checks.join('; ')}. ${improved ? `New best gap: ${best}.` : `Best gap stays ${best}.`}`,
        {
          phase: 'search',
          leftBuckets,
          rightBuckets,
          size: k,
          leftPick: pick.picks,
          leftSum: L,
          want,
          probe,
          best,
          bestPicks,
        },
      );
    }
  }

  const groupA = bestPicks ?? [];
  const groupB = nums.map((_, i) => i).filter((i) => !groupA.includes(i));
  const sumOf = (picks: number[]) => picks.reduce((acc, i) => acc + nums[i]!, 0);
  emit(
    'DONE',
    `diff ${best}`,
    `Every left pick has met its closest partner of the matching size, so the minimum difference is ${best}: ${valuesAt(groupA)} sums to ${sumOf(groupA)} and ${valuesAt(groupB)} sums to ${sumOf(groupB)}.`,
    {
      phase: 'done',
      leftBuckets,
      rightBuckets,
      best,
      bestPicks,
    },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<PartState>) {
  const s = frame.state;
  const chosen = s.phase === 'done' ? s.bestPicks : s.leftPick;
  const numTone = (i: number) => {
    if (chosen?.includes(i)) return s.phase === 'done' ? 'match' : 'found';
    return i < s.n ? 'lo' : 'hi';
  };
  const rail = (
    <>
      <RailGroup label="pair">
        <RailStat k="k" v={s.size ?? '—'} tone="accent" />
        <RailStat k="L" v={s.leftSum ?? '—'} />
        <RailStat k="ideal R" v={s.want ?? '—'} />
      </RailGroup>
      <RailResult
        label="best gap"
        value={s.best ?? '…'}
        tone={s.phase === 'done' ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className={cn('w-16 shrink-0 text-ink3', vizText.xs)}>nums</span>
          <ArrayRow values={s.nums} cellTone={numTone} windowRange={null} pointerSpace={false} />
        </div>
        {s.leftBuckets.map((leftBucket, k) => {
          const active = s.phase === 'search' && s.size === k;
          const rightBucket = s.rightBuckets[s.n - k] ?? [];
          const leftTone = (j: number) =>
            active && samePicks(leftBucket[j]!.picks, s.leftPick) ? 'found' : '';
          const pointers: ArrayPointer[] = [];
          if (active && s.probe !== null) {
            if (s.probe < rightBucket.length) {
              pointers.push({ i: s.probe, label: `≥ ${s.want}`, tone: 'accent', place: 'below' });
            }
            if (s.probe > 0) {
              pointers.push({ i: s.probe - 1, label: 'below', tone: 'warn', place: 'below' });
            }
          }
          const rightTone = (j: number) =>
            active && s.probe !== null && (j === s.probe || j === s.probe - 1) ? 'mid' : '';
          return (
            <div key={k} className="flex flex-wrap items-center gap-2">
              <span className={cn('w-16 shrink-0', vizText.xs, active ? 'text-ink' : 'text-ink3')}>
                left {k}
              </span>
              <ArrayRow values={leftBucket.map((p) => p.sum)} cellTone={leftTone} />
              {rightBucket.length > 0 && (
                <>
                  <span className={cn('shrink-0 text-ink3', vizText.xs)}>↔ right {s.n - k}</span>
                  <ArrayRow
                    values={rightBucket.map((p) => p.sum)}
                    cellTone={rightTone}
                    pointers={pointers}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PartState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
      <VizStatRow k="numbers per group" v={s.n} />
      <VizStatRow k="total" v={s.total} />
      <VizStatRow k="half (toward 0)" v={s.target} />
      <VizStatRow k="left pick size k" v={s.size ?? '—'} />
      <VizStatRow k="left sum L" v={s.leftSum ?? '—'} />
      <VizStatRow k="ideal right sum" v={s.want ?? '—'} />
      <VizStatRow k="answer" v={s.phase === 'done' ? `diff ${s.best}` : '…searching'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-79-partition-array-into-two-arrays-to-minimize-sum-';
export const title = 'Partition Array Into Two Arrays to Minimize Sum Difference';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'p3973', label: 'nums [3, 9, 7, 3] (total 22)', value: { nums: [3, 9, 7, 3] } },
    {
      id: 'p1115',
      label: 'nums [1, 1, 1, 5] (sizes must match)',
      value: { nums: [1, 1, 1, 5] },
      hint: 'Expected 4: every legal split is two numbers against two, and each one is {1, 1} = 2 against {1, 5} = 6. Chasing the subset closest to half the total picks {1, 1, 1} = 3 and wrongly answers 2.',
    },
    {
      id: 'pneg',
      label: 'nums [2, -1, 0, 4, -2, -9] (negatives)',
      value: { nums: [2, -1, 0, 4, -2, -9] },
      hint: 'Expected 0: {2, 4, -9} and {-1, 0, -2} both sum to -3.',
    },
  ] satisfies SampleInput<PartInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PartState | undefined;
    const v = s?.best ?? 0;
    return { ok: true, label: `diff ${v}` };
  },
};
