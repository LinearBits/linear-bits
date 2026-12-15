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
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface HappyInput {
  a: number;
  b: number;
  c: number;
}

interface CountEntry {
  ch: string;
  cnt: number;
}

interface HappyState {
  res: string[]; // characters chosen so far, in order
  counts: CountEntry[]; // sorted-by-remaining view of the three letters
  pickIdx: number | null; // index into `counts` we just chose (in sorted order)
  skipIdx: number | null; // index we had to skip (would make 3-in-a-row)
  done: boolean;
}

const CHARS = ['a', 'b', 'c'] as const;

function record({ a, b, c }: HappyInput): Frame<HappyState>[] {
  const res: string[] = [];
  // Mutable (count, letter) pairs, re-sorted IN PLACE every round like the Go code:
  // the sort is stable, so ties keep the order the previous round left behind.
  const counts: CountEntry[] = [
    { ch: 'a', cnt: a },
    { ch: 'b', cnt: b },
    { ch: 'c', cnt: c },
  ];

  const { emit, frames } = createPrepRecorder<HappyState>(() => ({
    res: res.slice(),
    counts: [],
    pickIdx: null,
    skipIdx: null,
    done: false,
  }));

  const sortedView = () => counts.slice().sort((x, y) => y.cnt - x.cnt);

  emit(
    'INIT',
    `a=${a} b=${b} c=${c}`,
    `Longest Happy String: build the longest string using a=${a} 'a', b=${b} 'b', c=${c} 'c' with no three of the same letter in a row. Greedily, each round we re-sort the three piles and try the letter with the most remaining.`,
    { counts: sortedView().map((e) => ({ ...e })), pickIdx: null, skipIdx: null, done: false },
  );

  while (true) {
    const sorted = counts.sort((x, y) => y.cnt - x.cnt);
    let pick = -1;
    let skip: number | null = null;
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i]!.cnt === 0) continue;
      const n = res.length;
      if (n >= 2 && res[n - 1]! === sorted[i]!.ch && res[n - 2]! === sorted[i]!.ch) {
        // Would create three-in-a-row; remember the first such skip for teaching.
        if (skip === null) skip = i;
        continue;
      }
      pick = i;
      break;
    }

    if (pick === -1) {
      const left = sorted.filter((e) => e.cnt > 0);
      const why =
        left.length === 0
          ? 'Every count is 0, so all the letters are used.'
          : `Only '${left[0]!.ch}' is left (${left[0]!.cnt}), and the tail is already "${left[0]!.ch}${left[0]!.ch}", so one more would make three in a row; ${left[0]!.cnt === 1 ? 'that one stays' : `those ${left[0]!.cnt} stay`} unused.`;
      emit(
        'DONE',
        `len=${res.length}`,
        `No letter can be appended. ${why} The happy string is "${res.join('')}" (length ${res.length}).`,
        { counts: sorted.map((e) => ({ ...e })), pickIdx: null, skipIdx: null, done: true },
        'good',
      );
      break;
    }

    const chosen = sorted[pick]!.ch;
    const tied = sorted.some((e, k) => k !== pick && k !== skip && e.cnt === sorted[pick]!.cnt);
    if (skip !== null) {
      emit(
        'SKIP',
        `skip ${sorted[skip]!.ch}`,
        `The highest-remaining letter '${sorted[skip]!.ch}' already sits at the tail twice ("${res
          .slice(-2)
          .join(
            '',
          )}"), so using it again would make three in a row. Skip it and drop to the next-best letter.`,
        { counts: sorted.map((e) => ({ ...e })), pickIdx: pick, skipIdx: skip, done: false },
      );
    }

    // Append the chosen char and decrement its real count.
    res.push(chosen);
    const real = counts.find((e) => e.ch === chosen)!;
    real.cnt--;
    const after = sortedView();
    emit(
      'PICK',
      `+${chosen}`,
      `Append '${chosen}' (${tied ? 'tied for the most remaining among the legal letters; the stable re-sort left it first' : 'the letter with the most remaining that is still legal here'}). It now has ${real.cnt} left. String so far: "${res.join('')}".`,
      {
        counts: after.map((e) => ({ ...e })),
        // locate the chosen char in the freshly-sorted view for the pointer
        pickIdx: after.findIndex((e) => e.ch === chosen),
        skipIdx: null,
        done: false,
      },
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<HappyState>) {
  const s = frame.state;
  const chars = s.res.length > 0 ? s.res : ['·'];
  // Colour the tail pair so the "no 3-in-a-row" rule is visible.
  const n = s.res.length;
  const tone = (i: number) => {
    if (s.res.length === 0) return '';
    if (s.done) return 'found';
    if (i === n - 1) return 'match';
    if (i === n - 2) return 'in-window';
    return '';
  };
  const pointers: ArrayPointer[] = [];
  if (n > 0) pointers.push({ i: n - 1, label: 'tail', tone: 'accent', place: 'above' });

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        remaining:{' '}
        {s.counts.map((e, k) => (
          <span key={e.ch} className="font-mono text-ink">
            {k > 0 ? ' · ' : ''}
            {e.ch}={e.cnt}
          </span>
        ))}
      </div>
      <ArrayRow values={chars} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.base, s.done ? 'text-good' : 'text-ink3')}>
        {s.done ? '→ ' : ''}"{s.res.join('')}"{s.done ? ` (len ${s.res.length})` : ''}
      </div>
      {!s.done && s.skipIdx !== null && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-bad')}>
          skip {s.counts[s.skipIdx]?.ch} (would be 3 in a row)
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<HappyState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const byChar = (ch: string) => s.counts.find((e) => e.ch === ch)?.cnt ?? 0;
  const tail = s.res.slice(-2).join('') || '—';
  return (
    <VizInspector>
      <VizStatRow k="remaining a" v={byChar('a')} />
      <VizStatRow k="remaining b" v={byChar('b')} />
      <VizStatRow k="remaining c" v={byChar('c')} />
      <VizStatRow k="length" v={s.res.length} />
      <VizStatRow k="tail (last 2)" v={tail} />
      <VizStatRow k="result" v={s.done ? `"${s.res.join('')}"` : '…'} />
    </VizInspector>
  );
}

function solve(a: number, b: number, c: number): string {
  const res: string[] = [];
  const counts: CountEntry[] = [
    { ch: 'a', cnt: a },
    { ch: 'b', cnt: b },
    { ch: 'c', cnt: c },
  ];
  for (;;) {
    const sorted = counts.sort((x, y) => y.cnt - x.cnt);
    let pick = -1;
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i]!.cnt === 0) continue;
      const n = res.length;
      if (n >= 2 && res[n - 1]! === sorted[i]!.ch && res[n - 2]! === sorted[i]!.ch) continue;
      pick = i;
      break;
    }
    if (pick === -1) break;
    const chosen = sorted[pick]!.ch;
    res.push(chosen);
    counts.find((e) => e.ch === chosen)!.cnt--;
  }
  return res.join('');
}

export const manifestId = 'prep-strings-longest-happy-string';
export const title = 'Longest Happy String';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-longest-happy-string');
/**
 * Every happy string of maximum length for these counts. Many answers are valid,
 * so the judge accepts any of them (one-of) instead of the old shape-only check.
 * linear-learn's generate-runner-cases.mts reuses it for the server-private judge case.
 */
export function validAnswers({ a, b, c }: HappyInput): string[] {
  const left = [a, b, c];
  const memo = new Map<string, number>();
  // Longest happy continuation from here: stock `left`, tail letter `last` repeated `run` times.
  const longest = (last: number, run: number): number => {
    const key = `${left.join(',')}|${last}|${run}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let best = 0;
    for (let k = 0; k < 3; k++) {
      const stock = left[k] ?? 0;
      if (stock === 0 || (k === last && run === 2)) continue;
      left[k] = stock - 1;
      best = Math.max(best, 1 + longest(k, k === last ? run + 1 : 1));
      left[k] = stock;
    }
    memo.set(key, best);
    return best;
  };
  const target = longest(-1, 0);
  const answers: string[] = [];
  const walk = (prefix: string, last: number, run: number) => {
    if (prefix.length === target) {
      answers.push(prefix);
      return;
    }
    for (const [k, ch] of CHARS.entries()) {
      const stock = left[k] ?? 0;
      if (stock === 0 || (k === last && run === 2)) continue;
      const nextRun = k === last ? run + 1 : 1;
      left[k] = stock - 1;
      if (prefix.length + 1 + longest(k, nextRun) === target) walk(prefix + ch, k, nextRun);
      left[k] = stock;
    }
  };
  walk('', -1, 0);
  return answers;
}

const inputs = [
  { id: 'lhs1', label: 'a=1 b=1 c=7', value: { a: 1, b: 1, c: 7 } },
  { id: 'lhs2', label: 'a=2 b=2 c=1', value: { a: 2, b: 2, c: 1 } },
  {
    id: 'lhs3',
    label: 'a=4 b=4 c=0',
    value: { a: 4, b: 4, c: 0 },
    hint: 'Length 8, e.g. "abbaabba": all four a’s and four b’s fit with no triple. Re-sorting every round matters here — sorting only once keeps choosing a and ends at "aabaabb" (length 7).',
  },
  {
    id: 'lhs4',
    label: 'a=0 b=0 c=7',
    value: { a: 0, b: 0, c: 7 },
    hint: '"cc" (length 2): with no other letter to break the run, a third c is never legal, so five c’s stay unused. A guard that refuses any repeat of the last letter would stop at "c".',
  },
] satisfies SampleInput<HappyInput>[];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs,
  runnerCases: inputs.map((input) => ({
    id: input.id,
    inputId: input.id,
    comparator: { kind: 'one-of' as const, options: validAnswers(input.value) },
  })),
  record,
  View,
  Inspector,
  verdict: (frames) => {
    void CHARS;
    const s = frames[frames.length - 1]?.state as HappyState | undefined;
    const str = s ? s.res.join('') : '';
    return { ok: str.length > 0, label: `"${str}" (len ${str.length})` };
  },
};

// Local reference implementation kept for parity/testing with the Go solution.
void solve;
