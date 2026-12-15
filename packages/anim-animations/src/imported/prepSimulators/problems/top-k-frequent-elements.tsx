import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { ArrayBars, type BarTone } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface TopKInput {
  nums: number[];
  k: number;
}

interface TopKState {
  nums: number[];
  k: number;
  // distinct elements (stable order of first appearance) and their counts
  elements: number[];
  counts: number[];
  // bucket index currently being scanned (freq level), null when not scanning
  scanFreq: number | null;
  // element index (into elements[]) currently highlighted, null otherwise
  active: number | null;
  // elements indices already collected into the result
  collected: number[];
  result: number[];
  done: boolean;
}

function record({ nums, k }: TopKInput): Frame<TopKState>[] {
  // Stable order of distinct elements by first appearance — used for the bars.
  const order: number[] = [];
  const freq = new Map<number, number>();
  for (const num of nums) {
    if (!freq.has(num)) order.push(num);
    freq.set(num, (freq.get(num) ?? 0) + 1);
  }
  const counts = order.map((e) => freq.get(e) ?? 0);
  const indexOfEl = new Map<number, number>();
  order.forEach((e, idx) => indexOfEl.set(e, idx));

  const collected: number[] = [];
  const result: number[] = [];

  const { emit, frames } = createPrepRecorder<TopKState>(() => ({
    nums,
    k,
    elements: order,
    counts,
    scanFreq: null,
    active: null,
    collected: [...collected],
    result: [...result],
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `Top K Frequent Elements: return the ${k} value${k === 1 ? ' that appears' : 's that appear'} most often in the array. We count frequencies in O(n), then bucket-sort by count so we never need to sort the values themselves.`,
    {},
  );

  // Phase 1: build frequency counts (already computed; replay per distinct value).
  for (let idx = 0; idx < order.length; idx++) {
    emit(
      'COUNT',
      `freq[${order[idx]!}]=${counts[idx]!}`,
      `Counting pass: value ${order[idx]!} appears ${counts[idx]!} time${counts[idx]! === 1 ? '' : 's'} in the array. Each bar's height is that element's frequency.`,
      { active: idx },
    );
  }

  // Phase 2: bucket sort by frequency. buckets[f]! = elements with frequency f.
  const buckets: number[][] = Array.from({ length: nums.length + 1 }, () => []);
  for (let idx = 0; idx < order.length; idx++) {
    buckets[counts[idx]!]!.push(order[idx]!);
  }
  emit(
    'BUCKETS',
    `0..${nums.length}`,
    `Bucket sort: place each element into buckets[freq], where the index is its frequency. There are at most n+1 = ${nums.length + 1} buckets, so this is O(n) — no comparison sort needed.`,
    {},
  );

  // Phase 3: walk buckets from highest frequency down, collecting up to k.
  for (let f = buckets.length - 1; f >= 0 && result.length < k; f--) {
    if (buckets[f]!.length === 0) continue;
    for (const num of buckets[f]!) {
      const idx = indexOfEl.get(num) ?? -1;
      collected.push(idx);
      result.push(num);
      const reachedK = result.length === k;
      emit(
        'COLLECT',
        `take ${num}`,
        `Scanning buckets high → low at frequency ${f}: collect element ${num} (count ${f}). Result so far: [${result.join(', ')}]${reachedK ? ` — that's k = ${k}, stop.` : `, need ${k - result.length} more.`}`,
        { scanFreq: f, active: idx, done: reachedK },
        'good',
      );
      if (reachedK) {
        return frames;
      }
    }
  }

  emit(
    'DONE',
    `[${result.join(',')}]`,
    `Walked every bucket. Fewer than k distinct values existed, so the answer is everything collected: [${result.join(', ')}].`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<TopKState>) {
  const s = frame.state;
  const collectedSet = new Set(s.collected);
  const tone = (i: number): BarTone => {
    if (collectedSet.has(i)) return 'sorted';
    if (s.active === i) return 'compare';
    return 'idle';
  };
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="k" v={s.k} />
        <RailStat
          k="freq"
          v={s.scanFreq ?? '—'}
          tone={s.scanFreq !== null && !s.done ? 'accent' : undefined}
        />
      </RailGroup>
      <RailStack label="result" items={s.result.map(String)} />
      {s.done && <RailResult label="answer" value={`[${s.result.join(', ')}]`} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <ArrayBars
        values={s.counts}
        tone={tone}
        label={(i) => s.elements[i]!}
        max={Math.max(1, ...s.counts)}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<TopKState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const el = s.active !== null && s.active >= 0 ? s.elements[s.active]! : null;
  const cnt = s.active !== null && s.active >= 0 ? s.counts[s.active]! : null;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="distinct" v={s.elements.length} />
      <VizStatRow k="current element" v={el ?? '—'} />
      <VizStatRow k="its frequency" v={cnt ?? '—'} />
      <VizStatRow k="scanning freq" v={s.scanFreq ?? '—'} />
      <VizStatRow k="collected" v={s.result.length} />
      <VizStatRow k="result" v={s.result.length ? `[${s.result.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

function computeAnswer(nums: number[], k: number): number[] {
  const freq = new Map<number, number>();
  const order: number[] = [];
  for (const num of nums) {
    if (!freq.has(num)) order.push(num);
    freq.set(num, (freq.get(num) ?? 0) + 1);
  }
  const buckets: number[][] = Array.from({ length: nums.length + 1 }, () => []);
  for (const num of order) buckets[freq.get(num) ?? 0]!.push(num);
  const res: number[] = [];
  for (let f = buckets.length - 1; f >= 0 && res.length < k; f--) {
    for (const num of buckets[f]!) {
      res.push(num);
      if (res.length === k) return res;
    }
  }
  return res;
}

export const manifestId = 'prep-sorting-top-k-frequent-elements';
export const title = 'Top K Frequent Elements';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-sorting-top-k-frequent-elements');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'tk1', label: '[1,1,1,2,2,3], k=2', value: { nums: [1, 1, 1, 2, 2, 3], k: 2 } },
    { id: 'tk2', label: '[4,1,4,2,2,2], k=1', value: { nums: [4, 1, 4, 2, 2, 2], k: 1 } },
    {
      id: 'tk3',
      label: '[1,2,1,2,1,2,3,1,3,2], k=2',
      value: { nums: [1, 2, 1, 2, 1, 2, 3, 1, 3, 2], k: 2 },
      hint: 'Answer [1,2] in any order: 1 and 2 both appear 4 times and share shelf 4, while 3 appears twice. Taking only one value per shelf would wrongly answer with 3.',
    },
    {
      id: 'tk4',
      label: '[-3,-3,-3], k=1',
      value: { nums: [-3, -3, -3], k: 1 },
      hint: 'Answer [-3]: its count 3 equals n, so the shelf array needs n + 1 slots (0..3); values may be negative, so they cannot index the count table directly.',
    },
  ] satisfies SampleInput<TopKInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TopKState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const expected = computeAnswer(s.nums, s.k);
    const got = s.result;
    const ok = got.length === expected.length && got.every((v, i) => v === expected[i]!);
    return { ok, label: `[${got.join(',')}]` };
  },
};
