import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface InsertInput {
  // The circular list as a flat array of values in list order, starting at head.
  // The last element links back to the first (the wrap-around point).
  list: number[];
  insertVal: number;
}

interface InsertState {
  chain: number[]; // the (possibly grown) list values in order
  insertVal: number;
  prev: number | null; // index of `prev` node in chain
  cur: number | null; // index of `cur` node in chain
  reason: string; // which case fired ('' until decided)
  inserted: number | null; // index where the new value landed in chain (after insert)
  done: boolean;
}

function record({ list, insertVal }: InsertInput): Frame<InsertState>[] {
  const { emit, frames } = createPrepRecorder<InsertState>(() => ({
    chain: list,
    insertVal,
    prev: null,
    cur: null,
    reason: '',
    inserted: null,
    done: false,
  }));

  // Empty-list case: the new node points to itself.
  if (list.length === 0) {
    emit(
      'EMPTY',
      'self-loop',
      `The list is empty, so the new node ${insertVal} becomes the whole list and links to itself, forming a one-node circle.`,
      { chain: [insertVal], inserted: 0, done: true },
      'good',
    );
    return frames;
  }

  const n = list.length;
  emit(
    'INIT',
    `insert ${insertVal}`,
    `Insert ${insertVal} into the sorted circular list. Walk pairs (prev, cur) starting at head until we find the gap where ${insertVal} fits. prev = head (index 0), cur = the next node.`,
    { prev: 0, cur: 1 % n },
  );

  let prev = 0;
  let cur = 1 % n;
  const head = 0;

  // Helper: insert between prev and cur, splicing the new value into the array.
  const spliceAt = (prevIdx: number): { chain: number[]; insertedAt: number } => {
    const chain = list.slice();
    const at = prevIdx + 1; // new node sits right after prev in list order
    chain.splice(at, 0, insertVal);
    return { chain, insertedAt: at };
  };

  // Mirror the Go `for {}` loop exactly.
  while (true) {
    const pv = list[prev]!;
    const cv = list[cur]!;

    // Case 1: normal sorted range — prev <= insertVal <= cur.
    if (pv! <= insertVal && insertVal <= cv!) {
      emit(
        'CASE1',
        `${pv} ≤ ${insertVal} ≤ ${cv}`,
        `Case 1 (normal range): prev=${pv} ≤ ${insertVal} ≤ cur=${cv}, so ${insertVal} fits in this ascending gap. Stop and splice it between them.`,
        { prev, cur, reason: 'normal range' },
        'good',
      );
      const { chain, insertedAt } = spliceAt(prev);
      emit(
        'INSERT',
        `between ${pv} and ${cv}`,
        `Splice the new node between ${pv} and ${cur === head ? '(head) ' : ''}${cv}: prev.Next = node, node.Next = cur. The list stays sorted.`,
        { chain, inserted: insertedAt, prev, cur, reason: 'normal range', done: true },
        'good',
      );
      return frames;
    }

    // Case 2: wrap-around point — prev > cur is the max→min boundary.
    if (pv! > cv!) {
      emit(
        'WRAP',
        `${pv} > ${cv}`,
        `prev=${pv} > cur=${cv}: this is the wrap-around point (largest value links back to smallest). A new max or new min belongs right here.`,
        { prev, cur, reason: 'wrap-around' },
      );
      if (insertVal >= pv! || insertVal <= cv!) {
        emit(
          'CASE2',
          `${insertVal} is new ${insertVal >= pv! ? 'max' : 'min'}`,
          `Case 2: ${insertVal} ${insertVal >= pv! ? `≥ ${pv} (new maximum)` : `≤ ${cv} (new minimum)`}, so it belongs at the wrap boundary. Stop and splice it here.`,
          { prev, cur, reason: 'wrap-around' },
          'good',
        );
        const { chain, insertedAt } = spliceAt(prev);
        emit(
          'INSERT',
          `at wrap point`,
          `Splice the new node at the boundary between ${pv} and ${cv}: prev.Next = node, node.Next = cur.`,
          { chain, inserted: insertedAt, prev, cur, reason: 'wrap-around', done: true },
          'good',
        );
        return frames;
      }
    }

    // Advance: prev, cur = cur, cur.Next.
    const nextCur = (cur + 1) % n;
    emit(
      'ADVANCE',
      `prev→${list[cur]!}, cur→${list[nextCur]!}`,
      `${insertVal} does not fit between ${pv} and ${cv}. Step forward: prev = ${list[cur]!}, cur = ${list[nextCur]!}.`,
      { prev: cur, cur: nextCur, reason: '' },
    );
    prev = cur;
    cur = nextCur;

    // Case 3: full loop with no gap found (all values equal) — insert anywhere.
    if (prev === head) {
      emit(
        'CASE3',
        'full loop',
        `prev came back to the head — we circled the whole list without finding a gap (every value is equal). Insert ${insertVal} anywhere; here, right after the head.`,
        { prev, cur, reason: 'full loop' },
      );
      const { chain, insertedAt } = spliceAt(prev);
      emit(
        'INSERT',
        `anywhere`,
        `Splice the new node between ${list[prev]!} and ${list[cur]!}: prev.Next = node, node.Next = cur. With every value equal, any gap keeps the circle sorted.`,
        { chain, inserted: insertedAt, prev, cur, reason: 'full loop', done: true },
        'good',
      );
      return frames;
    }
  }
}

function View({ frame }: PluginViewProps<InsertState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.prev !== null && !s.done)
    pointers.push({ i: s.prev, label: 'prev', tone: 'warn', place: 'above' });
  if (s.cur !== null && !s.done)
    pointers.push({ i: s.cur, label: 'cur', tone: 'accent', place: 'above' });
  if (s.inserted !== null)
    pointers.push({ i: s.inserted, label: 'new', tone: 'good', place: 'below' });

  const tone = (i: number) => {
    if (s.inserted === i) return 'found';
    if (!s.done && (s.prev === i || s.cur === i)) return 'match';
    return '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        insertVal = <span className="font-mono text-ink">{s.insertVal}</span>
        {s.reason && (
          <>
            {' · '}case = <span className="font-mono text-ink">{s.reason}</span>
          </>
        )}
      </div>
      <ArrayRow values={s.chain} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {s.chain.join(' → ')}
        {s.chain.length > 0 ? ' →↺' : '∅'}
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ [{s.chain.join(', ')}]</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<InsertState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="insertVal" v={s.insertVal} />
      <VizStatRow
        k="prev"
        v={s.prev !== null && !s.done ? `${s.chain[s.prev]!} (i=${s.prev})` : '—'}
      />
      <VizStatRow
        k="cur"
        v={s.cur !== null && !s.done ? `${s.chain[s.cur]!} (i=${s.cur})` : '—'}
      />
      <VizStatRow k="case" v={s.reason || '…'} />
      <VizStatRow k="len" v={s.chain.length} />
      <VizStatRow k="result" v={s.done ? `[${s.chain.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-insert-into-a-sorted-circular-linked-list';
export const title = 'Insert into a Sorted Circular Linked List';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-insert-into-a-sorted-circular-linked-list');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ic1', label: '[3,4,1] insert 2', value: { list: [3, 4, 1], insertVal: 2 } },
    { id: 'ic2', label: '[1,3,5] insert 0', value: { list: [1, 3, 5], insertVal: 0 } },
    {
      id: 'ic3',
      label: '[5,5,1,3] insert 6',
      value: { list: [5, 5, 1, 3], insertVal: 6 },
      hint: 'Expected [5, 5, 6, 1, 3]: 6 is a new maximum, so it goes on the wrap edge that leaves the last 5 (5 → 1). Splicing it after the first 5 gives 5 → 6 → 5, which is no longer sorted.',
    },
    {
      id: 'ic4',
      label: '[7] insert 4',
      value: { list: [7], insertVal: 4 },
      hint: 'Expected [7, 4]: the only pair is 7 → 7, which neither brackets 4 nor runs downhill, so the walk must stop after one full lap and splice 4 beside the head — without a lap check it never ends.',
    },
  ] satisfies SampleInput<InsertInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as InsertState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    return { ok: true, label: `[${s.chain.join(', ')}]` };
  },
};
