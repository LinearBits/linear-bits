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
import { HashRow, type RowCell, type RowLink, type RowPointer, type Tone } from './hash-family-kit';

interface KthInput {
  nums: number[];
  k: number;
}

interface KthState {
  a: number[]; // live array (mutated by partition swaps)
  k: number;
  target: number; // index n-k that, once a value lands there, is the answer
  lo: number; // active search window low bound
  hi: number; // active search window high bound
  pivot: number | null; // value of the current pivot (a[hi]! at partition start)
  pivotIdx: number | null; // index the pivot currently lives at
  i: number | null; // scanning pointer inside partition
  store: number | null; // boundary index where the next "<= pivot" value goes
  p: number | null; // final pivot position returned by a partition
  result: number | null; // the kth largest value, once found
  done: boolean;
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 11 → "11th", 22 → "22nd". */
function ordinal(k: number): string {
  const mod100 = k % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${k}th`;
  const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[k % 10] ?? 'th';
  return `${k}${suffix}`;
}

function record({ nums, k }: KthInput): Frame<KthState>[] {
  const a = nums.slice();
  const n = a.length;
  const target = n - k;

  const { emit, frames } = createPrepRecorder<KthState>(() => ({
    a: a.slice(),
    k,
    target,
    lo: 0,
    hi: n - 1,
    pivot: null,
    pivotIdx: null,
    i: null,
    store: null,
    p: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `target=${target}`,
    'The kth largest sits at index n - k. Partition around a pivot and search only the side that still holds that index.',
    { lo: 0, hi: n - 1 },
  );

  let lo = 0;
  let hi = n - 1;
  let result: number | null = null;

  while (lo < hi) {
    // --- partition(a, lo, hi) ---
    const pivot = a[hi]!;
    let store = lo;
    emit(
      'PIVOT',
      `pivot=${pivot}`,
      `Partition the window [${lo}, ${hi}]. Take the last element a[${hi}] = ${pivot} as the pivot. Walk a "store" boundary (start ${store}) — everything left of it will be ≤ pivot.`,
      { lo, hi, pivot, pivotIdx: hi, store, i: lo },
    );

    for (let i = lo; i < hi; i++) {
      if (a[i]! <= pivot!) {
        if (i !== store) {
          [a[i]!, a[store]!] = [a[store]!, a[i]!];
          emit(
            'SWAP',
            `swap ${i}↔${store}`,
            `a[${i}] = ${a[store]!} ≤ ${pivot}, so swap it to the boundary at index ${store} and advance the boundary. Small values pile up on the left.`,
            { lo, hi, pivot, pivotIdx: hi, i, store },
          );
        } else {
          emit(
            'KEEP',
            `keep ${i}`,
            `a[${i}] = ${a[i]!} ≤ ${pivot} and it is already at the boundary ${store}, so just advance the boundary.`,
            { lo, hi, pivot, pivotIdx: hi, i, store },
          );
        }
        store++;
      } else {
        emit(
          'PASS',
          `pass ${i}`,
          `a[${i}] = ${a[i]!} > ${pivot}, so it belongs on the right — leave it and keep the boundary at ${store}.`,
          { lo, hi, pivot, pivotIdx: hi, i, store },
        );
      }
    }

    [a[store]!, a[hi]!] = [a[hi]!, a[store]!];
    const p = store;
    emit(
      'PLACE',
      `pivot@${p}`,
      `Swap the pivot into the boundary slot ${p}. Now a[${p}] = ${pivot} is in its final sorted position: everything left is ≤ it, everything right is > it.`,
      { lo, hi, pivot, pivotIdx: p, p, store: null, i: null },
    );

    if (p === target) {
      result! = a[p]!;
      emit(
        'FOUND',
        `${a[p]!}`,
        `The pivot landed exactly on the target index ${target}, so a[${p}] = ${a[p]!} is the ${ordinal(k)} largest value. Done.`,
        { lo, hi, p, pivotIdx: p, result, done: true },
        'good',
      );
      return frames;
    }

    if (p < target) {
      lo = p + 1;
      emit(
        'RIGHT',
        `lo=${lo}`,
        `Pivot index ${p} < target ${target}, so the answer sits to the right. Discard the left side and search the window [${lo}, ${hi}].`,
        { lo, hi, p, pivotIdx: p },
      );
    } else {
      hi = p - 1;
      emit(
        'LEFT',
        `hi=${hi}`,
        `Pivot index ${p} > target ${target}, so the answer sits to the left. Discard the right side and search the window [${lo}, ${hi}].`,
        { lo, hi, p, pivotIdx: p },
      );
    }
  }

  result! = a[lo]!;
  emit(
    'DONE',
    `${a[lo]!}`,
    `The window collapsed to a single cell at index ${lo} = target ${target}, so a[${lo}] = ${a[lo]!} is the ${ordinal(k)} largest value.`,
    { lo, hi: lo, p: lo, result, done: true },
    'good',
  );
  return frames;
}

const KTH_STEPS = [
  { id: 'pivot', label: 'Pivot' },
  { id: 'partition', label: 'Partition' },
  { id: 'narrow', label: 'Narrow' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame }: PluginViewProps<KthState>) {
  const s = frame.state;
  const move = frame.move.type;
  const scanning = move === 'SWAP' || move === 'KEEP' || move === 'PASS';
  const narrowing = move === 'RIGHT' || move === 'LEFT';
  const step = s.done ? 3 : scanning ? 1 : move === 'PLACE' || narrowing ? 2 : 0;
  // Values ≤ pivot pile up in [lo, pile): a SWAP or KEEP has just grown it by one.
  const pile =
    move === 'PLACE' && s.p !== null
      ? s.p
      : s.store === null
        ? s.lo
        : move === 'SWAP' || move === 'KEEP'
          ? s.store + 1
          : s.store;
  const pivotAt = !s.done && !narrowing ? s.pivotIdx : null;
  const at = (index: number | null) => (index !== null ? (s.a[index] ?? '…') : '…');

  const story = s.done
    ? `${ordinal(s.k)} largest = ${s.result ?? '…'}`
    : move === 'PIVOT'
      ? `pivot ${s.pivot} on [${s.lo}..${s.hi}]`
      : move === 'SWAP' && s.i !== null && s.store !== null
        ? `${at(s.store)} ≤ ${s.pivot}: swap ${s.i}↔${s.store}`
        : move === 'KEEP' && s.i !== null
          ? `${at(s.i)} ≤ ${s.pivot}: keep at ${s.i}`
          : move === 'PASS' && s.i !== null
            ? `${at(s.i)} > ${s.pivot}: leave it right`
            : move === 'PLACE' && s.p !== null
              ? `pivot ${s.pivot} lands at ${s.p}`
              : narrowing && s.p !== null
                ? `${s.p} ${move === 'RIGHT' ? '<' : '>'} ${s.target}: go ${move === 'RIGHT' ? 'right' : 'left'}`
                : `${ordinal(s.k)} largest → index ${s.target}`;

  const cells: RowCell[] = s.a.map((value, index) => {
    let tone: Tone | '' = '';
    if (s.done) tone = index === s.target ? 'good' : 'dim';
    else if (index < s.lo || index > s.hi) tone = 'dim';
    else if (index === pivotAt) tone = 'look';
    else if (index === s.i && (move === 'SWAP' || move === 'PIVOT')) tone = 'now';
    else if (index === s.i && move === 'PASS') tone = 'bad';
    else if (!narrowing && index < pile) tone = 'mem';
    return {
      value,
      tone,
      ...(index === s.target
        ? {
            sub: s.done ? ordinal(s.k) : 'n−k',
            subTone: s.done ? ('good' as const) : ('look' as const),
          }
        : {}),
    };
  });

  const together = s.i !== null && s.i === s.store;
  const pointers: RowPointer[] = s.done
    ? [{ at: s.target, label: 'kth', tone: 'good' }]
    : [
        { at: pivotAt, label: 'pivot' },
        { at: s.store, label: 'store', ...(together ? { side: 'left' as const } : {}) },
        { at: s.i, label: 'i', ...(together ? { side: 'right' as const } : {}) },
      ];

  const links: RowLink[] =
    move === 'SWAP' && s.i !== null && s.store !== null
      ? [{ from: s.i, to: s.store, tone: 'now', label: 'swap' }]
      : move === 'PLACE' && s.p !== null && s.p !== s.hi
        ? [{ from: s.hi, to: s.p, tone: 'look', label: 'pivot' }]
        : [];

  return (
    <ArrayCanvas
      className="hk-board"
      steps={KTH_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'window', v: `[${s.lo}..${s.hi}]` },
        { k: 'pivot', v: s.pivot !== null ? String(s.pivot) : '—' },
        { k: 'n−k', v: String(s.target) },
        {
          k: `${ordinal(s.k)} largest`,
          v: s.result !== null ? String(s.result) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={pointers}
        links={links}
        spans={
          s.done
            ? [{ l: s.target, r: s.target, tone: 'good' as const }]
            : s.lo <= s.hi
              ? [{ l: s.lo, r: s.hi, tone: 'look' as const }]
              : []
        }
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<KthState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="target (n−k)" v={s.target} />
      <VizStatRow k="low" v={s.lo} />
      <VizStatRow k="high" v={s.hi} />
      <VizStatRow k="pivot" v={s.pivot ?? '—'} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="store" v={s.store ?? '—'} />
      <VizStatRow k="p (pivot idx)" v={s.p ?? '—'} />
      <VizStatRow k="result" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-find-kth-largest';
export const title = 'Find Kth largest';

function computeKth(nums: number[], k: number): number {
  const a = nums.slice();
  const target = a.length - k;
  let lo = 0;
  let hi = a.length - 1;
  while (lo < hi) {
    const pivot = a[hi]!;
    let store = lo;
    for (let i = lo; i < hi; i++) {
      if (a[i]! <= pivot!) {
        [a[i]!, a[store]!] = [a[store]!, a[i]!];
        store++;
      }
    }
    [a[store]!, a[hi]!] = [a[hi]!, a[store]!];
    const p = store;
    if (p === target) return a[p]!;
    if (p < target) lo = p + 1;
    else hi = p - 1;
  }
  return a[lo]!;
}

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The array is [3, 2, 1, 5, 6, 4] and k is 2. What is the 2nd largest?',
    choices: [
      { label: '5. The target index is 4, and the value that lands there is 5', correct: true },
      { label: '6. The largest value is the 2nd largest' },
      { label: '4. The pivot chosen first is the answer' },
      { label: '2. Index k itself holds the answer' },
    ],
    explain: 'Ascending order is 1, 2, 3, 4, 5, 6. Index 6 - 2 = 4 holds 5.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The pivot 4 lands at index 3, and the target index is 4. What is next?',
    choices: [
      {
        label: 'Search indexes 4 through 5. The next pivot is 5, and it lands on index 4',
        correct: true,
      },
      { label: 'Recurse on indices 0..2 because the target sits in the smaller left part' },
      { label: 'Return 4. A pivot that misses the target is still the answer' },
      { label: 'Restart on the whole array. A miss means the partition is discarded' },
    ],
    explain: 'Index 3 is too far left. The remaining values are 6 and 5, and 5 lands on index 4.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '4 has been placed at index 3. What stays true?',
    choices: [
      {
        label: '1, 2, and 3 sit to the left of 4. Index 4 is still in the active range',
        correct: true,
      },
      { label: 'The search is finished. The first pivot is always the kth largest' },
      { label: '4 moves again on the next pass. A placed pivot can still change sides' },
      { label: 'Index 4 is discarded. The target is thrown away with the larger values' },
    ],
    explain: 'Index 3 is left of the target, so the left side cannot hold the answer.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The array is [3, 2, 3, 1, 2, 4, 5, 5] and k is 4. What is the 4th largest?',
    choices: [
      { label: '3. Two 5s, one 4, and then 3 make 3 the 4th largest', correct: true },
      { label: '2. Equal values collapse, so the distinct order is 5, 4, 3, 2' },
      { label: '5. The largest value is the answer for every k' },
      { label: '4. Index k holds the answer before any partition' },
    ],
    explain: 'Ascending order is 1, 2, 2, 3, 3, 4, 5, 5. Index 8 - 4 = 4 holds 3.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each partition places one pivot and shrinks the active range, with no extra array. What is the cost?',
    choices: [
      { label: 'O(n) average time and O(1) space', correct: true },
      { label: 'O(n) average time and O(n) space — the whole array is sorted into a copy' },
      { label: 'O(n log n) time and O(n) space — every index visited is stored' },
      { label: 'O(n²) time and O(1) space — every pair is compared on every pass' },
    ],
    explain: 'The pivot lands in its final place and the discarded side is never scanned again.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'kth1', label: '[3,2,1,5,6,4], k=2', value: { nums: [3, 2, 1, 5, 6, 4], k: 2 } },
    {
      id: 'kth2',
      label: '[3,2,3,1,2,4,5,5], k=4',
      value: { nums: [3, 2, 3, 1, 2, 4, 5, 5], k: 4 },
    },
  ] satisfies SampleInput<KthInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KthState | undefined;
    if (!s || s.result === null) return { ok: false, label: 'no result' };
    const expected = computeKth(s.a.slice(), s.k);
    return { ok: s.result === expected, label: `${ordinal(s.k)} largest = ${s.result}` };
  },
};
