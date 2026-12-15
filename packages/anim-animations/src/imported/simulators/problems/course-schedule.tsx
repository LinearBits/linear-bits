import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { circleLayout, layeredLayout } from '@linear-anim/runtime';

// adj is the prerequisite graph: an edge pre → course means "course needs pre".
// The judge passes it to coursesOrder as numCourses = adj.length and one pair
// [course, pre] per edge. The answer is a valid course order, or null when a
// prerequisite cycle means some courses can never be taken.
interface CSInput {
  adj: number[][];
  pos: [number, number][];
}

// color: 0 = still waiting on a prerequisite → team-0, 2 = in the queue → team-2,
// 1 = taken (appended to the order) → team-1
interface CSState {
  adj: number[][];
  pos: [number, number][];
  indeg: number[];
  color: number[];
  queue: number[];
  order: number[];
  active: number | null;
  edge: [number, number] | null;
  finished: boolean | null; // null until the queue drains; false when a cycle blocks courses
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

function record({ adj, pos }: CSInput): Frame<CSState>[] {
  const n = adj.length;
  const indeg = new Array<number>(n).fill(0);
  for (const next of adj) for (const course of next) indeg[course]!++;
  const color = new Array<number>(n).fill(0);
  const queue: number[] = [];
  const order: number[] = [];
  let finished: boolean | null = null;

  const { emit, frames } = createRecorder<CSState>(() => ({
    adj,
    pos,
    indeg: indeg.slice(),
    color: color.slice(),
    queue: queue.slice(),
    order: order.slice(),
    active: null,
    edge: null,
    finished,
    done: false,
  }));

  emit(
    'INIT',
    `in-degree ${list(indeg)}`,
    'Take a course only when its unmet prerequisites are 0. Taking it lowers the count of each course it unlocks. If courses remain when the queue is empty, a cycle blocks them and the answer is null.',
    { active: null, edge: null },
  );

  for (let course = 0; course < n; course++) {
    if (indeg[course] === 0) {
      color[course] = 2;
      queue.push(course);
    }
  }
  emit(
    'SEED',
    `queue ${list(queue)}`,
    queue.length > 0
      ? `Courses ${list(queue)} have in-degree 0 — nothing blocks them — so they start in the queue.`
      : 'No course has in-degree 0: every course waits on another, so the queue starts empty.',
    { active: null, edge: null },
  );

  while (queue.length > 0) {
    const course = queue.shift() as number;
    color[course] = 1;
    order.push(course);
    emit(
      'TAKE',
      `take ${course}`,
      `Dequeue course ${course} and take it: the order is now ${list(order)}.`,
      { active: course, edge: null },
    );
    for (const next of adj[course]!) {
      indeg[next]!--;
      if (indeg[next] === 0) {
        color[next] = 2;
        queue.push(next);
        emit(
          'FREE',
          `${course}→${next} · ${next} free`,
          `Course ${next} needed ${course}; its count drops to 0, so every prerequisite is taken — enqueue ${next}.`,
          { active: course, edge: [course, next] },
        );
      } else {
        emit(
          'LOWER',
          `${course}→${next} · ${next} needs ${indeg[next]}`,
          `Course ${next} needed ${course}; its count drops to ${indeg[next]}, so it still waits.`,
          { active: course, edge: [course, next] },
        );
      }
    }
  }

  finished = order.length === n;
  if (finished) {
    emit(
      'DONE',
      `order ${list(order)}`,
      `All ${n} courses were taken, each after its prerequisites, so return the order ${list(order)}.`,
      { active: null, edge: null, done: true },
      'good',
    );
  } else {
    const stuck = color.flatMap((c, course) => (c === 0 ? [course] : []));
    emit(
      'DONE',
      'null — cycle',
      `The queue is empty after only ${order.length} of ${n} courses. Courses ${list(stuck)} still wait on each other — a prerequisite cycle — so no order exists: return null.`,
      { active: null, edge: null, done: true },
      'bad',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<CSState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailStack
        label="queue"
        bottomLabel="front"
        highlightEnd="bottom"
        items={s.queue.map(String)}
      />
      <RailStack label="order" items={s.order.map(String)} highlightEnd="none" />
      <RailGroup label="scan">
        <RailStat k="course" v={s.active ?? '—'} tone="accent" />
        <RailStat k="in-degree" v={list(s.indeg)} />
        <RailStat k="taken" v={`${s.order.length}/${s.adj.length}`} />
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
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          if (s.color[node] === 1) return { text: '✓', tone: 'good' };
          const isStuck = s.done && !s.finished && s.color[node] === 0;
          if (isStuck) return { text: 'cycle', tone: 'clash' };
          const deg = s.indeg[node];
          if (deg === undefined) return null;
          const tone = s.color[node] === 2 ? 'accent' : deg === 0 ? 'good' : 'warn';
          return { text: `in:${deg}`, tone };
        }}
        activeNode={s.active}
        highlightEdge={s.edge}
        edgeTone={s.done && !s.finished ? 'clash' : 'active'}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CSState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="in-degree" v={list(s.indeg)} />
      <VizStatRow k="queue" v={s.queue.length ? list(s.queue) : '∅'} />
      <VizStatRow k="order" v={s.order.length ? list(s.order) : '∅'} />
      <VizStatRow k="result" v={s.done ? (s.finished ? list(s.order) : 'null') : '…'} />
    </VizInspector>
  );
}

// Acyclic: 0 unlocks 1 and 2, both unlock 3, 3 unlocks 4 → order [0, 1, 2, 3, 4].
const ACYCLIC: CSInput = {
  adj: [[1, 2], [3], [3], [4], []],
  pos: circleLayout(5),
};
// Cyclic: 0→1→2→0 is a circular dependency; only 3 and 4 can be taken → null.
const CYCLIC: CSInput = {
  adj: [[1], [2], [0], [4], []],
  pos: circleLayout(5),
};
// Two starting courses (1 and 4); course 0 is not one of them, and 2 needs both 0 and 3.
const TWO_SOURCES: CSInput = {
  adj: [[2], [0], [], [2], [3]],
  pos: layeredLayout([[1, 4], [0, 3], [2]], 5),
};

export const manifestId = 'imp-20-course-schedule';
export const title = 'Course Schedule';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'acyclic', label: 'no cycle · order exists', value: ACYCLIC },
    { id: 'cyclic', label: 'cycle · null', value: CYCLIC },
    {
      id: 'two-sources',
      label: 'two starting courses',
      value: TWO_SOURCES,
      hint: 'Any valid order passes; the reference returns [1, 4, 0, 3, 2]. Courses 1 and 4 need nothing, so both start in the queue; 0 frees after 1, 3 after 4, and 2 only after both 0 and 3. Starting from course 0 alone finds nothing to take.',
    },
  ] satisfies SampleInput<CSInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CSState | undefined;
    const ok = s?.finished === true && isValidOrder(s.adj, s.order);
    return { ok, label: ok && s ? `order ${list(s.order)}` : 'null (cycle)' };
  },
};
