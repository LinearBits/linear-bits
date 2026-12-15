import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type Verdict,
} from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { goodCases, intro } from './cases';
import { quiz, codePieces, goSolution } from './practice';
import { TreeBoard } from '@linear-anim/runtime';
import { QueueTape } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizEmpty,
  VizInspector,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

type Op = { kind: 'insert'; value: number } | { kind: 'extract' };

export interface HeapInput {
  ops: Op[];
}

export interface HeapState {
  heap: number[];
  active: number | null;
  compareWith: number | null;
  swap: [number, number] | null;
  op: string;
  size: number;
  extracted: number[]; // values returned by extract-min so far, in order
}

const parent = (i: number) => Math.floor((i - 1) / 2);
const left = (i: number) => 2 * i + 1;
const right = (i: number) => 2 * i + 2;

function record({ ops }: HeapInput): Frame<HeapState>[] {
  const frames: Frame<HeapState>[] = [];
  const heap: number[] = [];
  const extracted: number[] = [];

  const emit = (
    type: string,
    note: string,
    caption: string,
    fields: {
      active?: number | null;
      compareWith?: number | null;
      swap?: [number, number] | null;
      op: string;
    },
    tone?: 'good',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: {
        heap: heap.slice(),
        active: fields.active ?? null,
        compareWith: fields.compareWith ?? null,
        swap: fields.swap ?? null,
        op: fields.op,
        size: heap.length,
        extracted: extracted.slice(),
      },
    });

  emit(
    'INIT',
    'min-heap',
    'Append, then sift up. On extract, put the last leaf at the root and sift down toward the smaller child.',
    { op: 'start' },
  );

  const siftUp = (start: number, opLabel: string) => {
    let i = start;
    while (i > 0) {
      const p = parent(i);
      const cur = heap[i]!;
      const par = heap[p]!;
      emit(
        'SIFTUP',
        `${cur} vs parent ${par}`,
        `Sift-up: compare ${cur} (index ${i}) with its parent ${par} (index ${p}).`,
        { active: i, compareWith: p, op: opLabel },
      );
      if (cur >= par) {
        emit(
          'SIFTUP',
          `${cur} ≥ ${par}`,
          `${cur} ≥ parent ${par}, so the heap property holds — stop sifting up.`,
          { active: i, compareWith: p, op: opLabel },
        );
        return;
      }
      emit(
        'SWAP',
        `swap ${cur} ↔ ${par}`,
        `${cur} < parent ${par}, so swap them to bubble the smaller value up.`,
        { active: i, compareWith: p, swap: [i, p], op: opLabel },
      );
      heap[i] = par;
      heap[p] = cur;
      i = p;
    }
    emit(
      'SIFTUP',
      'reached root',
      start === 0
        ? `${heap[0]!} is the only element, so it is the root and has no parent to compare with.`
        : 'The value reached the root, so the heap property is restored.',
      { active: 0, op: opLabel },
    );
  };

  const siftDown = (start: number, opLabel: string) => {
    let i = start;
    while (true) {
      const l = left(i);
      const r = right(i);
      let smallest = i;
      if (l < heap.length && heap[l]! < heap[smallest]!) smallest = l;
      if (r < heap.length && heap[r]! < heap[smallest]!) smallest = r;
      if (smallest === i) {
        const kids = (l < heap.length ? 1 : 0) + (r < heap.length ? 1 : 0);
        emit(
          'SIFTDOWN',
          `${heap[i]!} settled`,
          kids === 0
            ? `Sift-down: ${heap[i]!} (index ${i}) has no children left, so it has reached a leaf — stop.`
            : kids === 1
              ? `Sift-down: ${heap[i]!} (index ${i}) is ≤ its only child ${heap[l]!} (index ${l}), so the heap property holds — stop.`
              : `Sift-down: ${heap[i]!} (index ${i}) is ≤ both children ${heap[l]!} and ${heap[r]!}, so the heap property holds — stop.`,
          { active: i, op: opLabel },
        );
        return;
      }
      const cur = heap[i]!;
      const child = heap[smallest]!;
      emit(
        'SIFTDOWN',
        `${cur} vs child ${child}`,
        r < heap.length
          ? `Sift-down: the smaller of the children ${heap[l]!} and ${heap[r]!} is ${child} (index ${smallest}); compare it with ${cur} (index ${i}).`
          : `Sift-down: ${cur} (index ${i}) has only one child, ${child} (index ${smallest}); compare them.`,
        { active: i, compareWith: smallest, op: opLabel },
      );
      emit(
        'SWAP',
        `swap ${cur} ↔ ${child}`,
        `${cur} > child ${child}, so swap them: the smaller child moves up and ${cur} sinks one level.`,
        { active: i, compareWith: smallest, swap: [i, smallest], op: opLabel },
      );
      heap[i] = child;
      heap[smallest] = cur;
      i = smallest;
    }
  };

  for (const op of ops) {
    if (op.kind === 'insert') {
      const opLabel = `insert ${op.value}`;
      heap.push(op.value);
      const at = heap.length - 1;
      emit(
        'INSERT',
        `push ${op.value}`,
        `Insert ${op.value} at the end of the array (index ${at}) to keep the tree complete, then sift it up.`,
        { active: at, op: opLabel },
      );
      siftUp(at, opLabel);
    } else {
      const opLabel = 'extract-min';
      if (heap.length === 0) {
        emit(
          'EXTRACT',
          'empty',
          'The heap is empty, so there is no minimum to extract (valid scripts never extract from an empty heap).',
          { op: opLabel },
        );
        continue;
      }
      const min = heap[0]!;
      extracted.push(min);
      emit(
        'EXTRACT',
        `min = ${min}`,
        `Extract-min: the root ${min} (index 0) is the minimum — remove it.`,
        { active: 0, op: opLabel },
      );
      const last = heap.pop() as number;
      if (heap.length === 0) {
        emit(
          'DONE',
          `extracted ${min}`,
          `${min} was the only element: shrinking the array empties the heap, so there is nothing to move to the root or sift down.`,
          { op: opLabel },
        );
        continue;
      }
      heap[0] = last;
      emit(
        'MOVE',
        `root ← ${last}`,
        `Move the last element ${last} to the root to refill the hole, then sift it down.`,
        { active: 0, op: opLabel },
      );
      siftDown(0, opLabel);
      emit(
        'DONE',
        `extracted ${min}`,
        `Removed ${min}; the new root ${heap[0]} is the current minimum.`,
        { op: opLabel },
      );
    }
  }

  emit(
    'DONE',
    `[${extracted.join(', ')}]`,
    `All operations complete. extract-min returned [${extracted.join(', ')}] in order; ${heap.length ? `the heap left behind (level order) is [${heap.join(', ')}]` : 'the heap is now empty'}.`,
    { op: 'done' },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<HeapState>) {
  const s = frame.state;
  const swapped = (i: number) => s.swap != null && (s.swap[0] === i || s.swap[1] === i);
  const done = s.op === 'done';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="op">
            <RailStat k="current" v={s.op} tone="accent" />
            <RailStat k="size" v={s.size} />
            <RailStat k="root (min)" v={s.size ? s.heap[0] : '—'} />
            <RailStat k="extracted" v={`[${s.extracted.join(', ')}]`} />
          </RailGroup>
          {done && (
            <RailResult
              label="final heap"
              value={s.size ? `[${s.heap.join(',')}]` : '∅'}
              tone={s.size ? 'accent' : 'bad'}
            />
          )}
        </>
      }
    >
      <TreeBoard
        tree={s.heap}
        nodeClass={(i) =>
          swapped(i) || s.active === i ? 'team-1' : s.compareWith === i ? 'team-2' : 'team-0'
        }
        activeNode={s.active}
        highlightChild={s.compareWith}
      />
      <QueueTape items={s.heap} label="array (level order) →" />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<HeapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op} />
      <VizStatRow k="size" v={s.size} />
      <VizStatRow k="root (min)" v={s.size ? s.heap[0] : '—'} />
      <VizStatRow k="array" v={s.size ? `[${s.heap.join(', ')}]` : '∅'} />
      <VizStatRow k="extracted" v={`[${s.extracted.join(', ')}]`} />
    </VizInspector>
  );
}


const script1: Op[] = [
  { kind: 'insert', value: 5 },
  { kind: 'insert', value: 3 },
  { kind: 'insert', value: 8 },
  { kind: 'insert', value: 1 },
  { kind: 'insert', value: 4 },
  { kind: 'extract' },
  { kind: 'extract' },
];

const script2: Op[] = [
  { kind: 'insert', value: 9 },
  { kind: 'insert', value: 6 },
  { kind: 'insert', value: 2 },
  { kind: 'insert', value: 7 },
  { kind: 'extract' },
  { kind: 'insert', value: 1 },
  { kind: 'extract' },
];

// After the first extract, 4 sits at the root above 3 and 2: only a sift-down
// that picks the smaller child returns 2 next.
const script3: Op[] = [
  { kind: 'insert', value: 1 },
  { kind: 'insert', value: 4 },
  { kind: 'insert', value: 2 },
  { kind: 'insert', value: 3 },
  { kind: 'extract' },
  { kind: 'extract' },
];

// Extracting the only element empties the heap; equal values then come out one by one.
const script4: Op[] = [
  { kind: 'insert', value: 7 },
  { kind: 'extract' },
  { kind: 'insert', value: 3 },
  { kind: 'insert', value: 3 },
  { kind: 'extract' },
  { kind: 'extract' },
];

const inputs = [
  {
    id: 'script1',
    label: 'insert 5,3,8,1,4 · extract×2',
    hint: 'Returns [1, 3]. 1 climbs past 5 and 3 to the root; after it is extracted, 4 moves to the root and sinks below 3, so the second extract returns 3 and leaves [4, 5, 8].',
    value: { ops: script1 },
  },
  {
    id: 'script2',
    label: 'insert 9,6,2,7 · extract · insert 1 · extract',
    hint: 'Returns [2, 1]. The first extract removes 2 and 9 sinks below the smaller child 6; then 1 climbs to the root, so the second extract returns 1 and leaves [6, 7, 9].',
    value: { ops: script2 },
  },
  {
    id: 'script3',
    label: 'insert 1,4,2,3 · extract×2 · smaller child',
    hint: 'Returns [1, 2]. After 1 leaves, 4 moves to the root above children 3 and 2 and must trade with the smaller one, 2. Trading with the first child that beats it (3) would leave 3 above 2, and the second extract would wrongly return 3.',
    value: { ops: script3 },
  },
  {
    id: 'script4',
    label: 'insert 7 · extract · insert 3,3 · extract×2',
    hint: 'Returns [7, 3, 3]. Extracting the only element must just empty the heap (there is nothing to move to the root); the two equal 3s then come out one after the other.',
    value: { ops: script4 },
  },
];
const verdict = (frames: Frame<HeapState>[]): Verdict => {
  const s = frames[frames.length - 1]?.state;
  return s ? { ok: true, label: `[${s.extracted.join(', ')}]` } : { ok: false, label: 'no frames' };
};
const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, intro, goodLabel: 'heap ops' },
    simulateQuestion: 'Which heap index swaps next?',
  },
});

export const heapOperationsPlugin = definePlugin<HeapInput, HeapState>({
  meta: {
    id: 'heap-operations',
    title: 'Heap Operations',
    difficulty: 'Medium',
    tags: ['heap', 'tree', 'priority-queue'],
    summary:
      'Binary min-heap insert and extract-min on a complete tree, showing sift-up and sift-down step by step.',
    timeComplexity: 'O(log n) per insert/extract',
    spaceComplexity: 'O(n)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
});
