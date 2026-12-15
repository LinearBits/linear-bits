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

interface WordWrapInput {
  words: string[];
  maxWidth: number;
}

interface WordWrapState {
  words: string[];
  maxWidth: number;
  // Optimal cost to wrap words[i..n); INF = not yet computed.
  dp: number[];
  // next[i] = index just past the last word placed on the line starting at i.
  next: number[];
  i: number | null; // line-start word being solved (outer loop)
  j: number | null; // last word tried on this candidate line (inner loop)
  length: number | null; // width of words[i..j] with single spaces
  cost: number | null; // rem^2 + dp[j+1] for the current candidate
  lines: string[] | null; // null is the fail-closed sentinel for an impossible wrap
  done: boolean;
}

const INF = Number.MAX_SAFE_INTEGER;

function joinWords(words: string[]): string {
  return words.join(' ');
}

function byteLength(word: string): number {
  return new TextEncoder().encode(word).length;
}

function record({ words, maxWidth }: WordWrapInput): Frame<WordWrapState>[] {
  const n = words.length;
  const widths = words.map(byteLength);
  const dp = new Array<number>(n + 1).fill(INF);
  const next = new Array<number>(Math.max(n, 0)).fill(0);
  dp[n]! = 0;

  const { emit, frames } = createPrepRecorder<WordWrapState>(() => ({
    words,
    maxWidth,
    dp: dp.slice(),
    next: next.slice(),
    i: null,
    j: null,
    length: null,
    cost: null,
    lines: [],
    done: false,
  }));

  emit(
    'INIT',
    `maxWidth=${maxWidth}`,
    `Word Wrap: pack these ${n} word${n === 1 ? '' : 's'} into lines no wider than ${maxWidth}. Each non-last line pays slack² (the leftover space squared). dp[i] = the minimum total cost to wrap words[i..end], solved right-to-left so dp[i+1..] are already known.`,
    {},
  );

  const oversized = widths.findIndex((width) => width > maxWidth);
  if (oversized >= 0) {
    emit(
      'NO_SOLUTION',
      `word ${oversized} is too wide`,
      `"${words[oversized]}" has UTF-8 byte width ${widths[oversized]}, which exceeds maxWidth ${maxWidth}. No legal wrapping exists, so return null instead of entering reconstruction.`,
      { i: oversized, length: widths[oversized]!, lines: null, done: true },
      'bad',
    );
    return frames;
  }

  for (let i = n - 1; i >= 0; i--) {
    dp[i]! = INF;
    let length = 0;
    emit(
      'LINE',
      `i=${i}`,
      `Solve dp[${i}]: what is the cheapest way to lay out lines starting from word "${words[i]!}"? Try every line that begins at word ${i}, adding one more word at a time until it overflows.`,
      { i, length: 0 },
    );

    for (let j = i; j < n; j++) {
      if (j > i) length++; // the space before words[j]!
      length += widths[j]!;

      if (length > maxWidth) {
        emit(
          'OVERFLOW',
          `${length}>${maxWidth}`,
          `Adding "${words[j]!}" makes the line width ${length}, which exceeds ${maxWidth}. No line can hold words ${i}..${j} or beyond, so stop extending this line.`,
          { i, j, length },
          'bad',
        );
        break;
      }

      let cost = 0;
      if (j < n - 1) {
        const rem = maxWidth - length;
        cost = rem * rem + dp[j + 1]!;
        emit(
          'TRY',
          `cost=${cost}`,
          `Line = words ${i}..${j} ("${joinWords(words.slice(i, j + 1))}"), width ${length}, slack ${rem}. Cost = slack² + dp[${j + 1}] = ${rem}² + ${dp[j + 1]!} = ${cost}. Break after word ${j}?`,
          { i, j, length, cost },
        );
      } else {
        emit(
          'TRY',
          `cost=0`,
          `Line = words ${i}..${j} ("${joinWords(words.slice(i, j + 1))}") reaches the last word, width ${length} ≤ ${maxWidth}. The final line is free (no slack penalty), so this candidate costs 0.`,
          { i, j, length, cost: 0 },
        );
      }

      if (cost < dp[i]!) {
        dp[i]! = cost;
        next[i]! = j + 1;
        emit(
          'PICK',
          `dp[${i}]=${cost}`,
          `${cost} beats the best cost seen for dp[${i}], so record it: dp[${i}] = ${cost} and cut the first line right after word ${j} (next[${i}] = ${j + 1}).`,
          { i, j, length, cost, dp: dp.slice(), next: next.slice() },
          'good',
        );
      }
    }
  }

  // Reconstruct the wrapped lines by following next[] from word 0.
  const lines: string[] = [];
  let cur = 0;
  while (cur < n) {
    const nextCur = next[cur];
    if (nextCur === undefined || nextCur <= cur) {
      emit(
        'NO_SOLUTION',
        `no cut at ${cur}`,
        `No advancing cut was recorded at word ${cur}. Return null so reconstruction cannot loop forever.`,
        { i: cur, lines: null, done: true },
        'bad',
      );
      return frames;
    }
    const end = nextCur - 1;
    lines.push(joinWords(words.slice(cur, end + 1)));
    cur = nextCur;
  }

  emit(
    'DONE',
    `cost=${n > 0 ? dp[0]! : 0}`,
    `Table complete. dp[0] = ${n > 0 ? dp[0]! : 0} is the minimum total slack² cost; following next[] from word 0 gives the lines ${JSON.stringify(lines)}.`,
    { done: true, lines },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<WordWrapState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  if (s.j !== null) pointers.push({ i: s.j, label: 'j', tone: 'warn', place: 'below' });

  const overflow = s.length !== null && s.length > s.maxWidth;
  const tone = (idx: number) => {
    // The word that breaks the width (or can never fit) is the one to blame.
    if (s.done && s.lines === null && s.i === idx) return 'bad';
    if (overflow && s.j === idx) return 'bad';
    if (s.i !== null && s.j !== null && idx >= s.i && idx <= s.j) return 'in-window';
    if (s.i === idx) return 'match';
    return '';
  };

  const cost = (v: number) => (v >= INF ? '∞' : v);
  // A line drawn between margins maxWidth apart: the gap before the right bar is
  // the slack, and anything past it spills over in red.
  const lineBox = (text: string) => (
    <span style={{ whiteSpace: 'pre' }}>
      │{text.slice(0, s.maxWidth).padEnd(s.maxWidth, ' ')}│
      {text.length > s.maxWidth && <span className="text-bad">{text.slice(s.maxWidth)}</span>}
    </span>
  );

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        maxWidth = <span className="font-mono text-ink">{s.maxWidth}</span>
        {s.length !== null && (
          <>
            {' · '}line width ={' '}
            <span className={cn('font-mono', s.length > s.maxWidth ? 'text-bad' : 'text-ink')}>
              {s.length}
            </span>
          </>
        )}
        {s.cost !== null && !s.done && (
          <>
            {' · '}cost = <span className="font-mono text-ink">{s.cost}</span>
          </>
        )}
        {s.done && s.lines !== null && s.dp.length > 1 && (
          <>
            {' · '}min cost = <span className="font-mono text-good">{cost(s.dp[0]!)}</span>
          </>
        )}
      </div>

      <ArrayRow values={s.words} cellTone={tone} pointers={pointers} windowRange={null} />

      <div className={cn('mt-1 font-mono', vizText.xs, 'text-ink3')}>
        dp [{s.dp.map((v) => cost(v)).join(', ')}]
      </div>

      {s.lines !== null && s.lines.length > 0 ? (
        <div className="mt-1">
          {s.lines.map((ln, k, all) => {
            const slack = s.maxWidth - byteLength(ln);
            return (
              <div key={k} className={cn('font-mono text-good', vizText.sm)}>
                {lineBox(ln)}
                <span className="text-ink3">
                  {k < all.length - 1
                    ? `  slack ${slack}² = ${slack * slack}`
                    : '  last line, free'}
                </span>
              </div>
            );
          })}
        </div>
      ) : s.lines === null ? (
        <div className={cn('mt-1 font-mono text-bad', vizText.sm)}>→ null (no legal wrap)</div>
      ) : (
        s.i !== null &&
        s.j !== null && (
          <div className={cn('mt-1 font-mono text-ink2', vizText.sm)}>
            line {lineBox(joinWords(s.words.slice(s.i, s.j + 1)))}
          </div>
        )
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<WordWrapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const dpAt = (idx: number | null) =>
    idx !== null && idx >= 0 && idx < s.dp.length ? (s.dp[idx]! >= INF ? '∞' : s.dp[idx]!) : '—';
  return (
    <VizInspector>
      <VizStatRow k="maxWidth" v={s.maxWidth} />
      <VizStatRow k="i (line start)" v={s.i ?? '—'} />
      <VizStatRow k="j (last word)" v={s.j ?? '—'} />
      <VizStatRow k="line width" v={s.length ?? '—'} />
      <VizStatRow k="candidate cost" v={s.cost ?? '—'} />
      <VizStatRow k="dp[i]" v={dpAt(s.i)} />
      <VizStatRow k="answer dp[0]" v={s.lines === null ? 'no wrap' : s.done ? dpAt(0) : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-word-wrap';
export const title = 'Word wrap';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-word-wrap');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ww1',
      label: '["aaa","bb","cc","ddddd"] w=6',
      value: { words: ['aaa', 'bb', 'cc', 'ddddd'], maxWidth: 6 },
      hint: 'Greedy packing gives "aaa bb" / "cc" / "ddddd" at cost 0 + 4² = 16; breaking after aaa costs 3² + 1² = 10, the minimum, so the answer is ["aaa","bb cc","ddddd"].',
    },
    {
      id: 'ww2',
      label: '["a","b","c","d"] w=5',
      value: { words: ['a', 'b', 'c', 'd'], maxWidth: 5 },
      hint: '"a b c" fills width 5 exactly and the last line "d" is free, so the total is 0 → ["a b c","d"]. Charging the last line would wrongly prefer "a b" / "c d".',
    },
    {
      id: 'ww3',
      label: '["oversized"] w=3',
      value: { words: ['oversized'], maxWidth: 3 },
      hint: 'null — "oversized" is 9 bytes wide, more than maxWidth 3, so no line can hold it and no wrap exists.',
    },
  ] satisfies SampleInput<WordWrapInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as WordWrapState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    // The reference returns nil (null) for an empty word list and for an impossible wrap.
    if (s.words.length === 0) return { ok: true, label: 'null' };
    if (s.lines === null) return { ok: false, label: 'null' };
    return { ok: true, label: JSON.stringify(s.lines) };
  },
};
