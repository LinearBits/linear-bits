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

interface AddSpacesInput {
  s: string;
}

interface AddSpacesState {
  chars: string[];
  i: number | null;
  prevSpace: boolean;
  out: string;
  result: string | null;
  done: boolean;
}

function addSpacesAroundParenthesesIn(s: string): string {
  let out = '';
  let prevSpace = true;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '(' || ch === ')') {
      if (!prevSpace) out += ' ';
      out += ch + ' ';
      prevSpace = true;
    } else if (ch === ' ') {
      if (!prevSpace) out += ' ';
      prevSpace = true;
    } else {
      out += ch;
      prevSpace = false;
    }
  }
  return out.trim();
}

function record({ s }: AddSpacesInput): Frame<AddSpacesState>[] {
  const chars = s.split('');
  let out = '';
  let prevSpace = true;

  const { emit, frames } = createPrepRecorder<AddSpacesState>(() => ({
    chars,
    i: null,
    prevSpace,
    out,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    'prevSpace=true',
    'A paren gets one space on each side. A space after a space is skipped. Trim the ends.',
    { prevSpace: true },
  );

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    if (ch === '(' || ch === ')') {
      if (!prevSpace) {
        out += ' ';
        emit(
          'PAD',
          `space before ${ch}`,
          `Index ${i}: '${ch}' is a parenthesis and \`prevSpace\` is false, so write a space before it to separate from the previous token.`,
          { i, prevSpace: false, out },
        );
      }
      const padded = !prevSpace;
      out += ch + ' ';
      prevSpace = true;
      emit(
        'PAREN',
        `'${ch}' padded`,
        `Index ${i}: write '${ch}' and one space after it${padded ? '' : ' — `prevSpace` was already true, so no space goes in front'}. \`prevSpace = true\`, so a following space or paren adds no second space.`,
        { i, prevSpace: true, out },
      );
    } else if (ch === ' ') {
      if (!prevSpace) {
        out += ' ';
        emit(
          'COLLAPSE',
          'collapse space run',
          `Index ${i}: input space when \`prevSpace\` is false — emit one space and collapse the run.`,
          { i, prevSpace: true, out },
        );
      } else {
        emit(
          'SKIP',
          'skip extra space',
          `Index ${i}: input space but \`prevSpace\` is already true — skip (collapse runs).`,
          { i, prevSpace: true, out },
        );
      }
      prevSpace = true;
    } else {
      out += ch;
      prevSpace = false;
      emit(
        'CHAR',
        `write '${ch}'`,
        `Index ${i}: ordinary char '${ch}' — append directly and set \`prevSpace = false\`.`,
        { i, prevSpace: false, out },
      );
    }
  }

  const result = out.trim();
  emit(
    'TRIM',
    'TrimSpace',
    out === ''
      ? 'Scan complete. The builder is empty — the input had no character other than spaces — so the answer is the empty string.'
      : out.endsWith(' ')
        ? `Scan complete. The builder ends with the space the last ${s.trimEnd().endsWith(')') || s.trimEnd().endsWith('(') ? 'paren' : 'input space'} left behind; \`strings.TrimSpace\` drops it. Nothing was padded in front, because \`prevSpace\` started true.`
        : `Scan complete. The builder ends with a non-space byte and never starts with a space (\`prevSpace\` started true), so \`strings.TrimSpace\` has nothing to remove.`,
    { out, result },
  );
  emit(
    'DONE',
    result,
    `Final string: "${result}". Every paren stands apart from its neighbours by exactly one space, and no run of spaces survives.`,
    { result, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<AddSpacesState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] =
    s.i !== null ? [{ i: s.i, label: 'i', tone: 'accent', place: 'above' }] : [];
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        prevSpace = <span className="font-mono text-ink">{s.prevSpace ? 'true' : 'false'}</span>
      </div>
      <ArrayRow
        values={s.chars}
        cellTone={(i) => (s.i === i ? 'match' : '')}
        pointers={pointers}
        windowRange={null}
      />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        out = <span className="text-ink">{s.out || '∅'}</span>
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ &quot;{s.result}&quot;</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<AddSpacesState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="prevSpace" v={s.prevSpace ? 'true' : 'false'} />
      <VizStatRow k="out len" v={s.out.length} />
      <VizStatRow k="result" v={s.result ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-add-spaces-around-parentheses-in';
export const title = 'Add Spaces Around Parentheses in a String';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The input is "(a(b)c)". What is the finished string?',
    choices: [
      { label: '"( a ( b ) c )". Each paren has one space on each side', correct: true },
      { label: '"(a (b) c)". Only the inner paren is padded' },
      { label: '"( a( b) c )". A paren gets a space on one side only' },
      { label: '" ( a ( b ) c ) ". A space is written before the first paren' },
    ],
    explain:
      'prevSpace starts true, so the first "(" has no leading space. Every later paren is separated, and the trailing space is trimmed.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The builder is "( a" and the next character is "(". Which write is legal?',
    choices: [
      { label: 'A space, then "( ". prevSpace was false', correct: true },
      { label: '"(" with no space. Parens can touch letters' },
      { label: 'Two spaces, then "("' },
      { label: 'Nothing. An inner paren is skipped' },
    ],
    explain:
      'The letter a cleared prevSpace, so the next paren needs a space in front and one after.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The builder just wrote "( " and the next character is another "(". What happens?',
    choices: [
      { label: 'No extra space in front. The result so far is "( ( "', correct: true },
      { label: 'A second space, so the result is "(  ("' },
      { label: 'The second paren replaces the space' },
      { label: 'The scan stops. Nested parens are invalid' },
    ],
    explain:
      'prevSpace is already true after a paren, so a touching paren does not add another space.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The input is "f((x))  (y) ". Which ending is wrong?',
    choices: [
      {
        label: '"f ( ( x ) )  ( y )": both the double space and trailing space remain',
        correct: true,
      },
      { label: '"f ( ( x ) ) ( y )". One space between parens, and the end is trimmed' },
      { label: 'A run of spaces collapses to one' },
      { label: 'The trailing space is trimmed' },
    ],
    explain:
      'Touching parens get one space. The two spaces before (y) collapse, and TrimSpace drops the end.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each character is written at most twice into a new string. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — each paren rescans the builder' },
      { label: 'O(1) space — the input string is edited in place' },
      { label: 'O(n) time and O(1) space — only prevSpace is stored' },
    ],
    explain: 'The scan is one pass. The builder holds the padded copy.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'asp1', label: '"(a(b)c)"', value: { s: '(a(b)c)' } },
    { id: 'asp2', label: '"hello(world)"', value: { s: 'hello(world)' } },
    {
      id: 'asp3',
      label: '"f((x))  (y) "',
      value: { s: 'f((x))  (y) ' },
      hint: '"f ( ( x ) ) ( y )": touching parens get one space between them, not two; the double space before (y) collapses to one, and the trailing space is trimmed.',
    },
  ] satisfies SampleInput<AddSpacesInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AddSpacesState | undefined;
    if (!s?.done || s.result === null) return { ok: false, label: 'incomplete' };
    const expected = addSpacesAroundParenthesesIn(s.chars.join(''));
    return { ok: s.result === expected, label: `"${s.result}"` };
  },
};
