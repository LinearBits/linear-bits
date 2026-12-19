import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { diffMap, HashRow, MapShelf, type RowCell } from './hash-family-kit';

interface SubarraySumInput {
  nums: number[];
  k: number;
}

interface SubarraySumState {
  nums: number[];
  k: number;
  i: number | null; // current index being processed
  sum: number; // running prefix sum up to and including i
  need: number | null; // sum - k, the earlier prefix we look up
  prefix: [number, number][]; // prefixSum value -> count of times it has occurred
  added: number | null; // how many subarrays this step contributed
  cnt: number; // total subarrays found so far
  done: boolean;
}

function record({ nums, k }: SubarraySumInput): Frame<SubarraySumState>[] {
  const prefixMap = new Map<number, number>([[0, 1]]);
  let sum = 0;
  let cnt = 0;

  const { emit, frames } = createPrepRecorder<SubarraySumState>(() => ({
    nums,
    k,
    i: null,
    sum,
    need: null,
    prefix: [...prefixMap.entries()],
    added: null,
    cnt,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `Look up sum-k, then file sum. Seed the map with {0:1}. A repeated prefix counts every earlier start.`,
    { sum: 0 },
  );

  for (let i = 0; i < nums.length; i++) {
    sum += nums[i]!;
    const need = sum - k;
    emit(
      'SCAN',
      `sum=${sum}`,
      `At index ${i} (value ${nums[i]!}) the running prefix sum becomes ${sum}. A subarray ending here sums to ${k} exactly when an earlier prefix equalled sum − k = ${sum} − ${k} = ${need}. Look up ${need} in the map.`,
      { i, sum, need },
    );

    const c = prefixMap.get(need) ?? 0;
    if (c > 0) {
      cnt += c;
      emit(
        'MATCH',
        `+${c}`,
        c === 1
          ? `${need} has appeared once before, so one subarray ending at index ${i} sums to ${k}. Add 1 to the count → ${cnt}.`
          : `${need} has appeared ${c} times before — each marks a different start — so ${c} subarrays ending at index ${i} sum to ${k}. Add ${c} to the count → ${cnt}.`,
        { i, sum, need, added: c, cnt },
        'good',
      );
    } else {
      emit(
        'MISS',
        `+0`,
        `${need} is not in the map, so no subarray ending at index ${i} sums to ${k}. The count stays ${cnt}.`,
        { i, sum, need, added: 0, cnt },
      );
    }

    prefixMap.set(sum, (prefixMap.get(sum) ?? 0) + 1);
    emit(
      'STORE',
      `map[${sum}]=${prefixMap.get(sum)}`,
      `Only now file the running sum ${sum} in the map, so later indices can match it: sum ${sum} has now been seen ${prefixMap.get(sum) === 1 ? 'once' : `${prefixMap.get(sum)} times`} (map[${sum}] = ${prefixMap.get(sum)}).`,
      { i, sum },
    );
  }

  emit(
    'DONE',
    `${cnt} subarray${cnt === 1 ? '' : 's'}`,
    `Scan complete. ${cnt} subarray${cnt === 1 ? '' : 's'} sum to ${k}.`,
    { done: true, cnt },
    'good',
  );
  return frames;
}

const SUBARRAY_STEPS = [
  { id: 'lookup', label: 'Sum · look up' },
  { id: 'count', label: 'Count' },
  { id: 'file', label: 'File sum' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<SubarraySumState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'STORE' ? 2 : move === 'MATCH' || move === 'MISS' ? 1 : 0;
  const diff = diffMap(s.prefix, previousFrame?.state.prefix);
  // Running sums through each index, so each cell can carry its own prefix.
  const sums: number[] = [];
  s.nums.reduce((acc, value) => {
    sums.push(acc + value);
    return acc + value;
  }, 0);
  const reach = s.i !== null ? s.i : s.done ? s.nums.length - 1 : -1;
  // Every earlier prefix equal to sum − k starts one subarray ending at i.
  const starts: number[] = [];
  if (move === 'MATCH' && s.i !== null && s.need !== null) {
    if (s.need === 0) starts.push(0);
    for (let j = 0; j < s.i; j++) if (sums[j] === s.need) starts.push(j + 1);
  }
  const lookAt = new Set(starts.map((start) => start - 1));
  const inSpan = (index: number) =>
    s.i !== null && starts.some((start) => index >= start && index <= s.i!);
  const story = s.done
    ? `${s.cnt} subarray${s.cnt === 1 ? '' : 's'} = ${s.k}`
    : s.i === null
      ? `k = ${s.k} · map {0:1}`
      : move === 'SCAN'
        ? `sum ${s.sum} − ${s.k} = ${s.need}`
        : move === 'MATCH'
          ? `+${s.added} → count ${s.cnt}`
          : move === 'MISS'
            ? `${s.need} unseen · +0`
            : `map[${s.sum}] = ${s.prefix.find(([v]) => v === s.sum)?.[1] ?? 0}`;
  const cells: RowCell[] = s.nums.map((value, index) => {
    const done = index <= reach;
    return {
      value,
      tone: s.done ? '' : move === 'MATCH' && inSpan(index) ? 'good' : index === s.i ? 'now' : '',
      ...(done
        ? {
            sub: `Σ${sums[index]!}`,
            subTone: lookAt.has(index)
              ? ('look' as const)
              : index === s.i
                ? ('now' as const)
                : ('mem' as const),
          }
        : {}),
    };
  });
  const probe =
    s.need === null || s.done
      ? null
      : move === 'SCAN'
        ? { k: s.need, state: 'ask' as const, note: 'seen?' }
        : move === 'MATCH'
          ? { k: s.need, state: 'hit' as const, note: `×${s.added}` }
          : move === 'MISS'
            ? { k: s.need, state: 'miss' as const, note: '×0' }
            : null;
  return (
    <ArrayCanvas
      className="hk-board"
      steps={SUBARRAY_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'sum', v: String(s.sum) },
        {
          k: 'count',
          v: String(s.cnt),
          ...(s.done || (move === 'MATCH' && (s.added ?? 0) > 0) ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        pointers={[{ at: s.done ? null : s.i, label: 'i' }]}
        spans={starts.map((start) => ({ l: start, r: s.i!, tone: 'good' as const }))}
      />
      <MapShelf
        label="prefix"
        kv="sum → times"
        probe={probe}
        tiles={s.prefix.map(([sum, times]) => ({
          id: String(sum),
          k: sum,
          v: times,
          tag: sum === 0 ? 'seed' : undefined,
          tone:
            move === 'MATCH' && sum === s.need
              ? 'hit'
              : move === 'STORE' && sum === s.sum
                ? diff.added.has(sum)
                  ? 'new'
                  : 'bump'
                : undefined,
          ...(diff.was.has(sum) ? { was: diff.was.get(sum) as number } : {}),
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SubarraySumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="prefix sum" v={s.sum} />
      <VizStatRow k="need (sum−k)" v={s.need ?? '—'} />
      <VizStatRow k="map[need]" v={s.added ?? '—'} />
      <VizStatRow k="map size" v={s.prefix.length} />
      <VizStatRow k="count" v={s.cnt} />
    </VizInspector>
  );
}

export const manifestId = 'prep-prefix-sum-subarray-sum-equals-k';
export const title = 'Subarray Sum Equals K';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      '[1,1,1], k=2. At index 1 the sum is 2, so need is 0. The map was seeded with {0:1}. What is the count?',
    choices: [
      { label: '0 — prefix 0 was never stored' },
      { label: '1 — one earlier prefix matches', correct: true },
      { label: '2 — both ones are separate subarrays' },
      { label: '3 — every pair of cells is counted' },
    ],
    explain: 'sum-k = 0, and the seed {0:1} marks the empty prefix. That is the subarray [1,1].',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      '[1,1,1] continues. At index 2 the sum is 3 and need is 1. Prefix 1 was filed once. What is the final count?',
    choices: [
      { label: '1 — only the first pair counts' },
      { label: '2 — index 2 adds one more', correct: true },
      { label: '3 — the whole array is a third hit' },
      { label: '0 — ones never sum to 2' },
    ],
    explain: 'The second [1,1] ends at index 2. The whole array sums to 3, not 2.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'At index 1, sum just became 2. When do you file that 2 in the map?',
    choices: [
      { label: 'Before the lookup, so this index can match itself.' },
      { label: 'After the lookup of need. Then later indices can match it.', correct: true },
      { label: 'Never. Only the seed prefix 0 stays in the map.' },
      { label: 'Only when the bit is set.' },
    ],
    explain: 'Filing first would let a prefix match itself and count an empty slice.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: '[1,-1,1,-1], k=0. Prefix 0 is seen twice by the last index. What is the count?',
    choices: [
      { label: '3 — a seen-set stores each prefix once' },
      { label: '2 — only the adjacent pairs [1,-1]' },
      { label: '4 — the last index adds 2, not 1', correct: true },
      { label: '0 — a sum of 0 is empty' },
    ],
    explain:
      'The running sums are 1, 0, 1, 0. The second 0 matches two earlier prefixes, so the total is 4.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'How many passes, and how much extra memory does the prefix map take?',
    choices: [
      { label: 'O(n^2) time and O(1) space — check every slice' },
      { label: 'O(n) time and O(1) space — the map stores only 0' },
      { label: 'O(n) time and O(n) space — one lookup per index', correct: true },
      { label: 'O(n log n) time and O(n) space — sort the prefixes' },
    ],
    explain: 'Each index looks up sum-k and files sum once. The map holds every distinct prefix.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ssk1', label: '[1,1,1], k=2', value: { nums: [1, 1, 1], k: 2 } },
    {
      id: 'ssk2',
      label: '[3,4,7,2,-3,1,4,2], k=7',
      value: { nums: [3, 4, 7, 2, -3, 1, 4, 2], k: 7 },
    },
    {
      id: 'ssk3',
      label: '[1,-1,1,-1], k=0',
      value: { nums: [1, -1, 1, -1], k: 0 },
      hint: 'Expected 4: [1,-1] twice, [-1,1] and the whole array sum to 0. The running sums 1, 0, 1, 0 revisit earlier sums, so the map must count repeats — a seen-set answers 3.',
    },
  ] satisfies SampleInput<SubarraySumInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SubarraySumState | undefined;
    const cnt = s?.cnt ?? 0;
    return { ok: true, label: `${cnt} subarray${cnt === 1 ? '' : 's'}` };
  },
};
