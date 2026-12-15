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
  dpPhase,
  neighborSources,
  shownGrid,
  useReplacedGrid,
} from './dp-canvas';

interface DSInput {
  s: string; // source
  t: string; // target
}

interface DSState {
  s: string;
  t: string;
  dp: number[][]; // (m+1) x (n+1), -1 = not yet filled (never read by the recurrence)
  cur: [number, number] | null;
  done: boolean;
}

function record({ s, t }: DSInput): Frame<DSState>[] {
  const m = s.length;
  const n = t.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-1));
  const { emit, frames } = createRecorder<DSState>(() => ({
    s: s,
    t: t,
    dp: dp.map((r) => r.slice()),
    cur: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}" / "${t}"`,
    `dp[i][j] = ways the first i chars of "${s}" form the first j chars of "${t}". Allocate the (m+1)×(n+1) table; a match adds the diagonal "take" to the "skip" count above.`,
    { cur: null },
  );

  if (n > 0) {
    for (let j = 1; j <= n; j++) dp[0]![j] = 0;
    emit(
      'BASE',
      `dp[0][1..${n}]=0`,
      `Base case: the rows start at 0, and the empty source "" cannot form a non-empty target, so dp[0][1] … dp[0][${n}] = 0.`,
      { cur: [0, n] },
    );
  }
  for (let i = 0; i <= m; i++) dp[i]![0] = 1;
  emit(
    'BASE',
    `dp[0..${m}][0]=1`,
    `Base case: every source prefix forms the empty target "" in exactly 1 way (pick nothing), so dp[0][0] … dp[${m}][0] = 1.`,
    { cur: [m, 0] },
  );

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cs = s[i - 1];
      const ct = t[j - 1];
      const skip = dp[i - 1]![j];
      if (cs === ct) {
        const take = dp[i - 1]![j - 1];
        dp[i]![j] = skip! + take!;
        emit(
          'FILL',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `'${cs}' == '${ct}': add the ways that skip this '${cs}' (dp[${i - 1}][${j}] = ${skip}) to the ways that use it for this '${ct}' (dp[${i - 1}][${j - 1}] = ${take}): dp[${i}][${j}] = ${skip} + ${take} = ${dp[i]![j]}.`,
          { cur: [i, j] },
        );
      } else {
        dp[i]![j] = skip!;
        emit(
          'FILL',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `'${cs}' != '${ct}': this '${cs}' cannot be used for '${ct}', so only the skip ways carry down: dp[${i}][${j}] = dp[${i - 1}][${j}] = ${skip}.`,
          { cur: [i, j] },
        );
      }
    }
  }

  emit(
    'DONE',
    `${dp[m]![n]} ways`,
    `The table is full. dp[${m}][${n}] = ${dp[m]![n]}, so "${s}" contains ${dp[m]![n]} distinct subsequence${dp[m]![n] === 1 ? '' : 's'} equal to "${t}".`,
    { cur: [m, n], done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<DSState>) {
  const state = frame.state;
  const m = state.s.length;
  const n = state.t.length;
  const cells = shownGrid(state.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const ans = state.dp[m]![n]! >= 0 ? state.dp[m]![n] : null;
  const match =
    state.cur &&
    state.cur[0] > 0 &&
    state.cur[1] > 0 &&
    state.s[state.cur[0] - 1] === state.t[state.cur[1] - 1];
  const story = state.done
    ? `${ans} ways`
    : state.cur && match
      ? `dp[${state.cur[0]}][${state.cur[1]}] = skip + take`
      : state.cur && state.cur[0] > 0 && state.cur[1] > 0
        ? `dp[${state.cur[0]}][${state.cur[1]}] = skip`
        : state.cur
          ? `dp[${state.cur[0]}][${state.cur[1]}] = ${cells[state.cur[0]]![state.cur[1]]}`
          : `"${state.s}" / "${state.t}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, state.done)}
      story={story}
      meta={[
        { k: 'cell', v: state.cur ? `[${state.cur[0]},${state.cur[1]}]` : '—' },
        { k: 'val', v: state.cur ? String(cells[state.cur[0]]![state.cur[1]]) : '—' },
        {
          k: 'ways',
          v: ans == null ? '…' : String(ans),
          ...(state.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['ε', ...state.s.split('')]}
        colHeads={['ε', ...state.t.split('')]}
        active={state.cur}
        sources={neighborSources(state.cur, match ? ['up', 'diag'] : ['up'])}
        prev={prev}
        done={state.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<DSState>) {
  if (!frame) return <VizEmpty />;
  const state = frame.state;
  const m = state.s.length;
  const n = state.t.length;
  const cell = (r: number, c: number) => {
    const v = state.dp[r]?.[c];
    return r >= 0 && c >= 0 && v !== undefined && v >= 0 ? v : '—';
  };
  const answer = state.dp[m]![n]! >= 0 ? state.dp[m]![n] : '…filling';
  return (
    <VizInspector>
      <VizStatRow k="s (source)" v={`"${state.s}"`} />
      <VizStatRow k="t (target)" v={`"${state.t}"`} />
      <VizStatRow k="cell" v={state.cur ? `dp[${state.cur[0]}][${state.cur[1]}]` : '—'} />
      <VizStatRow k="skip (above)" v={state.cur ? cell(state.cur[0] - 1, state.cur[1]) : '—'} />
      <VizStatRow
        k="take (diagonal)"
        v={state.cur ? cell(state.cur[0] - 1, state.cur[1] - 1) : '—'}
      />
      <VizStatRow k="dp[m][n]" v={answer} />
    </VizInspector>
  );
}

export const manifestId = 'imp-76-distinct-subsequences';
export const title = 'Distinct Subsequences';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'rabbbit-rabbit', label: '"rabbbit" / "rabbit"', value: { s: 'rabbbit', t: 'rabbit' } },
    { id: 'babgbag-bag', label: '"babgbag" / "bag"', value: { s: 'babgbag', t: 'bag' } },
  ] satisfies SampleInput<DSInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const st = frames[frames.length - 1]?.state as DSState | undefined;
    const v = st ? st.dp[st.s.length]![st.t.length] : 0;
    return { ok: true, label: `${v} ways` };
  },
};
