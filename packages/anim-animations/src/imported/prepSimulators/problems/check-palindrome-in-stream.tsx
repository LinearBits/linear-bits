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

interface PalStreamInput {
  chars: string;
}

interface PalStreamState {
  stream: string[];
  /** Letters delivered by letter() so far; the rest of the stream has not arrived. */
  count: number;
  left: number | null;
  right: number | null;
  matched: boolean | null;
  result: boolean | null;
  done: boolean;
}

function checkPalindromeInStream(chars: string[]): boolean {
  let left = 0;
  let right = chars.length - 1;
  while (left < right) {
    if (chars[left] !== chars[right]) return false;
    left++;
    right--;
  }
  return true;
}

function record({ chars: raw }: PalStreamInput): Frame<PalStreamState>[] {
  const stream = raw.split('');
  let count = 0;
  let left: number | null = null;
  let right: number | null = null;
  let matched: boolean | null = null;
  let result: boolean | null = null;

  const { emit, frames } = createPrepRecorder<PalStreamState>(() => ({
    stream,
    count,
    left,
    right,
    matched,
    result,
    done: false,
  }));

  emit(
    'INIT',
    'empty buffer',
    'letter() only appends. isPalindrome() compares mirrored pairs from both ends after the stream ends.',
    {},
  );

  for (const ch of stream) {
    count++;
    emit(
      'LETTER',
      `letter('${ch}')`,
      `\`letter('${ch}')\`: append it as letter ${count} — no comparison yet.`,
      {},
    );
  }

  emit(
    'CHECK',
    `${stream.length} buffered`,
    stream.length < 2
      ? `\`isPalindrome()\`: ${stream.length} buffered letter${stream.length === 1 ? '' : 's'}, so left = 0 is not below right = ${stream.length - 1} and there is no pair to compare.`
      : `\`isPalindrome()\`: the stream has ended with ${stream.length} letters; start left = 0 and right = ${stream.length - 1} and step inward while left < right.`,
    {},
  );

  for (left = 0, right = stream.length - 1; left < right; left++, right--) {
    matched = stream[left] === stream[right];
    emit(
      matched ? 'MATCH' : 'MISMATCH',
      `'${stream[left]}' ${matched ? '=' : '≠'} '${stream[right]}'`,
      `Compare positions ${left} and ${right}: '${stream[left]}' ${matched ? 'matches' : 'does not match'} '${stream[right]}'.`,
      {},
      matched ? 'good' : 'bad',
    );
    if (!matched) break;
  }

  result = matched !== false;
  const middle =
    stream.length % 2 === 1 && stream.length > 1
      ? ` The middle '${stream[(stream.length - 1) / 2]}' has no partner and is never compared.`
      : '';
  emit(
    'DONE',
    result ? 'palindrome' : 'not palindrome',
    result
      ? `left and right ${stream.length % 2 === 1 ? 'met' : 'crossed'} with no mismatch, so \`isPalindrome()\` returns true.${middle}`
      : `The first mismatched pair decides it: \`isPalindrome()\` returns false and compares no further pair.`,
    result ? { result, done: true, left: null, right: null } : { result, done: true },
    result ? 'good' : 'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<PalStreamState>) {
  const s = frame.state;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        buffered stream ({s.count} letter{s.count === 1 ? '' : 's'})
        {s.left !== null && s.right !== null && (
          <>
            {' · '}compare <span className="font-mono text-accent">{s.left}</span> and{' '}
            <span className="font-mono text-accent">{s.right}</span>
            {s.matched === null ? '' : s.matched ? ' (match)' : ' (mismatch)'}
          </>
        )}
      </div>
      <div className={cn('font-mono', vizText.sm)}>
        {s.stream.slice(0, s.count).map((c, i) => (
          <span
            key={i}
            className={cn(
              'mr-0.5 rounded px-0.5',
              s.left === i || s.right === i ? 'rounded bg-accentbg text-accent' : 'text-ink',
            )}
          >
            {c}
          </span>
        ))}
      </div>
      <div
        className={cn(
          'mt-1',
          vizText.sm,
          s.result === true ? 'text-good' : s.result === false ? 'text-bad' : 'text-ink3',
        )}
      >
        result = {s.result === null ? 'pending' : s.result ? 'palindrome' : 'not palindrome'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PalStreamState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="buffered" v={s.count} />
      <VizStatRow k="left" v={s.left ?? '—'} />
      <VizStatRow k="right" v={s.right ?? '—'} />
      <VizStatRow k="pair" v={s.matched === null ? '—' : s.matched ? 'match' : 'mismatch'} />
      <VizStatRow k="result" v={s.result === null ? '…' : s.result ? 'palindrome' : 'no'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-check-palindrome-in-stream';
export const title = 'Check palindrome in stream';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The stream is "abccba", then isPalindrome() runs. What does it return?',
    choices: [
      { label: 'true. The pairs are a-a, b-b, and c-c', correct: true },
      { label: 'false. Two c characters in the middle break it' },
      { label: 'true, after comparing only the first and last letters' },
      { label: 'It compared each letter inside letter(), before the stream ended' },
    ],
    explain:
      'The buffer is complete before any pair is checked. The three pairs match, and the pointers then cross.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '"abccba" is fully buffered. Which pair is compared first?',
    choices: [
      { label: 'Index 0 and index 5, both a', correct: true },
      { label: 'The two middle c characters' },
      { label: 'None. An even length is not a palindrome' },
      { label: 'The buffer is dropped and the stream is read again' },
    ],
    explain:
      'isPalindrome() starts at the ends and walks inward while the left index is below the right.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The stream is "neon". The outer letters are both n. What is the answer?',
    choices: [
      { label: 'false. The inner pair e and o does not match', correct: true },
      { label: 'true. The first and last letters match' },
      { label: 'true. Every stream of length 4 is a palindrome' },
      { label: 'false, because the first letter is n' },
    ],
    explain: 'A matching outer pair is not enough. The next pair, e and o, decides the answer.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The stream is "racecar". The middle letter is e. What happens to it?',
    choices: [
      {
        label: 'Middle "e" is skipped; pairs r-r, a-a, and c-c match, returning true',
        correct: true,
      },
      { label: 'It must match itself, so a failed self-check returns false' },
      { label: 'An odd length cannot be a palindrome' },
      { label: 'It is compared with the first r' },
    ],
    explain: 'The pointers meet on the middle letter and stop. That letter has no partner.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'letter() appends every character, then one inward scan compares pairs. What is the cost?',
    choices: [
      { label: 'O(n) total time and O(n) space', correct: true },
      { label: 'O(n) total time and O(1) space — only the two ends are stored' },
      { label: 'O(n²) time — the buffer is rescanned for every letter' },
      { label: 'O(1) time — each letter() call returns the answer immediately' },
    ],
    explain:
      'The buffer holds every character. Each character is written once and compared at most once.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ps1', label: '"abccba"', value: { chars: 'abccba' } },
    { id: 'ps2', label: '"abc"', value: { chars: 'abc' } },
    {
      id: 'ps3',
      label: '"neon"',
      value: { chars: 'neon' },
      hint: 'false: the outer n and n match, but the inner pair e and o does not, so checking only the two ends is not enough.',
    },
    {
      id: 'ps4',
      label: '"racecar"',
      value: { chars: 'racecar' },
      hint: 'true: r-r, a-a and c-c match, and the odd middle e has no partner to be compared with.',
    },
  ] satisfies SampleInput<PalStreamInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PalStreamState | undefined;
    if (s?.result === null || s?.result === undefined) return { ok: false, label: 'incomplete' };
    const expected = checkPalindromeInStream(s.stream);
    return { ok: s.result === expected, label: String(s.result) };
  },
};
