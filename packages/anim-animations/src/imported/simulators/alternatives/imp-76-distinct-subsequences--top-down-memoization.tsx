import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { DpCanvas, DpTable, shownGrid, useReplacedGrid, type DpCoord } from '../problems/dp-canvas';

interface DSInput {
  s: string;
  t: string;
}

interface MemoState {
  s: string;
  t: string;
  /** grid[i][j] = ways s[i:] forms t[j:]; row m / column n hold base answers once returned; -1 = unknown. */
  grid: number[][];
  /** Open calls, outermost first. */
  stack: [number, number][];
  cur: [number, number] | null;
  calls: number;
  cached: number;
  answer: number | null;
}

const EMPTY = -1;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function record({ s, t }: DSInput): Frame<MemoState>[] {
  const m = s.length;
  const n = t.length;
  const grid: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(EMPTY),
  );
  const memo = new Map<string, number>();
  const stack: [number, number][] = [];
  let cur: [number, number] | null = null;
  let calls = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    s,
    t,
    grid: grid.map((row) => row.slice()),
    stack: stack.map((call) => [call[0], call[1]] as [number, number]),
    cur,
    calls,
    cached: memo.size,
    answer,
  }));

  emit(
    'INIT',
    `"${s}" / "${t}"`,
    `Top-down: count(i, j) = ways the suffix s[i:] can form t[j:]. Ask for count(0, 0) and let it ask smaller suffixes; memo starts empty, so each (i, j) is worked out once.`,
    {},
  );

  const count = (i: number, j: number): number => {
    stack.push([i, j]);
    calls += 1;
    cur = [i, j];
    if (j === n) {
      grid[i]![j] = 1;
      emit(
        'BASE_T',
        `count(${i},${j})=1`,
        `count(${i}, ${j}): all of "${t}" is matched, so this is 1 way (take nothing more from s). Return 1.`,
        {},
      );
      stack.pop();
      return 1;
    }
    if (i === m) {
      grid[i]![j] = 0;
      emit(
        'BASE_S',
        `count(${i},${j})=0`,
        `count(${i}, ${j}): s is used up but t still needs "${t.slice(j)}", so 0 ways. Return 0.`,
        {},
      );
      stack.pop();
      return 0;
    }
    const key = `${i},${j}`;
    const hit = memo.get(key);
    if (hit !== undefined) {
      emit(
        'HIT',
        `memo(${i},${j})`,
        `count(${i}, ${j}) was already worked out: memo = ${hit}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return hit;
    }
    emit(
      'CALL',
      `count(${i},${j})`,
      `count(${i}, ${j}) is not in memo. First the skip branch: leave s[${i}]='${s[i]}' unused and call count(${i + 1}, ${j}).`,
      {},
    );
    const skip = count(i + 1, j);
    memo.set(key, skip);
    let total = skip;
    let take: number | null = null;
    if (s[i] === t[j]) {
      cur = [i, j];
      emit(
        'TAKE',
        `count(${i + 1},${j + 1})`,
        `Back in count(${i}, ${j}): skip gave ${skip}. s[${i}] = t[${j}] = '${s[i]}', so also use it: add count(${i + 1}, ${j + 1}).`,
        {},
      );
      take = count(i + 1, j + 1);
      total = skip + take;
      memo.set(key, total);
    }
    grid[i]![j] = total;
    cur = [i, j];
    emit(
      'STORE',
      `memo(${i},${j})=${total}`,
      take === null
        ? `Back in count(${i}, ${j}): s[${i}]='${s[i]}' ≠ t[${j}]='${t[j]}', so only the skip ways count. memo(${i}, ${j}) = ${total}; return it.`
        : `Back in count(${i}, ${j}): skip ${skip} + take ${take} = ${total}. memo(${i}, ${j}) = ${total}; return it.`,
      {},
    );
    stack.pop();
    return total;
  };

  answer = count(0, 0);
  cur = [0, 0];
  emit(
    'DONE',
    `${answer} ways`,
    `count(0, 0) returns ${answer}: "${s}" contains ${plural(answer, 'distinct subsequence', 'distinct subsequences')} equal to "${t}", after ${calls} calls and ${memo.size} memo entries.`,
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
      ? `${st.answer} ways`
      : st.cur === null
        ? `count(0, 0)`
        : type === 'STORE'
          ? `memo(${st.cur[0]},${st.cur[1]}) = ${cells[st.cur[0]]![st.cur[1]]}`
          : type === 'HIT'
            ? `memo(${st.cur[0]},${st.cur[1]}) hit`
            : `count(${st.cur[0]}, ${st.cur[1]})`;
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
          k: 'ways',
          v: st.answer === null ? '…' : String(st.answer),
          ...(st.answer !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={[...st.s.split(''), 'ε']}
        colHeads={[...st.t.split(''), 'ε']}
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
      <VizStatRow k="s / t" v={`"${st.s}" / "${st.t}"`} />
      <VizStatRow k="call" v={st.cur ? `count(${st.cur[0]}, ${st.cur[1]})` : '—'} />
      <VizStatRow k="open calls" v={st.stack.map((c) => `(${c[0]},${c[1]})`).join(' → ') || '—'} />
      <VizStatRow k="calls made" v={st.calls} />
      <VizStatRow k="memo entries" v={st.cached} />
      <VizStatRow k="answer" v={st.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-76-distinct-subsequences';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(S·T)',
  space: 'O(S·T)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: `${v} ways` };
  },
};
