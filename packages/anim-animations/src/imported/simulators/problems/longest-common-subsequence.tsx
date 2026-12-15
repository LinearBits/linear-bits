import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import {
  DP_STEPS,
  DpCanvas,
  DpTable,
  dpPhase,
  neighborSources,
  shownGrid,
  useReplacedGrid,
} from './dp-canvas';

interface LCSInput {
  a: string;
  b: string;
}

interface LCSState {
  a: string;
  b: string;
  dp: number[][]; // (m+1) x (n+1), -1 = not yet filled
  cur: [number, number] | null;
  done: boolean;
}

function record({ a, b }: LCSInput): Frame<LCSState>[] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-1));

  const { emit, frames } = createRecorder<LCSState>(() => ({
    a,
    b,
    dp: dp.map((r) => r.slice()),
    cur: null,
    done: false,
  }));

  const snap = (
    type: string,
    note: string,
    caption: string,
    cur: [number, number] | null,
    tone?: 'good',
  ) => emit(type, note, caption, { cur, done: type === 'DONE' }, tone);

  snap(
    'INIT',
    `"${a}" vs "${b}"`,
    `Longest Common Subsequence: find the length of the longest subsequence common to "${a}" and "${b}". dp[i][j] is the LCS length using the first i chars of "${a}" and the first j chars of "${b}", built bottom-up.`,
    null,
  );

  for (let j = 0; j <= n; j++) {
    dp[0]![j] = 0;
    snap(
      'BASE',
      `dp[0][${j}]=0`,
      `Base case: with 0 chars of "${a}" the LCS is empty, so dp[0][${j}] = 0.`,
      [0, j],
    );
  }
  for (let i = 1; i <= m; i++) {
    dp[i]![0] = 0;
    snap(
      'BASE',
      `dp[${i}][0]=0`,
      `Base case: with 0 chars of "${b}" the LCS is empty, so dp[${i}][0] = 0.`,
      [i, 0],
    );
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const ca = a[i - 1];
      const cb = b[j - 1];
      if (ca === cb) {
        dp[i]![j] = dp[i - 1]![j - 1]! + 1;
        snap(
          'FILL',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `'${ca}' == '${cb}': the match extends the diagonal. dp[${i}][${j}] = dp[${i - 1}][${j - 1}] + 1 = ${dp[i - 1]![j - 1]} + 1 = ${dp[i]![j]}.`,
          [i, j],
        );
      } else {
        const up = dp[i - 1]![j];
        const left = dp[i]![j - 1];
        dp[i]![j] = Math.max(up!, left!);
        snap(
          'FILL',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `'${ca}' != '${cb}': carry the better neighbour. dp[${i}][${j}] = max(up dp[${i - 1}][${j}]=${up}, left dp[${i}][${j - 1}]=${left}) = ${dp[i]![j]}.`,
          [i, j],
        );
      }
    }
  }

  snap(
    'DONE',
    `LCS = ${dp[m]![n]}`,
    `The table is full. dp[${m}][${n}] = ${dp[m]![n]}, so the longest common subsequence of "${a}" and "${b}" has length ${dp[m]![n]}.`,
    [m, n],
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<LCSState>) {
  const s = frame.state;
  const m = s.a.length;
  const n = s.b.length;
  const cells = shownGrid(s.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const ans = s.dp[m]![n]! >= 0 ? s.dp[m]![n] : null;
  const match = s.cur && s.cur[0] > 0 && s.cur[1] > 0 && s.a[s.cur[0] - 1] === s.b[s.cur[1] - 1];
  const story = s.done
    ? `LCS = ${ans}`
    : s.cur && match
      ? `dp[${s.cur[0]}][${s.cur[1]}] = diag + 1`
      : s.cur && s.cur[0] > 0 && s.cur[1] > 0
        ? `dp[${s.cur[0]}][${s.cur[1]}] = max(up, left)`
        : s.cur
          ? `dp[${s.cur[0]}][${s.cur[1]}] = ${cells[s.cur[0]]![s.cur[1]]}`
          : `"${s.a}" vs "${s.b}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'cell', v: s.cur ? `[${s.cur[0]},${s.cur[1]}]` : '—' },
        { k: 'val', v: s.cur ? String(cells[s.cur[0]]![s.cur[1]]) : '—' },
        {
          k: 'LCS',
          v: ans == null ? '…' : String(ans),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['ε', ...s.a.split('')]}
        colHeads={['ε', ...s.b.split('')]}
        active={s.cur}
        sources={neighborSources(s.cur, match ? ['diag'] : ['up', 'left'])}
        prev={prev}
        done={s.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LCSState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const m = s.a.length;
  const n = s.b.length;
  const cell = (r: number, c: number) => {
    const v = s.dp[r]?.[c];
    return r >= 0 && c >= 0 && v !== undefined && v >= 0 ? v : '—';
  };
  const answer = s.dp[m]![n]! >= 0 ? s.dp[m]![n] : '…filling';
  return (
    <VizInspector>
      <VizStatRow k="text1" v={`"${s.a}"`} />
      <VizStatRow k="text2" v={`"${s.b}"`} />
      <VizStatRow k="cell" v={s.cur ? `dp[${s.cur[0]}][${s.cur[1]}]` : '—'} />
      <VizStatRow k="diagonal" v={s.cur ? cell(s.cur[0] - 1, s.cur[1] - 1) : '—'} />
      <VizStatRow k="from above" v={s.cur ? cell(s.cur[0] - 1, s.cur[1]) : '—'} />
      <VizStatRow k="from left" v={s.cur ? cell(s.cur[0], s.cur[1] - 1) : '—'} />
      <VizStatRow k="dp[m][n]" v={answer} />
    </VizInspector>
  );
}

export const manifestId = 'imp-65-longest-common-subsequence';
export const title = 'Longest Common Subsequence';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'abcde-ace', label: '"abcde" vs "ace"', value: { a: 'abcde', b: 'ace' } },
    { id: 'abc-abc', label: '"abc" vs "abc"', value: { a: 'abc', b: 'abc' } },
    {
      id: 'abac-bcac',
      label: '"abac" vs "bcac"',
      value: { a: 'abac', b: 'bcac' },
      hint: 'Expected 3 ("bac"): grabbing the first match for each letter, scanning either string, stops at 2 — only the table keeps both choices open.',
    },
  ] satisfies SampleInput<LCSInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LCSState | undefined;
    const v = s ? s.dp[s.a.length]![s.b.length] : 0;
    return { ok: true, label: `LCS = ${v}` };
  },
};
