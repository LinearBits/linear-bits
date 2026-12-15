import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder, GraphBoard } from '@linear-anim/runtime';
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

// adj is the prerequisite graph: an edge pre → course means "course needs pre".
interface CSInput {
  adj: number[][];
  pos: [number, number][];
}

// state: 0 = unvisited → team-0, 1 = on the current DFS path → team-2, 2 = finished → team-1
interface DfsCourseState {
  adj: number[][];
  pos: [number, number][];
  state: number[];
  /** Open visit() calls, outermost first. */
  path: number[];
  /** Courses in finish (post-) order; reversed into the answer at the end. */
  postorder: number[];
  /** The answer once built: the reversed post-order. */
  order: number[];
  calls: number;
  active: number | null;
  edge: [number, number] | null;
  cycle: number[];
  finished: boolean | null;
  done: boolean;
}

const list = (values: readonly number[]) => `[${values.join(', ')}]`;

/** Every course exactly once and every edge pre → course with pre placed first. */
function isValidOrder(adj: readonly number[][], order: readonly number[]): boolean {
  if (order.length !== adj.length) return false;
  const at = new Array<number>(adj.length).fill(-1);
  order.forEach((course, index) => {
    at[course] = index;
  });
  if (at.some((index) => index < 0)) return false;
  return adj.every((next, pre) => next.every((course) => at[pre]! < at[course]!));
}

function record({ adj, pos }: CSInput): Frame<DfsCourseState>[] {
  const n = adj.length;
  const state = new Array<number>(n).fill(0);
  const path: number[] = [];
  const postorder: number[] = [];
  let order: number[] = [];
  let cycle: number[] = [];
  let calls = 0;
  let finished: boolean | null = null;

  const { emit, frames } = createRecorder<DfsCourseState>(() => ({
    adj,
    pos,
    state: state.slice(),
    path: path.slice(),
    postorder: postorder.slice(),
    order: order.slice(),
    calls,
    active: null,
    edge: null,
    cycle: cycle.slice(),
    finished,
    done: false,
  }));

  emit(
    'INIT',
    'state all 0',
    `Build adj (prerequisite → course) from the pairs; every state starts 0 (unvisited) and order is empty. A course is appended only after every course it unlocks has finished.`,
    { active: null, edge: null },
  );

  const visit = (v: number, from: number | null): boolean => {
    const edge: [number, number] | null = from === null ? null : [from, v];
    if (state[v] === 1) {
      cycle = path.slice(path.indexOf(v));
      emit(
        'CYCLE',
        `${from}→${v} cycle`,
        `visit(${v}): course ${v} is still on the current path (state 1), so ${list([...cycle, v])} loops back on itself — a prerequisite cycle. Return false.`,
        { active: v, edge },
        'bad',
      );
      return false;
    }
    if (state[v] === 2) {
      emit(
        'SKIP',
        `${v} already done`,
        `visit(${v}): course ${v} already finished (state 2) and sits in order, so return true at once — no second walk.`,
        { active: v, edge },
      );
      return true;
    }
    calls += 1;
    state[v] = 1;
    path.push(v);
    emit(
      'ENTER',
      `enter ${v}`,
      `visit(${v}): mark course ${v} state 1 (on the path). Path is now ${list(path)}.`,
      { active: v, edge },
    );
    for (const nb of adj[v]!) {
      if (state[nb] === 0) {
        emit(
          'CALL',
          `${v}→${nb}`,
          `Course ${v} unlocks course ${nb}; call visit(${nb}) so ${nb} finishes before ${v}.`,
          { active: v, edge: [v, nb] },
        );
      }
      if (!visit(nb, v)) {
        emit(
          'UNWIND',
          `${v} returns false`,
          `visit(${nb}) returned false, so visit(${v}) returns false too — the cycle report travels up the path.`,
          { active: v, edge: [v, nb] },
          'bad',
        );
        return false;
      }
    }
    state[v] = 2;
    path.pop();
    postorder.push(v);
    emit(
      'FINISH',
      `finish ${v}`,
      `Every course ${v} unlocks has finished, so set state[${v}] = 2, append ${v} to order (now ${list(postorder)}) and return true.`,
      { active: v, edge: null },
      'good',
    );
    return true;
  };

  for (let course = 0; course < n; course++) {
    if (state[course] !== 0) continue;
    emit(
      'SEED',
      `start at ${course}`,
      `Course ${course} is unvisited (state 0), so the outer loop calls visit(${course}).`,
      { active: course, edge: null },
    );
    if (!visit(course, null)) {
      finished = false;
      emit(
        'DONE',
        'null — cycle',
        `visit(${course}) returned false: courses ${list(cycle)} wait on each other in a prerequisite cycle, so no order exists — return null.`,
        { active: null, edge: null, done: true },
        'bad',
      );
      return frames;
    }
  }

  order = postorder.slice().reverse();
  emit(
    'REVERSE',
    `reverse → ${list(order)}`,
    `order holds courses in finish order ${list(postorder)}, so every course sits after the courses it unlocks. Reverse it: ${list(order)}.`,
    { active: null, edge: null },
  );
  finished = true;
  emit(
    'DONE',
    `order ${list(order)}`,
    `Return ${list(order)}: all ${n} courses, each placed after its prerequisites. Each course was entered once (${calls} visits that did work).`,
    { active: null, edge: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DfsCourseState>) {
  const s = frame.state;
  const teamOf = (st: number) => (st === 1 ? 'team-2' : st === 2 ? 'team-1' : 'team-0');
  const inCycle = new Set(s.cycle);
  const rail = (
    <>
      <RailStack label="path" items={s.path.map(String)} topLabel="top" />
      <RailStack label="order" items={s.postorder.map(String)} highlightEnd="none" />
      <RailGroup label="scan">
        <RailStat k="course" v={s.active ?? '—'} tone="accent" />
        <RailStat k="depth" v={s.path.length} />
        <RailStat k="finished" v={`${s.postorder.length}/${s.adj.length}`} />
      </RailGroup>
      {s.done && (
        <RailResult
          label="order"
          value={s.finished ? list(s.order) : 'null'}
          tone={s.finished ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => teamOf(s.state[node] ?? 0)}
        nodeBadge={(node) => {
          if (inCycle.has(node)) return { text: 'cycle', tone: 'clash' };
          if (s.state[node] === 2) {
            const idx = s.order.indexOf(node);
            return { text: idx !== -1 ? `#${idx + 1}` : '✓', tone: 'good' };
          }
          if (s.state[node] === 1) return { text: 'path', tone: 'accent' };
          return null;
        }}
        activeNode={s.active}
        highlightEdge={s.edge}
        edgeTone={s.cycle.length > 0 ? 'clash' : 'active'}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DfsCourseState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="state" v={list(s.state)} />
      <VizStatRow k="path" v={s.path.length ? list(s.path) : '∅'} />
      <VizStatRow k="finish order" v={s.postorder.length ? list(s.postorder) : '∅'} />
      <VizStatRow k="result" v={s.done ? (s.finished ? list(s.order) : 'null') : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-20-course-schedule';
export const approachId = 'dfs-topological-sort';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V + E)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DfsCourseState | undefined;
    const ok = s?.finished === true && isValidOrder(s.adj, s.order);
    return { ok, label: ok && s ? `order [${s.order.join(', ')}]` : 'null (cycle)' };
  },
};
