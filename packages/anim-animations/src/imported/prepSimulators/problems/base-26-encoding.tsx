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

interface Base26Input {
  n: number;
}

interface Base26State {
  n0: number; // the original number being encoded
  n: number; // current working value of n as we chip off digits
  digits: string[]; // letters produced so far, in the order emitted (least-significant first)
  rem: number | null; // most recent n % 26 remainder
  letter: string | null; // most recent letter emitted
  reversed: boolean; // whether digits now hold the final left-to-right order
  result: string | null; // final encoded string once done
  done: boolean;
}

function record({ n }: Base26Input): Frame<Base26State>[] {
  const digits: string[] = [];
  let cur = n;

  const { emit, frames } = createPrepRecorder<Base26State>(() => ({
    n0: n,
    n: cur,
    digits: digits.slice(),
    rem: null,
    letter: null,
    reversed: false,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    'Decrement before the mod. The letter is A plus n % 26. Reverse the buffer.',
    {},
  );

  if (n <= 0) {
    emit(
      'DONE',
      'empty',
      `n = ${n} is not a positive column number, so the encoding is the empty string.`,
      { result: '', reversed: true, done: true },
      'bad',
    );
    return frames;
  }

  while (cur > 0) {
    const before = cur;
    cur -= 1;
    emit(
      'DECR',
      `n=${before}→${cur}`,
      `Decrement first: n = ${before} − 1 = ${cur}. The −1 shifts the range so remainder 0 maps to 'A' (making the encoding bijective, with no zero digit).`,
      { n: cur },
    );

    const rem = cur % 26;
    const letter = String.fromCharCode('A'.charCodeAt(0) + rem);
    digits.push(letter);
    emit(
      'DIGIT',
      `${rem}→${letter}`,
      `Take the least-significant base-26 digit: ${cur} % 26 = ${rem}, which is the letter '${letter}' ('A' + ${rem}). Append it to the output buffer.`,
      { n: cur, rem, letter },
    );

    const next = Math.floor(cur / 26);
    emit(
      'DIV',
      `n=${cur}/26=${next}`,
      `Divide down to move to the next-higher digit: n = ⌊${cur} / 26⌋ = ${next}. ${next > 0 ? 'Still positive, so keep peeling letters.' : 'Now zero, so the loop stops.'}`,
      { n: next },
    );
    cur = next;
  }

  digits.reverse();
  const result = digits.join('');
  emit(
    'REVERSE',
    result,
    `Letters were produced least-significant first, so reverse the buffer to read the number left-to-right. The result is "${result}".`,
    { reversed: true, result, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<Base26State>) {
  const s = frame.state;
  const cells = s.digits.length > 0 ? s.digits : [' '];
  const pointers: ArrayPointer[] = [];
  if (!s.reversed && s.digits.length > 0) {
    pointers.push({ i: s.digits.length - 1, label: 'new', tone: 'accent', place: 'above' });
  }
  const tone = (i: number) => {
    if (s.digits.length === 0) return '';
    if (s.reversed) return 'found';
    return i === s.digits.length - 1 ? 'match' : '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.n0}</span>
        {' · '}remaining = <span className="font-mono text-ink">{s.n}</span>
      </div>
      <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {s.reversed ? 'order = left → right (final)' : 'order = least-significant first'}
      </div>
      {s.rem !== null && s.letter !== null && !s.reversed && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink2')}>
          {s.n} % 26 = {s.rem} → '{s.letter}'
        </div>
      )}
      {s.result !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ "{s.result}"</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<Base26State>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (input)" v={s.n0} />
      <VizStatRow k="n (working)" v={s.n} />
      <VizStatRow k="n % 26" v={s.rem ?? '—'} />
      <VizStatRow k="letter" v={s.letter ? `'${s.letter}'` : '—'} />
      <VizStatRow k="buffer" v={s.digits.length > 0 ? s.digits.join('') : '—'} />
      <VizStatRow k="result" v={s.result !== null ? `"${s.result}"` : s.done ? '""' : '…'} />
    </VizInspector>
  );
}

function encode(n: number): string {
  if (n <= 0) return '';
  const out: string[] = [];
  let cur = n;
  while (cur > 0) {
    cur -= 1;
    out.push(String.fromCharCode('A'.charCodeAt(0) + (cur % 26)));
    cur = Math.floor(cur / 26);
  }
  out.reverse();
  return out.join('');
}

export const manifestId = 'prep-math-base-26-encoding';
export const title = 'Base 26 encoding';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'n = 28. What column title is that?',
    choices: [
      { label: '"AB". Remainder B, then A, then reverse', correct: true },
      { label: '"BA". The buffer is left least-significant first' },
      { label: '"BB". 28 is two copies of 14' },
      { label: '"A". 28 / 26 is one letter' },
    ],
    explain: '27 % 26 is B and the leftover 1 is A. Reverse the buffer.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The first step of 28 decrements to 27. Which letter is emitted?',
    choices: [
      { label: 'B, and n becomes 1', correct: true },
      { label: 'A, from 28 % 26' },
      { label: 'C, because 28 is past Z' },
      { label: 'Nothing. Divide by 26 first' },
    ],
    explain: '27 % 26 is 1, which is B. Integer division leaves 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'n = 701. The remainders come out Y then Z. What is the title?',
    choices: [
      { label: '"ZY". Reverse the buffer', correct: true },
      { label: '"YZ". Keep least-significant first' },
      { label: '"AAA". 701 is three letters' },
      { label: '"Z". 701 / 26 is one letter' },
    ],
    explain: '700 % 26 is 24, which is Y, and the leftover 26 becomes Z.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'n = 26 and the mod happens before the decrement. What title comes out?',
    choices: [
      {
        label: '"BA". The zero remainder is treated as A, then the leftover 1 is B',
        correct: true,
      },
      { label: '"Z". The order of the decrement does not matter' },
      { label: '"". 26 divides evenly, so there is no letter' },
      { label: '"A". 26 is the first letter' },
    ],
    explain: 'Decrement first: 25 % 26 is Z and n becomes 0. There is no zero digit.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each step divides n by 26 and the title holds every letter. What is the cost?',
    choices: [
      { label: 'O(log n) time and O(log n) space', correct: true },
      { label: 'O(n) time — n is decremented by 1 until it hits zero' },
      { label: 'O(1) time and O(1) space — the title is one letter' },
      { label: 'O(26) time and O(1) space — the alphabet is scanned' },
    ],
    explain: 'The number of letters is the number of divisions by 26.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'b26a', label: 'n = 28 → AB', value: { n: 28 } },
    { id: 'b26b', label: 'n = 701 → ZY', value: { n: 701 } },
  ] satisfies SampleInput<Base26Input>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as Base26State | undefined;
    const answer = s ? encode(s.n0) : '';
    return answer ? { ok: true, label: `"${answer}"` } : { ok: false, label: 'empty' };
  },
};
