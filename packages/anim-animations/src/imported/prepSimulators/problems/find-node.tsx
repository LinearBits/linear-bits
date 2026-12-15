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

interface FindNodeInput {
  list: number[];
  val: number;
}

interface FindNodeState {
  list: number[];
  val: number;
  // index of the node the walking pointer is on; null = past the end. The Go
  // code reuses its `head` parameter as this pointer; the board calls it cur so
  // the list's real head keeps its own label.
  cur: number | null;
  found: number | null; // index where the value matched
  done: boolean;
}

function record({ list, val }: FindNodeInput): Frame<FindNodeState>[] {
  const { emit, frames } = createPrepRecorder<FindNodeState>(() => ({
    list,
    val,
    cur: null,
    found: null,
    done: false,
  }));

  emit(
    'INIT',
    `val=${val}`,
    `Find node: walk the linked list from the head, one node at a time, and return the first node whose value equals ${val}. The code reuses its head parameter as the walking pointer — the board calls it cur so the list's head stays labelled. A single linear scan — O(n) time, O(1) space.`,
    { cur: list.length > 0 ? 0 : null },
  );

  for (let cur = 0; cur < list.length; cur++) {
    const v = list[cur]!;
    emit(
      'VISIT',
      `node[${cur}]=${v}`,
      `cur points at the node holding ${v}. Compare its value to the target: is ${v} == ${val}?`,
      { cur },
    );

    if (v === val) {
      emit(
        'FOUND',
        `match @${cur}`,
        `Match — the node at position ${cur} holds ${v}, which equals ${val}. Return this node.`,
        { cur, found: cur, done: true },
        'good',
      );
      return frames;
    }

    const next = cur + 1 < list.length ? cur + 1 : null;
    emit(
      'ADVANCE',
      `head = head.Next`,
      `${v} != ${val}, so this is not the node. Advance: head = head.Next (cur on the board) moves to ${next !== null ? `the next node, ${list[next]!}` : 'nil — there is no next node'}.`,
      { cur: next },
    );
  }

  emit(
    'DONE',
    'nil',
    `cur walked off the end of the list (head == nil in the code) without finding ${val}. No matching node exists, so return nil.`,
    { cur: null, done: true },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FindNodeState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  // `head` is fixed on the first node; the walking pointer has its own label.
  if (s.list.length > 0) pointers.push({ i: 0, label: 'head', tone: 'good', place: 'above' });
  if (s.cur !== null) {
    pointers.push({
      i: s.cur,
      label: s.found !== null ? 'cur = found' : 'cur',
      tone: s.found !== null ? 'good' : 'accent',
      place: 'below',
    });
  }

  const tone = (i: number) => (s.found === i ? 'found' : s.cur === i ? 'mid' : '');
  const chain = s.list.map((v) => String(v)).join(' → ');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        target val = <span className="font-mono text-ink">{s.val}</span>
        {' · '}cur ={' '}
        <span className="font-mono text-ink">{s.cur !== null ? s.list[s.cur]! : 'nil'}</span>
      </div>
      {s.list.length > 0 && (
        <ArrayRow values={s.list} cellTone={tone} pointers={pointers} windowRange={null} />
      )}
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {chain ? `${chain} → nil` : 'empty list: head = nil'}
      </div>
      {s.done && (
        <div
          className={cn(
            'mt-1 font-mono',
            vizText.base,
            s.found !== null ? 'text-good' : 'text-bad',
          )}
        >
          → {s.found !== null ? `node[${s.found}] = ${s.list[s.found]!}` : 'nil'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FindNodeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="val (target)" v={s.val} />
      <VizStatRow k="cur (index)" v={s.cur ?? 'nil'} />
      <VizStatRow k="cur.Val" v={s.cur !== null ? s.list[s.cur]! : '—'} />
      <VizStatRow k="result" v={s.found !== null ? `node[${s.found}]` : s.done ? 'nil' : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-find-node';
export const title = 'Find node';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-find-node');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'fn1', label: '[3,1,4,1,5] find 4', value: { list: [3, 1, 4, 1, 5], val: 4 } },
    { id: 'fn2', label: '[2,7,8] find 9', value: { list: [2, 7, 8], val: 9 } },
    {
      id: 'fn3',
      label: '[3,1,4,1,5] find 1',
      value: { list: [3, 1, 4, 1, 5], val: 1 },
      hint: 'Returns the node at index 1 (the list reads 1, 4, 1, 5 from there): 1 appears twice and the first occurrence wins.',
    },
    {
      id: 'fn4',
      label: '[2,7,8] find 8',
      value: { list: [2, 7, 8], val: 8 },
      hint: 'Returns the tail node 8. The last node must be compared too, so loop while head != nil, not while head.next != nil.',
    },
  ] satisfies SampleInput<FindNodeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FindNodeState | undefined;
    return s && s.found !== null
      ? { ok: true, label: `node[${s.found}] = ${s.list[s.found]!}` }
      : { ok: true, label: 'nil' };
  },
};
