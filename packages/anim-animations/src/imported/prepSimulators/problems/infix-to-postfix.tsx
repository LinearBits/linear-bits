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

interface InfixInput {
  exp: string;
}

interface InfixState {
  exp: string; // the raw infix expression, characters only (no spaces shown in tokens)
  tokens: string[]; // exp split into single-char tokens (spaces filtered out)
  i: number | null; // index into tokens of the char being processed
  ops: string[]; // operator stack, bottom → top
  out: string[]; // postfix output built so far, left → right
  result: string | null; // final postfix string once finished
  done: boolean;
}

function prec(c: string): number {
  if (c === '+' || c === '-') return 1;
  if (c === '*' || c === '/') return 2;
  return 0;
}

function record({ exp }: InfixInput): Frame<InfixState>[] {
  const tokens = exp.split('').filter((c) => c !== ' ');
  const ops: string[] = [];
  const out: string[] = [];

  const { emit, frames } = createPrepRecorder<InfixState>(() => ({
    exp,
    tokens,
    i: null,
    ops: ops.slice(),
    out: out.slice(),
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `exp=${exp.replace(/ /g, '')}`,
    `Infix → postfix via the shunting-yard scan (no parentheses). Operands flow straight to the output; operators wait on a precedence stack. Rule: before pushing operator c, pop every stacked operator whose precedence is ≥ prec(c).`,
    {},
  );

  for (let i = 0; i < tokens.length; i++) {
    const c = tokens[i]!;
    if (c! >= '0' && c! <= '9') {
      out.push(c!);
      emit(
        'OPERAND',
        `out += ${c}`,
        `'${c}' is an operand (digit), so it goes directly to the output. Output is now "${out.join('')}".`,
        { i, out: out.slice() },
      );
      continue;
    }
    // c is an operator: pop while top has precedence >= prec(c).
    while (ops.length > 0 && prec(ops[ops.length - 1]!) >= prec(c!)) {
      const top = ops[ops.length - 1]!;
      out.push(top!);
      ops.pop();
      emit(
        'POP',
        `pop ${top}`,
        `Operator '${c}' has precedence ${prec(c!)}. The stack top '${top}' has precedence ${prec(top!)} (≥ ${prec(c!)}), so pop '${top}' to the output before pushing '${c}'. Output: "${out.join('')}".`,
        { i, ops: ops.slice(), out: out.slice() },
      );
    }
    ops.push(c!);
    emit(
      'PUSH',
      `push ${c}`,
      `Now push operator '${c}' (precedence ${prec(c!)}) onto the stack — it waits there until a lower- or equal-precedence operator, or the end, forces it out. Stack: [${ops.join(' ')}].`,
      { i, ops: ops.slice() },
    );
  }

  // Flush remaining operators.
  while (ops.length > 0) {
    const top = ops[ops.length - 1]!;
    out.push(top!);
    ops.pop();
    emit(
      'FLUSH',
      `flush ${top}`,
      `Input exhausted — flush the leftover operators top-to-bottom. Pop '${top}' to the output. Output: "${out.join('')}".`,
      { i: null, ops: ops.slice(), out: out.slice() },
    );
  }

  const result = out.join('');
  emit(
    'DONE',
    `→ ${result}`,
    `Done. The postfix (reverse-Polish) form of "${exp.replace(/ /g, '')}" is "${result}". Time O(n), space O(n) for the operator stack.`,
    { result, done: true },
    'good',
  );
  return frames;
}

function View({ frame, compact }: PluginViewProps<InfixState>) {
  const s = frame.state;
  const move = frame.move.type;
  const inputPointers: ArrayPointer[] = [];
  if (s.i !== null) inputPointers.push({ i: s.i, label: 'c', tone: 'accent', place: 'above' });
  const inputTone = (i: number) => (s.i === i ? 'match' : i < (s.i ?? -1) ? 'dead' : '');

  const opsItems = s.ops.map((op, i) => {
    const live = i === s.ops.length - 1;
    const kind =
      live && move === 'PUSH'
        ? 'good'
        : live && move === 'POP'
          ? 'warn'
          : live
            ? 'accent'
            : undefined;
    return { label: op, ...(kind ? { tone: kind as 'accent' | 'good' | 'warn' } : {}) };
  });

  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="operators" items={opsItems} topLabel="top" />
          {s.result !== null && <RailResult label="out" value={s.result} tone="good" />}
        </>
      }
    >
      <ArrayRow
        values={s.tokens}
        cellTone={inputTone}
        pointers={inputPointers}
        windowRange={null}
      />
      <div className={cn('mt-2 font-mono', vizText.sm, 'text-ink3')}>
        postfix = <span className="text-ink">{s.out.join('') || '·'}</span>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<InfixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.i !== null ? s.tokens[s.i]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="char c" v={cur} />
      <VizStatRow k="prec(c)" v={s.i !== null ? prec(s.tokens[s.i]!) : '—'} />
      <VizStatRow k="stack top" v={s.ops.length ? s.ops[s.ops.length - 1]! : '—'} />
      <VizStatRow k="stack" v={s.ops.length ? `[${s.ops.join(' ')}]` : 'empty'} />
      <VizStatRow k="output" v={s.out.length ? s.out.join('') : '—'} />
      <VizStatRow k="result" v={s.result ?? (s.done ? '' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-infix-to-postfix';
export const title = 'Infix to postfix';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-stacks-queues-infix-to-postfix');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'itp1', label: '2+3*4', value: { exp: '2+3*4' } },
    { id: 'itp2', label: '4*2+3-1', value: { exp: '4*2+3-1' } },
    {
      id: 'itp3',
      label: '1+2*3-4',
      hint: "Expected \"123*+4-\": when '-' arrives the stack holds '+' under '*', and both bind at least as tightly, so the loop pops '*' and then '+' before pushing '-'. Popping only once leaves '+' under '-' and gives \"123*4-+\".",
      value: { exp: '1+2*3-4' },
    },
  ] satisfies SampleInput<InfixInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as InfixState | undefined;
    return s?.result ? { ok: true, label: s.result } : { ok: false, label: 'no output' };
  },
};
