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

interface ParensInput {
  str: string;
}

interface ParensState {
  chars: string[]; // the bracket string, one char per cell
  i: number | null; // current index being scanned
  stack: string[]; // open brackets seen so far, top = last
  openAt: number[]; // input index of each stacked opener, parallel to stack
  matchAt: number | null; // index of the open bracket popped to match current close
  result: boolean | null; // final verdict once known
  done: boolean;
}

const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const OPENS = new Set(['(', '[', '{']);

function record({ str }: ParensInput): Frame<ParensState>[] {
  const chars = [...str];
  const stack: string[] = [];
  const openIdx: number[] = [];

  const { emit, frames } = createPrepRecorder<ParensState>(() => ({
    chars,
    i: null,
    stack: stack.slice(),
    openAt: openIdx.slice(),
    matchAt: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${str}"`,
    `Push each open. A close must match the top, then pop it. An empty stack at the end means valid.`,
    {},
  );

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;

    if (OPENS.has(c!)) {
      stack.push(c!);
      openIdx.push(i);
      emit(
        'PUSH',
        `push ${c}`,
        `'${c}' is an opening bracket, so push it onto the stack. The stack now holds ${stack.length} open bracket${stack.length === 1 ? '' : 's'} waiting to be closed.`,
        { i },
      );
      continue;
    }

    const open = PAIRS[c!]!;
    if (open === undefined) {
      emit(
        'SKIP',
        `skip ${c}`,
        `'${c}' is not a bracket, so it is ignored and the scan continues.`,
        { i },
      );
      continue;
    }

    if (stack.length === 0) {
      emit(
        'FAIL',
        'unmatched close',
        `'${c}' is a closing bracket but the stack is empty — there is no opening bracket to match it. Invalid.`,
        { i, result: false, done: true },
        'bad',
      );
      return frames;
    }

    const top = stack[stack.length - 1]!;
    if (top !== open) {
      emit(
        'FAIL',
        `${top} ≠ ${open}`,
        `'${c}' should close a '${open}', but the top of the stack is '${top}'. The brackets are interleaved wrong, so the string is invalid.`,
        { i, matchAt: openIdx[openIdx.length - 1]!, result: false, done: true },
        'bad',
      );
      return frames;
    }

    const matchAt = openIdx[openIdx.length - 1]!;
    stack.pop();
    openIdx.pop();
    emit(
      'POP',
      `match ${open}${c}`,
      `'${c}' matches the '${open}' on top of the stack (opened at index ${matchAt}), so pop it. ${stack.length} open bracket${stack.length === 1 ? '' : 's'} still pending.`,
      { i, matchAt },
      'good',
    );
  }

  const ok = stack.length === 0;
  emit(
    'DONE',
    ok ? 'valid' : 'leftover opens',
    ok
      ? `Reached the end with an empty stack — every opening bracket was closed in the right order. The string is valid.`
      : `Reached the end but ${stack.length} opening bracket${stack.length === 1 ? ' was' : 's were'} never closed, so the string is invalid.`,
    { result: ok, done: true },
    ok ? 'good' : 'bad',
  );
  return frames;
}

function plateStyle(kind: 'idle' | 'top' | 'push' | 'fail'): Record<string, string> | undefined {
  if (kind === 'fail') {
    return { borderColor: 'var(--bad)', background: 'var(--bad-bg)', color: 'var(--bad)' };
  }
  if (kind === 'push') {
    return { borderColor: 'var(--good)', background: 'var(--good-bg)', color: 'var(--good)' };
  }
  if (kind === 'top') {
    return { borderColor: 'var(--accent)', background: 'var(--accent-bg)' };
  }
  return undefined;
}

function View({ frame }: PluginViewProps<ParensState>) {
  const s = frame.state;
  const move = frame.move.type;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) {
    pointers.push({
      i: s.i,
      label: 'scan',
      tone: s.result === false ? 'bad' : 'accent',
      place: 'above',
    });
  }
  if (s.matchAt !== null) {
    pointers.push({
      i: s.matchAt,
      label: 'open',
      tone: s.result === false ? 'bad' : 'good',
      place: 'below',
    });
  }

  const tone = (i: number) => {
    if (s.matchAt === i) return s.result === false ? 'dead' : 'found';
    if (s.i === i) return s.result === false ? 'dead' : 'match';
    return '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        input = <span className="font-mono text-ink">{s.chars.join('') || '""'}</span>
      </div>
      <ArrayRow values={s.chars} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className="mt-2 flex items-end gap-3">
        <div className="flex min-w-[3.5rem] flex-col items-center gap-1">
          <span className={cn(vizText.xs, 'font-medium uppercase tracking-wide text-accent')}>
            top
          </span>
          <div className="flex min-h-[5.25rem] flex-col items-center justify-end gap-1">
            {s.stack.length === 0 ? (
              <span
                className={cn(
                  'rounded border border-dashed px-2 py-1 font-mono',
                  vizText.sm,
                  'text-ink3',
                )}
              >
                empty
              </span>
            ) : (
              [...s.stack].reverse().map((ch, rev) => {
                const i = s.stack.length - 1 - rev;
                const at = s.openAt[i] ?? i;
                const top = i === s.stack.length - 1;
                const kind = !top
                  ? 'idle'
                  : move === 'FAIL'
                    ? 'fail'
                    : move === 'PUSH'
                      ? 'push'
                      : 'top';
                return (
                  <div
                    key={at}
                    data-flip={`open-${at}`}
                    className="queue-cell"
                    style={plateStyle(kind)}
                    title={top ? 'top' : undefined}
                  >
                    {ch}
                  </div>
                );
              })
            )}
          </div>
          <span className={cn(vizText.xs, 'text-ink3')}>stack</span>
        </div>
        {s.result !== null ? (
          <div className={cn('font-mono', vizText.base, s.result ? 'text-good' : 'text-bad')}>
            {s.result ? 'valid' : 'invalid'}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<ParensState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.i !== null ? s.chars[s.i]! : '—';
  const top = s.stack.length > 0 ? s.stack[s.stack.length - 1]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="char" v={cur} />
      <VizStatRow k="stack top" v={top} />
      <VizStatRow k="stack size" v={s.stack.length} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'valid' : 'invalid'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-validate-parentheses';
export const title = 'Validate parentheses';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: "On \"([)]\" the next character is ')'. The stack is ['(', '[']. What happens?",
    choices: [
      { label: "Pop '['. Any closer closes the newest open" },
      { label: "')' wants '('. The top is '['. That mismatch is invalid", correct: true },
      { label: "Push ')' and keep scanning" },
      { label: "Valid so far. The counts of '(' and ')' still match" },
    ],
    explain: "A closer must match the top. '[' is not '(', so \"([)]\" is invalid.",
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: "On \"([{}])\" the next character is '}'. The top is '{'. What is next?",
    choices: [
      { label: "Pop '('. The first open has to close first" },
      { label: "Pop '{'. '}' closes the newest open", correct: true },
      { label: 'Return false. A brace cannot sit inside brackets' },
      { label: "Leave '{' and push '}'" },
    ],
    explain: "The top matches, so that pair is done. '[' and '(' are still open.",
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The scan of "{[()]" ends with \'{\' still on the stack. What is the verdict?',
    choices: [
      { label: 'Valid. Every closer matched the top' },
      {
        label: 'Invalid. An open that was never closed fails the empty-stack check',
        correct: true,
      },
      { label: "Valid. The leftover '{' can close itself" },
      { label: 'Invalid only on a mismatch. Leftover opens are fine' },
    ],
    explain: "Every closer matched, but '{' was never closed. The string is invalid.",
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt:
      'On "()}{" the pair "()" has emptied the stack, and \'}\' arrives. What must you check?',
    choices: [
      { label: "Equal counts of '{' and '}' make the string valid" },
      { label: 'The stack is empty, so return false before reading a top', correct: true },
      { label: "Push '}' and finish the scan" },
      { label: "Pop the '(' from the pair already closed" },
    ],
    explain: 'An empty stack cannot supply an open. "()}{" fails at the \'}\'.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'vp1', label: '"([{}])"', value: { str: '([{}])' } },
    { id: 'vp2', label: '"([)]"', value: { str: '([)]' } },
    {
      id: 'vp3',
      label: '"{[()]"',
      value: { str: '{[()]' },
      hint: "Expected false: every closer matches the top, but '{' is still on the stack when the scan ends, so the final emptiness check rejects the string.",
    },
    {
      id: 'vp4',
      label: '"()}{"',
      value: { str: '()}{' },
      hint: 'Expected false: "()" empties the stack, so \'}\' arrives with nothing to close — test for an empty stack before reading the top. Equal opener and closer counts do not make a string valid.',
    },
  ] satisfies SampleInput<ParensInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ParensState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'true' : 'false' };
  },
};
