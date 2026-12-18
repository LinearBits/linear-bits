import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { ArrayRow } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailStack,
  RailResult,
} from '@linear-anim/runtime';
import { minHeapPop, minHeapPush } from '@linear-anim/runtime';

interface KthStreamInput {
  k: number;
  init: number[];
  stream: number[];
}

interface KthStreamState {
  k: number;
  heap: number[];
  added: number | null;
  popped: number | null;
  kth: number | null;
  answers: number[];
  done: boolean;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

function record({ k, init, stream }: KthStreamInput): Frame<KthStreamState>[] {
  let heap: number[] = [];
  const answers: number[] = [];
  const heapDisplay = () => [...heap].sort((a, b) => a - b);

  const { emit, frames } = createPrepRecorder<KthStreamState>(() => ({
    k,
    heap: heapDisplay(),
    added: null,
    popped: null,
    kth: null,
    answers: answers.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    'A min-heap stores only the k largest values seen so far. Its root is the kth largest.',
    {},
  );

  for (const v of init) {
    heap = minHeapPush(heap, v);
    emit('PUSH', `push ${v}`, `Constructor: push init value ${v} into the min-heap.`, {
      added: v,
      heap: heapDisplay(),
    });
    if (heap.length > k) {
      let popped: number;
      [heap, popped] = minHeapPop(heap);
      emit(
        'TRIM',
        `popMin ${popped}`,
        `Heap size ${heap.length + 1} > k=${k} — popMin removes ${popped}, too small to be among the ${k} largest.`,
        { added: v, popped, heap: heapDisplay() },
      );
    }
  }

  for (const v of stream) {
    heap = minHeapPush(heap, v);
    emit('ADD', `push ${v}`, `add(${v}): push ${v} into the min-heap.`, {
      added: v,
      heap: heapDisplay(),
    });
    let popped: number | null = null;
    if (heap.length > k) {
      [heap, popped] = minHeapPop(heap);
      emit(
        'TRIM',
        `popMin ${popped}`,
        `Size ${k + 1} > k — popMin ${popped}. The heap again holds the ${k} largest values seen.`,
        { added: v, popped, heap: heapDisplay() },
      );
    }
    const kth = heap[0]!;
    answers.push(kth!);
    emit(
      'KTH',
      `kth=${kth}`,
      `Return heap[0] = ${kth} — the ${ordinal(k)} largest value after adding ${v}.`,
      { added: v, popped, kth, answers: answers.slice(), heap: heapDisplay() },
      'good',
    );
  }

  emit(
    'DONE',
    answers.length ? `last=${answers[answers.length - 1]!}` : 'empty',
    `Stream complete. add() returned the ${ordinal(k)} largest each time: [${answers.join(', ')}].`,
    { kth: answers[answers.length - 1]! ?? null, answers: answers.slice(), done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<KthStreamState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="k" v={s.k} />
        <RailStat k="added" v={s.added ?? '—'} tone={s.added !== null ? 'accent' : undefined} />
        <RailStat k="popped" v={s.popped ?? '—'} tone={s.popped !== null ? 'bad' : undefined} />
      </RailGroup>
      <RailStack label="answers" items={s.answers.map(String)} />
      {(s.kth !== null || s.done) && (
        <RailResult label="kth largest" value={s.kth ?? '—'} tone={s.done ? 'good' : 'accent'} />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <ArrayRow
        values={s.heap.length ? s.heap.map(String) : ['—']}
        cellTone={(i) => (i === 0 ? 'match' : 'found')}
        pointers={s.heap.length ? [{ i: 0, label: 'root', tone: 'accent', place: 'above' }] : []}
        windowRange={null}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<KthStreamState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="heap size" v={s.heap.length} />
      <VizStatRow k="heap root" v={s.heap[0]! ?? '—'} />
      <VizStatRow k="added" v={s.added ?? '—'} />
      <VizStatRow k="kth" v={s.kth ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-find-kth-largest-in-stream';
export const title = 'Find Kth largest in stream';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'k is 3, the initial values are 4 and 5, and the stream is 8, 2, 9. What does add return?',
    choices: [
      { label: '[4, 4, 5]. The root stays 4 after 2, then becomes 5 after 9', correct: true },
      { label: '[8, 8, 9]. The largest value seen so far is the answer' },
      { label: '[4, 2, 2]. The newest value replaces the root' },
      { label: '[5, 5, 8]. The initial list is sorted and its last value is the answer' },
    ],
    explain: 'The three largest after 8 are 4, 5, and 8. 2 is smaller than 4, and 9 replaces 4.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The heap is 4, 5, 8, and the next value is 9. What is returned?',
    choices: [
      { label: '5. 9 enters and 4 leaves, so the heap is 5, 8, 9', correct: true },
      { label: '4. A larger arrival does not enter a full heap' },
      { label: '9. The newest value becomes the answer' },
      { label: '8. The largest stored value makes room for the arrival' },
    ],
    explain: '9 is larger than the root, so it enters and the smallest stored value leaves.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '8 has been added. What stays true?',
    choices: [
      {
        label: 'Min-heap holds [4, 5, 8]; root 4 is the 3rd largest value seen so far',
        correct: true,
      },
      { label: 'The heap stores 4 and 5 only. Later values never join the initial ones' },
      { label: 'The heap stores every value so far. It grows with the stream' },
      { label: 'The root is 8. The largest value sits at the root' },
    ],
    explain:
      'Among the three largest, the smallest is the 3rd largest, and that value is the root.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'k is 2, the initial values are 5, 6, and 7, and the stream is 1, 8. What does add return?',
    choices: [
      { label: '[6, 7]. The heap starts as 6 and 7, and 8 evicts 6', correct: true },
      { label: '[5, 5]. The first initial value stays the root' },
      { label: '[7, 8]. The largest stored value is the kth largest' },
      { label: '[1, 1]. The stream replaces the initial heap' },
    ],
    explain:
      '5 is the smallest of the three initial values, so it is removed before add is called.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each add pushes once into a heap of size k and pops at most once. What is the cost?',
    choices: [
      { label: 'O(n log k) time and O(k) space', correct: true },
      { label: 'O(n log n) time and O(n) space — re-sort the full stream on every add' },
      { label: 'O(n) time and O(k) space — every arrival is stored and the root is read' },
      { label: 'O(n log n) time and O(1) space — the heap is rebuilt from scratch' },
    ],
    explain: 'The heap never grows past k, and each push or pop costs log k.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'kts1',
      label: 'k=3, init=[4,5], stream=[8,2,9]',
      value: { k: 3, init: [4, 5], stream: [8, 2, 9] },
    },
    {
      id: 'kts2',
      label: 'k=2, init=[3], stream=[1,4,1,5]',
      value: { k: 2, init: [3], stream: [1, 4, 1, 5] },
    },
    {
      id: 'kts3',
      label: 'k=2, init=[5,6,7], stream=[1,8]',
      hint: 'Expect [6, 7]: init holds more than k values, so it is trimmed to its 2 largest (6, 7) first; add(1) returns 6, and add(8) evicts 6 and returns 7.',
      value: { k: 2, init: [5, 6, 7], stream: [1, 8] },
    },
  ] satisfies SampleInput<KthStreamInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KthStreamState | undefined;
    if (!s?.done) return { ok: false, label: 'incomplete' };
    return {
      ok: true,
      label: `[${s.answers.join(', ')}]`,
    };
  },
};
