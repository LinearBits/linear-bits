import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { NaryTreeBoard, TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

/**
 * N-ary tree diameter. A sample tree comes in one of two shapes:
 *   - `tree`: a level-order array drawn on TreeBoard's binary layout (children of
 *     i are 2i+1 and 2i+2, null = absent slot), so every node has ≤ 2 children;
 *   - `nodes`: a flat node list (node 0 is the root, `children` are indices into
 *     the list) drawn on NaryTreeBoard, so a node may have any number of children.
 *
 * Faithful to the Go solution:
 *   getHeight(nil) = -1; getHeight(node) = 1 + max child height.
 *   getDiameter(node): find top-1 and top-2 child heights; the path THROUGH the
 *   node is top1 + top2 + 2 (both present) or top1 + 1 (one child). The answer is
 *   the max of that "through" value and every child's own diameter. Heights are
 *   re-measured at every level, which is why the reference costs O(n·h).
 */

interface ListNode {
  val: number;
  children: number[];
}

type TreeInput = { tree?: (number | null)[]; nodes?: ListNode[] };

interface DiaState {
  tree: (number | null)[] | null;
  nodes: ListNode[] | null;
  active: number | null; // node currently being processed (team-1 ring)
  done: number[]; // node indices already resolved (team-2)
  heights: [number, number][]; // computed getHeight results: [index, height]
  top1: number | null; // best child height at the active node
  top2: number | null; // second-best child height at the active node
  through: number | null; // path length through the active node
  best: number; // running global answer
  finished: boolean;
}

type Shape = Pick<DiaState, 'tree' | 'nodes'>;

function valueAt(shape: Shape, i: number): number | null {
  if (shape.nodes) return shape.nodes[i]?.val ?? null;
  return shape.tree?.[i] ?? null;
}

function childrenOf(shape: Shape, i: number): number[] {
  if (shape.nodes) return shape.nodes[i]?.children ?? [];
  const tree = shape.tree ?? [];
  return [2 * i + 1, 2 * i + 2].filter((c) => c < tree.length && tree[c]! != null);
}

function shapeOf({ tree, nodes }: TreeInput): Shape {
  return nodes ? { tree: null, nodes } : { tree: tree ?? [], nodes: null };
}

// ---- Faithful re-implementation of the Go solution, instrumented to emit frames.
function record(input: TreeInput): Frame<DiaState>[] {
  const shape = shapeOf(input);
  const kids = (i: number) => childrenOf(shape, i);
  const count = shape.nodes
    ? shape.nodes.length
    : (shape.tree ?? []).filter((v) => v != null).length;

  const heights = new Map<number, number>(); // index -> getHeight(index)
  const done: number[] = [];
  let best = 0;

  const { emit, frames } = createPrepRecorder<DiaState>(() => ({
    ...shape,
    active: null,
    done: [...done],
    heights: [...heights.entries()],
    top1: null,
    top2: null,
    through: null,
    best,
    finished: false,
  }));

  // getHeight(i): -1 for a missing node, else 1 + max child height. Memoized so the
  // View can show every resolved height; results match the Go getHeight exactly.
  const getHeight = (i: number): number => {
    if (valueAt(shape, i) == null) return -1;
    if (heights.has(i)) return heights.get(i)!;
    let maxChild = -1;
    for (const c of kids(i)) {
      const h = getHeight(c);
      if (h > maxChild) maxChild = h;
    }
    const h = maxChild + 1;
    heights.set(i, h);
    return h;
  };

  // getDiameter mirrors the Go post-order walk, emitting a frame per node.
  const getDiameter = (i: number): number => {
    const val = valueAt(shape, i);
    if (val == null) return 0;

    emit(
      'VISIT',
      `node ${val}`,
      `Recurse into node ${val}. We will (1) find its two tallest child subtrees and (2) compare the path through it against each child's own diameter.`,
      { active: i },
    );

    let max1 = -1;
    let max2 = -1;
    for (const c of kids(i)) {
      const h = getHeight(c);
      if (h > max1) {
        max2 = max1;
        max1 = h;
      } else if (h > max2) {
        max2 = h;
      }
      emit(
        'HEIGHT',
        `h(${valueAt(shape, c)})=${h}`,
        `Child ${valueAt(shape, c)} has height ${h}. Track the two tallest child heights so far: top1=${max1}${max2 >= 0 ? `, top2=${max2}` : ''}.`,
        { active: i, top1: max1 >= 0 ? max1 : null, top2: max2 >= 0 ? max2 : null },
      );
    }

    let through = 0;
    if (max1 >= 0 && max2 >= 0) through = max1 + max2 + 2;
    else if (max1 >= 0) through = max1 + 1;

    const throughNote =
      max1 >= 0 && max2 >= 0
        ? `top1(${max1}) + top2(${max2}) + 2 = ${through}`
        : max1 >= 0
          ? `top1(${max1}) + 1 = ${through}`
          : `no children → 0`;
    let diameter = through;
    if (through > best) best = through;
    emit(
      'THROUGH',
      throughNote,
      max1 >= 0 && max2 >= 0
        ? `Path THROUGH node ${val} = ${throughNote}: it joins its two deepest branches, one edge down to each. Best so far: ${best}.`
        : max1 >= 0
          ? `Node ${val} has one child, so the longest path starting here runs down that branch: ${throughNote}. Best so far: ${best}.`
          : `Node ${val} has no children, so no path bends here: 0. Best so far: ${best}.`,
      { active: i, top1: max1 >= 0 ? max1 : null, top2: max2 >= 0 ? max2 : null, through },
    );

    for (const c of kids(i)) {
      const d = getDiameter(c);
      if (d > diameter) diameter = d;
      if (diameter > best) best = diameter;
    }

    done.push(i);
    emit(
      'RESOLVE',
      `dia(${val})=${diameter}`,
      kids(i).length === 0
        ? `Node ${val} is resolved: a leaf has diameter 0.${i === 0 ? ' That is the answer for the whole tree.' : ' Bubble it up to the parent.'}`
        : `Node ${val} is resolved: its diameter is max(through=${through}, best child diameter) = ${diameter}.${i === 0 ? ' That is the answer for the whole tree.' : ' Bubble it up to the parent.'}`,
      { active: i, through, best },
    );
    return diameter;
  };

  emit(
    'INIT',
    `n=${count}`,
    `N-ary tree diameter: the longest path, in edges, between any two nodes. At each node the candidate is its two tallest child heights + 2; we also carry up each child's own diameter and keep the largest. Heights are re-measured below every node, so this costs O(n·h) time (O(n²) on a chain) and O(h) stack.`,
    {},
  );

  const answer = getDiameter(0);
  best = Math.max(best, answer);

  emit(
    'DONE',
    `diameter=${answer}`,
    `Every node has been resolved. The overall diameter of the tree is ${answer} edge${answer === 1 ? '' : 's'}.`,
    { finished: true, best: answer, through: answer },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DiaState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1';
    if (s.done.includes(i)) return 'team-2';
    return 'team-0';
  };
  const heightMap = new Map(s.heights);
  const activeVal = s.active !== null ? valueAt(s, s.active) : null;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        best diameter ={' '}
        <span className={cn('font-mono', s.finished ? 'text-good' : 'text-ink')}>{s.best}</span>
        {activeVal != null && !s.finished && (
          <>
            {' · '}at node <span className="font-mono text-ink">{activeVal}</span>
          </>
        )}
      </div>
      {s.nodes ? (
        <NaryTreeBoard
          nodes={s.nodes.map((nd) => ({ label: String(nd.val), children: nd.children }))}
          nodeClass={nodeClass}
          activeNode={s.active}
        />
      ) : (
        <TreeBoard tree={s.tree ?? []} nodeClass={nodeClass} activeNode={s.active} />
      )}
      <div className={cn('mt-1 flex flex-wrap gap-x-2 font-mono', vizText.xs, 'text-ink3')}>
        {s.top1 !== null && <span>top1 = {s.top1}</span>}
        {s.top2 !== null && <span>top2 = {s.top2}</span>}
        {s.through !== null && <span>through = {s.through}</span>}
        {heightMap.size > 0 && (
          <span>
            heights {'{'}
            {[...heightMap.entries()].map(([i, h]) => `${valueAt(s, i)}:${h}`).join(', ')}
            {'}'}
          </span>
        )}
      </div>
      {s.finished && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ diameter = {s.best}</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DiaState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const activeVal = s.active !== null ? valueAt(s, s.active) : null;
  return (
    <VizInspector>
      <VizStatRow k="active node" v={activeVal ?? '—'} />
      <VizStatRow k="top1 (tallest child)" v={s.top1 ?? '—'} />
      <VizStatRow k="top2 (2nd tallest)" v={s.top2 ?? '—'} />
      <VizStatRow k="through node" v={s.through ?? '—'} />
      <VizStatRow k="resolved nodes" v={s.done.length} />
      <VizStatRow k="best diameter" v={s.best} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-nary-tree-diameter';
export const title = 'Get diameter';

// Flat node list: the root has one child, which has three children of heights
// 0, 1, 2 (the tallest arrives last). The longest path 6-4-2-5-7-8 bends at 2.
//        1
//        |
//        2
//      / | \
//     3  4  5
//        |  |
//        6  7
//           |
//           8
const BEND_BELOW_ROOT: ListNode[] = [
  { val: 1, children: [1] }, // 0: root, one child (node 2)
  { val: 2, children: [2, 3, 4] }, // 1: children are nodes 3/4/5
  { val: 3, children: [] }, // 2: leaf
  { val: 4, children: [5] }, // 3: child is node 6
  { val: 5, children: [6] }, // 4: child is node 7
  { val: 6, children: [] }, // 5: leaf
  { val: 7, children: [7] }, // 6: child is node 8
  { val: 8, children: [] }, // 7: leaf
];










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-nary-tree-diameter');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // Level-order (binary slots): root 1 has children 2 and 3; 2 has child 4;
    // 4 has child 6; 3 has child 5. The through-root path is 1's two branches.
    {
      id: 'nd1',
      label: 'balanced-ish tree',
      value: { tree: [1, 2, 3, 4, null, 5, null, 6] },
    },
    // A chain 1→2→3→4 as a node list: the heap-slot array [1,2,null,3,null,null,null,4]
    // reads as a different (3-node) tree in null-delimited level order. Diameter is the one branch.
    {
      id: 'nd2',
      label: 'chain 1→2→3→4',
      value: {
        nodes: [
          { val: 1, children: [1] }, // 0: root
          { val: 2, children: [2] }, // 1
          { val: 3, children: [3] }, // 2
          { val: 4, children: [] }, // 3: leaf
        ],
      },
    },
    {
      id: 'nd3',
      label: 'three children, bend below the root',
      hint: 'Diameter 5: the path 6-4-2-5-7-8 bends at node 2, joining its two tallest children (heights 2 and 1) out of three. The root sees only 3 + 1 = 4; checking just the first two children, or not demoting top1 when the taller child 5 arrives last, also misses it.',
      value: { nodes: BEND_BELOW_ROOT },
    },
  ] satisfies SampleInput<TreeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DiaState | undefined;
    const v = s?.best ?? 0;
    return { ok: true, label: `diameter = ${v}` };
  },
};
