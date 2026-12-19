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
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  BucketRow,
  diffMap,
  HashRow,
  MapShelf,
  type Bucket,
  type RowCell,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface TopKInput {
  a: number[];
  k: number;
}

type Phase = 'count' | 'bucket' | 'collect';

interface TopKState {
  a: number[];
  k: number;
  phase: Phase;
  scan: number | null; // index in `a` being read while counting
  freq: [number, number][]; // value -> count entries so far
  buckets: [number, number[]][]; // count -> values placed in that bucket
  bucketAt: number | null; // bucket index (count) currently in focus during bucket/collect
  pickValue: number | null; // value just appended to result
  result: number[];
  done: boolean;
}

const times = (n: number): string => `${n} time${n === 1 ? '' : 's'}`;

function record({ a, k }: TopKInput): Frame<TopKState>[] {
  const freq = new Map<number, number>();
  const buckets: number[][] = Array.from({ length: a.length + 1 }, () => []);
  const result: number[] = [];

  const bucketEntries = (): [number, number[]][] =>
    buckets
      .map((vals, cnt) => [cnt, vals.slice()] as [number, number[]])
      .filter(([, vals]) => vals.length > 0);

  const { emit, frames } = createPrepRecorder<TopKState>(() => ({
    a,
    k,
    phase: 'count',
    scan: null,
    freq: [...freq.entries()],
    buckets: bucketEntries(),
    bucketAt: null,
    pickValue: null,
    result: result.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `Top K Frequent: return the ${k === 1 ? 'value that appears' : `${k} values that appear`} most often in the array. Plan: count every value, drop each value into a bucket keyed by its count, then sweep buckets from highest count down — that is O(n) time and O(n) space, no sorting needed.`,
    { phase: 'count' },
  );

  // Phase 1 — frequency map.
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const next = (freq.get(x!) ?? 0) + 1;
    freq.set(x!, next);
    emit(
      'COUNT',
      `freq[${x}]=${next}`,
      `Read a[${i}] = ${x} and tally it: freq[${x}] is now ${next}. ${i + 1} of ${a.length} values counted, ${freq.size} distinct so far.`,
      { phase: 'count', scan: i },
    );
  }

  // Phase 2 — bucket by count.
  for (const [num, cnt] of freq.entries()) {
    buckets[cnt]!.push(num);
    emit(
      'BUCKET',
      `bucket[${cnt}] ← ${num}`,
      `Value ${num} occurs ${times(cnt)}, so place it in bucket ${cnt}. Index = frequency, so values that share a count land in the same bucket.`,
      { phase: 'bucket', bucketAt: cnt },
    );
  }

  // Phase 3 — collect from the highest count down until we have k values.
  for (let cnt = buckets.length - 1; cnt >= 0 && result.length < k; cnt--) {
    if (buckets[cnt]!.length === 0) continue;
    emit(
      'SWEEP',
      `bucket[${cnt}]`,
      `Sweeping from the top: bucket ${cnt} holds [${buckets[cnt]!.join(', ')}], the values seen ${times(cnt)}. Everything here is more frequent than anything in a lower bucket, so pull from it first.`,
      { phase: 'collect', bucketAt: cnt },
    );
    for (const num of buckets[cnt]!) {
      result.push(num);
      emit(
        'PICK',
        `take ${num}`,
        `Take ${num} (count ${cnt}) into the answer — result is now [${result.join(', ')}], ${result.length}/${k}.`,
        { phase: 'collect', bucketAt: cnt, pickValue: num },
        'good',
      );
      if (result.length === k) break;
    }
  }

  emit(
    'DONE',
    `[${result.join(',')}]`,
    `Collected ${result.length} value${result.length === 1 ? '' : 's'} from the highest-count buckets down, so the answer is [${result.join(', ')}] — the ${result.length === 1 ? 'most frequent element' : `${result.length} most frequent elements`}.`,
    { phase: 'collect', done: true },
    'good',
  );

  return frames;
}

const TOP_K_STEPS = [
  { id: 'count', label: 'Count' },
  { id: 'bucket', label: 'Bucket' },
  { id: 'sweep', label: 'Sweep' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<TopKState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : s.phase === 'collect' ? 2 : s.phase === 'bucket' ? 1 : 0;
  const diff = diffMap(s.freq, previousFrame?.state.freq);
  const picked = new Set(s.result);
  const focusBucket = s.buckets.find(([count]) => count === s.bucketAt)?.[1] ?? [];
  // The value this frame is about: just bucketed, being swept, or just taken.
  const focus = new Set<number>(
    move === 'BUCKET'
      ? focusBucket.slice(-1)
      : move === 'SWEEP'
        ? focusBucket
        : s.pickValue !== null
          ? [s.pickValue]
          : [],
  );
  const scanned = s.scan;
  const story = s.done
    ? `top ${s.k} = [${s.result.join(', ')}]`
    : move === 'COUNT' && scanned !== null
      ? `freq[${s.a[scanned]!}] = ${s.freq.find(([v]) => v === s.a[scanned]!)?.[1] ?? 0}`
      : move === 'BUCKET'
        ? `bucket[${s.bucketAt}] ← ${[...focus][0]}`
        : move === 'SWEEP'
          ? `sweep bucket ×${s.bucketAt}`
          : move === 'PICK'
            ? `take ${s.pickValue} (${s.result.length}/${s.k})`
            : `k = ${s.k}`;
  const cells: RowCell[] = s.a.map((value, index) => {
    let tone: Tone | '' = '';
    if (s.done) tone = picked.has(value) ? 'good' : 'dim';
    else if (s.phase === 'count')
      tone = index === scanned ? 'now' : scanned !== null && index < scanned ? 'mem' : '';
    else if (move === 'PICK' && value === s.pickValue) tone = 'good';
    else if (focus.has(value)) tone = 'look';
    else if (picked.has(value)) tone = 'good';
    return { value, tone };
  });
  const tileTone = (value: number): TileTone | undefined => {
    if (s.done) return picked.has(value) ? 'pick' : 'dim';
    if (move === 'PICK' && value === s.pickValue) return 'hit';
    if (picked.has(value)) return 'pick';
    if (focus.has(value)) return 'look';
    if (diff.added.has(value)) return 'new';
    if (diff.was.has(value)) return 'bump';
    return undefined;
  };
  const buckets: Bucket[] = s.buckets
    .slice()
    .sort((a, b) => b[0] - a[0])
    .map(([count, values]) => {
      const swept = s.phase === 'collect' && s.bucketAt !== null && count > s.bucketAt;
      return {
        count,
        tone: s.done
          ? values.some((v) => picked.has(v))
            ? undefined
            : 'done'
          : count === s.bucketAt
            ? s.phase === 'bucket'
              ? 'now'
              : 'look'
            : swept
              ? 'done'
              : undefined,
        values: values.map((v, at) => ({
          id: String(v),
          v,
          tone: s.done
            ? picked.has(v)
              ? 'pick'
              : 'dim'
            : move === 'PICK' && v === s.pickValue
              ? 'hit'
              : picked.has(v)
                ? 'pick'
                : move === 'BUCKET' && count === s.bucketAt && at === values.length - 1
                  ? 'new'
                  : undefined,
        })),
      };
    });
  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={TOP_K_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'distinct', v: String(s.freq.length) },
        {
          k: 'top k',
          v: s.result.length ? `[${s.result.join(', ')}]` : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <HashRow cells={cells} pointers={[{ at: scanned, label: 'i' }]} />
      <MapShelf
        label="freq"
        kv="value → count"
        tiles={s.freq.map(([value, count]) => ({
          id: String(value),
          k: value,
          v: count,
          pips: count,
          tone: tileTone(value),
          ...(diff.was.has(value) ? { was: diff.was.get(value) as number } : {}),
        }))}
      />
      <BucketRow label="buckets" buckets={buckets} />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TopKState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="scan a[i]" v={s.scan !== null ? `[${s.scan}] = ${s.a[s.scan]!}` : '—'} />
      <VizStatRow k="distinct values" v={s.freq.length} />
      <VizStatRow k="bucket in focus" v={s.bucketAt !== null ? `count ${s.bucketAt}` : '—'} />
      <VizStatRow k="picked" v={s.pickValue ?? '—'} />
      <VizStatRow k="result" v={s.result.length ? `[${s.result.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-find-top-k-frequent-elements';
export const title = 'Find top K frequent elements';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-hash-maps-find-top-k-frequent-elements',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'tk1', label: '[1,1,1,2,2,3], k=2', value: { a: [1, 1, 1, 2, 2, 3], k: 2 } },
    { id: 'tk2', label: '[4,4,5,5,5,6], k=2', value: { a: [4, 4, 5, 5, 5, 6], k: 2 } },
    {
      id: 'tk3',
      label: '[9,2,7,7,2,7,5,9,7,2,5], k=2',
      hint: 'Counts are 7:4, 2:3, 9:2 and 5:2, so the answer is [7, 2] in any order — not the first two distinct values (9, 2) and not the two smallest (2, 5).',
      value: { a: [9, 2, 7, 7, 2, 7, 5, 9, 7, 2, 5], k: 2 },
    },
    {
      id: 'tk4',
      label: '[3,3,3,3], k=1',
      hint: 'Every element is 3, so its count is n = 4 and it lands in bucket 4 — the bucket array needs n + 1 slots. Answer: [3].',
      value: { a: [3, 3, 3, 3], k: 1 },
    },
  ] satisfies SampleInput<TopKInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TopKState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    return { ok: s.result.length > 0, label: `[${s.result.join(', ')}]` };
  },
};
