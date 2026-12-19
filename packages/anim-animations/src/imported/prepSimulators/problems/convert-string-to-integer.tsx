import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';

interface AtoiInput {
  s: string;
}

interface AtoiState {
  chars: string[]; // each character of s, rendered as an ArrayRow cell
  i: number | null; // scan cursor
  sign: 1 | -1; // parsed sign
  result: number; // accumulator so far
  digit: number | null; // digit just consumed
  clamped: boolean; // hit the overflow guard
  answer: number | null; // final returned value
  done: boolean;
}

// 32-bit signed clamp bounds, matching the reference solution's overflow guard.
const INT_MAX = 2147483647;
const INT_MIN = -2147483648;

function record({ s }: AtoiInput): Frame<AtoiState>[] {
  const chars = [...s];
  const n = chars.length;
  let sign: 1 | -1 = 1;
  let result = 0;

  const { emit, frames } = createPrepRecorder<AtoiState>(() => ({
    chars,
    i: null,
    sign,
    result,
    digit: null,
    clamped: false,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    'Skip leading spaces, read one sign, then digits. Stop at the first non-digit. A leading zero is still a digit. Clamp when the next digit would pass the signed limits.',
    { i: 0 },
  );

  let i = 0;
  // 1) Skip leading spaces.
  while (i < n && chars[i]! === ' ') {
    emit(
      'SKIP',
      `space @${i}`,
      `Character at index ${i} is a space, so skip it and advance the cursor.`,
      {
        i,
      },
    );
    i++;
  }

  if (i === n) {
    emit(
      'EMPTY',
      'return 0',
      `Reached the end without any sign or digit — nothing to parse, so the result is 0.`,
      { i: n, answer: 0, done: true },
      'bad',
    );
    return frames;
  }

  // 2) Read an optional sign.
  if (chars[i]! === '-') {
    sign = -1;
    emit(
      'SIGN',
      `sign=-1 @${i}`,
      `Character at index ${i} is '-', so the number is negative. Advance past the sign.`,
      {
        i,
        sign,
      },
    );
    i++;
  } else if (chars[i]! === '+') {
    emit(
      'SIGN',
      `sign=+1 @${i}`,
      `Character at index ${i} is '+', so the number stays positive. Advance past the sign.`,
      {
        i,
      },
    );
    i++;
  } else {
    emit('SIGN', `sign=+1`, `No explicit sign at index ${i}, so the number defaults to positive.`, {
      i,
    });
  }

  // 3) Consume digits with an overflow guard.
  let consumed = 0;
  while (i < n && chars[i]! >= '0' && chars[i]! <= '9') {
    const digit = chars[i]!.charCodeAt(0) - 48;

    if (sign === 1 && result > Math.floor((INT_MAX - digit) / 10)) {
      emit(
        'CLAMP',
        `overflow → ${INT_MAX}`,
        `Adding digit ${digit} would push result past INT_MAX (${INT_MAX}) because result ${result} > (${INT_MAX} − ${digit}) / 10. Clamp to INT_MAX and stop.`,
        { i, digit, clamped: true, answer: INT_MAX, done: true },
        'bad',
      );
      return frames;
    }
    if (sign === -1 && result * -1 < Math.ceil((INT_MIN + digit) / 10)) {
      emit(
        'CLAMP',
        `underflow → ${INT_MIN}`,
        `Adding digit ${digit} would push the value below INT_MIN (${INT_MIN}): −(${result} × 10 + ${digit}) = ${-(result * 10 + digit)}. Clamp to INT_MIN and stop.`,
        { i, digit, clamped: true, answer: INT_MIN, done: true },
        'bad',
      );
      return frames;
    }

    result = result * 10 + digit;
    emit(
      'DIGIT',
      `result=${sign * result}`,
      `Character at index ${i} is '${chars[i]!}' (digit ${digit}). result = result*10 + ${digit} = ${result}. With the sign applied that is ${sign * result}.`,
      { i, digit },
    );
    consumed++;
    i++;
  }

  const answer = sign * result;
  const stop =
    consumed === 0
      ? i < n
        ? `'${chars[i]!}' at index ${i} is not a digit, so no digits are read and the answer is 0.`
        : 'The string ends before any digit, so the answer is 0.'
      : i < n
        ? `'${chars[i]!}' at index ${i} is not a digit, so the number ends here. Apply the sign to get the final answer ${answer}.`
        : `The string ends here. Apply the sign to get the final answer ${answer}.`;
  emit('DONE', `return ${answer}`, stop, { i, answer, done: true }, 'good');
  return frames;
}

function View({ frame }: PluginViewProps<AtoiState>) {
  const s = frame.state;
  const cells = s.chars.map((c) => (c === ' ' ? '␣' : c));
  const pointers: ArrayPointer[] = [];
  if (s.i !== null && s.i >= 0 && s.i < s.chars.length) {
    pointers.push({ i: s.i, label: 'i', tone: s.clamped ? 'bad' : 'accent', place: 'above' });
  }
  const tone = (i: number) => {
    if (s.i === i && s.done) return s.clamped ? 'dead' : 'found';
    if (s.i === i) return 'match';
    if (s.i !== null && i < s.i) return 'dead';
    return '';
  };
  const signStr = s.sign === -1 ? '−' : '+';
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        sign = <span className="font-mono text-ink">{signStr}</span>
        {' · '}result = <span className="font-mono text-ink">{s.result}</span>
        {s.digit !== null && !s.done && (
          <>
            {' · '}digit = <span className="font-mono text-ink">{s.digit}</span>
          </>
        )}
      </div>
      {cells.length > 0 ? (
        <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={null} />
      ) : (
        <div className={cn('font-mono text-ink3', vizText.sm)}>(empty string)</div>
      )}
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {/* The digits accumulate unsigned; the sign is applied once, at the end. */}
        acc = {s.result}
      </div>
      {s.answer !== null && (
        <div className={cn('mt-1 font-mono', s.clamped ? 'text-bad' : 'text-good', vizText.base)}>
          → {s.answer}
          {s.clamped ? ' (clamped)' : ''}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<AtoiState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const ch = s.i !== null && s.i >= 0 && s.i < s.chars.length ? s.chars[s.i]! : null;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="s[i]" v={ch === null ? '—' : ch === ' ' ? '␣' : ch} />
      <VizStatRow k="sign" v={s.sign === -1 ? '−1' : '+1'} />
      <VizStatRow k="digit" v={s.digit ?? '—'} />
      <VizStatRow k="result (unsigned)" v={s.result} />
      <VizStatRow k="answer" v={s.answer === null ? '…' : s.answer} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-convert-string-to-integer';
export const title = 'Convert string to integer';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The text is "   -042". What integer is returned?',
    choices: [
      { label: '-42. Skip three spaces, read the minus, then fold 0, 4, and 2', correct: true },
      { label: '42. The minus is only punctuation' },
      { label: '0. A leading zero ends the number' },
      { label: '-34. A leading zero is an octal prefix' },
    ],
    explain:
      'Spaces and one sign come first. Digits include the zero. The sign is applied at the end.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '"   -042" has a negative sign and the next character is 0. What is folded next?',
    choices: [
      { label: '0, then 4, then 2, and the sign makes -42', correct: true },
      { label: 'Stop on the zero and return 0' },
      { label: 'Skip the zero and return -4' },
      { label: 'Fold 4 and 2 but drop the sign, returning 42' },
    ],
    explain:
      'Each digit does accumulator * 10 + digit. Zero is a digit, and the sign is applied after the digits end.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after the minus in "   -042", what is true?',
    choices: [
      {
        label: 'The sign is negative, the accumulator is 0, and the next character is 0',
        correct: true,
      },
      { label: 'The parse has already returned -42' },
      { label: 'The spaces were dropped, so the minus was never read' },
      { label: 'The zero digit is already the final answer' },
    ],
    explain:
      'The sign is recorded before any digit. The accumulator stays 0 until a digit is folded in.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The text is "91283472332". What is missed if every digit is folded?',
    choices: [
      {
        label: 'Clamp to 2147483647 and -2147483648; "words and 987" stops and returns 0',
        correct: true,
      },
      { label: 'Nothing. Wrap past the limit and keep every digit' },
      { label: 'Only positive overflow clamps, so the negative twin stays exact' },
      { label: '"words and 987" should return 987' },
    ],
    explain:
      'The guard fires before the next digit is folded. A letter before any digit means no number was read.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each character is visited at most once, and only the accumulator is kept. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n^2) time and O(1) space — the text is retried after every digit' },
      { label: 'O(n) time and O(n) space — every prefix is stored' },
      { label: 'O(1) time and O(1) space — overflow makes the length irrelevant' },
    ],
    explain:
      'The scan stops at the first non-digit or at the clamp. The accumulator is a single value.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'atoi1', label: '"   -042"', value: { s: '   -042' } },
    { id: 'atoi2', label: '"91283472332" (overflow)', value: { s: '91283472332' } },
    {
      id: 'atoi3',
      label: '"-91283472332" (underflow)',
      value: { s: '-91283472332' },
      hint: 'Expected -2147483648: the magnitude passes 2147483648 at the tenth digit, so the value clamps to INT_MIN. The guard must also fire for negative numbers.',
    },
    {
      id: 'atoi4',
      label: '"words and 987"',
      value: { s: 'words and 987' },
      hint: 'Expected 0: the first character is neither a space, a sign nor a digit, so parsing stops at once; the later 987 is never read.',
    },
  ] satisfies SampleInput<AtoiInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AtoiState | undefined;
    if (!s || s.answer === null) return { ok: false, label: 'no result' };
    return { ok: true, label: `${s.answer}` };
  },
};
