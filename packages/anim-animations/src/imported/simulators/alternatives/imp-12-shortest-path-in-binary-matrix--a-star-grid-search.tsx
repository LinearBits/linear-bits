import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface AStarInput {
  grid: number[][]; // 0 = open, 1 = blocked
}

interface HeapNode {
  row: number;
  col: number;
  g: number;
  f: number;
}

interface AStarState {
  grid: number[][];
  /** distance[r][c] = best g found so far; null = still maxDistance. */
  distance: (number | null)[][];
  /** Cells popped with a current (non-stale) g. */
  closed: boolean[][];
  /** The heap array, in Go's container/heap order. */
  heap: HeapNode[];
  cur: HeapNode | null;
  pops: number;
  pushes: number;
  answer: number | null;
  goal: boolean;
}

const DIRECTIONS: [number, number][] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const heuristic = (row: number, col: number, size: number) =>
  Math.max(Math.abs(size - 1 - row), Math.abs(size - 1 - col));

const less = (a: HeapNode, b: HeapNode) => (a.f === b.f ? a.g < b.g : a.f < b.f);

/** Go's container/heap up / down / Push / Pop, so ties pop in the same order as the Go code. */
function heapUp(h: HeapNode[], j: number) {
  for (;;) {
    const i = Math.trunc((j - 1) / 2);
    if (i === j || !less(h[j]!, h[i]!)) break;
    [h[i], h[j]] = [h[j]!, h[i]!];
    j = i;
  }
}

function heapDown(h: HeapNode[], i0: number, n: number) {
  let i = i0;
  for (;;) {
    const j1 = 2 * i + 1;
    if (j1 >= n || j1 < 0) break;
    let j = j1;
    const j2 = j1 + 1;
    if (j2 < n && less(h[j2]!, h[j1]!)) j = j2;
    if (!less(h[j]!, h[i]!)) break;
    [h[i], h[j]] = [h[j]!, h[i]!];
    i = j;
  }
}

function heapPush(h: HeapNode[], node: HeapNode) {
  h.push(node);
  heapUp(h, h.length - 1);
}

function heapPop(h: HeapNode[]): HeapNode {
  const n = h.length - 1;
  [h[0], h[n]] = [h[n]!, h[0]!];
  heapDown(h, 0, n);
  return h.pop()!;
}

const at = (node: { row: number; col: number }) => `(${node.row}, ${node.col})`;

function record({ grid }: AStarInput): Frame<AStarState>[] {
  const n = grid.length;
  const distance: (number | null)[][] = Array.from({ length: n }, () =>
    new Array<number | null>(n).fill(null),
  );
  const closed = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const heap: HeapNode[] = [];
  let cur: HeapNode | null = null;
  let pops = 0;
  let pushes = 0;
  let answer: number | null = null;
  let goal = false;

  const { emit, frames } = createRecorder<AStarState>(() => ({
    grid,
    distance: distance.map((row) => row.slice()),
    closed: closed.map((row) => row.slice()),
    heap: heap.map((node) => ({ ...node })),
    cur: cur ? { ...cur } : null,
    pops,
    pushes,
    answer,
    goal,
  }));

  emit(
    'INIT',
    `${n}×${n} grid`,
    `A* pops the open cell with the smallest f = g + h: g = steps from (0, 0), h = max(rows, cols) left to (${n - 1}, ${n - 1}). h never overestimates an 8-way walk, so the goal pops at its shortest g.`,
  );

  if (grid[0]![0] !== 0 || grid[n - 1]![n - 1] !== 0) {
    const blocked = [
      grid[0]![0] !== 0 ? 'the start (0, 0)' : null,
      grid[n - 1]![n - 1] !== 0 ? `the goal (${n - 1}, ${n - 1})` : null,
    ].filter(Boolean);
    const which = blocked.join(' and ');
    emit(
      'BLOCKED',
      'endpoint blocked',
      `${which[0]!.toUpperCase()}${which.slice(1)} ${blocked.length === 1 ? 'is a' : 'are'} blocked (1) cell${blocked.length === 1 ? '' : 's'}, and a clear path must stand on both ends, so return -1 before building the heap.`,
    );
    answer = -1;
    emit('DONE', 'no path', 'No clear path: the answer is -1.', {}, 'bad');
    return frames;
  }

  distance[0]![0] = 0;
  emit(
    'DIST',
    'distance[0][0] = 0',
    `Every cell's best distance starts at maxDistance; the start (0, 0) is reached with g = 0 steps.`,
  );

  const h0 = heuristic(0, 0, n);
  heap.push({ row: 0, col: 0, g: 0, f: h0 });
  pushes += 1;
  emit(
    'SEED',
    `heap [(0,0) f=${h0}]`,
    `The heap starts with (0, 0): g = 0, h = ${h0}, so f = ${h0}. Ties on f pop the smaller g first.`,
  );

  while (heap.length > 0) {
    const current = heapPop(heap);
    pops += 1;
    cur = current;
    const h = current.f - current.g;
    emit(
      'POP',
      `pop ${at(current)} f=${current.f}`,
      `Pop the smallest f: ${at(current)} with g = ${current.g}, h = ${h}, f = ${current.f}. ${heap.length === 0 ? 'The heap is now empty.' : `${heap.length} ${heap.length === 1 ? 'entry stays' : 'entries stay'} on the heap.`}`,
    );

    if (current.g !== distance[current.row]![current.col]) {
      emit(
        'STALE',
        `stale ${at(current)}`,
        `This entry is stale: ${at(current)} was later reached with g = ${distance[current.row]![current.col]}, smaller than ${current.g}. Skip it.`,
      );
      continue;
    }
    closed[current.row]![current.col] = true;

    if (current.row === n - 1 && current.col === n - 1) {
      goal = true;
      emit(
        'GOAL',
        `goal at g=${current.g}`,
        `${at(current)} is the goal, reached in g = ${current.g} steps. A path of ${current.g} steps stands on ${current.g + 1} cells.`,
      );
      answer = current.g + 1;
      emit(
        'DONE',
        `${answer} cells`,
        `Return g + 1 = ${answer}: the shortest clear path uses ${answer} cells, after ${pops} heap ${pops === 1 ? 'pop' : 'pops'}.`,
        {},
        'good',
      );
      return frames;
    }

    const pushed: string[] = [];
    let open = 0;
    for (const [dr, dc] of DIRECTIONS) {
      const nextRow = current.row + dr;
      const nextCol = current.col + dc;
      if (
        nextRow < 0 ||
        nextRow >= n ||
        nextCol < 0 ||
        nextCol >= n ||
        grid[nextRow]![nextCol] !== 0
      ) {
        continue;
      }
      open += 1;
      const nextDistance = current.g + 1;
      const known = distance[nextRow]![nextCol];
      if (known !== null && nextDistance >= known) continue;
      distance[nextRow]![nextCol] = nextDistance;
      const f = nextDistance + heuristic(nextRow, nextCol, n);
      heapPush(heap, { row: nextRow, col: nextCol, g: nextDistance, f });
      pushes += 1;
      pushed.push(`${at({ row: nextRow, col: nextCol })} f=${f}`);
    }

    if (pushed.length > 0) {
      const skipped = open - pushed.length;
      emit(
        'RELAX',
        `push ${pushed.length}`,
        `From ${at(current)}, step to ${pushed.join(', ')} at g = ${current.g + 1}, shorter than any distance recorded there: record it and push it with f = g + h.${skipped > 0 ? ` ${skipped} other open ${skipped === 1 ? 'neighbour is' : 'neighbours are'} already as close.` : ''}`,
      );
    } else {
      emit(
        'NOGAIN',
        `no push`,
        open === 0
          ? `${at(current)} has no open neighbour inside the grid, so nothing is pushed.`
          : `No open neighbour of ${at(current)} gets a shorter distance than it already has (g = ${current.g + 1} or more), so nothing is pushed.`,
      );
    }
  }

  cur = null;
  answer = -1;
  emit(
    'DONE',
    'no path',
    `The heap is empty and the goal never popped: the answer is -1.`,
    {},
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<AStarState>) {
  const s = frame.state;
  const isCur = (r: number, c: number) => s.cur !== null && s.cur.row === r && s.cur.col === c;
  const n = s.grid.length;
  const cellTone = (r: number, c: number) => {
    if (s.grid[r]![c] === 1) return 'water';
    if (s.goal && r === n - 1 && c === n - 1) return 'path';
    if (isCur(r, c)) return 'active';
    if (s.closed[r]![c]) return 'visited';
    if (s.distance[r]![c] !== null) return 'fill';
    return 'land';
  };
  const label = (r: number, c: number) => {
    if (s.grid[r]![c] === 1) return 1;
    const d = s.distance[r]![c];
    return d === null ? '·' : d;
  };
  const ordered = s.heap.slice().sort((a, b) => (less(a, b) ? -1 : less(b, a) ? 1 : 0));
  const answerDone = s.answer !== null;
  const rail = (
    <>
      <RailGroup label="pop">
        <RailStat k="cell" v={s.cur ? `(${s.cur.row},${s.cur.col})` : '—'} />
        <RailStat k="g" v={s.cur ? s.cur.g : '—'} />
        <RailStat k="f" v={s.cur ? s.cur.f : '—'} tone="accent" />
      </RailGroup>
      <RailStack
        label="heap"
        items={ordered.map((node) => `(${node.row},${node.col}) f${node.f}`).reverse()}
        topLabel="min f"
      />
      <RailGroup label="work">
        <RailStat k="pops" v={s.pops} />
        <RailStat k="pushes" v={s.pushes} />
      </RailGroup>
      <RailResult
        label="path len"
        value={answerDone ? s.answer : '—'}
        tone={answerDone ? (s.answer === -1 ? 'bad' : 'good') : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard
        grid={s.grid}
        cellTone={cellTone}
        label={label}
        active={s.cur ? [s.cur.row, s.cur.col] : null}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<AStarState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="popped" v={s.cur ? `(${s.cur.row}, ${s.cur.col})` : '—'} />
      <VizStatRow k="g / f" v={s.cur ? `${s.cur.g} / ${s.cur.f}` : '—'} />
      <VizStatRow k="heap size" v={s.heap.length} />
      <VizStatRow k="pops / pushes" v={`${s.pops} / ${s.pushes}`} />
      <VizStatRow k="answer" v={s.answer !== null ? s.answer : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-12-shortest-path-in-binary-matrix';
export const approachId = 'a-star-grid-search';

export const simulator: AlternativeSimulator = {
  time: 'O(N² log N)',
  space: 'O(N²)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AStarState | undefined;
    const ans = s?.answer ?? -1;
    return { ok: ans !== -1, label: ans === -1 ? 'no path (-1)' : `${ans} cells` };
  },
};
