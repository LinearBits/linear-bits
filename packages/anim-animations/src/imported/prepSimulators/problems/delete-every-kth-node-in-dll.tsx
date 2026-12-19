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
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface DeleteKthInput {
  values: number[];
  k: number;
}

interface DeleteKthState {
  k: number;
  /** Original node values, left→right. The chain never changes length here;
   * deleted slots are tracked separately so the board stays aligned. */
  values: number[];
  /** Indices that have been unlinked from the list. */
  deleted: number[];
  /** Index of the node the cursor (`cur`) sits on, or null. */
  cur: number | null;
  /** running step counter (1..k); resets to 0 right after a delete. */
  step: number | null;
  /** count of total nodes (set after the counting pass). */
  total: number | null;
  done: boolean;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

function record({ values, k }: DeleteKthInput): Frame<DeleteKthState>[] {
  const deleted = new Set<number>();

  const { emit, frames } = createPrepRecorder<DeleteKthState>(() => ({
    k,
    values,
    deleted: [...deleted],
    cur: null,
    step: null,
    total: null,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    'When the count reaches k, unlink that node on both sides and reset the count.',
    {},
  );

  // Counting pass — mirrors the Go solution's first loop.
  const total = values.length;
  emit(
    'COUNT',
    `n=${total}`,
    `First pass counts the nodes: n = ${total}. The Go solution does this so it can bail out early if k > n (then nothing is deleted).`,
    { total },
  );

  if (k <= 0 || k > total) {
    emit(
      'SKIP',
      'no-op',
      `k = ${k} is not a valid deletion stride for a list of ${total} nodes (need 1 ≤ k ≤ ${total}), so the list is returned unchanged.`,
      { total, done: true },
      'bad',
    );
    return frames;
  }

  // Walk pass — step++ each node; on step==k unlink and reset.
  let step = 0;
  for (let i = 0; i < total; i++) {
    step++;
    if (step === k) {
      emit(
        'HIT',
        `step==${k}`,
        `Node ${i} (value ${values[i]!}) is the ${ordinal(k)} node counted since the start or the last deletion, so it is the one to delete: step reached k = ${k}.`,
        { cur: i, step, total },
      );
      const hasPrev = [...Array(i).keys()].some((j) => !deleted.has(j));
      const hasNext = i < total - 1;
      deleted.add(i);
      step = 0;
      const splice =
        hasPrev && hasNext
          ? 'set prev.next = next and next.prev = prev so it is bypassed on both sides of the DLL'
          : hasNext
            ? 'it is the current head, so head = next and next.prev = null'
            : hasPrev
              ? 'it is the tail, so only prev.next = null — there is no next whose prev could be set'
              : 'it is the only node left, so head becomes null';
      emit(
        'DELETE',
        `unlink ${values[i]!}`,
        `Unlink node ${i}: ${splice}. Reset step to 0 and continue from the next node.`,
        { cur: i, step, total },
        'good',
      );
    } else {
      emit(
        'WALK',
        `step ${step}`,
        `Node ${i} (value ${values[i]!}) is kept — it is only #${step} since the last reset (need ${k}). Advance the cursor.`,
        { cur: i, step, total },
      );
    }
  }

  const survivors = values.filter((_, i) => !deleted.has(i));
  emit(
    'DONE',
    survivors.length ? survivors.join(' ⇄ ') : 'empty',
    survivors.length
      ? `Walk complete. Every ${ordinal(k)} node is gone, so the surviving list is [${survivors.join(', ')}].`
      : `Walk complete. k = ${k} removed every node, so the list is empty and the head is null.`,
    { total, done: true, cur: null, step: null },
    'good',
  );
  return frames;
}

function survivorsOf(values: number[], deleted: number[]): number[] {
  const set = new Set(deleted);
  return values.filter((_, i) => !set.has(i));
}

function View({ frame }: PluginViewProps<DeleteKthState>) {
  const s = frame.state;
  const deleted = new Set(s.deleted);
  const pointers: ArrayPointer[] = [];
  if (s.cur !== null) {
    pointers.push({ i: s.cur, label: 'cur', tone: 'accent', place: 'above' });
  }
  const tone = (i: number) => {
    if (deleted.has(i)) return 'dead';
    if (s.cur === i) return 'match';
    return '';
  };
  const survivors = survivorsOf(s.values, s.deleted);
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        k = <span className="font-mono text-ink">{s.k}</span>
        {s.step !== null && (
          <>
            {' · '}step = <span className="font-mono text-ink">{s.step}</span>
            {' / '}
            {s.k}
          </>
        )}
      </div>
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-2 font-mono', vizText.sm, 'text-ink2')}>
        list: {survivors.length ? survivors.join(' ⇄ ') : '∅'}
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → [{survivors.join(', ')}]
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DeleteKthState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const survivors = survivorsOf(s.values, s.deleted);
  return (
    <VizInspector>
      <VizStatRow k="k (stride)" v={s.k} />
      <VizStatRow k="n (nodes)" v={s.total ?? '—'} />
      <VizStatRow k="cur index" v={s.cur ?? '—'} />
      <VizStatRow k="cur value" v={s.cur !== null ? s.values[s.cur]! : '—'} />
      <VizStatRow k="step" v={s.step !== null ? `${s.step} / ${s.k}` : '—'} />
      <VizStatRow k="deleted" v={s.deleted.length} />
      <VizStatRow k="survivors" v={`[${survivors.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-delete-every-kth-node-in-dll';
export const title = 'Delete every Kth node in DLL';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The list is [1,2,3,4,5,6] and k is 2. Which nodes survive?',
    choices: [
      { label: '[1, 3, 5]. The unlinked values are 2, 4, and 6', correct: true },
      { label: '[2, 4, 6]. The count deletes the nodes it keeps' },
      { label: '[1, 2, 3, 4, 5, 6]. k=2 never lands on a node' },
      { label: '[1, 3]. The walk stops at the first deletion' },
    ],
    explain:
      'Count 1 keeps 1, count 2 unlinks 2, and the count resets. The same pair repeats for 3 then 4, and 5 then 6.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '2 is gone, the count is 0, and the cursor is on 3. What happens next?',
    choices: [
      { label: 'Keep 3 at count 1. Unlink 4, so 3 next is 5 and 5 prev is 3', correct: true },
      { label: 'Unlink 3 next. The count does not reset' },
      { label: 'Unlink 5. The stride is measured from the new head' },
      { label: 'Stop. One deletion finishes the walk' },
    ],
    explain:
      '3 is the first node after the reset, so it is kept. 4 is the second, so both of its neighbor links skip it.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after 2 is unlinked from [1,2,3,4,5,6] with k=2, what do the neighbors say?',
    choices: [
      { label: '1 next is 3, 3 prev is 1, and the count is 0', correct: true },
      { label: '3 prev still points at 2, because only the forward link is rewritten' },
      { label: 'The count stays 2 after the deletion' },
      { label: '1 is the tail, and the rest of the list is dropped' },
    ],
    explain:
      'A doubly linked deletion rewrites the neighbor on each side. The count resets so the next node starts at 1.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The list is [10,20,30,40,50,60,70], k is 3, and the count restarts at the head after each deletion. What is missed?',
    choices: [
      {
        label: 'The survivors are [10, 20, 40, 50, 70]. Only 30 and 60 are removed',
        correct: true,
      },
      { label: '50 is also removed, and that restart is the right rule' },
      { label: 'Nothing is removed, because k=3 never lands on a node' },
      { label: 'The list becomes empty, because every node is a kth node' },
    ],
    explain:
      'The count resets at the deletion and continues forward. Restarting at the head after removing 30 makes the next hit 50.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each node is visited once, and the unlinking uses the two neighbor links. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n²) time and O(1) space — the walk restarts after every deletion' },
      { label: 'O(n) time and O(n) space — the survivors are stored in a second list' },
      { label: 'O(1) time and O(1) space — only the head is checked' },
    ],
    explain: 'One forward pass is enough. The extra state is the count and the two neighbor links.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'dk1', label: '[1,2,3,4,5,6] k=2', value: { values: [1, 2, 3, 4, 5, 6], k: 2 } },
    {
      id: 'dk2',
      label: '[10,20,30,40,50,60,70] k=3',
      value: { values: [10, 20, 30, 40, 50, 60, 70], k: 3 },
    },
    {
      id: 'dk3',
      label: '[1,2,3] k=1',
      value: { values: [1, 2, 3], k: 1 },
      hint: 'Returns an empty list (null): with k = 1 every node is deleted, including each new head, so the head reference has to move every time.',
    },
  ] satisfies SampleInput<DeleteKthInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DeleteKthState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const survivors = survivorsOf(s.values, s.deleted);
    return { ok: true, label: `[${survivors.join(', ')}]` };
  },
};
