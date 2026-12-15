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
import {
  DP_STEPS,
  DpCanvas,
  DpTable,
  type DpCoord,
  dpPhase,
  shownGrid,
  useReplacedGrid,
} from './dp-canvas';

interface LPSInput {
  s: string;
}

interface LPSState {
  s: string;
  dp: number[][]; // -1 = not yet filled; dp[i][j] = LPS length in s[i..j]
  cur: [number, number] | null;
  done: boolean;
}

function record({ s }: LPSInput): Frame<LPSState>[] {
  const n = s.length;
  const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  const { emit, frames } = createRecorder<LPSState>(() => ({
    s: s,
    dp: dp.map((r) => r.slice()),
    cur: null,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Longest Palindromic Subsequence: dp[i][j] is the length of the longest palindromic subsequence inside the substring s[i..j]. We only fill the upper triangle (i ≤ j) and build it up by increasing substring length.`,
    { cur: null },
  );

  // Base diagonal: single characters are palindromes of length 1.
  for (let i = 0; i < n; i++) {
    dp[i]![i] = 1;
    emit(
      'BASE',
      `dp[${i}][${i}]=1`,
      `Base case: the single character "${s[i]}" is a palindrome of length 1, so dp[${i}][${i}] = 1.`,
      { cur: [i, i] },
    );
  }

  // Fill by increasing substring length (len = 2..n).
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      if (s[i] === s[j]) {
        const inner = len === 2 ? 0 : dp[i + 1]![j - 1];
        dp[i]![j] = inner! + 2;
        const innerText =
          len === 2
            ? 'the empty span between them (0)'
            : `the inner result dp[${i + 1}][${j - 1}] = ${inner}`;
        emit(
          'MATCH',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `s[${i}]="${s[i]}" matches s[${j}]="${s[j]}": wrap them around ${innerText}, so dp[${i}][${j}] = ${inner} + 2 = ${dp[i]![j]}.`,
          { cur: [i, j] },
        );
      } else {
        const drop = dp[i + 1]![j];
        const keep = dp[i]![j - 1];
        dp[i]![j] = Math.max(drop!, keep!);
        emit(
          'SKIP',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `s[${i}]="${s[i]}" ≠ s[${j}]="${s[j]}": take the better of dropping the left end dp[${i + 1}][${j}] = ${drop} or the right end dp[${i}][${j - 1}] = ${keep}, so dp[${i}][${j}] = ${dp[i]![j]}.`,
          { cur: [i, j] },
        );
      }
    }
  }

  const ans = n > 0 ? dp[0]![n - 1] : 0;
  emit(
    'DONE',
    `LPS = ${ans}`,
    `The table is full. dp[0][${n - 1}] = ${ans}, so the longest palindromic subsequence of "${s}" has length ${ans}.`,
    { cur: n > 0 ? [0, n - 1] : null, done: true },
    'good',
  );
  return frames;
}

function sourcesFor(st: LPSState): DpCoord[] {
  if (!st.cur) return [];
  const [i, j] = st.cur;
  if (i === j) return [];
  if (st.s[i] === st.s[j]) return i + 1 <= j - 1 ? [[i + 1, j - 1]] : [];
  return [
    [i + 1, j],
    [i, j - 1],
  ];
}

function View({ frame, previousFrame }: PluginViewProps<LPSState>) {
  const st = frame.state;
  const n = st.s.length;
  const cells = shownGrid(st.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const done = n > 0 && st.dp[0]![n - 1]! >= 0;
  const ans = done ? st.dp[0]![n - 1] : null;
  const i = st.cur ? st.cur[0] : -1;
  const j = st.cur ? st.cur[1] : -1;
  const match = i >= 0 && j >= 0 && st.s[i] === st.s[j];
  const story = st.done
    ? `LPS = ${ans}`
    : i === j
      ? `dp[${i}][${j}] = 1`
      : i >= 0 && match
        ? `dp[${i}][${j}] = inner + 2`
        : i >= 0
          ? `dp[${i}][${j}] = max(drop L, drop R)`
          : `"${st.s}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, st.done)}
      story={story}
      meta={[
        { k: 'span', v: i >= 0 ? `"${st.s.slice(i, j + 1)}"` : '—' },
        { k: 'ends', v: i >= 0 ? `${st.s[i]} / ${st.s[j]}` : '—' },
        {
          k: 'LPS',
          v: ans == null ? '…' : String(ans),
          ...(st.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={st.s.split('')}
        colHeads={st.s.split('')}
        active={st.cur}
        sources={sourcesFor(st)}
        prev={prev}
        done={st.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LPSState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  const n = st.s.length;
  const done = n > 0 && st.dp[0]![n - 1]! >= 0;
  const i = st.cur ? st.cur[0] : -1;
  const j = st.cur ? st.cur[1] : -1;
  const sub = i >= 0 && j >= 0 ? st.s.slice(i, j + 1) : '—';
  return (
    <VizInspector>
      <VizStatRow k="s" v={st.s} />
      <VizStatRow k="cell" v={st.cur ? `dp[${i}][${j}]` : '—'} />
      <VizStatRow k="substring" v={st.cur ? `"${sub}"` : '—'} />
      <VizStatRow k="ends" v={st.cur ? `${st.s[i]} / ${st.s[j]}` : '—'} />
      <VizStatRow k="answer" v={done ? `LPS = ${st.dp[0]![n - 1]}` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-67-longest-palindromic-subsequence';
export const title = 'Longest Palindromic Subsequence';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'bbbab', label: 's = "bbbab"', value: { s: 'bbbab' } },
    { id: 'cbbd', label: 's = "cbbd"', value: { s: 'cbbd' } },
  ] satisfies SampleInput<LPSInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const st = frames[frames.length - 1]?.state as LPSState | undefined;
    const n = st ? st.s.length : 0;
    const v = st && n > 0 ? st.dp[0]![n - 1] : 0;
    return { ok: true, label: `LPS = ${v}` };
  },
};
