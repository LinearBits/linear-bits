import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { diffMap, HashRow, MapShelf, type RowCell, type Tone } from './hash-family-kit';

interface FirstUniqueInput {
  s: string;
}

interface FirstUniqueState {
  chars: string[];
  phase: 'count' | 'scan' | 'done';
  i: number | null; // current index being inspected
  freq: [string, number][]; // frequency map entries so far
  curChar: string | null; // character at index i
  curCount: number | null; // its count (during the scan phase)
  answer: number | null; // first index with count 1, or -1 when finished
  done: boolean;
}

function record({ s }: FirstUniqueInput): Frame<FirstUniqueState>[] {
  const chars = s.split('');
  const cnt = new Map<string, number>();

  const { emit, frames } = createPrepRecorder<FirstUniqueState>(() => ({
    chars,
    phase: 'count',
    i: null,
    freq: [...cnt.entries()],
    curChar: null,
    curCount: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    'A frequency map counts each character. The answer is the earliest index whose count is 1.',
    { phase: 'count' },
  );

  // Pass 1: build the frequency map.
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    cnt.set(c!, (cnt.get(c!) ?? 0) + 1);
    emit(
      'COUNT',
      `cnt['${c}']=${cnt.get(c!)}`,
      `Pass 1, index ${i}: character '${c}'. Increment its tally — cnt['${c}'] is now ${cnt.get(c!)}.`,
      { phase: 'count', i, curChar: c },
    );
  }

  emit(
    'COUNTED',
    'counts ready',
    `Pass 1 complete. The frequency map now holds the count of every character. Begin pass 2: walk the string left to right and stop at the first character whose count is 1.`,
    { phase: 'scan' },
  );

  // Pass 2: find the first index whose count is 1.
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const count = cnt.get(c!) ?? 0;
    if (count === 1) {
      emit(
        'FOUND',
        `index ${i}`,
        `Pass 2, index ${i}: '${c}' has count ${count} — it is unique. This is the first such character, so return index ${i}.`,
        { phase: 'done', i, curChar: c, curCount: count, answer: i, done: true },
        'good',
      );
      return frames;
    }
    emit(
      'SCAN',
      `'${c}' x${count}`,
      `Pass 2, index ${i}: '${c}' appears ${count} times — not unique. Keep scanning.`,
      { phase: 'scan', i, curChar: c, curCount: count },
    );
  }

  emit(
    'DONE',
    'no unique',
    `Scanned the whole string and every character repeats — there is no unique character, so return -1.`,
    { phase: 'done', answer: -1, done: true },
    'bad',
  );
  return frames;
}

const UNIQUE_STEPS = [
  { id: 'count', label: 'Pass 1 · count' },
  { id: 'scan', label: 'Pass 2 · scan' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<FirstUniqueState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 2 : s.phase === 'scan' ? 1 : 0;
  const diff = diffMap(s.freq, previousFrame?.state.freq);
  const countOf = new Map(s.freq);
  const counted = s.phase !== 'count' || move === 'COUNTED';
  const scanning = s.phase === 'scan' || s.done;
  const found = s.answer !== null && s.answer >= 0 ? s.answer : null;
  const missing = s.done && s.answer === -1;
  // Proof a scanned character repeats: link it to its other sighting.
  let twin: number | null = null;
  if (s.phase === 'scan' && s.i !== null && (s.curCount ?? 0) > 1) {
    twin = s.chars.findIndex((c, j) => c === s.curChar && j !== s.i);
  }
  const story =
    found !== null
      ? `'${s.chars[found]!}' is unique → ${found}`
      : missing
        ? 'every char repeats → −1'
        : s.phase === 'count' && s.curChar !== null
          ? `cnt['${s.curChar}'] = ${countOf.get(s.curChar) ?? 0}`
          : move === 'COUNTED'
            ? 'counts ready'
            : s.phase === 'scan' && s.curChar !== null
              ? `'${s.curChar}' ×${s.curCount} · keep going`
              : `${s.chars.length} chars`;
  const cells: RowCell[] = s.chars.map((c, index) => {
    const n = countOf.get(c) ?? 0;
    let tone: Tone | '' = '';
    if (missing) tone = 'dim';
    else if (index === found) tone = 'good';
    else if (index === s.i) tone = 'now';
    else if (index === twin) tone = 'bad';
    else if (s.phase === 'count' && s.i !== null && index < s.i) tone = 'mem';
    else if (scanning && s.i !== null && index < s.i) tone = 'dim';
    return {
      value: c,
      tone,
      ...(counted
        ? {
            sub: `×${n}`,
            subTone:
              n === 1
                ? ('good' as const)
                : index === s.i || index === twin
                  ? ('bad' as const)
                  : ('' as const),
          }
        : {}),
    };
  });
  return (
    <ArrayCanvas
      className="hk-board"
      steps={UNIQUE_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'pass', v: s.phase === 'count' ? '1' : s.phase === 'scan' ? '2' : 'done' },
        { k: 'char', v: s.curChar === null ? '—' : `'${s.curChar}'` },
        {
          k: 'answer',
          v: s.answer === null ? '…' : String(s.answer),
          ...(found !== null ? { tone: 'yes' as const } : missing ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={[
          {
            at: missing ? null : s.i,
            label: 'i',
            ...(found !== null ? { tone: 'good' as const } : {}),
          },
        ]}
        links={
          twin !== null && twin >= 0 && s.i !== null
            ? [{ from: s.i, to: twin, tone: 'bad', label: `×${s.curCount}` }]
            : []
        }
      />
      <MapShelf
        label="freq"
        kv="char → count"
        tiles={s.freq.map(([c, n]) => ({
          id: c,
          k: c,
          v: n,
          pips: n,
          tone:
            found !== null
              ? c === s.chars[found]
                ? 'hit'
                : 'dim'
              : missing
                ? 'dim'
                : s.phase === 'count'
                  ? diff.added.has(c)
                    ? 'new'
                    : diff.was.has(c)
                      ? 'bump'
                      : undefined
                  : c === s.curChar
                    ? n === 1
                      ? 'hit'
                      : 'miss'
                    : undefined,
          ...(diff.was.has(c) ? { was: diff.was.get(c) as number } : {}),
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<FirstUniqueState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="char" v={s.curChar !== null ? `'${s.curChar}'` : '—'} />
      <VizStatRow k="count" v={s.curCount ?? '—'} />
      <VizStatRow k="distinct chars" v={s.freq.length} />
      <VizStatRow k="answer" v={s.answer !== null ? s.answer : s.done ? -1 : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-find-first-unique-character';
export const title = 'Find first unique character';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The string is notebook. What is the index of the first character that appears once?',
    choices: [
      {
        label: '0. n appears once. o appears three times, so index 1 is not unique',
        correct: true,
      },
      { label: '1. The first o is the first character that will repeat' },
      { label: '2. t is unique, and a later unique letter replaces n' },
      { label: '-1. o repeats, so the whole string has no unique character' },
    ],
    explain: 'n, t, e, b, and k each appear once. n is the earliest of them.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The second scan of notebook is at index 0, and n has count 1. What is returned?',
    choices: [
      { label: '0. Do not continue to o, whose count is 3, or to t at index 2', correct: true },
      { label: 'The scan skips n and looks for a repeated letter first' },
      { label: '2. t is the first unique letter after the repeated o' },
      { label: '1. The second scan starts at the first repeated letter' },
    ],
    explain: 'Index 0 already has a count of 1, so the later unique letters are not needed.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'notebook has been counted, and the second scan has not started. What is known?',
    choices: [
      { label: 'n is 1 and o is 3. No index has been returned yet', correct: true },
      { label: 'Index 0 was returned during pass 1 before all character counts finished' },
      { label: 'o is 1. Only the first o has been counted' },
      { label: 'n was dropped. A letter that appears once is removed from the map' },
    ],
    explain:
      'The first pass sees every letter, including the two later o letters, before any index is chosen.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The string is aabb. What is the index of the first unique character?',
    choices: [
      { label: '-1. a and b each appear twice', correct: true },
      { label: '0. The first character is unique until a later copy is seen' },
      { label: '2. The first b is unique because it differs from a' },
      { label: '1. The second a is the answer because it is the first repeated index' },
    ],
    explain: 'Both letters finish with count 2. The second scan never sees a count of 1.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'The string is scanned twice, and the counts cover a fixed alphabet. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n²) time and O(n) space — every pair of letters is compared' },
      { label: 'O(n) time and O(n) space — a count is stored for every distinct string' },
      { label: 'O(n log n) time and O(1) space — sort all characters before counting' },
    ],
    explain:
      'Two linear scans count the letters and then walk them in order. The map has one slot per letter of the alphabet.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ffu1', label: '"notebook"', value: { s: 'notebook' } },
    { id: 'ffu2', label: '"aabb"', value: { s: 'aabb' } },
  ] satisfies SampleInput<FirstUniqueInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FirstUniqueState | undefined;
    const ans = s?.answer ?? -1;
    return ans >= 0
      ? { ok: true, label: `index ${ans}` }
      : { ok: false, label: '-1 (no unique char)' };
  },
};
