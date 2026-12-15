import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';

interface LrsInput {
  str: string;
}

// One suffix str[start:], kept with its start index so the sort can be traced.
interface Suffix {
  start: number;
  text: string;
}

// Mirrors the Go reference: build the n suffixes, sort them, then compare each
// sorted suffix with the one before it and keep the longest common prefix.
interface LrsState {
  str: string;
  suffixes: Suffix[]; // index order before the sort, sorted order after it
  sorted: boolean;
  pair: number | null; // sorted position i whose pair (i - 1, i) is being compared
  lcps: (number | null)[]; // common-prefix length with the previous sorted suffix
  best: string; // longest common prefix found so far
  bestAt: number | null; // sorted position i whose pair produced `best`
  done: boolean;
}

function lcpLength(a: string, b: string): number {
  const limit = Math.min(a.length, b.length);
  let length = 0;
  while (length < limit && a[length] === b[length]) length++;
  return length;
}

const quoted = (text: string) => `"${text}"`;

function record({ str }: LrsInput): Frame<LrsState>[] {
  const n = str.length;
  let suffixes: Suffix[] = Array.from({ length: n }, (_, start) => ({
    start,
    text: str.slice(start),
  }));
  let sorted = false;
  const lcps: (number | null)[] = new Array<number | null>(n).fill(null);
  let best = '';
  let bestAt: number | null = null;

  const { emit, frames } = createPrepRecorder<LrsState>(() => ({
    str,
    suffixes: suffixes.map((suffix) => ({ ...suffix })),
    sorted,
    pair: null,
    lcps: lcps.slice(),
    best,
    bestAt,
    done: false,
  }));

  emit(
    'INIT',
    `str=${quoted(str)}`,
    `Longest repeated substring of "${str}": a substring occurs at least twice exactly when two different suffixes start with it. So list the suffixes, sort them, and compare each suffix only with its sorted neighbor.`,
  );

  if (n === 0) {
    emit(
      'DONE',
      '""',
      'The string is empty, so there are no suffixes to compare and the answer is the empty string "".',
      { done: true },
      'good',
    );
    return frames;
  }

  emit(
    'SUFFIXES',
    `${n} suffixes`,
    `Take the ${n} suffixes str[i:] in index order: ${suffixes.map((s) => quoted(s.text)).join(', ')}.`,
  );

  suffixes = suffixes.slice().sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  sorted = true;
  emit(
    'SORT',
    'sort suffixes',
    `Sort them lexicographically: ${suffixes.map((s) => quoted(s.text)).join(', ')}. Suffixes that begin with the same letters are now neighbors, so the longest prefix any two suffixes share is also shared by some adjacent pair.`,
  );

  for (let i = 1; i < n; i++) {
    const prev = suffixes[i - 1]!.text;
    const cur = suffixes[i]!.text;
    const length = lcpLength(prev, cur);
    lcps[i] = length;
    const common = prev.slice(0, length);
    const before = best;
    const better = length > before.length;
    if (better) {
      best = common;
      bestAt = i;
    }
    const shared =
      length === 0
        ? 'share no leading character'
        : length === 1
          ? `share their first character, "${common}"`
          : `share their first ${length} characters, "${common}"`;
    const bestSoFar = before
      ? `the best so far, "${before}" (length ${before.length})`
      : 'the best so far (still empty, length 0)';
    emit(
      better ? 'BEST' : 'COMPARE',
      `lcp=${length}`,
      better
        ? `Compare sorted neighbors "${prev}" and "${cur}": they ${shared}. ${length} beats ${bestSoFar}, so "${common}" is the new longest repeat.`
        : `Compare sorted neighbors "${prev}" and "${cur}": they ${shared}. ${length} does not beat ${bestSoFar}, so keep it.`,
      { pair: i },
      better ? 'good' : undefined,
    );
  }

  if (best) {
    const starts: number[] = [];
    for (let i = 0; i + best.length <= n; i++) if (str.startsWith(best, i)) starts.push(i);
    const overlaps = starts.some((start, k) => k > 0 && start - starts[k - 1]! < best.length);
    const where =
      starts.length > 1
        ? `${starts.slice(0, -1).join(', ')} and ${starts[starts.length - 1]}`
        : String(starts[0]);
    emit(
      'DONE',
      quoted(best),
      `No sorted neighbors share more than ${best.length} characters, so "${best}" is the longest substring that occurs at least twice in "${str}" — it starts at indices ${where}${overlaps ? ', and those copies overlap' : ''}.`,
      { pair: bestAt, done: true },
      'good',
    );
  } else {
    emit(
      'DONE',
      '""',
      `Every sorted neighbor pair shares 0 leading characters, so no substring of "${str}" occurs twice. Return the empty string "".`,
      { done: true },
      'good',
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<LrsState>) {
  const s = frame.state;
  const focus = s.done ? s.bestAt : s.pair;
  const focusLength = focus !== null ? (s.lcps[focus] ?? 0) : 0;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="order" v={s.sorted ? 'sorted' : 'by index'} />
        <RailStat k="pair" v={s.pair !== null ? `${s.pair - 1} · ${s.pair}` : '—'} />
        <RailStat
          k="lcp"
          v={s.pair !== null ? String(s.lcps[s.pair] ?? 0) : '—'}
          tone="accent"
        />
      </RailGroup>
      <RailResult
        label="longest repeat"
        value={s.best ? quoted(s.best) : '""'}
        tone={s.done ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        str = <span className="font-mono text-ink">{quoted(s.str)}</span>
        {' · '}
        {s.sorted ? 'suffixes in sorted order' : 'suffixes in index order'}
      </div>
      <div className="mt-1 flex flex-col gap-0.5">
        {s.suffixes.map((suffix, pos) => {
          const inFocus = focus !== null && (pos === focus || pos === focus - 1);
          const lit = inFocus ? focusLength : 0;
          const lcp = s.lcps[pos];
          return (
            <div
              key={suffix.start}
              className={cn(
                'flex items-center gap-2 rounded border px-2 py-0.5 font-mono',
                vizText.sm,
                inFocus
                  ? s.done
                    ? 'border-good text-good'
                    : 'border-accent bg-accentbg'
                  : 'border-edge',
              )}
            >
              <span className="w-10 text-ink3">i={suffix.start}</span>
              <span className="flex-1 text-ink">
                <span className={lit ? 'font-bold text-accent' : undefined}>
                  {suffix.text.slice(0, lit)}
                </span>
                {suffix.text.slice(lit)}
              </span>
              <span className="text-ink3">
                {s.sorted && pos > 0 ? `lcp ${lcp === null || lcp === undefined ? '·' : lcp}` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LrsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = s.pair !== null ? s.suffixes[s.pair - 1] : undefined;
  const cur = s.pair !== null ? s.suffixes[s.pair] : undefined;
  return (
    <VizInspector>
      <VizStatRow k="string" v={quoted(s.str)} />
      <VizStatRow k="suffixes" v={`${s.suffixes.length} (${s.sorted ? 'sorted' : 'index order'})`} />
      <VizStatRow
        k="pair"
        v={prev && cur ? `${quoted(prev.text)} · ${quoted(cur.text)}` : '—'}
      />
      <VizStatRow k="lcp" v={s.pair !== null ? (s.lcps[s.pair] ?? 0) : '—'} />
      <VizStatRow k="longest repeat" v={quoted(s.best)} />
    </VizInspector>
  );
}

export const manifestId = 'prep-tries-longest-repeated-substring';
export const title = 'Longest repeated substring';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-tries-longest-repeated-substring');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'lrs1', label: '"abab" → "ab"', value: { str: 'abab' } },
    { id: 'lrs2', label: '"banana" → "ana"', value: { str: 'banana' } },
    {
      id: 'lrs3',
      label: '"abcd" → "" (no repeat)',
      hint: 'Returns "": all four letters differ, so every sorted neighbor pair shares 0 leading characters and no substring occurs twice — not a one-letter slice.',
      value: { str: 'abcd' },
    },
    {
      id: 'lrs4',
      label: '"aaaa" → "aaa"',
      hint: 'Returns "aaa": it starts at indices 0 and 1 (overlapping copies count). Sorted, the suffixes are a, aa, aaa, aaaa, and only the last neighbor pair (aaa, aaaa) shares 3 characters, so the scan must reach the final pair.',
      value: { str: 'aaaa' },
    },
  ] satisfies SampleInput<LrsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LrsState | undefined;
    return s?.done ? { ok: true, label: quoted(s.best) } : { ok: false, label: 'incomplete' };
  },
};
