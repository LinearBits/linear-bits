import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { DpCanvas, DpTable, type DpCoord, useReplacedGrid } from '../problems/dp-canvas';

interface EDInput {
  a: string;
  b: string;
}

interface MemoState {
  a: string;
  b: string;
  /** (m+1) × (n+1) over suffix starts: cell [i][j] = edits to turn a[i:] into b[j:]; -1 = not known. */
  grid: number[][];
  /** Open calls, outermost first. */
  stack: DpCoord[];
  cur: DpCoord | null;
  /** Child cells the current STORE combined. */
  kids: DpCoord[];
  calls: number;
  entries: number;
  answer: number | null;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function record({ a, b }: EDInput): Frame<MemoState>[] {
  const m = a.length;
  const n = b.length;
  const grid: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-1));
  const memo = new Map<string, number>();
  const stack: DpCoord[] = [];
  let cur: DpCoord | null = null;
  let kids: DpCoord[] = [];
  let calls = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    a,
    b,
    grid: grid.map((row) => row.slice()),
    stack: stack.slice(),
    cur,
    kids: kids.slice(),
    calls,
    entries: memo.size,
    answer,
  }));

  emit(
    'INIT',
    `"${a}" → "${b}"`,
    `Top-down: d(i, j) = edits to turn "${a}" from index i into "${b}" from index j. memo starts empty; ask for d(0, 0) and let it ask for smaller suffixes.`,
    {},
  );

  const d = (i: number, j: number): number => {
    stack.push([i, j]);
    calls += 1;
    cur = [i, j];
    kids = [];
    if (i === m) {
      grid[i]![j] = n - j;
      emit(
        'BASE',
        `d(${i},${j})=${n - j}`,
        `d(${i}, ${j}): word1 is used up, so insert the ${plural(n - j, 'letter', 'letters')} left in "${b}" — return ${n - j}.`,
        {},
      );
      stack.pop();
      return n - j;
    }
    if (j === n) {
      grid[i]![j] = m - i;
      emit(
        'BASE',
        `d(${i},${j})=${m - i}`,
        `d(${i}, ${j}): word2 is used up, so delete the ${plural(m - i, 'letter', 'letters')} left in "${a}" — return ${m - i}.`,
        {},
      );
      stack.pop();
      return m - i;
    }
    const key = `${i},${j}`;
    const hit = memo.get(key);
    if (hit !== undefined) {
      emit(
        'HIT',
        `memo[${i},${j}]`,
        `d(${i}, ${j}) is already in memo: ${hit}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return hit;
    }
    if (a[i] === b[j]) {
      emit(
        'CALL',
        `d(${i},${j})`,
        `d(${i}, ${j}): '${a[i]}' == '${b[j]}', so no edit is needed here — the answer is d(${i + 1}, ${j + 1}). Ask for it.`,
        {},
      );
      const diag = d(i + 1, j + 1);
      memo.set(key, diag);
      grid[i]![j] = diag;
      cur = [i, j];
      kids = [[i + 1, j + 1]];
      emit(
        'STORE',
        `memo[${i},${j}]=${diag}`,
        `Back in d(${i}, ${j}): the letters matched, so memo[${i},${j}] = d(${i + 1}, ${j + 1}) = ${diag}.`,
        {},
      );
      stack.pop();
      return diag;
    }
    emit(
      'CALL',
      `d(${i},${j})`,
      `d(${i}, ${j}): '${a[i]}' != '${b[j]}', so one edit is needed. Ask replace d(${i + 1}, ${j + 1}), delete d(${i + 1}, ${j}) and insert d(${i}, ${j + 1}).`,
      {},
    );
    const replace = d(i + 1, j + 1);
    const del = d(i + 1, j);
    const ins = d(i, j + 1);
    const best = 1 + Math.min(replace, Math.min(del, ins));
    memo.set(key, best);
    grid[i]![j] = best;
    cur = [i, j];
    kids = [
      [i + 1, j + 1],
      [i + 1, j],
      [i, j + 1],
    ];
    emit(
      'STORE',
      `memo[${i},${j}]=${best}`,
      `Back in d(${i}, ${j}): 1 + min(replace ${replace}, delete ${del}, insert ${ins}) = ${best}. Store memo[${i},${j}] = ${best}.`,
      {},
    );
    stack.pop();
    return best;
  };

  answer = d(0, 0);
  cur = [0, 0];
  kids = [];
  emit(
    'DONE',
    plural(answer, 'edit', 'edits'),
    `d(0, 0) returns ${answer}: turning "${a}" into "${b}" takes ${plural(answer, 'edit', 'edits')}, after ${plural(calls, 'call', 'calls')} and ${plural(memo.size, 'memo entry', 'memo entries')}.`,
    {},
    'good',
  );
  return frames;
}

const MEMO_STEPS = [
  { id: 'ask', label: 'Ask' },
  { id: 'unwind', label: 'Unwind' },
  { id: 'done', label: 'Answer' },
] as const;

function shown(grid: readonly (readonly number[])[]) {
  return grid.map((row) => row.map((value) => (value < 0 ? '·' : value)));
}

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const s = frame.state;
  const type = frame.move.type;
  const cells = shown(s.grid);
  const prev = useReplacedGrid(cells, previousFrame ? shown(previousFrame.state.grid) : null);
  const step =
    s.answer !== null ? 2 : type === 'STORE' || type === 'HIT' || type === 'BASE' ? 1 : 0;
  const at = s.cur ? `d(${s.cur[0]}, ${s.cur[1]})` : 'd(0, 0)';
  const story =
    s.answer !== null
      ? plural(s.answer, 'edit', 'edits')
      : type === 'STORE' && s.cur
        ? `memo[${s.cur[0]},${s.cur[1]}] = ${s.grid[s.cur[0]]![s.cur[1]]}`
        : type === 'HIT'
          ? `${at} hit`
          : type === 'BASE' && s.cur
            ? `${at} = ${s.grid[s.cur[0]]![s.cur[1]]}`
            : at;
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'calls', v: String(s.calls) },
        { k: 'memo', v: String(s.entries) },
        { k: 'depth', v: String(s.stack.length) },
        {
          k: 'edits',
          v: s.answer === null ? '…' : String(s.answer),
          ...(s.answer !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={[...s.a.split(''), '∅']}
        colHeads={[...s.b.split(''), '∅']}
        corner="i\j"
        active={s.cur}
        sources={s.kids}
        prev={prev}
        done={s.answer !== null}
      />
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {s.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          s.stack.slice(-6).map((call, index, open) => (
            <i key={index} className={index === open.length - 1 ? 'is-good' : undefined}>
              d({call[0]},{call[1]})
            </i>
          ))
        )}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MemoState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="word1" v={`"${s.a}"`} />
      <VizStatRow k="word2" v={`"${s.b}"`} />
      <VizStatRow k="current call" v={s.cur ? `d(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="open calls" v={s.stack.length} />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow k="memo entries" v={s.entries} />
      <VizStatRow k="answer" v={s.answer === null ? '…' : plural(s.answer, 'edit', 'edits')} />
    </VizInspector>
  );
}

export const manifestId = 'imp-61-edit-distance';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(m·n)',
  space: 'O(m·n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: plural(v, 'edit', 'edits') };
  },
};
