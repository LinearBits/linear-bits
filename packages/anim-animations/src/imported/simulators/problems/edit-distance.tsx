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

interface EDInput {
  a: string;
  b: string;
}

interface EDState {
  a: string;
  b: string;
  dp: number[][]; // (m+1) x (n+1), -1 = not yet filled
  cur: [number, number] | null; // dp coords
  done: boolean;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function record({ a, b }: EDInput): Frame<EDState>[] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-1));

  const { emit, frames } = createRecorder<EDState>(() => ({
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
    `"${a}" → "${b}"`,
    `dp[i][j] is the cheapest way to turn the first i letters into the first j. A match copies the diagonal. A mismatch is 1 plus the cheapest of up, left, and diagonal.`,
    null,
  );

  for (let i = 0; i <= m; i++) {
    dp[i]![0] = i;
    snap(
      'BASE',
      `dp[${i}][0]=${i}`,
      `Base case: turning the first ${plural(i, 'letter', 'letters')} of "${a}" into "" takes ${plural(i, 'deletion', 'deletions')}, so dp[${i}][0] = ${i}.`,
      [i, 0],
    );
  }
  for (let j = 1; j <= n; j++) {
    dp[0]![j] = j;
    snap(
      'BASE',
      `dp[0][${j}]=${j}`,
      `Base case: turning "" into the first ${plural(j, 'letter', 'letters')} of "${b}" takes ${plural(j, 'insertion', 'insertions')}, so dp[0][${j}] = ${j}.`,
      [0, j],
    );
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const ca = a[i - 1];
      const cb = b[j - 1];
      if (ca === cb) {
        dp[i]![j] = dp[i - 1]![j - 1]!;
        snap(
          'FILL',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `'${ca}' == '${cb}': no edit is needed here, so carry the diagonal dp[${i - 1}][${j - 1}] = ${dp[i]![j]} into dp[${i}][${j}].`,
          [i, j],
        );
      } else {
        const del = dp[i - 1]![j];
        const ins = dp[i]![j - 1];
        const rep = dp[i - 1]![j - 1];
        const best = Math.min(del!, ins!, rep!);
        dp[i]![j] = 1 + best;
        snap(
          'FILL',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `'${ca}' != '${cb}': dp[${i}][${j}] = 1 + min(delete dp[${i - 1}][${j}]=${del}, insert dp[${i}][${j - 1}]=${ins}, replace dp[${i - 1}][${j - 1}]=${rep}) = 1 + ${best} = ${dp[i]![j]}.`,
          [i, j],
        );
      }
    }
  }

  snap(
    'DONE',
    plural(dp[m]![n]!, 'edit', 'edits'),
    `The table is full. dp[${m}][${n}] = ${dp[m]![n]}, so turning "${a}" into "${b}" takes ${plural(dp[m]![n]!, 'edit', 'edits')}.`,
    [m, n],
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<EDState>) {
  const s = frame.state;
  const m = s.a.length;
  const n = s.b.length;
  const cells = shownGrid(s.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const dist = s.dp[m]![n]! >= 0 ? s.dp[m]![n] : null;
  const match = s.cur && s.cur[0] > 0 && s.cur[1] > 0 && s.a[s.cur[0] - 1] === s.b[s.cur[1] - 1];
  const story = s.done
    ? plural(dist ?? 0, 'edit', 'edits')
    : s.cur && match
      ? `dp[${s.cur[0]}][${s.cur[1]}] = diagonal`
      : s.cur && s.cur[0] > 0 && s.cur[1] > 0
        ? `dp[${s.cur[0]}][${s.cur[1]}] = 1 + min(up, left, diag)`
        : s.cur
          ? `dp[${s.cur[0]}][${s.cur[1]}] = ${cells[s.cur[0]]![s.cur[1]]}`
          : `"${s.a}" → "${s.b}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'cell', v: s.cur ? `[${s.cur[0]},${s.cur[1]}]` : '—' },
        { k: 'val', v: s.cur ? String(cells[s.cur[0]]![s.cur[1]]) : '—' },
        {
          k: 'edits',
          v: dist == null ? '…' : String(dist),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['ε', ...s.a.split('')]}
        colHeads={['ε', ...s.b.split('')]}
        active={s.cur}
        sources={
          s.cur && s.cur[0] > 0 && s.cur[1] > 0 && !s.done
            ? match
              ? [[s.cur[0] - 1, s.cur[1] - 1]]
              : neighborSources(s.cur)
            : []
        }
        prev={prev}
        done={s.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<EDState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const m = s.a.length;
  const n = s.b.length;
  const curVal = s.cur && s.dp[s.cur[0]]![s.cur[1]]! >= 0 ? s.dp[s.cur[0]]![s.cur[1]] : '—';
  const answer = s.dp[m]![n]! >= 0 ? plural(s.dp[m]![n]!, 'edit', 'edits') : '…filling';
  return (
    <VizInspector>
      <VizStatRow k="word1" v={`"${s.a}"`} />
      <VizStatRow k="word2" v={`"${s.b}"`} />
      <VizStatRow k="cell" v={s.cur ? `dp[${s.cur[0]}][${s.cur[1]}]` : '—'} />
      <VizStatRow k="cell value" v={curVal} />
      <VizStatRow k="answer" v={answer} />
    </VizInspector>
  );
}

export const manifestId = 'imp-61-edit-distance';
export const title = 'Edit Distance';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'horse-ros', label: '"horse" → "ros" (3)', value: { a: 'horse', b: 'ros' } },
    {
      id: 'intention-execution',
      label: '"intention" → "execution" (5)',
      value: { a: 'intention', b: 'execution' },
    },
    {
      id: 'empty-abc',
      label: '"" → "abc" (3)',
      value: { a: '', b: 'abc' },
      hint: 'Expected 3: an empty word1 becomes "abc" only by inserting all three letters, so the answer is the top-margin cell dp[0][3] and no inner cell is ever filled.',
    },
  ] satisfies SampleInput<EDInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as EDState | undefined;
    const v = s ? s.dp[s.a.length]![s.b.length] : 0;
    return { ok: true, label: plural(v ?? 0, 'edit', 'edits') };
  },
};
