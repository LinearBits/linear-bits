import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { DpCanvas, DpTable, shownGrid, useReplacedGrid, type DpCoord } from '../problems/dp-canvas';

interface UPInput {
  m: number;
  n: number;
}

interface MemoState {
  m: number;
  n: number;
  /** grid[r][c] = paths to cell (r, c) once known (memo entry or returned edge); -1 = unknown. */
  grid: number[][];
  /** Open calls, outermost first. */
  stack: [number, number][];
  cur: [number, number] | null;
  calls: number;
  cached: number;
  answer: number | null;
}

const EMPTY = -1;
const pathsLabel = (count: number) => `${count} ${count === 1 ? 'path' : 'paths'}`;

function record({ m, n }: UPInput): Frame<MemoState>[] {
  const grid: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(EMPTY));
  const memo = new Map<string, number>();
  const stack: [number, number][] = [];
  let cur: [number, number] | null = null;
  let calls = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    m,
    n,
    grid: grid.map((row) => row.slice()),
    stack: stack.map((call) => [call[0], call[1]] as [number, number]),
    cur,
    calls,
    cached: memo.size,
    answer,
  }));

  emit(
    'INIT',
    `${m}×${n}`,
    `Top-down: paths(r, c) = paths(r − 1, c) + paths(r, c − 1). Ask for the corner cell (${m - 1}, ${n - 1}) and let it ask its neighbours above and to the left; memo starts empty, so each cell is worked out once.`,
    {},
  );

  const paths = (r: number, c: number): number => {
    stack.push([r, c]);
    calls += 1;
    cur = [r, c];
    if (r === 0 || c === 0) {
      grid[r]![c] = 1;
      emit(
        'BASE',
        `paths(${r},${c})=1`,
        r === 0 && c === 0
          ? `Cell (0, 0) is the start itself: exactly 1 path. Return 1.`
          : `Cell (${r}, ${c}) is on the ${r === 0 ? 'top row' : 'left column'}, reachable only by moving ${r === 0 ? 'right' : 'down'} the whole way: 1 path. Return 1.`,
        {},
      );
      stack.pop();
      return 1;
    }
    const key = `${r},${c}`;
    const hit = memo.get(key);
    if (hit !== undefined) {
      emit(
        'HIT',
        `memo(${r},${c})`,
        `Cell (${r}, ${c}) was already worked out: memo = ${hit}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return hit;
    }
    emit(
      'CALL',
      `paths(${r},${c})`,
      `Cell (${r}, ${c}) is not in memo, so it needs paths from above (${r - 1}, ${c}) + from the left (${r}, ${c - 1}). Call the cell above first.`,
      {},
    );
    const up = paths(r - 1, c);
    const left = paths(r, c - 1);
    const total = up + left;
    memo.set(key, total);
    grid[r]![c] = total;
    cur = [r, c];
    emit(
      'STORE',
      `memo(${r},${c})=${total}`,
      `Back in (${r}, ${c}): above gave ${up} and left gave ${left}, so memo(${r}, ${c}) = ${up} + ${left} = ${total}.`,
      {},
    );
    stack.pop();
    return total;
  };

  answer = paths(m - 1, n - 1);
  cur = [m - 1, n - 1];
  emit(
    'DONE',
    pathsLabel(answer),
    `The corner (${m - 1}, ${n - 1}) returns ${answer}: ${answer === 1 ? 'exactly 1 unique path' : `${answer} unique paths`}, after ${calls} ${calls === 1 ? 'call' : 'calls'} and ${memo.size} memo ${memo.size === 1 ? 'entry' : 'entries'}.`,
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

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const st = frame.state;
  const type = frame.move.type;
  const cells = shownGrid(st.grid);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.grid) : null);
  const step = st.answer !== null ? 2 : type === 'STORE' || type === 'HIT' ? 1 : 0;
  const story =
    st.answer !== null
      ? pathsLabel(st.answer)
      : st.cur === null
        ? `paths(${st.m - 1}, ${st.n - 1})`
        : type === 'STORE'
          ? `memo(${st.cur[0]},${st.cur[1]}) = ↑ + ←`
          : type === 'HIT'
            ? `memo(${st.cur[0]},${st.cur[1]}) hit`
            : `paths(${st.cur[0]}, ${st.cur[1]})`;
  const open: DpCoord[] = st.stack.slice(0, -1);
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'calls', v: String(st.calls) },
        { k: 'memo', v: String(st.cached) },
        { k: 'depth', v: String(st.stack.length) },
        {
          k: 'paths',
          v: st.answer === null ? '…' : String(st.answer),
          ...(st.answer !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={Array.from({ length: st.m }, (_, row) => row)}
        colHeads={Array.from({ length: st.n }, (_, col) => col)}
        active={st.cur}
        sources={st.answer !== null ? [] : open}
        prev={prev}
        done={st.answer !== null}
      />
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {st.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          st.stack.map((call, index) => (
            <i key={index} className={index === st.stack.length - 1 ? 'is-good' : undefined}>
              ({call[0]},{call[1]})
            </i>
          ))
        )}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MemoState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="grid" v={`${st.m}×${st.n}`} />
      <VizStatRow k="call" v={st.cur ? `paths(${st.cur[0]}, ${st.cur[1]})` : '—'} />
      <VizStatRow k="open calls" v={st.stack.map((c) => `(${c[0]},${c[1]})`).join(' → ') || '—'} />
      <VizStatRow k="calls made" v={st.calls} />
      <VizStatRow k="memo entries" v={st.cached} />
      <VizStatRow k="answer" v={st.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-77-unique-paths';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(M·N)',
  space: 'O(M·N)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: pathsLabel(v) };
  },
};
