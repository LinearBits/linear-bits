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

interface PalindromeInput {
  s: string;
}

interface PalindromeState {
  chars: string[]; // the string split into a per-cell char array
  l: number | null; // left pointer
  r: number | null; // right pointer
  compared: [number, number] | null; // the pair we just lowercased & compared
  matched: boolean | null; // true = pair matched, false = mismatch, null = n/a
  result: boolean | null; // final answer once known
  done: boolean;
}

function isAlnum(ch: string): boolean {
  return /^[A-Za-z0-9]$/.test(ch);
}

function toLower(ch: string): string {
  return ch.toLowerCase();
}

function record({ s }: PalindromeInput): Frame<PalindromeState>[] {
  const chars = s.split('');
  const { emit, frames } = createPrepRecorder<PalindromeState>(() => ({
    chars,
    l: null,
    r: null,
    compared: null,
    matched: null,
    result: null,
    done: false,
  }));

  let l = 0;
  let r = chars.length - 1;

  emit(
    'INIT',
    `"${s}"`,
    `Skip anything that is not a letter or digit. Compare the rest lowercased, from both ends.`,
    { l, r },
  );

  let answer = true;
  let compares = 0;

  outer: while (l < r) {
    // Skip non-alphanumeric on the left.
    while (l < r && !isAlnum(chars[l]!)) {
      emit(
        'SKIP_L',
        `skip '${chars[l]!}'`,
        `Left character '${chars[l]!}' at index ${l} is not alphanumeric, so we skip it: l++ → ${l + 1}.`,
        { l, r },
      );
      l++;
    }
    // Skip non-alphanumeric on the right.
    while (l < r && !isAlnum(chars[r]!)) {
      emit(
        'SKIP_R',
        `skip '${chars[r]!}'`,
        `Right character '${chars[r]!}' at index ${r} is not alphanumeric, so we skip it: r-- → ${r - 1}.`,
        { l, r },
      );
      r--;
    }

    if (l >= r) break;

    const a = toLower(chars[l]!);
    const b = toLower(chars[r]!);
    compares++;
    emit(
      'COMPARE',
      `'${chars[l]!}' vs '${chars[r]!}'`,
      `Lowercase the pair at l=${l} and r=${r}: '${chars[l]!}'→'${a}', '${chars[r]!}'→'${b}'.`,
      { l, r, compared: [l, r] },
    );
    if (a !== b) {
      emit(
        'MISMATCH',
        `'${a}' ≠ '${b}'`,
        `Compare lowercased characters: '${chars[l]!}'→'${a}' at index ${l} versus '${chars[r]!}'→'${b}' at index ${r}. They differ, so the string is NOT a palindrome — return false.`,
        { l, r, compared: [l, r], matched: false, result: false, done: true },
        'bad',
      );
      answer = false;
      break outer;
    }

    emit(
      'MATCH',
      `'${a}' = '${b}'`,
      `Compare lowercased characters: '${chars[l]!}'→'${a}' at index ${l} versus '${chars[r]!}'→'${b}' at index ${r}. They match, so move both pointers inward: l++ → ${l + 1}, r-- → ${r - 1}.`,
      { l, r, compared: [l, r], matched: true },
      'good',
    );
    l++;
    r--;
  }

  if (answer) {
    emit(
      'DONE',
      'palindrome',
      compares === 0
        ? `The pointers met without a single comparison: no letter or digit is left to mismatch, so the string IS a palindrome — return true.`
        : `The pointers met without any mismatch, so every alphanumeric character mirrored its partner. The string IS a palindrome — return true.`,
      { l, r, result: true, done: true },
      'good',
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<PalindromeState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.l !== null) pointers.push({ i: s.l, label: 'l', tone: 'accent', place: 'above' });
  if (s.r !== null) pointers.push({ i: s.r, label: 'r', tone: 'warn', place: 'below' });

  const tone = (i: number) => {
    if (s.compared && (i === s.compared[0]! || i === s.compared[1]!)) {
      return s.matched === false ? 'dead' : 'found';
    }
    if (s.l === i || s.r === i) return 'match';
    return '';
  };

  const answerText =
    s.result === null ? '…comparing' : s.result ? 'palindrome ✓' : 'not palindrome ✗';

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        answer ={' '}
        <span
          className={cn(
            'font-mono',
            s.result === null ? 'text-ink' : s.result ? 'text-good' : 'text-bad',
          )}
        >
          {answerText}
        </span>
      </div>
      <ArrayRow values={s.chars} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn(vizText.sm, 'text-ink3')}>ignore case &amp; non-alphanumerics</div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PalindromeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (i: number | null) =>
    i !== null && i >= 0 && i < s.chars.length ? `'${s.chars[i]!}'` : '—';
  return (
    <VizInspector>
      <VizStatRow k="l" v={s.l ?? '—'} />
      <VizStatRow k="r" v={s.r ?? '—'} />
      <VizStatRow k="s[l]" v={at(s.l)} />
      <VizStatRow k="s[r]" v={at(s.r)} />
      <VizStatRow
        k="last compare"
        v={s.matched === null ? '—' : s.matched ? 'match' : 'mismatch'}
      />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'true' : 'false'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-is-palindrome';
export const title = 'Is palindrome';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'On "Ab_a!" the left pointer is on \'_\'. What happens before any comparison?',
    choices: [
      { label: 'Compare \'_\' with \'!\'. Punctuation has to match too' },
      { label: 'Skip \'_\'. Only letters and digits are compared', correct: true },
      { label: 'Return false. A symbol breaks a palindrome' },
      { label: 'Lowercase \'_\' and compare it with \'a\'' },
    ],
    explain: 'Underscore is not alphanumeric, so the left pointer steps over it.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'After that skip, the pointers are on \'A\' and \'a\'. Which step is legal?',
    choices: [
      { label: 'Mismatch. The cases differ' },
      { label: 'Match. Both lower to \'a\', then both pointers step inward', correct: true },
      { label: 'Skip \'A\'. Uppercase is junk' },
      { label: 'Compare \'A\' with \'_\' that was already passed' },
    ],
    explain: 'Case does not count. \'A\' and \'a\' are the same letter.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The string is "0P". What is compared?',
    choices: [
      { label: 'Nothing. A digit is junk, so the window closes and the answer is true' },
      { label: '\'0\' with \'p\'. A digit is content, and they differ', correct: true },
      { label: 'Only \'P\', lowercased, against itself' },
      { label: '\'0\' with \'0\'. The letter is skipped' },
    ],
    explain: 'Digits stay. \'0\' is not \'p\', so the string is not a palindrome.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: '".,," has no letters or digits. What is the result?',
    choices: [
      { label: 'False. There was nothing to match' },
      { label: 'True. The skips close the window with no mismatch', correct: true },
      { label: 'False. The commas fail to mirror' },
      { label: 'True only after the commas are deleted into a new string' },
    ],
    explain: 'An empty alphanumeric reading is a palindrome. No extra string is required.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ip1', label: '"Ab_a!"', value: { s: 'Ab_a!' } },
    { id: 'ip2', label: '"race"', value: { s: 'race' } },
    {
      id: 'ip3',
      label: '"0P" (digit vs letter)',
      value: { s: '0P' },
      hint: "Expected false: the digit '0' is content, so it is compared with 'P' → 'p', and they differ.",
    },
    {
      id: 'ip4',
      label: '".,," (no letters or digits)',
      value: { s: '.,,' },
      hint: 'Expected true: there are no letters or digits, so the skips close the window without a single comparison.',
    },
  ] satisfies SampleInput<PalindromeInput>[],
  runnerCases: [
    {
      id: 'mixed-case-and-symbols',
      inputId: 'ip1',
      comparator: { kind: 'exact', expected: true },
    },
    {
      id: 'non-palindrome',
      inputId: 'ip2',
      comparator: { kind: 'exact', expected: false },
    },
    {
      id: 'digit-vs-letter',
      inputId: 'ip3',
      comparator: { kind: 'exact', expected: false },
    },
    {
      id: 'no-alphanumerics',
      inputId: 'ip4',
      comparator: { kind: 'exact', expected: true },
    },
  ],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PalindromeState | undefined;
    const ok = s?.result ?? false;
    return { ok, label: ok ? 'palindrome' : 'not palindrome' };
  },
};
