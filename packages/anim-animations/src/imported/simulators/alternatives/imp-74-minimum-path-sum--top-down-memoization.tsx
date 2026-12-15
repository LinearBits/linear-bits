import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface MPSInput {
  grid: number[][];
}

type Coord = [number, number];

interface MemoState {
  grid: number[][];
  m: number;
  n: number;
  /** memo[r][c]; -1 = not cached. (0, 0) is the base case and never cached. */
  memo: number[][];
  /** Open calls, outermost first. */
  stack: Coord[];
  cur: Coord | null;
  /** The neighbour whose answer just came back (UP / LEFT / HIT / BASE). */
  from: Coord | null;
  calls: number;
  hits: number;
  answer: number | null;
}

const INF = 1 << 30;
const at = ([r, c]: Coord) => `(${r}, ${c})`;

function record({ grid }: MPSInput): Frame<MemoState>[] {
  const m = grid.length;
  const n = grid[0]!.length;
  const memo: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(-1));
  const stack: Coord[] = [];
  let cur: Coord | null = null;
  let from: Coord | null = null;
  let calls = 0;
  let hits = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    grid,
    m,
    n,
    memo: memo.map((row) => row.slice()),
    stack: stack.map((s) => [s[0], s[1]] as Coord),
    cur,
    from,
    calls,
    hits,
    answer,
  }));

  emit(
    'INIT',
    `${m}×${n}`,
    `Top-down: ask for the cheapest path to the corner (${m - 1}, ${n - 1}) and let each cell ask its top and left neighbours. memo starts empty and the grid is never modified.`,
    {},
  );

  const solve = (r: number, c: number): number => {
    stack.push([r, c]);
    calls += 1;
    cur = [r, c];
    from = null;
    if (r === 0 && c === 0) {
      emit(
        'BASE',
        `(0,0)=${grid[0]![0]}`,
        `minimum(0, 0) is the start, so return grid[0][0] = ${grid[0]![0]} directly.`,
        {},
      );
      stack.pop();
      return grid[0]![0]!;
    }
    if (memo[r]![c]! >= 0) {
      hits += 1;
      emit(
        'HIT',
        `memo${at([r, c])}`,
        `minimum(${r}, ${c}) was already worked out: memo holds ${memo[r]![c]}. Return it without recursing again.`,
        {},
      );
      stack.pop();
      return memo[r]![c]!;
    }
    emit(
      'CALL',
      `min(${r},${c})`,
      `minimum(${r}, ${c}) is not in memo yet. best starts at 2^30 (a stand-in for infinity); ${r > 0 ? `ask the cell above, (${r - 1}, ${c}), first` : `row 0 has no cell above, so only the left (${r}, ${c - 1}) counts`}.`,
      {},
    );
    let best = INF;
    if (r > 0) {
      const top = solve(r - 1, c);
      const before = best;
      best = Math.min(best, top);
      cur = [r, c];
      from = [r - 1, c];
      emit(
        'UP',
        `top=${top}`,
        `Back in minimum(${r}, ${c}): the cell above (${r - 1}, ${c}) costs ${top}, so best = min(${before === INF ? '2^30' : before}, ${top}) = ${best}.${c > 0 ? ` Now ask the left (${r}, ${c - 1}).` : ''}`,
        {},
      );
    }
    if (c > 0) {
      const left = solve(r, c - 1);
      const before = best;
      best = Math.min(best, left);
      cur = [r, c];
      from = [r, c - 1];
      emit(
        'LEFT',
        `left=${left}`,
        `Back in minimum(${r}, ${c}): the left cell (${r}, ${c - 1}) costs ${left}, so best = min(${before === INF ? '2^30' : before}, ${left}) = ${best}.`,
        {},
      );
    }
    memo[r]![c] = grid[r]![c]! + best;
    cur = [r, c];
    from = null;
    emit(
      'STORE',
      `memo${at([r, c])}=${memo[r]![c]}`,
      `memo${at([r, c])} = grid[${r}][${c}] (${grid[r]![c]}) + best (${best}) = ${memo[r]![c]}. Return it.`,
      {},
    );
    stack.pop();
    return memo[r]![c]!;
  };

  answer = solve(m - 1, n - 1);
  cur = [m - 1, n - 1];
  from = null;
  emit(
    'DONE',
    `min sum ${answer}`,
    `minimum(${m - 1}, ${n - 1}) returns ${answer}: the cheapest path sum, after ${calls} calls (${hits} answered by memo).`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MemoState>) {
  const s = frame.state;
  const type = frame.move.type;
  const display: (number | string)[][] = s.memo.map((row, r) =>
    row.map((v, c) => (r === 0 && c === 0 ? s.grid[0]![0]! : v < 0 ? `+${s.grid[r]![c]}` : v)),
  );
  const open = new Set(s.stack.map(([r, c]) => `${r},${c}`));
  const cellTone = (r: number, c: number) => {
    if (s.answer !== null && r === s.m - 1 && c === s.n - 1) return 'path';
    if (s.cur && s.cur[0] === r && s.cur[1] === c)
      return type === 'HIT' || type === 'STORE' || type === 'BASE' ? 'found' : 'active';
    if (s.from && s.from[0] === r && s.from[1] === c) return 'found';
    if (open.has(`${r},${c}`)) return 'fill';
    return s.memo[r]![c]! >= 0 ? 'visited' : '';
  };
  const cached = s.memo.reduce((sum, row) => sum + row.filter((v) => v >= 0).length, 0);
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="call">
            <RailStat k="cell" v={s.cur ? `(${s.cur[0]},${s.cur[1]})` : '—'} tone="accent" />
            <RailStat k="depth" v={s.stack.length} />
            <RailStat
              k="stack"
              v={s.stack.length === 0 ? '—' : s.stack.map(([r, c]) => `${r}${c}`).join('›')}
            />
          </RailGroup>
          <RailGroup label="memo">
            <RailStat k="calls" v={s.calls} />
            <RailStat k="hits" v={s.hits} />
            <RailStat k="cached" v={cached} />
          </RailGroup>
          <RailResult
            label="min sum"
            value={s.answer ?? '…'}
            tone={s.answer !== null ? 'good' : 'accent'}
          />
        </>
      }
    >
      <GridBoard grid={display} cellTone={cellTone} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MemoState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="grid" v={`${s.m}×${s.n}`} />
      <VizStatRow k="call" v={s.cur ? `minimum(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow
        k="open calls"
        v={s.stack.map(([r, c]) => `(${r},${c})`).join(' → ') || '—'}
      />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow k="memo hits" v={s.hits} />
      <VizStatRow k="answer" v={s.answer !== null ? `min sum ${s.answer}` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-74-minimum-path-sum';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(R·C)',
  space: 'O(R·C)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MemoState | undefined;
    return { ok: true, label: `min sum ${s?.answer ?? 0}` };
  },
};
