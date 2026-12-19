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
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailResult,
  vizText,
} from '@linear-anim/runtime';

interface PrintFromEndInput {
  values: number[];
}

type Phase = 'init' | 'descend' | 'base' | 'unwind' | 'done';

interface PrintFromEndState {
  values: number[]; // the linked list node values, head → tail
  cur: number | null; // index of the node printFromEnd is currently called on
  stack: number[]; // indices of nodes whose recursive call is still open (deepest last)
  out: number[]; // output array as it is being built up on the unwind
  phase: Phase;
  done: boolean;
}

function record({ values }: PrintFromEndInput): Frame<PrintFromEndState>[] {
  const stack: number[] = [];
  const out: number[] = [];

  const { emit, frames } = createPrepRecorder<PrintFromEndState>(() => ({
    values,
    cur: null,
    stack: stack.slice(),
    out: out.slice(),
    phase: 'descend',
    done: false,
  }));

  emit(
    'INIT',
    `n=${values.length}`,
    `Print from end: recurse all the way to the tail first, then append each value as the call stack unwinds. out = rec(next); out = append(out, head.Val). The result lists the values back-to-front.`,
    { phase: 'init' },
  );

  // Faithful recursion: printFromEnd(head) = append(printFromEnd(head.Next), head.Val).
  // We model nodes as indices into `values`; head.Next of the last node is nil.
  function printFromEnd(i: number): void {
    if (i >= values.length) {
      // head == nil → return nil (empty output)
      emit(
        'BASE',
        'nil → []',
        `We have walked past the tail (head == nil), so this deepest call returns an empty list. Now every open call unwinds, appending its own value.`,
        { cur: null, phase: 'base' },
      );
      return;
    }

    stack.push(i);
    emit(
      'DESCEND',
      `rec(node ${i})`,
      `Call printFromEnd on node ${i} (value ${values[i]!}). The node is not nil, so before appending anything it recurses into the next node — node ${i} waits on the stack until the deeper call returns.`,
      { cur: i, phase: 'descend' },
    );

    printFromEnd(i + 1);

    // Unwind: out = append(out, head.Val)
    out.push(values[i]!);
    stack.pop();
    emit(
      'UNWIND',
      `append ${values[i]!}`,
      `The deeper call returned, so node ${i}'s call resumes and appends its value ${values[i]!} to the output. Because the tail finished first, values come out in reverse order.`,
      { cur: i, phase: 'unwind' },
    );
  }

  if (values.length === 0) {
    emit(
      'BASE',
      'nil → []',
      `The list is empty (head == nil), so there is nothing to print — the result is the empty list.`,
      { cur: null, phase: 'base' },
    );
  } else {
    printFromEnd(0);
  }

  emit(
    'DONE',
    `[${out.join(', ')}]`,
    `All calls have unwound. The output is the node values reversed: [${out.join(', ')}].`,
    { cur: null, phase: 'done', done: true },
    'good',
  );

  return frames;
}

function View({ frame, compact }: PluginViewProps<PrintFromEndState>) {
  const s = frame.state;
  const onStack = new Set(s.stack);
  const pointers: ArrayPointer[] = [];
  if (s.cur !== null) {
    pointers.push({
      i: s.cur,
      label: s.phase === 'unwind' ? 'append' : 'cur',
      tone: s.phase === 'unwind' ? 'good' : 'accent',
      place: 'above',
    });
  }
  const tone = (i: number) => {
    if (s.cur === i && s.phase === 'unwind') return 'found';
    if (s.cur === i) return 'match';
    if (onStack.has(i)) return 'in-window';
    return '';
  };
  const chain = s.values.length ? s.values.join(' → ') + ' → nil' : 'nil';
  const stackItems = s.stack.map((i, pos) => ({
    label: s.values[i] ?? i,
    ...(pos === s.stack.length - 1
      ? { tone: (s.phase === 'unwind' ? 'good' : 'accent') as 'accent' | 'good' }
      : {}),
  }));
  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="call stack" items={stackItems} topLabel="top" />
          {s.out.length > 0 && (
            <RailResult
              label="out"
              value={`[${s.out.join(', ')}]`}
              tone={s.done ? 'good' : 'accent'}
            />
          )}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        list: <span className="font-mono text-ink">{chain}</span>
      </div>
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PrintFromEndState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (nodes)" v={s.values.length} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="cur node" v={s.cur ?? '—'} />
      <VizStatRow k="cur val" v={s.cur !== null ? s.values[s.cur]! : '—'} />
      <VizStatRow k="stack depth" v={s.stack.length} />
      <VizStatRow k="out" v={`[${s.out.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-print-from-end';
export const title = 'Print from end';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-print-from-end');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'pfe1', label: '1 → 2 → 3 → 4', value: { values: [1, 2, 3, 4] } },
    { id: 'pfe2', label: '5 → 9 → 2', value: { values: [5, 9, 2] } },
    {
      id: 'pfe3',
      label: 'empty list',
      value: { values: [] },
      hint: 'Expected []: head is null, so the base case returns an empty list at once and nothing is appended. Code that reads head.val before the null check crashes here.',
    },
  ] satisfies SampleInput<PrintFromEndInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PrintFromEndState | undefined;
    return s ? { ok: true, label: `[${s.out.join(', ')}]` } : { ok: false, label: 'no output' };
  },
};
