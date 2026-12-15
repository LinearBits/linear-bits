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

interface PreToPostInput {
  exp: string;
}

interface PreToPostState {
  exp: string;
  i: number | null; // current scan index (right-to-left)
  stack: string[]; // postfix fragments, bottom -> top
  a: string | null; // first popped operand (top)
  b: string | null; // second popped operand
  op: string | null; // operator just processed
  pushed: string | null; // fragment just pushed
  result: string | null;
  done: boolean;
}

function isOp(c: string): boolean {
  return c === '+' || c === '-' || c === '*' || c === '/';
}

function record({ exp }: PreToPostInput): Frame<PreToPostState>[] {
  const stack: string[] = [];

  const { emit, frames } = createPrepRecorder<PreToPostState>(() => ({
    exp,
    i: null,
    stack: stack.slice(),
    a: null,
    b: null,
    op: null,
    pushed: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `exp="${exp}"`,
    `Prefix to postfix: scan the prefix expression RIGHT to LEFT using a stack of postfix fragments. An operand is pushed as-is; an operator pops two fragments a and b (a is on top) and pushes a + b + op.`,
    {},
  );

  for (let i = exp.length - 1; i >= 0; i--) {
    const c = exp[i]!;
    if (c === ' ') {
      emit('SKIP', `i=${i} space`, `Position ${i} is a space — skip it.`, { i });
      continue;
    }
    if (isOp(c!)) {
      const a = stack[stack.length - 1]!;
      const b = stack[stack.length - 2]!;
      stack.pop();
      stack.pop();
      const pushed = a! + b! + c;
      stack.push(pushed);
      emit(
        'OP',
        `'${c}' → ${pushed}`,
        `'${c}' is an operator. Pop the top fragment a="${a}" and the next fragment b="${b}", then push a + b + '${c}' = "${pushed}". In postfix the operands come before the operator.`,
        { i, a, b, op: c, pushed, stack: stack.slice() },
      );
    } else {
      stack.push(c!);
      emit('OPERAND', `push '${c}'`, `'${c}' is an operand. Push it onto the stack unchanged.`, {
        i,
        pushed: c,
        stack: stack.slice(),
      });
    }
  }

  const result = stack[stack.length - 1]!;
  emit(
    'DONE',
    `result="${result}"`,
    `The scan is finished and one fragment remains on the stack: "${result}". That is the postfix form of the input.`,
    { result, done: true },
    'good',
  );
  return frames;
}

function View({ frame, compact }: PluginViewProps<PreToPostState>) {
  const s = frame.state;
  const chars = [...s.exp];
  const stackItems = s.stack.map((frag, idx) => ({
    label: frag,
    ...(idx === s.stack.length - 1 ? { tone: 'good' as const } : {}),
  }));
  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="stack" items={stackItems} topLabel="top" />
          {s.result && <RailResult label="postfix" value={s.result} tone="good" />}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        prefix (scan <span className="font-mono text-ink">right → left</span>)
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {chars.map((ch, idx) => {
          const active = s.i === idx;
          return (
            <div
              key={idx}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded border font-mono',
                vizText.base,
                active ? 'border-accent bg-accentbg text-accent' : 'border-edge bg-panel2 text-ink',
              )}
            >
              {ch === ' ' ? '␣' : ch}
            </div>
          );
        })}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PreToPostState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.i !== null ? s.exp[s.i]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="i (scan)" v={s.i ?? '—'} />
      <VizStatRow k="char" v={cur === ' ' ? '␣' : cur} />
      <VizStatRow k="a (top)" v={s.a ?? '—'} />
      <VizStatRow k="b (next)" v={s.b ?? '—'} />
      <VizStatRow k="op" v={s.op ?? '—'} />
      <VizStatRow k="pushed" v={s.pushed ?? '—'} />
      <VizStatRow k="stack size" v={s.stack.length} />
      <VizStatRow k="result" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

function prefixToPostfix(exp: string): string {
  const stack: string[] = [];
  for (let i = exp.length - 1; i >= 0; i--) {
    const c = exp[i]!;
    if (c === ' ') continue;
    if (isOp(c!)) {
      const a = stack[stack.length - 1]!;
      const b = stack[stack.length - 2]!;
      stack.pop();
      stack.pop();
      stack.push(a! + b! + c);
    } else {
      stack.push(c!);
    }
  }
  return stack[stack.length - 1]!;
}

export const manifestId = 'prep-stacks-queues-prefix-to-postfix';
export const title = 'Prefix to postfix';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-stacks-queues-prefix-to-postfix');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'p2p1', label: '*-A/BC-DE', value: { exp: '*-A/BC-DE' } },
    { id: 'p2p2', label: '+AB', value: { exp: '+AB' } },
  ] satisfies SampleInput<PreToPostInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PreToPostState | undefined;
    const expected = s ? prefixToPostfix(s.exp) : '';
    const ok = !!s?.result && s.result === expected;
    return { ok, label: s?.result ?? 'no result' };
  },
};
