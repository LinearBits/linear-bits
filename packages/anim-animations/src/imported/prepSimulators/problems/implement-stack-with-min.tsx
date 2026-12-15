import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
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

type OpKind = 'push' | 'pop' | 'min';

interface MinStackOp {
  kind: OpKind;
  /** Only present for push ops. */
  val?: number;
}

interface MinStackInput {
  ops: MinStackOp[];
}

interface MinStackState {
  /** Values bottom -> top (top is last). */
  vals: number[];
  /** Parallel running-min stack, mins[i]! = min of vals[0..i]!. */
  mins: number[];
  /** Index of the cell touched this frame (top), or null. */
  active: number | null;
  /** Last op as a label, e.g. "push 3" / "pop" / "min". */
  op: string;
  /** Value returned by the op this frame (pop/min), or null. */
  out: number | null;
  /** Every pop/min result so far, in call order. */
  outputs: number[];
  done: boolean;
}

function record({ ops }: MinStackInput): Frame<MinStackState>[] {
  const vals: number[] = [];
  const mins: number[] = [];
  const outputs: number[] = [];

  const { emit, frames } = createPrepRecorder<MinStackState>(() => ({
    vals: vals.slice(),
    mins: mins.slice(),
    active: null,
    op: '',
    out: null,
    outputs: outputs.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty stack',
    `MinStack stores a running minimum with every value: each cell holds its value and the smallest value at or below it (the min row), so push, pop, and Min are all O(1).`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'push') {
      const val = o.val ?? 0;
      // m := val; if top exists and top.min < m, m = top.min
      const topMin = mins.length > 0 ? mins[mins.length - 1]! : null;
      const m = topMin !== null && topMin! < val ? topMin : val;
      vals.push(val);
      mins.push(m!);
      const reason =
        topMin === null
          ? `the stack was empty, so its running-min is just ${val}`
          : topMin! < val
            ? `min(${val}, previous-min ${topMin}) = ${topMin}`
            : `min(${val}, previous-min ${topMin}) = ${val}`;
      emit(
        'PUSH',
        `push ${val}`,
        `Push ${val}. The new cell stores value ${val} and running-min = ${m}, because ${reason}. Min() can now read this top cell in O(1).`,
        { active: vals.length - 1, op: `push ${val}` },
      );
    } else if (o.kind === 'pop') {
      if (vals.length === 0) {
        outputs.push(0);
        emit(
          'POP',
          'pop empty',
          `Pop on an empty stack returns 0 (the Go solution's sentinel) and leaves the stack unchanged.`,
          { op: 'pop', out: 0 },
          'bad',
        );
        continue;
      }
      const v = vals[vals.length - 1]!;
      outputs.push(v);
      // show the cell about to leave, highlighted
      emit(
        'POP',
        `pop ${v}`,
        `Pop removes the top cell (value ${v}). Its paired running-min leaves with it, so the cell below automatically becomes the new top and the new Min reference.`,
        { active: vals.length - 1, op: 'pop', out: v },
      );
      vals.pop();
      mins.pop();
      emit(
        'POP',
        `popped ${v}`,
        `Returned ${v}. The stack is back to ${vals.length} cell(s); the running-min of the new top is already correct, no recomputation needed.`,
        { active: vals.length > 0 ? vals.length - 1 : null, op: 'pop', out: v },
        'good',
      );
    } else {
      // min
      if (vals.length === 0) {
        outputs.push(0);
        emit(
          'MIN',
          'min empty',
          `Min() on an empty stack returns 0 (sentinel). There is nothing to compare.`,
          { op: 'min', out: 0 },
          'bad',
        );
        continue;
      }
      const m = mins[mins.length - 1]!;
      outputs.push(m);
      emit(
        'MIN',
        `min ${m}`,
        `Min() just reads the running-min stored in the top cell: ${m}. No scan of the whole stack is needed — that is why it is O(1).`,
        { active: vals.length - 1, op: 'min', out: m },
        'good',
      );
    }
  }

  const finalMin = mins.length > 0 ? mins[mins.length - 1]! : null;
  const returned =
    outputs.length > 0 ? ` Pop() and Min() returned ${outputs.join(', ')} in call order.` : '';
  emit(
    'DONE',
    finalMin !== null ? `min ${finalMin}` : 'empty',
    finalMin !== null
      ? `All operations done.${returned} The stack still holds ${vals.length} cell(s) with top running-min ${finalMin}.`
      : `All operations done.${returned} The stack is empty.`,
    { active: vals.length > 0 ? vals.length - 1 : null, op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, compact }: PluginViewProps<MinStackState>) {
  const s = frame.state;
  const liveTone = s.op.startsWith('pop') ? 'bad' : s.op.startsWith('min') ? 'good' : 'accent';
  const valueItems = s.vals.map((v, i) => ({
    label: v,
    ...(i === s.active ? { tone: liveTone as 'accent' | 'good' | 'bad' } : {}),
  }));
  const minItems = s.mins.map((m, i) => ({
    label: m,
    ...(i === s.active ? { tone: 'accent' as const } : {}),
  }));
  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="values" items={valueItems} topLabel="top" />
          <RailStack label="mins" items={minItems} topLabel="top" />
          {s.out !== null && (
            <RailResult
              label="returned"
              value={s.out}
              tone={s.op.startsWith('pop') || s.op.startsWith('min') ? 'good' : 'accent'}
            />
          )}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        op = <span className="font-mono text-ink">{s.op || '—'}</span>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MinStackState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const topVal = s.vals.length > 0 ? s.vals[s.vals.length - 1]! : '—';
  const topMin = s.mins.length > 0 ? s.mins[s.mins.length - 1]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="size" v={s.vals.length} />
      <VizStatRow k="top.val" v={topVal} />
      <VizStatRow k="top.min (Min)" v={topMin} />
      <VizStatRow k="returned" v={s.out ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-implement-stack-with-min';
export const title = 'Implement stack with min';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-stacks-queues-implement-stack-with-min');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ms1',
      label: 'push 5,3,7,2 · min · pop · min',
      value: {
        ops: [
          { kind: 'push', val: 5 },
          { kind: 'push', val: 3 },
          { kind: 'push', val: 7 },
          { kind: 'push', val: 2 },
          { kind: 'min' },
          { kind: 'pop' },
          { kind: 'min' },
        ],
      },
    },
    {
      id: 'ms2',
      label: 'push 4,1,1 · min · pop · pop · min',
      value: {
        ops: [
          { kind: 'push', val: 4 },
          { kind: 'push', val: 1 },
          { kind: 'push', val: 1 },
          { kind: 'min' },
          { kind: 'pop' },
          { kind: 'pop' },
          { kind: 'min' },
        ],
      },
    },
    {
      id: 'ms3',
      label: 'push 4,1,1 · pop · min · pop · min',
      hint: 'Expected [1, 1, 1, 4]: after one 1 is popped the other 1 is still on the stack, and its cell still carries min 1. A side stack of minimums that only grows on a strictly smaller push loses that 1 on the first pop and answers 4 too early.',
      value: {
        ops: [
          { kind: 'push', val: 4 },
          { kind: 'push', val: 1 },
          { kind: 'push', val: 1 },
          { kind: 'pop' },
          { kind: 'min' },
          { kind: 'pop' },
          { kind: 'min' },
        ],
      },
    },
  ] satisfies SampleInput<MinStackInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MinStackState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: true, label: `[${s.outputs.join(', ')}]` };
  },
};
