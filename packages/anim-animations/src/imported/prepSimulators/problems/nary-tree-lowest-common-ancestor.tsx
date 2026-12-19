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
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

// A sample tree comes in one of two shapes. `tree` is a level-order array (null =
// absent slot) drawn on the binary TreeBoard: children of index i live at 2i+1 and
// 2i+2, so every node has at most two children. `nodes` is a flat node list (node
// 0 is the root, `children` are indices into the list) drawn on NaryTreeBoard, so
// a node may have any number of children. Either way the walk visits whatever
// children a node actually has, exactly like the Go post-order LCA.
interface ListNode {
  val: number;
  children: number[];
}

interface LcaInput {
  tree?: (number | null)[];
  nodes?: ListNode[];
  a: number; // value of the first target node
  b: number; // value of the second target node
}

interface LcaState {
  tree: (number | null)[] | null;
  nodes: ListNode[] | null;
  a: number;
  b: number;
  active: number | null; // node index currently being visited
  visited: number[]; // indices we have fully processed
  onPath: number[]; // indices on the current recursion stack
  count: number | null; // child hits recorded at the active node
  result: number | null; // index of the LCA once decided
  done: boolean;
}

type Shape = Pick<LcaState, 'tree' | 'nodes'>;

function valueAt(shape: Shape, i: number): number | null {
  if (shape.nodes) return shape.nodes[i]?.val ?? null;
  return shape.tree?.[i] ?? null;
}

function childrenOf(shape: Shape, i: number): number[] {
  if (shape.nodes) return shape.nodes[i]?.children ?? [];
  const tree = shape.tree ?? [];
  const out: number[] = [];
  for (const c of [2 * i + 1, 2 * i + 2]) {
    if (c < tree.length && tree[c]! != null) out.push(c);
  }
  return out;
}

function hasRoot(shape: Shape): boolean {
  return valueAt(shape, 0) != null;
}

function shapeOf({ tree, nodes }: LcaInput): Shape {
  return nodes ? { tree: null, nodes } : { tree: tree ?? [], nodes: null };
}

function record(input: LcaInput): Frame<LcaState>[] {
  const { a, b } = input;
  const shape = shapeOf(input);
  const visited: number[] = [];
  const stack: number[] = [];

  const { emit, frames } = createPrepRecorder<LcaState>(() => ({
    ...shape,
    a,
    b,
    active: null,
    visited: [...visited],
    onPath: [...stack],
    count: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `find LCA(${a}, ${b})`,
    'A target returns itself. The ancestor is the node where two different children each report a hit.',
    {},
  );

  // Post-order DFS. Returns the index of the discovered LCA / hit node, or -1.
  const dfs = (i: number): number => {
    stack.push(i);
    const val = valueAt(shape, i)!;
    emit(
      'VISIT',
      `node ${val}`,
      `Descend into node ${val}. If it is a target we return immediately; otherwise we ask each child whether the subtree below holds ${a} or ${b}.`,
      { active: i, count: 0 },
    );

    if (val === a || val === b) {
      emit(
        'HIT',
        `node ${val} is a target`,
        `Node ${val} is one of the targets, so return it at once without searching below: if the other target is in this subtree, ${val} is itself the LCA; if not, it is one of the two hits.`,
        { active: i, count: null },
        'good',
      );
      stack.pop();
      visited.push(i);
      return i;
    }

    let found = -1;
    let count = 0;
    for (const c of childrenOf(shape, i)) {
      const lca = dfs(c);
      if (lca !== -1) {
        count++;
        found = lca;
        emit(
          'HIT-COUNT',
          `hits at ${val}: ${count}`,
          `Child subtree under node ${val} reported a hit (${valueAt(shape, lca)}). That is hit #${count} for node ${val}. Two hits from different children would make ${val} the LCA.`,
          { active: i, count },
        );
      } else {
        emit(
          'MISS',
          `child of ${val} empty`,
          `That child subtree of node ${val} held neither target — nothing to propagate. Keep the hit count at ${count}.`,
          { active: i, count },
        );
      }
    }

    stack.pop();
    visited.push(i);

    if (count >= 2) {
      emit(
        'LCA',
        `LCA = ${val}`,
        `Node ${val} received hits from ${count} different children, so ${a} and ${b} split here. Node ${val} is the lowest common ancestor.`,
        { active: i, count, result: i, done: true },
        'good',
      );
      return i;
    }

    emit(
      'PROPAGATE',
      `bubble up from ${val}`,
      count === 1
        ? `Only one child of node ${val} had a hit, so ${val} is not the split point yet. Propagate the found node (${found !== -1 ? valueAt(shape, found) : '—'}) upward.`
        : childrenOf(shape, i).length === 0
          ? `Node ${val} is a leaf and not a target, so this subtree holds neither target. Return "nothing" to the parent.`
          : `No child of node ${val} had a hit, so this subtree is empty. Return "nothing" to the parent.`,
      { active: i, count },
    );
    return found;
  };

  const answer = hasRoot(shape) ? dfs(0) : -1;

  if (answer !== -1 && !frames[frames.length - 1]?.state.done) {
    // Root itself turned out to be the propagated node (e.g. root is a target
    // or the LCA bubbled all the way to the root without a >=2 split there).
    emit(
      'RESULT',
      `LCA = ${valueAt(shape, answer)}`,
      `The recursion settled on node ${valueAt(shape, answer)} as the lowest common ancestor of ${a} and ${b}.`,
      { active: answer, result: answer, done: true },
      'good',
    );
  } else if (answer === -1) {
    emit(
      'NONE',
      'no LCA',
      `Neither ${a} nor ${b} was found in the tree, so there is no common ancestor.`,
      { done: true },
      'bad',
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<LcaState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.result === i) return 'team-1';
    if (s.active === i) return 'team-1';
    if (s.visited.includes(i)) return 'team-2';
    if (s.onPath.includes(i)) return 'team-1';
    return 'team-0';
  };
  const values: (number | null)[] = s.nodes ? s.nodes.map((nd) => nd.val) : (s.tree ?? []);
  const aIdx = values.findIndex((x) => x === s.a);
  const bIdx = values.findIndex((x) => x === s.b);
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        LCA of <span className="font-mono text-ink">{s.a}</span> and{' '}
        <span className="font-mono text-ink">{s.b}</span>
        {s.count !== null && s.active !== null && !s.done && (
          <>
            {' · '}hits at <span className="font-mono text-ink">{valueAt(s, s.active)}</span> ={' '}
            <span className="font-mono text-ink">{s.count}</span>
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
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        targets: {s.a}
        {aIdx === -1 ? ' (missing)' : ''}, {s.b}
        {bIdx === -1 ? ' (missing)' : ''}
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → LCA = {valueAt(s, s.result)}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<LcaState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="targets" v={`${s.a}, ${s.b}`} />
      <VizStatRow k="active node" v={s.active !== null ? (valueAt(s, s.active) ?? '—') : '—'} />
      <VizStatRow k="child hits" v={s.count ?? '—'} />
      <VizStatRow k="stack depth" v={s.onPath.length} />
      <VizStatRow k="visited" v={s.visited.length} />
      <VizStatRow
        k="LCA"
        v={s.result !== null ? (valueAt(s, s.result) ?? '—') : s.done ? 'none' : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-nary-tree-lowest-common-ancestor';
export const title = 'Find lowest common ancestor';

// Level-order tree (binary slots, N-ary walk):
//            3
//          /   \
//         5      1
//        / \    / \
//       6   2  0   8
//          / \
//         7   4
const SAMPLE_TREE: (number | null)[] = [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4];

// Flat node list with a three-child root:
//            1
//         /  |  \
//        2   3   4
//       / \     / \
//      5   6   7   8
const WIDE_NODES: ListNode[] = [
  { val: 1, children: [1, 2, 3] }, // 0: root, children are nodes 2/3/4
  { val: 2, children: [4, 5] }, // 1: children are nodes 5/6
  { val: 3, children: [] }, // 2: leaf
  { val: 4, children: [6, 7] }, // 3: children are nodes 7/8
  { val: 5, children: [] }, // 4: leaf
  { val: 6, children: [] }, // 5: leaf
  { val: 7, children: [] }, // 6: leaf
  { val: 8, children: [] }, // 7: leaf
];

function computeLca(shape: Shape, a: number, b: number): number | null {
  const dfs = (i: number): number => {
    if (valueAt(shape, i) === a || valueAt(shape, i) === b) return i;
    let found = -1;
    let count = 0;
    for (const c of childrenOf(shape, i)) {
      const r = dfs(c);
      if (r !== -1) {
        count++;
        found = r;
      }
    }
    if (count >= 2) return i;
    return found;
  };
  const idx = hasRoot(shape) ? dfs(0) : -1;
  return idx === -1 ? null : valueAt(shape, idx);
}

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: '2 has children 7 and 4, under 5, under 3. What is the ancestor of 7 and 4?',
    choices: [
      { label: '2. Both children of 2 are targets, so 2 collects two hits', correct: true },
      { label: '5. The parent of 2 is the first shared node' },
      { label: '3. The root is the only shared node' },
      { label: '7. The first target found is the ancestor' },
    ],
    explain: '7 and 4 have no shared descendant below 2. Their paths split at 2.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '2 has already counted 7, and the next child is 4. What is returned?',
    choices: [
      {
        label: 'Node 2: it sees two hits in its subtrees and returns 2 upward to node 5',
        correct: true,
      },
      { label: '4. The later target replaces the earlier one' },
      { label: 'Keep searching under 4. A target is not enough to return' },
      { label: '5. Two hits are required at the root before any answer is kept' },
    ],
    explain: '4 is a target, so it returns itself. That is the second child hit at 2.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '7 has returned to 2, and 4 has not been asked. What stays true?',
    choices: [
      { label: '2 has one hit. It is not the ancestor yet', correct: true },
      { label: '2 is already the answer. The first child hit finishes the search' },
      { label: '7 is the ancestor of both targets' },
      { label: '5 already has two hits. A parent counts the same child twice' },
    ],
    explain: 'One reporting child means both targets may still sit in that one subtree.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The targets are 5 and 4, and 4 sits under 5. What is the ancestor?',
    choices: [
      { label: '5. A target answers before its children are visited', correct: true },
      { label: '2. The parent of 4 is the deepest shared node' },
      { label: '4. The lower target is the ancestor' },
      { label: '3. A target that has children cannot be the ancestor' },
    ],
    explain: '4 is a descendant of 5, and a node counts as a descendant of itself.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is visited once, and the call stack follows the height. What is the cost?',
    choices: [
      { label: 'O(n) time and O(h) space', correct: true },
      { label: 'O(n) time and O(n) space — every ancestor pair is stored' },
      { label: 'O(h) time and O(1) space — only the two root paths are compared' },
      { label: 'O(n²) time and O(h) space — compare all child pairs at every tree node' },
    ],
    explain: 'The walk leaves each node once, and the stack holds the path from the root.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'lca1', label: 'LCA(7, 4) → 2', value: { tree: SAMPLE_TREE, a: 7, b: 4 } },
    { id: 'lca2', label: 'LCA(6, 4) → 5', value: { tree: SAMPLE_TREE, a: 6, b: 4 } },
    {
      id: 'lca3',
      label: 'LCA(5, 4) → 5',
      hint: 'LCA = 5: node 5 is itself a target and 4 sits in its subtree, so 5 answers with itself at once and no node above it ever collects a second hit.',
      value: { tree: SAMPLE_TREE, a: 5, b: 4 },
    },
    {
      id: 'lca4',
      label: 'LCA(6, 8) → 1',
      hint: 'LCA = 1: the hits come back from the 1st and 3rd of root 1’s three children, so the whole child list must be scanned — a walk that checks only two children never sees 8.',
      value: { nodes: WIDE_NODES, a: 6, b: 8 },
    },
  ] satisfies SampleInput<LcaInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LcaState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    const ans = computeLca(s, s.a, s.b);
    return ans !== null ? { ok: true, label: `LCA = ${ans}` } : { ok: false, label: 'no LCA' };
  },
};
