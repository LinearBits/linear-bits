import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { DP_STEPS, DpCanvas, DpTable, dpPhase, useReplacedGrid } from './dp-canvas';

interface ReInput {
  s: string;
  p: string;
}

/** One memoized call: (i, j) asks whether the suffix s[i:] matches the suffix p[j:]. */
type Call = [number, number];

interface ReState {
  s: string;
  p: string;
  memo: (boolean | null)[][]; // (m + 1) × (n + 1); null = not solved yet
  stack: Call[]; // open calls, outermost first
  cur: Call | null;
  answer: boolean | null;
  done: boolean;
}

const suffix = (text: string, from: number) => `"${text.slice(from)}"`;
const call = (i: number, j: number) => `match(${i}, ${j})`;

function record({ s, p }: ReInput): Frame<ReState>[] {
  const m = s.length;
  const n = p.length;
  const memo: (boolean | null)[][] = Array.from({ length: m + 1 }, () =>
    new Array<boolean | null>(n + 1).fill(null),
  );
  const stack: Call[] = [];
  const { emit, frames } = createRecorder<ReState>(() => ({
    s,
    p,
    memo: memo.map((row) => row.slice()),
    stack: stack.map(([i, j]): Call => [i, j]),
    cur: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}" ~ "${p}"`,
    `Does all of "${s}" match "${p}"? '.' matches any one character and "x*" zero or more x. match(i, j) asks whether s[i:] matches p[j:]; the code starts at match(0, 0) and memoizes each answer in the (i, j) table.`,
    {},
  );

  const solve = (i: number, j: number): boolean => {
    const known = memo[i]![j] ?? null;
    if (known !== null) {
      emit(
        'MEMO',
        `${call(i, j)} memo`,
        `${call(i, j)} was already solved as ${known}, so it is read from the memo instead of being searched again.`,
        { cur: [i, j] },
      );
      return known;
    }
    stack.push([i, j]);
    let res: boolean;
    let why: string;
    const ask = `${call(i, j)}: does ${suffix(s, i)} match ${suffix(p, j)}?`;
    if (j === n) {
      res = i === m;
      why = res
        ? `${ask} The pattern and the string are both used up, so the match is complete: true.`
        : `${ask} The pattern is used up but ${suffix(s, i)} is left over, and the whole string must match: false.`;
    } else {
      const first = i < m && (s[i] === p[j] || p[j] === '.');
      const fit =
        i >= m
          ? `s is used up, so nothing is left for p[${j}] = '${p[j]}'`
          : `s[${i}] = '${s[i]}' ${first ? 'fits' : 'does not fit'} p[${j}] = '${p[j]}'`;
      if (j + 1 < n && p[j + 1] === '*') {
        emit(
          'STAR',
          `${call(i, j)} star`,
          `${ask} p[${j + 1}] is '*', so "${p[j]}*" may take zero copies: first try ${call(i, j + 2)}, which skips the pair.`,
          { cur: [i, j] },
        );
        res = solve(i, j + 2);
        if (res) {
          why = `Back in ${call(i, j)}: zero copies of '${p[j]}' works, so ${call(i, j)} = true.`;
        } else if (first) {
          emit(
            'EAT',
            `${call(i, j)} eat`,
            `Back in ${call(i, j)}: zero copies fails, but ${fit}, so eat that character and keep the star: ${call(i + 1, j)}.`,
            { cur: [i, j] },
          );
          res = solve(i + 1, j);
          why = `Back in ${call(i, j)}: eating '${s[i]}' and keeping the star ${res ? 'reaches a full match' : 'fails too'}, so ${call(i, j)} = ${res}.`;
        } else {
          why = `Back in ${call(i, j)}: zero copies fails and ${fit}, so ${call(i, j)} = false.`;
        }
      } else if (first) {
        emit(
          'STEP',
          `${call(i, j)} step`,
          `${ask} No '*' follows p[${j}], and ${fit}, so both indices move on: ${call(i + 1, j + 1)}.`,
          { cur: [i, j] },
        );
        res = solve(i + 1, j + 1);
        why = `Back in ${call(i, j)}: ${call(i + 1, j + 1)} is ${res}, so ${call(i, j)} = ${res}.`;
      } else {
        res = false;
        why = `${ask} No '*' follows p[${j}], and ${fit}: false.`;
      }
    }
    memo[i]![j] = res;
    stack.pop();
    emit('SOLVED', `${call(i, j)}=${res ? '✓' : '✗'}`, why, { cur: [i, j] });
    return res;
  };

  const answer = solve(0, 0);
  emit(
    'DONE',
    answer ? 'match ✓' : 'no match ✗',
    `match(0, 0) = ${answer}, so "${s}" ${answer ? 'matches' : 'does not match'} "${p}" as a whole.`,
    { cur: [0, 0], answer, done: true },
    answer ? 'good' : 'bad',
  );
  return frames;
}

function shownMemo(state: ReState) {
  const open = new Set(state.stack.map(([i, j]) => `${i},${j}`));
  return state.memo.map((row, i) =>
    row.map((value, j) => {
      if (value !== null) return value ? '✓' : '✗';
      if (open.has(`${i},${j}`)) return '?';
      return '·';
    }),
  );
}

function View({ frame, previousFrame }: PluginViewProps<ReState>) {
  const s = frame.state;
  const cells = shownMemo(s);
  const prev = useReplacedGrid(cells, previousFrame ? shownMemo(previousFrame.state) : null);
  const curVal = s.cur ? s.memo[s.cur[0]]![s.cur[1]] : null;
  const story = s.done
    ? s.answer
      ? 'match'
      : 'no match'
    : s.cur
      ? `match(${s.cur[0]}, ${s.cur[1]})`
      : `"${s.s}" ~ "${s.p}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 's[i:]', v: s.cur ? suffix(s.s, s.cur[0]) : '—' },
        { k: 'p[j:]', v: s.cur ? suffix(s.p, s.cur[1]) : '—' },
        {
          k: 'match',
          v:
            s.answer === null
              ? curVal == null
                ? '…'
                : curVal
                  ? '✓'
                  : '✗'
              : s.answer
                ? 'yes'
                : 'no',
          ...(s.done ? { tone: s.answer ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={[...s.s.split(''), '$']}
        colHeads={[...s.p.split(''), '$']}
        active={s.cur}
        sources={s.stack.slice(0, -1)}
        prev={prev}
        done={s.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ReState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curVal = s.cur ? s.memo[s.cur[0]]![s.cur[1]] : null;
  return (
    <VizInspector>
      <VizStatRow k="string" v={`"${s.s}"`} />
      <VizStatRow k="pattern" v={`"${s.p}"`} />
      <VizStatRow k="call" v={s.cur ? `match(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow
        k="memo value"
        v={curVal === null || curVal === undefined ? '—' : curVal ? '✓ true' : '✗ false'}
      />
      <VizStatRow k="open calls" v={s.stack.length} />
      <VizStatRow
        k="answer"
        v={s.answer === null ? '…searching' : s.answer ? 'match ✓' : 'no match ✗'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-82-regular-expression-matching';
export const title = 'Regular Expression Matching';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'aa-astar', label: '"aa" ~ "a*"', value: { s: 'aa', p: 'a*' } },
    { id: 'ab-dotstar', label: '"ab" ~ ".*"', value: { s: 'ab', p: '.*' } },
    {
      id: 'aa-a',
      label: '"aa" ~ "a" (whole string)',
      value: { s: 'aa', p: 'a' },
      hint: 'Expected false: "a" matches only the first character, and the pattern must cover the whole string, not a prefix.',
    },
    {
      id: 'aab-cstar',
      label: '"aab" ~ "c*a*b" (zero copies)',
      value: { s: 'aab', p: 'c*a*b' },
      hint: 'Expected true: "c*" takes zero copies, "a*" takes both a characters, and b matches b. Reading x* as one or more copies wrongly answers false.',
    },
  ] satisfies SampleInput<ReInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1]?.state as ReState | undefined;
    const v = last?.answer ?? false;
    return { ok: v, label: v ? 'match' : 'no match' };
  },
};
