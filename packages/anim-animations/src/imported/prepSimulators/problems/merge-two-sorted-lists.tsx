import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder, railItem } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';

interface MergeInput {
  l1: number[];
  l2: number[];
}

interface MergeState {
  l1: number[]; // original list 1 values (left→right chain)
  l2: number[]; // original list 2 values (left→right chain)
  i: number | null; // head pointer into l1 (index of l1 node still to attach), null when exhausted
  j: number | null; // head pointer into l2, null when exhausted
  merged: number[]; // values attached to the result chain so far (after the dummy)
  from: 'l1' | 'l2' | null; // which list the most recent attach came from
  done: boolean;
}

function record({ l1, l2 }: MergeInput): Frame<MergeState>[] {
  const merged: number[] = [];
  let i = 0;
  let j = 0;

  const headI = () => (i < l1.length ? i : null);
  const headJ = () => (j < l2.length ? j : null);

  const { emit, frames } = createPrepRecorder<MergeState>(() => ({
    l1,
    l2,
    i: headI(),
    j: headJ(),
    merged: merged.slice(),
    from: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${l1.length + l2.length}`,
    `Merge two sorted lists: zip them into one sorted chain. We keep a dummy head and a cur pointer, then repeatedly attach the smaller of the two current heads. List 1 = [${l1.join(', ')}], list 2 = [${l2.join(', ')}].`,
    { i: headI(), j: headJ() },
  );

  while (i < l1.length && j < l2.length) {
    emit(
      'COMPARE',
      `${l1[i]!} vs ${l2[j]!}`,
      l1[i]! === l2[j]!
        ? `Both lists still have nodes. Compare the two heads: l1 = ${l1[i]!} and l2 = ${l2[j]!} tie. The strict-less branch attaches l1 only when its value is smaller, so the tie goes to l2.`
        : `Both lists still have nodes. Compare the two heads: l1 = ${l1[i]!} and l2 = ${l2[j]!}; the smaller one is attached next.`,
      { i: headI(), j: headJ() },
    );
    if (l1[i]! < l2[j]!) {
      merged.push(l1[i]!);
      i += 1;
      emit(
        'ATTACH_L1',
        `take ${merged[merged.length - 1]!}`,
        `${merged[merged.length - 1]!} (from l1) is smaller, so attach it to the result and advance l1's head. cur now sits on the node we just appended.`,
        { i: headI(), j: headJ(), from: 'l1' },
      );
    } else {
      merged.push(l2[j]!);
      j += 1;
      emit(
        'ATTACH_L2',
        `take ${merged[merged.length - 1]!}`,
        `l2's head (${merged[merged.length - 1]!}) is smaller or equal, so attach it and advance l2's head. cur moves to the appended node.`,
        { i: headI(), j: headJ(), from: 'l2' },
      );
    }
  }

  if (i < l1.length) {
    const rest = l1.slice(i);
    for (; i < l1.length; i += 1) merged.push(l1[i]!);
    emit(
      'APPEND_REST',
      `+[${rest.join(',')}] from l1`,
      `l2 is exhausted, so the remaining l1 tail [${rest.join(', ')}] is already sorted and no smaller than anything attached. Splice it on in one move (O(1)).`,
      { i: null, j: null, from: 'l1' },
    );
  } else if (j < l2.length) {
    const rest = l2.slice(j);
    for (; j < l2.length; j += 1) merged.push(l2[j]!);
    emit(
      'APPEND_REST',
      `+[${rest.join(',')}] from l2`,
      `l1 is exhausted, so the remaining l2 tail [${rest.join(', ')}] is already sorted and no smaller than anything attached. Splice it on in one move (O(1)).`,
      { i: null, j: null, from: 'l2' },
    );
  }

  emit(
    'DONE',
    `[${merged.join(',')}]`,
    `One list ran out, so the merge is complete. Return dummy.Next — the fully merged sorted chain [${merged.join(', ')}].`,
    { i: null, j: null, from: null, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<MergeState>) {
  const s = frame.state;

  const l1Pointers: ArrayPointer[] = [];
  if (s.i !== null) l1Pointers.push({ i: s.i, label: 'l1', tone: 'accent', place: 'above' });
  const l2Pointers: ArrayPointer[] = [];
  if (s.j !== null) l2Pointers.push({ i: s.j, label: 'l2', tone: 'warn', place: 'above' });

  const l1Tone = (idx: number) =>
    s.i !== null && idx === s.i
      ? 'match'
      : s.i !== null && idx < s.i
        ? 'dead'
        : s.i === null
          ? 'dead'
          : '';
  const l2Tone = (idx: number) =>
    s.j !== null && idx === s.j
      ? 'match'
      : s.j !== null && idx < s.j
        ? 'dead'
        : s.j === null
          ? 'dead'
          : '';

  const headVal = (vals: number[], idx: number | null) =>
    idx !== null && idx >= 0 && idx < vals.length ? String(vals[idx]!) : 'nil';

  const rail = (
    <>
      <RailStack
        label="merged"
        items={s.merged.map((v, idx) =>
          railItem(String(v), s.done ? 'good' : idx === s.merged.length - 1 ? 'accent' : undefined),
        )}
        highlightEnd="bottom"
        topLabel="tail"
      />
      <RailGroup label="heads">
        <RailStat k="l1" v={headVal(s.l1, s.i)} tone={s.i !== null ? 'accent' : undefined} />
        <RailStat k="l2" v={headVal(s.l2, s.j)} tone={s.j !== null ? 'warn' : undefined} />
        <RailStat k="from" v={s.from ?? '—'} />
      </RailGroup>
      {s.done && <RailResult label="merged" value={`[${s.merged.join(', ')}]`} tone="good" />}
    </>
  );

  return (
    <VizStage rail={rail}>
      <ArrayRow values={s.l1} cellTone={l1Tone} pointers={l1Pointers} windowRange={null} />
      <ArrayRow values={s.l2} cellTone={l2Tone} pointers={l2Pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MergeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const headVal = (vals: number[], idx: number | null) =>
    idx !== null && idx >= 0 && idx < vals.length ? vals[idx]! : 'nil';
  return (
    <VizInspector>
      <VizStatRow k="l1 head" v={headVal(s.l1, s.i)} />
      <VizStatRow k="l2 head" v={headVal(s.l2, s.j)} />
      <VizStatRow k="last attached" v={s.from ?? '—'} />
      <VizStatRow k="merged length" v={s.merged.length} />
      <VizStatRow k="merged" v={s.merged.length ? `[${s.merged.join(', ')}]` : '[]'} />
      <VizStatRow k="status" v={s.done ? 'done' : 'merging'} />
    </VizInspector>
  );
}

function isSorted(a: number[]): boolean {
  for (let k = 1; k < a.length; k += 1) if (a[k]! < a[k - 1]!) return false;
  return true;
}

export const manifestId = 'prep-linked-lists-merge-two-sorted-lists';
export const title = 'Merge two sorted lists';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-merge-two-sorted-lists');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'm1', label: '[1,2,4] + [1,3,4]', value: { l1: [1, 2, 4], l2: [1, 3, 4] } },
    { id: 'm2', label: '[1,3,5,7] + [2,4]', value: { l1: [1, 3, 5, 7], l2: [2, 4] } },
    {
      id: 'm3',
      label: '[] + [0] (empty list)',
      value: { l1: [], l2: [0] },
      hint: 'Expected [0]: l1 is empty, so no heads are compared and all of l2 is attached behind the dummy in one splice. Code that reads l1’s head before checking for null crashes here.',
    },
  ] satisfies SampleInput<MergeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MergeState | undefined;
    const merged = s?.merged ?? [];
    const ok = isSorted(merged);
    return { ok, label: `[${merged.join(',')}]` };
  },
};
