import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Lane, Track } from './array-canvas';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';

interface IntersectInput {
  a: number[];
  b: number[];
}

interface IntersectState {
  a: number[];
  b: number[];
  i: number | null; // pointer into a
  j: number | null; // pointer into b
  out: number[]; // intersection collected so far
  takenA: number | null; // index in a just taken (matched)
  takenB: number | null; // index in b just taken (matched)
  done: boolean;
}

function record({ a, b }: IntersectInput): Frame<IntersectState>[] {
  const out: number[] = [];

  const { emit, frames } = createPrepRecorder<IntersectState>(() => ({
    a: a,
    b: b,
    out: out.slice(),
    i: null,
    j: null,
    takenA: null,
    takenB: null,
    done: false,
  }));

  emit(
    'INIT',
    `|a|=${a.length}, |b|=${b.length}`,
    'Start i = 0 in a, j = 0 in b, and an empty out. Advance the pointer on the smaller value; on a match, record one copy and advance both.',
    { i: 0, j: 0, takenA: null, takenB: null, done: false },
  );

  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i]! === b[j]!) {
      emit(
        'MATCH',
        `a[${i}]=b[${j}]=${a[i]!}`,
        `a[${i}] = b[${j}] = ${a[i]!} — equal values, so this element is in both arrays. Append ${a[i]!} to the result and advance BOTH pointers.`,
        { i: i, j: j, takenA: i, takenB: j, done: false },
        'good',
      );
      out.push(a[i]!);
      i++;
      j++;
    } else if (a[i]! < b[j]!) {
      emit(
        'ADV_A',
        `a[${i}]=${a[i]!} < b[${j}]=${b[j]!}`,
        `a[${i}] = ${a[i]!} is smaller than b[${j}] = ${b[j]!}. The smaller value can never match anything further along in b, so advance i past it.`,
        { i: i, j: j, takenA: null, takenB: null, done: false },
      );
      i++;
    } else {
      emit(
        'ADV_B',
        `a[${i}]=${a[i]!} > b[${j}]=${b[j]!}`,
        `b[${j}] = ${b[j]!} is smaller than a[${i}] = ${a[i]!}. The smaller value can never match anything further along in a, so advance j past it.`,
        { i: i, j: j, takenA: null, takenB: null, done: false },
      );
      j++;
    }
  }

  emit(
    'DONE',
    out.length ? `∩ = [${out.join(',')}]` : '∩ = []',
    `One pointer reached the end of its array, so no more matches are possible. The intersection is [${out.join(', ')}].`,
    {
      i: i < a.length ? i : null,
      j: j < b.length ? j : null,
      takenA: null,
      takenB: null,
      done: true,
    },
    'good',
  );
  return frames;
}

const INTERSECT_STEPS = [
  { id: 'walk', label: 'Walk' },
  { id: 'match', label: 'Match' },
  { id: 'both', label: 'Both' },
] as const;

function View({ frame }: PluginViewProps<IntersectState>) {
  const s = frame.state;
  const matched = s.takenA !== null;
  const step = s.done ? 2 : matched ? 1 : 0;
  const av = s.i !== null && s.i < s.a.length ? s.a[s.i]! : null;
  const bv = s.j !== null && s.j < s.b.length ? s.b[s.j]! : null;
  const landed = matched && av !== null ? [...s.out, av] : s.out;
  const story = s.done
    ? landed.length
      ? `[${landed.join(', ')}]`
      : 'empty'
    : av === null || bv === null
      ? 'start'
      : av === bv
        ? `${av} is in both`
        : av < bv
          ? `${av} < ${bv}`
          : `${bv} < ${av}`;
  return (
    <ArrayCanvas
      steps={INTERSECT_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'a', v: av == null ? '—' : String(av) },
        { k: 'b', v: bv == null ? '—' : String(bv) },
        {
          k: 'both',
          v: `[${landed.join(',')}]`,
          ...(s.done ? { tone: landed.length ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <Lane label="a">
        <Track n={s.a.length}>
          <Cells n={s.a.length}>
            {s.a.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={
                  s.takenA === index
                    ? 'is-good'
                    : s.i === index && !s.done
                      ? 'is-now'
                      : s.i !== null && index < s.i
                        ? 'is-dim'
                        : ''
                }
              />
            ))}
          </Cells>
          <Hopper at={s.done ? null : s.i} label="i" />
        </Track>
      </Lane>
      <Lane label="b">
        <Track n={s.b.length}>
          <Cells n={s.b.length}>
            {s.b.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={
                  s.takenB === index
                    ? 'is-good'
                    : s.j === index && !s.done
                      ? 'is-now'
                      : s.j !== null && index < s.j
                        ? 'is-dim'
                        : ''
                }
              />
            ))}
          </Cells>
          <Hopper at={s.done ? null : s.j} label="j" tone="good" />
        </Track>
      </Lane>
      <div className="ac-chips">
        {landed.length === 0 ? (
          <i>none yet</i>
        ) : (
          landed.map((value, index) => (
            <i key={`${value}-${index}`} className="is-good">
              {value}
            </i>
          ))
        )}
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<IntersectState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const av = s.i !== null && s.i < s.a.length ? s.a[s.i]! : '—';
  const bv = s.j !== null && s.j < s.b.length ? s.b[s.j]! : '—';
  // On a MATCH frame the value is appended as this step runs.
  const landed = s.takenA !== null && typeof av === 'number' ? [...s.out, av] : s.out;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="j" v={s.j ?? '—'} />
      <VizStatRow k="a[i]" v={av} />
      <VizStatRow k="b[j]" v={bv} />
      <VizStatRow k="intersection" v={`[${landed.join(', ')}]`} />
      <VizStatRow k="|∩|" v={landed.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-intersection-of-two-sorted';
export const title = 'Find intersection of two sorted';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The arrays are [1, 2, 4, 5, 6] and [2, 3, 5, 7]. What is the intersection?',
    choices: [
      { label: '[2, 5]. Each match records one copy and both pointers move', correct: true },
      { label: '[1, 2, 3, 4, 5, 6, 7]. Every value from either array is kept' },
      { label: '[2]. Only the first match is kept' },
      { label: '[]. Different lengths mean the arrays share nothing' },
    ],
    explain: '1 has no partner, 2 matches, 3 and 4 are skipped, and 5 matches.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The pointers stand on 2 and 2 after skipping 1. What is next?',
    choices: [
      { label: 'Record 2 and advance both pointers. The result so far is [2]', correct: true },
      { label: 'Record 2 and advance only the first pointer' },
      { label: 'Skip both 2s. A tie means the value is a duplicate' },
      { label: 'Record 2 twice. Each array contributes its own copy' },
    ],
    explain: 'One equal pair emits one copy. The next comparison is 4 against 3.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The pointers stand on 4 and 3. What stays true?',
    choices: [
      { label: '3 < 4, so advance only the pointer at 3; 4 may still match later', correct: true },
      { label: 'Record 4. The larger value belongs in the result' },
      { label: 'Move both pointers. Every step consumes one value from each array' },
      { label: 'Restart the second pointer at 2. A miss means the scan starts over' },
    ],
    explain: 'Anything still ahead in the first array is at least 4, so 3 cannot match it.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The arrays are [1, 2, 2, 2, 4, 5] and [2, 2, 3, 5, 5]. What is the intersection?',
    choices: [
      { label: '[2, 2, 5]. Three 2s against two 2s keep two copies', correct: true },
      { label: '[2, 2, 2, 5]. Every 2 in the first array is kept' },
      { label: '[2, 5]. Repeated values collapse to one copy' },
      { label: '[2, 2, 5, 5]. The second array supplies two 5s' },
    ],
    explain: 'Each match consumes one copy from each array. The third 2 has no partner left.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each step advances at least one pointer, and only the two pointers are stored. What is the cost?',
    choices: [
      { label: 'O(n+m) time and O(1) space', correct: true },
      { label: 'O(n) time and O(n) space — every pair is compared' },
      { label: 'O(n+m) time and O(n) space — the first array is stored in a lookup' },
      { label: 'O(n log m) time and O(1) space — binary search each element of array A' },
    ],
    explain: 'Each pointer moves only forward, and no extra lookup is stored.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'fi1', label: '[1,2,4,5,6] ∩ [2,3,5,7]', value: { a: [1, 2, 4, 5, 6], b: [2, 3, 5, 7] } },
    { id: 'fi2', label: '[1,3,5,7] ∩ [2,4,6,8]', value: { a: [1, 3, 5, 7], b: [2, 4, 6, 8] } },
    {
      id: 'fi3',
      label: '[1,2,2,2,4,5] ∩ [2,2,3,5,5]',
      value: { a: [1, 2, 2, 2, 4, 5], b: [2, 2, 3, 5, 5] },
      hint: 'Answer [2, 2, 5]: each equal pair emits one copy, so 2 appears min(3, 2) = 2 times and 5 appears min(1, 2) = 1 time.',
    },
  ] satisfies SampleInput<IntersectInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as IntersectState | undefined;
    const out = s?.out ?? [];
    return { ok: true, label: `[${out.join(', ')}]` };
  },
};
