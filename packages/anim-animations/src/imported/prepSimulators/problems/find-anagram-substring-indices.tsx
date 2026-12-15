import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailResult,
  vizText,
} from '@linear-anim/runtime';

interface AnagramInput {
  s: string;
  p: string;
}

interface AnagramState {
  chars: string[]; // s split into characters
  p: string;
  pLen: number;
  diff: number[]; // 26-letter diff count (need[c]! - have[c]!); all-zero => anagram
  r: number | null; // right edge just added
  dropped: number | null; // index dropped out of the window (s[r-pLen]!)
  winLo: number | null; // window start
  winHi: number | null; // window end (inclusive)
  nonZero: number; // how many letters still off-balance
  found: number[]; // start indices recorded so far
  done: boolean;
}

const A = 'a'.charCodeAt(0);

function record({ s, p }: AnagramInput): Frame<AnagramState>[] {
  const chars = s.split('');
  const pLen = p.length;
  const diff = new Array<number>(26).fill(0);
  const found: number[] = [];

  const countNonZero = () => diff.reduce((acc, d) => acc + (d === 0 ? 0 : 1), 0);

  const { emit, frames } = createPrepRecorder<AnagramState>(() => ({
    chars,
    p,
    pLen,
    diff: diff.slice(),
    r: null,
    dropped: null,
    winLo: null,
    winHi: null,
    nonZero: countNonZero(),
    found: found.slice(),
    done: false,
  }));

  if (pLen > s.length) {
    emit(
      'INIT',
      `"${p}" in "${s}"`,
      'A window the length of the pattern slides across the text. Every letter count at zero means that start is an anagram. First, the window has to fit inside the text.',
      {},
    );
    emit(
      'DONE',
      'p longer than s',
      `Pattern "${p}" (length ${pLen}) is longer than text "${s}" (length ${s.length}), so no window can hold it. The answer is the empty list.`,
      { done: true },
      'bad',
    );
    return frames;
  }

  // Seed diff with the pattern's letter counts (positive = still needed).
  for (let i = 0; i < pLen; i++) diff[p.charCodeAt(i) - A]!++;
  emit(
    'SEED',
    `count "${p}"`,
    'A window the length of the pattern slides across the text. Every letter count at zero means that start is an anagram.',
    {},
  );

  for (let i = 0; i < chars.length; i++) {
    const inCh = chars[i]!;
    diff[inCh!.charCodeAt(0) - A]!--;
    emit(
      'ADD',
      `+ '${inCh}'`,
      `Stretch the window right to index ${i}: consume '${inCh}', so its balance drops by 1 (we just paid off one owed letter, or went into surplus).`,
      // Until the next step drops its left letter, the stretched window is one wider than p.
      { r: i, winLo: Math.max(0, i - pLen), winHi: i },
    );

    if (i >= pLen) {
      const outIdx = i - pLen;
      const outCh = chars[outIdx]!;
      diff[outCh!.charCodeAt(0) - A]!++;
      emit(
        'DROP',
        `- '${outCh}'`,
        `Window now exceeds length ${pLen}, so bite off the left letter '${outCh}' at index ${outIdx}: undo its effect by adding 1 back. The window stays exactly ${pLen} wide.`,
        { r: i, dropped: outIdx, winLo: i - pLen + 1, winHi: i },
      );
    }

    if (i >= pLen - 1) {
      const lo = i - pLen + 1;
      const nz = countNonZero();
      if (nz === 0) {
        found.push(lo);
        emit(
          'MATCH',
          `start ${lo}`,
          `Every letter count is 0 — the window s[${lo}..${i}] = "${s.slice(lo, i + 1)}" is an anagram of "${p}". Record start index ${lo}.`,
          { r: i, winLo: lo, winHi: i },
          'good',
        );
      } else {
        emit(
          'CHECK',
          `${nz} off`,
          `Check window s[${lo}..${i}] = "${s.slice(lo, i + 1)}": ${nz} letter${nz === 1 ? '' : 's'} still off-balance, so it is not an anagram. Slide on.`,
          { r: i, winLo: lo, winHi: i },
        );
      }
    }
  }

  emit(
    'DONE',
    found.length ? `[${found.join(', ')}]` : 'none',
    `Scan complete. Anagram start indices: ${found.length ? `[${found.join(', ')}]` : 'none'}. Time O(n), Space O(1) — a fixed 26-slot count regardless of input size.`,
    { done: true },
    found.length ? 'good' : 'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<AnagramState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.r !== null) pointers.push({ i: s.r, label: 'r', tone: 'accent', place: 'above' });
  if (s.winLo !== null)
    pointers.push({ i: s.winLo, label: 'start', tone: 'good', place: 'below' });
  // Above, beside r: start sits right next to the dropped index, so they would crowd below.
  if (s.dropped !== null)
    pointers.push({ i: s.dropped, label: 'drop', tone: 'bad', place: 'above' });

  // The window turns green only on the step that finds it is an anagram.
  const isMatch = frame.move.type === 'MATCH';
  const tone = (i: number) =>
    isMatch && s.winLo !== null && s.winHi !== null && i >= s.winLo && i <= s.winHi
      ? 'match'
      : '';

  const window: [number, number] | null =
    s.winLo !== null && s.winHi !== null ? [s.winLo, s.winHi] : null;
  const winText = window ? `"${s.chars.slice(window[0], window[1] + 1).join('')}"` : '—';

  // Balance (need − have) for every letter of s or p: green at 0, red while off.
  const letters = [...new Set([...s.chars, ...s.p])].sort();
  const balance = letters.map((ch) => s.diff[ch.charCodeAt(0) - A]!);
  const seeded = s.pLen <= s.chars.length;
  const changed =
    frame.move.type === 'ADD' && s.r !== null
      ? { ch: s.chars[s.r]!, label: '−1' }
      : frame.move.type === 'DROP' && s.dropped !== null
        ? { ch: s.chars[s.dropped]!, label: '+1' }
        : null;
  const balancePointers: ArrayPointer[] = changed
    ? [{ i: letters.indexOf(changed.ch), label: changed.label, tone: 'accent', place: 'above' }]
    : [];
  const rowLabel = cn('text-right font-mono', vizText.xs, 'text-ink3');

  const rail = (
    <RailResult
      label="starts"
      value={s.found.length ? `[${s.found.join(', ')}]` : s.done ? 'none' : '…'}
      tone={s.done ? (s.found.length ? 'good' : 'bad') : 'accent'}
    />
  );

  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        p = <span className="font-mono text-ink">"{s.p}"</span>
        {' · '}window = <span className="font-mono text-ink">{winText}</span>
        {seeded && (
          <>
            {' · '}letters off ={' '}
            <span className={cn('font-mono', s.nonZero === 0 ? 'text-good' : 'text-ink')}>
              {s.nonZero}
            </span>
          </>
        )}
      </div>
      <div className="grid items-center gap-x-3" style={{ gridTemplateColumns: 'auto auto' }}>
        <span className={rowLabel}>s</span>
        <ArrayRow values={s.chars} cellTone={tone} pointers={pointers} windowRange={window} />
        {seeded && (
          <>
            <span className={rowLabel}>need − have</span>
            <ArrayRow
              values={balance}
              cellTone={(i) => (balance[i] === 0 ? 'found' : 'bad')}
              pointers={balancePointers}
              windowRange={null}
              label={(i) => letters[i]!}
            />
          </>
        )}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<AnagramState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const win =
    s.winLo !== null && s.winHi !== null
      ? `"${s.chars.slice(s.winLo, s.winHi + 1).join('')}"`
      : '—';
  return (
    <VizInspector>
      <VizStatRow k="p" v={`"${s.p}"`} />
      <VizStatRow k="window len" v={s.pLen} />
      <VizStatRow k="r (right)" v={s.r ?? '—'} />
      <VizStatRow k="window" v={win} />
      <VizStatRow k="letters off" v={s.nonZero} />
      <VizStatRow
        k="matches"
        v={s.found.length ? `[${s.found.join(', ')}]` : s.done ? 'none' : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-find-anagram-substring-indices';
export const title = 'Find anagram substring indices';

function compute(s: string, p: string): number[] {
  if (p.length > s.length) return [];
  const diff = new Array<number>(26).fill(0);
  for (let i = 0; i < p.length; i++) diff[p.charCodeAt(i) - A]!++;
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    diff[s.charCodeAt(i) - A]!--;
    if (i >= p.length) diff[s.charCodeAt(i - p.length) - A]!++;
    if (i >= p.length - 1 && diff.every((d) => d === 0)) out.push(i - p.length + 1);
  }
  return out;
}










const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 's is cbaebabacd and p is abc. Which starts are anagrams?',
    choices: [
      { label: '[0, 6]. The windows are cba and bac', correct: true },
      { label: '[0]. Only a window that spells abc in order counts' },
      { label: '[0, 1, 6]. Every window that contains a, b, and c counts' },
      { label: 'Nothing. cba is not the same string as abc' },
    ],
    explain: 'cba at index 0 and bac at index 6 each hold one a, one b, and one c.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The right edge is the c at index 8, and the a at index 5 falls off. What is recorded?',
    choices: [
      { label: '6. The window bac has every count at zero', correct: true },
      { label: 'Nothing. The a that fell off is still counted' },
      { label: '8. The index of the newest letter is the start' },
      { label: '5. The letter that falls off is the start of the match' },
    ],
    explain: 'Adding c pays the leftover c, and dropping the a at index 5 clears the surplus a.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The right edge of cbaebabacd has just reached index 2. What is the window?',
    choices: [
      { label: 'cba, and every count is zero. Start 0 is already recorded', correct: true },
      { label: 'Still owed one a. The letters arrived as c, b, a' },
      { label: 'cbae. The window grows until the text ends' },
      { label: 'cba, but start 0 is stored only at the end of the scan' },
    ],
    explain: 'abc owes one of each letter. c, b, and a pay that debt, and the window stays three letters.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 's is abbaab and p is aab. Which windows count?',
    choices: [
      { label: '[2, 3]. The windows are baa and aab. abb is not a match', correct: true },
      { label: '[0]. abb contains a and b, so the first window counts' },
      { label: '[0, 2, 3]. Every window of length 3 that uses only a and b counts' },
      { label: 'Nothing. A pattern with a repeated letter has no anagram window' },
    ],
    explain: 'aab needs two a and one b. abb has the wrong amounts. baa and aab have the right amounts.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each letter enters and leaves a fixed-length window once. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n²) time and O(n) space — the pattern is compared with every substring' },
      { label: 'O(n) time and O(n) space — a count table is stored per start index' },
      { label: 'O(n · m log m) time and O(1) space — sort each window before comparing' },
    ],
    explain: 'The scan walks the text once, and the count table is a fixed alphabet.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'aa1', label: 's="cbaebabacd", p="abc"', value: { s: 'cbaebabacd', p: 'abc' } },
    { id: 'aa2', label: 's="abab", p="ab"', value: { s: 'abab', p: 'ab' } },
    {
      id: 'aa3',
      label: 's="abbaab", p="aab" (repeats)',
      value: { s: 'abbaab', p: 'aab' },
      hint: 'Expected [2, 3]: "abb" and "bba" hold the right letters in the wrong amounts (one a, two b\'s), so only "baa" at 2 and "aab" at 3 are anagrams — compare counts, not letter sets.',
    },
    {
      id: 'aa4',
      label: 's="ab", p="abc" (p longer)',
      value: { s: 'ab', p: 'abc' },
      hint: 'Expected []: p is longer than s, so no window of length 3 fits and the answer is an empty list.',
    },
  ] satisfies SampleInput<AnagramInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AnagramState | undefined;
    const result = s ? compute(s.chars.join(''), s.p) : [];
    return result.length
      ? { ok: true, label: `starts [${result.join(',')}]` }
      : { ok: false, label: 'starts [] (no anagram)' };
  },
};
