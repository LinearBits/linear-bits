import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface PartInput {
  nums: number[];
}

/** One subset of a half: its sum and the positions in nums it takes. */
interface HalfPick {
  sum: number;
  picks: number[];
}

type Phase = 'start' | 'left' | 'right' | 'scan' | 'done';

interface ScanState {
  nums: number[];
  half: number;
  total: number;
  phase: Phase;
  leftSums: HalfPick[][];
  rightSums: HalfPick[][];
  /** Sizes whose buckets have been sorted (each pair is sorted when its turn comes). */
  sortedUpTo: number;
  leftCount: number | null;
  leftIndex: number | null;
  rightIndex: number | null;
  chosenSum: number | null;
  checks: number;
  best: number | null;
  bestPicks: number[] | null;
}

/** Mirrors partitionSums: one bucket per subset size, sums in mask order. */
function partitionSums(values: number[], offset: number): HalfPick[][] {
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

const sumsText = (bucket: HalfPick[]) => `[${bucket.map((p) => p.sum).join(', ')}]`;
const listBuckets = (buckets: HalfPick[][]) =>
  buckets.map((bucket, size) => `size ${size} → ${sumsText(bucket)}`).join(', ');
const paren = (x: number) => (x < 0 ? `(${x})` : `${x}`);
const bestText = (best: number | null) => (best === null ? '∞' : String(best));

function record({ nums }: PartInput): Frame<ScanState>[] {
  const half = Math.floor(nums.length / 2);
  let total = 0;
  for (const value of nums) total += value;
  let leftSums: HalfPick[][] = [];
  let rightSums: HalfPick[][] = [];
  let phase: Phase = 'start';
  let sortedUpTo = -1;
  let leftCount: number | null = null;
  let leftIndex: number | null = null;
  let rightIndex: number | null = null;
  let chosenSum: number | null = null;
  let checks = 0;
  let best: number | null = null;
  let bestPicks: number[] | null = null;
  const { emit, frames } = createRecorder<ScanState>(() => ({
    nums,
    half,
    total,
    phase,
    leftSums: leftSums.map((bucket) => bucket.slice()),
    rightSums: rightSums.map((bucket) => bucket.slice()),
    sortedUpTo,
    leftCount,
    leftIndex,
    rightIndex,
    chosenSum,
    checks,
    best,
    bestPicks,
  }));

  emit(
    'INIT',
    `half=${half}`,
    `Split [${nums.join(', ')}] into two groups of half = ${half} numbers. total = ${total}, so a group summing to X leaves a gap of |${total} − 2·X|.`,
    {},
  );

  leftSums = partitionSums(nums.slice(0, half), 0);
  phase = 'left';
  emit(
    'LEFT',
    `2^${half} left sums`,
    `partitionSums lists all 2^${half} subsets of the left half [${nums.slice(0, half).join(', ')}], filing each sum by size: ${listBuckets(leftSums)}.`,
    {},
  );

  rightSums = partitionSums(nums.slice(half), half);
  phase = 'right';
  emit(
    'RIGHT',
    `2^${half} right sums`,
    `Same for the right half [${nums.slice(half).join(', ')}]: ${listBuckets(rightSums)}. best starts at the largest int.`,
    {},
  );

  phase = 'scan';
  for (let k = 0; k <= half; k++) {
    leftCount = k;
    const left = leftSums[k]!.slice().sort((a, b) => a.sum - b.sum);
    const right = rightSums[half - k]!.slice().sort((a, b) => a.sum - b.sum);
    leftSums[k] = left;
    rightSums[half - k] = right;
    sortedUpTo = k;
    leftIndex = 0;
    rightIndex = right.length - 1;
    chosenSum = null;
    emit(
      'PICK',
      `k=${k}`,
      `leftCount = ${k}: sort left size ${k} → ${sumsText(left)} and right size ${half - k} → ${sumsText(right)}. leftIndex starts at the smallest left sum, rightIndex at the largest right sum.`,
      {},
    );
    while (leftIndex < left.length && rightIndex >= 0) {
      const a = left[leftIndex]!;
      const b = right[rightIndex]!;
      chosenSum = a.sum + b.sum;
      checks += 1;
      const difference = Math.abs(total - 2 * chosenSum);
      const pairText = `left[${leftIndex}] + right[${rightIndex}] = ${a.sum} + ${paren(b.sum)} = ${chosenSum}: difference |${total} − 2·${paren(chosenSum)}| = ${difference}`;
      if (best === null || difference < best) {
        const was = best;
        best = difference;
        bestPicks = [...a.picks, ...b.picks];
        emit(
          'CHECK',
          `diff ${difference}`,
          `${pairText}, below best ${bestText(was)}: new best = ${best}.`,
          {},
        );
      } else {
        emit('CHECK', `diff ${difference}`, `${pairText}, not below best ${best}.`, {});
      }
      if (2 * chosenSum > total) {
        rightIndex--;
        const out =
          rightIndex < 0 ? ` rightIndex runs off the front, so size ${k} is finished.` : '';
        emit(
          'MOVE',
          'rightIndex--',
          `2·${paren(chosenSum)} = ${2 * chosenSum} > ${total}: the pair is too big, so rightIndex-- picks a smaller right sum.${out}`,
          {},
        );
      } else {
        leftIndex++;
        const out =
          leftIndex >= left.length ? ` leftIndex runs off the end, so size ${k} is finished.` : '';
        emit(
          'MOVE',
          'leftIndex++',
          `2·${paren(chosenSum)} = ${2 * chosenSum} ≤ ${total}: the pair is not too big, so leftIndex++ picks a larger left sum.${out}`,
          {},
        );
      }
    }
  }

  phase = 'done';
  leftCount = null;
  leftIndex = null;
  rightIndex = null;
  chosenSum = null;
  const groupA = bestPicks ?? [];
  const groupB = nums.map((_, i) => i).filter((i) => !groupA.includes(i));
  const valuesAt = (picks: number[]) => `{${picks.map((i) => nums[i]).join(', ')}}`;
  const sumOf = (picks: number[]) => picks.reduce((acc, i) => acc + nums[i]!, 0);
  emit(
    'DONE',
    `diff ${best}`,
    `Every size pair is swept after ${checks} pair checks. Return best = ${best}: ${valuesAt(groupA)} sums to ${sumOf(groupA)} and ${valuesAt(groupB)} sums to ${sumOf(groupB)}.`,
    {},
    'good',
  );
  return frames;
}

const samePicks = (a: number[], b: number[] | null) => b !== null && a.join(',') === b.join(',');

function View({ frame }: PluginViewProps<ScanState>) {
  const s = frame.state;
  const active = s.phase === 'scan' && s.leftCount !== null ? s.leftCount : null;
  const leftNow =
    active !== null && s.leftIndex !== null ? s.leftSums[active]?.[s.leftIndex] : undefined;
  const rightNow =
    active !== null && s.rightIndex !== null
      ? s.rightSums[s.half - active]?.[s.rightIndex]
      : undefined;
  const chosen =
    s.phase === 'done' ? s.bestPicks : [...(leftNow?.picks ?? []), ...(rightNow?.picks ?? [])];
  const numTone = (i: number) => {
    if (chosen?.includes(i)) return s.phase === 'done' ? 'match' : 'found';
    return i < s.half ? 'lo' : 'hi';
  };
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="k" v={s.leftCount ?? '—'} tone="accent" />
        <RailStat k="sum" v={s.chosenSum ?? '—'} />
        <RailStat k="checks" v={s.checks} />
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
        {s.leftSums.map((leftBucket, k) => {
          const isActive = active === k;
          const rightBucket = s.phase === 'left' ? [] : (s.rightSums[s.half - k] ?? []);
          const finished = s.phase === 'scan' && active !== null && k < active;
          const leftPointers: ArrayPointer[] =
            isActive && s.leftIndex !== null && s.leftIndex < leftBucket.length
              ? [{ i: s.leftIndex, label: 'L', tone: 'accent', place: 'below' }]
              : [];
          const rightPointers: ArrayPointer[] =
            isActive && s.rightIndex !== null && s.rightIndex >= 0
              ? [{ i: s.rightIndex, label: 'R', tone: 'warn', place: 'below' }]
              : [];
          const leftTone = (j: number) =>
            finished
              ? 'dead'
              : isActive && j === s.leftIndex
                ? 'mid'
                : s.phase === 'done' &&
                    samePicks(leftBucket[j]!.picks, s.bestPicks?.filter((i) => i < s.half) ?? null)
                  ? 'match'
                  : '';
          const rightTone = (j: number) =>
            finished
              ? 'dead'
              : isActive && j === s.rightIndex
                ? 'mid'
                : s.phase === 'done' &&
                    samePicks(
                      rightBucket[j]!.picks,
                      s.bestPicks?.filter((i) => i >= s.half) ?? null,
                    )
                  ? 'match'
                  : '';
          return (
            <div key={k} className="flex flex-wrap items-center gap-2">
              <span
                className={cn('w-16 shrink-0', vizText.xs, isActive ? 'text-ink' : 'text-ink3')}
              >
                left {k}
              </span>
              <ArrayRow
                values={leftBucket.map((p) => p.sum)}
                cellTone={leftTone}
                pointers={leftPointers}
              />
              {rightBucket.length > 0 && (
                <>
                  <span className={cn('shrink-0 text-ink3', vizText.xs)}>↔ right {s.half - k}</span>
                  <ArrayRow
                    values={rightBucket.map((p) => p.sum)}
                    cellTone={rightTone}
                    pointers={rightPointers}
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

function Inspector({ frame }: InspectorProps<ScanState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
      <VizStatRow k="half" v={s.half} />
      <VizStatRow k="total" v={s.total} />
      <VizStatRow k="leftCount" v={s.leftCount ?? '—'} />
      <VizStatRow
        k="leftIndex / rightIndex"
        v={s.leftIndex === null ? '—' : `${s.leftIndex} / ${s.rightIndex}`}
      />
      <VizStatRow k="pair checks" v={s.checks} />
      <VizStatRow k="answer" v={s.phase === 'done' ? `diff ${s.best}` : '…searching'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-79-partition-array-into-two-arrays-to-minimize-sum-';
export const approachId = 'two-pointer-meet-in-the-middle';

export const simulator: AlternativeSimulator = {
  time: 'O(N·2^N)',
  space: 'O(2^N)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ScanState | undefined;
    return { ok: true, label: `diff ${s?.best ?? 0}` };
  },
};
