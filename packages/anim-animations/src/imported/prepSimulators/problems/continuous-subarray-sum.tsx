import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { diffMap, HashRow, MapShelf, type RowCell } from './hash-family-kit';

interface SubarrayInput {
  nums: number[];
  k: number;
}

interface SubarrayState {
  nums: number[];
  k: number;
  i: number | null; // current index being scanned
  num: number | null; // nums[i]!
  prefix: number | null; // running prefix sum mod k (normalised to [0,k))
  prev: number | null; // earlier index that shared this remainder
  map: [number, number][]; // remainder -> first index it appeared at
  window: [number, number] | null; // [prev+1, i] answer span
  result: boolean | null; // final answer
  done: boolean;
}

function record({ nums, k }: SubarrayInput): Frame<SubarrayState>[] {
  const modMap = new Map<number, number>([[0, -1]]);
  let prefix = 0;

  const { emit, frames } = createPrepRecorder<SubarrayState>(() => ({
    nums,
    k,
    i: null,
    num: null,
    prefix: null,
    prev: null,
    map: [...modMap.entries()],
    window: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    'Seed remainder 0 at index -1. A repeated remainder at least two positions later is a multiple of k. Keep the first index.',
    { prefix: 0 },
  );

  for (let i = 0; i < nums.length; i++) {
    const num = nums[i]!;
    prefix = (prefix + num!) % k;
    if (prefix < 0) prefix += k;
    emit(
      'SCAN',
      `prefix%${k}=${prefix}`,
      `Add nums[${i}] = ${num} to the running sum and take it mod ${k}: remainder is ${prefix}. Have we seen this remainder before?`,
      { i, num, prefix },
    );

    if (modMap.has(prefix)) {
      const prev = modMap.get(prefix)!;
      if (i - prev >= 2) {
        emit(
          'FOUND',
          `[${prev + 1}..${i}]`,
          prev === -1
            ? `Yes — remainder 0 is the seed filed at index −1 (the empty prefix), and ${i} − (−1) = ${i + 1} >= 2. So the whole prefix nums[0..${i}] sums to a multiple of ${k}. Return true.`
            : `Yes — remainder ${prefix} was first filed at index ${prev}, and ${i} − ${prev} = ${i - prev} >= 2. So nums[${prev + 1}..${i}] sums to a multiple of ${k}. Return true.`,
          { i, num, prefix, prev, window: [prev + 1, i], result: true, done: true },
          'good',
        );
        return frames;
      }
      emit(
        'TOOSHORT',
        `gap ${i - prev}<2`,
        prev === -1
          ? `Remainder 0 is already filed at index −1 (the seed), but ${i} − (−1) = 1 < 2: nums[0] alone would be a length-1 subarray. Keep index −1 — it is the earliest — and move on.`
          : `Remainder ${prefix} is already filed at index ${prev}, but ${i} − ${prev} = ${i - prev} < 2, so the subarray would have length 1. Keep the earlier index ${prev} — do not refile it at ${i} — and move on.`,
        { i, num, prefix, prev },
      );
    } else {
      modMap.set(prefix, i);
      emit(
        'STORE',
        `map[${prefix}]=${i}`,
        `Remainder ${prefix} is new — record map[${prefix}] = ${i} as its first occurrence so a later match can form a subarray back to here.`,
        { i, num, prefix },
      );
    }
  }

  emit(
    'DONE',
    'false',
    `Scanned every index without two equal remainders at least 2 apart — no subarray of length >= 2 sums to a multiple of ${k}. Return false.`,
    { result: false, done: true },
    'bad',
  );
  return frames;
}

const CONTINUOUS_STEPS = [
  { id: 'mod', label: 'Sum mod k' },
  { id: 'lookup', label: 'Look up' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<SubarrayState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 2 : move === 'SCAN' || move === 'INIT' ? 0 : 1;
  const diff = diffMap(s.map, previousFrame?.state.map);
  // Remainder of the running sum through each index.
  const rems: number[] = [];
  let acc = 0;
  for (const value of s.nums) {
    acc = (((acc + value) % s.k) + s.k) % s.k;
    rems.push(acc);
  }
  const firstAt = new Set(s.map.map(([, index]) => index));
  const reach = s.i !== null ? s.i : s.done ? s.nums.length - 1 : -1;
  const failed = s.done && s.result === false;
  const story =
    s.result === true && s.window
      ? `nums[${s.window[0]}..${s.window[1]}] % ${s.k} = 0`
      : failed
        ? 'no repeat 2 apart'
        : s.i === null
          ? `k = ${s.k} · map {0:−1}`
          : move === 'SCAN'
            ? `prefix % ${s.k} = ${s.prefix}`
            : move === 'TOOSHORT'
              ? `gap ${s.i - (s.prev ?? 0)} < 2`
              : `first[${s.prefix}] = ${s.i}`;
  const cells: RowCell[] = s.nums.map((value, index) => {
    const inWindow = !!s.window && index >= s.window[0] && index <= s.window[1];
    return {
      value,
      tone: failed
        ? 'dim'
        : inWindow
          ? 'good'
          : index === s.i
            ? move === 'TOOSHORT'
              ? 'bad'
              : 'now'
            : '',
      ...(index <= reach
        ? {
            sub: `r${rems[index]!}`,
            subTone:
              index === s.prev && (move === 'FOUND' || move === 'TOOSHORT')
                ? ('look' as const)
                : index === s.i
                  ? move === 'TOOSHORT'
                    ? ('bad' as const)
                    : inWindow
                      ? ('good' as const)
                      : ('now' as const)
                  : firstAt.has(index)
                    ? ('mem' as const)
                    : ('' as const),
          }
        : {}),
    };
  });
  const probe =
    s.prefix === null || s.i === null || failed
      ? null
      : move === 'SCAN'
        ? { k: `r${s.prefix}`, state: 'ask' as const, note: 'seen?' }
        : move === 'STORE'
          ? { k: `r${s.prefix}`, state: 'miss' as const, note: 'new' }
          : move === 'TOOSHORT'
            ? { k: `r${s.prefix}`, state: 'warn' as const, note: 'too close' }
            : move === 'FOUND'
              ? { k: `r${s.prefix}`, state: 'hit' as const, note: `gap ${s.i - (s.prev ?? 0)}` }
              : null;
  return (
    <ArrayCanvas
      className="hk-board"
      steps={CONTINUOUS_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'rem', v: s.prefix == null ? '—' : String(s.prefix) },
        {
          k: 'answer',
          v: s.result === null ? '…' : String(s.result),
          ...(s.result === true
            ? { tone: 'yes' as const }
            : s.result === false
              ? { tone: 'no' as const }
              : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={[
          { at: failed ? null : s.i, label: 'j' },
          ...(s.prev !== null && s.prev >= 0
            ? [
                {
                  at: s.prev,
                  label: 'i',
                  tone: move === 'FOUND' ? ('good' as const) : ('bad' as const),
                  side: 'left' as const,
                },
              ]
            : []),
        ]}
        spans={s.window ? [{ l: s.window[0], r: s.window[1], tone: 'good' as const }] : []}
        links={
          move === 'TOOSHORT' && s.i !== null && s.prev !== null && s.prev >= 0
            ? [{ from: s.i, to: s.prev, tone: 'bad', label: 'gap 1' }]
            : []
        }
      />
      <MapShelf
        label="first seen"
        kv="rem → index"
        probe={probe}
        tiles={s.map.map(([rem, index]) => ({
          id: String(rem),
          k: `r${rem}`,
          v: index < 0 ? '−1' : index,
          tag: index === -1 ? 'seed' : undefined,
          tone:
            rem === s.prefix && s.i !== null
              ? move === 'FOUND'
                ? 'hit'
                : move === 'TOOSHORT'
                  ? 'look'
                  : diff.added.has(rem)
                    ? 'new'
                    : undefined
              : undefined,
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SubarrayState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="j (index)" v={s.i ?? '—'} />
      <VizStatRow k="nums[j]" v={s.num ?? '—'} />
      <VizStatRow k="prefix % k" v={s.prefix ?? '—'} />
      <VizStatRow k="first seen at" v={s.prev ?? '—'} />
      <VizStatRow k="map size" v={s.map.length} />
      <VizStatRow k="result" v={s.result === null ? '…' : s.result ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-prefix-sum-continuous-subarray-sum';
export const title = 'Continuous Subarray Sum';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The array is [23, 2, 4, 6, 7] and k is 6. Is there a subarray of length at least 2 whose sum is a multiple of 6?',
    choices: [
      { label: 'Yes. Remainder 5 repeats from index 0 to 2, so [2, 4] works', correct: true },
      { label: 'No. 23 is not a multiple of 6' },
      { label: 'Yes, because 6 itself appears in the array' },
      { label: 'Yes. [23, 2] sums to 25' },
    ],
    explain: '23 leaves remainder 5. Adding 2 and 4 returns to remainder 5, and the gap is 2.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Remainder 5 is filed at index 0. Index 2 of [23, 2, 4, 6, 7] is read. What happens?',
    choices: [
      { label: 'Remainder 5 is seen again, the gap is 2, and [2, 4] returns true', correct: true },
      { label: 'Remainder 5 is stored again at index 2 and the scan continues' },
      { label: 'False. The gap from 0 to 2 is only one element' },
      { label: '[23, 2, 4] is rejected because 29 is not a multiple of 6' },
    ],
    explain: 'The subarray starts after the earlier index. nums[1] + nums[2] = 6.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The array is [2, 6, 3] and k is 6. The lone 6 is a multiple of 6. What is the answer?',
    choices: [
      {
        label: 'False: length-1 [6] is too short, and no length>=2 subarray sums to 6k',
        correct: true,
      },
      { label: 'True. A single multiple of k is enough' },
      { label: 'True. [2, 6] sums to 8' },
      { label: 'True. Remainder 2 repeats with a gap of 1' },
    ],
    explain:
      'Remainder 2 is seen at indices 0 and 1, a gap of 1. [2, 6], [6, 3], and [2, 6, 3] are not multiples of 6.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The array is [6, 6, 1] and k is 6. Remainder 0 is moved from index -1 to index 0 after the first 6. What is missed?',
    choices: [
      {
        label: 'Overwriting remainder 0 hides [6, 6]; keeping index -1 gives length 2',
        correct: true,
      },
      { label: 'Nothing. The answer is false because the first 6 used remainder 0' },
      { label: 'The first 6 should return true by itself' },
      { label: '[6, 1] sums to 7, so the answer is true for that pair' },
    ],
    explain:
      'The earliest index of remainder 0 is -1. A later copy of that remainder must not replace it.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each index is scanned once, and the map holds one index per remainder. What is the cost?',
    choices: [
      { label: 'O(n) time and O(min(n,k)) space', correct: true },
      { label: 'O(n²) time — every pair of endpoints is checked' },
      { label: 'O(n) time and O(n) space even when k is 1 — every prefix is stored' },
      { label: 'O(k) time and O(1) space — only the latest remainder is kept' },
    ],
    explain: 'There are at most k distinct remainders, and never more than n of them.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'css1', label: '[23,2,4,6,7], k=6', value: { nums: [23, 2, 4, 6, 7], k: 6 } },
    { id: 'css2', label: '[23,2,6,4,7], k=13', value: { nums: [23, 2, 6, 4, 7], k: 13 } },
    {
      id: 'css3',
      label: '[6,6,1], k=6',
      value: { nums: [6, 6, 1], k: 6 },
      hint: 'Expected true: [6,6] sums to 12, a multiple of 6. Its match is the seeded remainder 0 at index −1 (gap 2); a map without that seed, or one that refiles remainder 0 at index 0, only ever sees gaps of 1 and answers false.',
    },
    {
      id: 'css4',
      label: '[2,6,3], k=6',
      value: { nums: [2, 6, 3], k: 6 },
      hint: 'Expected false: the lone 6 is a multiple of 6, but a subarray needs at least two elements, and [2,6] = 8, [6,3] = 9 and [2,6,3] = 11 are not multiples. Remainder 2 repeats at indices 0 and 1 — a gap of only 1.',
    },
  ] satisfies SampleInput<SubarrayInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SubarrayState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'true' : 'false' };
  },
};
