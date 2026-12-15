import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import { NaryTreeBoard, type NaryNode } from '@linear-anim/runtime';

// N-ary tree given as a flat node list: node 0 is the root, `children` are
// indices into the same list. Mirrors the Go `NaryNode{ Val, Children }`.
interface TreeNode {
  val: number;
  children: number[];
}

interface HeightInput {
  nodes: TreeNode[];
}

interface HeightState {
  nodes: TreeNode[];
  active: number | null; // node currently being processed
  childIdx: number | null; // child edge we just walked, if any
  best: (number | null)[]; // running max child-height per node (null = not started)
  height: (number | null)[]; // final computed height per node (null = unresolved)
  done: boolean;
  answer: number | null;
}

function record({ nodes }: HeightInput): Frame<HeightState>[] {
  const n = nodes.length;
  const best = new Array<number | null>(n).fill(null);
  const height = new Array<number | null>(n).fill(null);

  const { emit, frames } = createPrepRecorder<HeightState>(() => ({
    nodes,
    active: null,
    childIdx: null,
    best: best.slice(),
    height: height.slice(),
    done: false,
    answer: null,
  }));

  // Post-order DFS, faithful to the Go getHeight: nil -> 0; else 1 + max(child heights).
  const getHeight = (i: number): number => {
    best[i]! = 0;
    emit(
      'ENTER',
      `visit ${nodes[i]!.val}`,
      `Enter node ${nodes[i]!.val}. Height of a node = 1 + the tallest of its child subtrees, so start a running best-child-height of 0 and recurse into each child (post-order).`,
      { active: i, best: best.slice() },
    );

    for (const c of nodes[i]!.children) {
      emit(
        'DESCEND',
        `→ ${nodes[c]!.val}`,
        `Walk down from node ${nodes[i]!.val} into child ${nodes[c]!.val}. We must know the child's subtree height before we can finish this node.`,
        { active: i, childIdx: c, best: best.slice() },
      );

      const h = getHeight(c); // recurse — resolves height[c]!

      const prevBest = best[i]! ?? 0;
      if (h > prevBest) {
        best[i]! = h;
        emit(
          'UPDATE',
          `best=${h}`,
          `Child ${nodes[c]!.val} returned height ${h}, which beats the previous best (${prevBest}) for node ${nodes[i]!.val}. Update this node's tallest-child height to ${h}.`,
          { active: i, childIdx: c, best: best.slice() },
          'good',
        );
      } else {
        emit(
          'KEEP',
          `keep ${prevBest}`,
          `Child ${nodes[c]!.val} returned height ${h}, which does not beat the current best (${prevBest}) for node ${nodes[i]!.val}. Keep the best as ${prevBest}.`,
          { active: i, childIdx: c, best: best.slice() },
        );
      }
    }

    const result = (best[i]! ?? 0) + 1;
    height[i]! = result;
    emit(
      'RETURN',
      `h(${nodes[i]!.val})=${result}`,
      nodes[i]!.children.length === 0
        ? `Node ${nodes[i]!.val} has an empty child list, so its best child height stays 0 and it returns 1 + 0 = 1 — a leaf.`
        : `All children of node ${nodes[i]!.val} are resolved. Return 1 + tallest child height = 1 + ${best[i]! ?? 0} = ${result}.`,
      { active: i, best: best.slice(), height: height.slice() },
      'good',
    );
    return result;
  };

  if (n === 0) {
    emit(
      'DONE',
      'empty → 0',
      `The tree is empty (nil root), so by definition its height is 0.`,
      { done: true, answer: 0 },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `n=${n}`,
    `Get the height of this ${n}-node N-ary tree. Rule: nil → 0, otherwise a node's height is 1 + the maximum height among its children. We compute it with a post-order DFS from the root.`,
    {},
  );

  const answer = getHeight(0);

  emit(
    'DONE',
    `height=${answer}`,
    `The root returned ${answer}, so the whole tree's height is ${answer}. Time O(n) — every node is visited once; Space O(h) for the recursion stack.`,
    { active: 0, best: best.slice(), height: height.slice(), done: true, answer },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<HeightState>) {
  const s = frame.state;
  const boardNodes: NaryNode[] = s.nodes.map((nd) => ({
    label: String(nd.val),
    children: nd.children,
  }));
  const nodeClass = (i: number) => {
    if (s.height[i]! !== null) return 'team-2'; // resolved / done
    if (s.active === i) return 'team-1'; // currently processing
    return 'team-0'; // idle
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        height = 1 + max(child heights){' · '}
        answer = <span className="font-mono text-ink">{s.answer !== null ? s.answer : '…'}</span>
      </div>
      <NaryTreeBoard
        nodes={boardNodes}
        nodeClass={nodeClass}
        activeNode={s.active}
        highlightNode={s.childIdx}
      />
      {s.active !== null && !s.done && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
          node {s.nodes[s.active]!.val}: best child ={' '}
          <span className="text-ink">{s.best[s.active]! ?? 0}</span>
          {s.height[s.active]! !== null && (
            <>
              {' · '}h = <span className="text-good">{s.height[s.active]!}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<HeightState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.active;
  return (
    <VizInspector>
      <VizStatRow k="nodes" v={s.nodes.length} />
      <VizStatRow k="active node" v={cur !== null ? s.nodes[cur]!.val : '—'} />
      <VizStatRow k="children" v={cur !== null ? s.nodes[cur]!.children.length || 'leaf' : '—'} />
      <VizStatRow k="best child h" v={cur !== null ? (s.best[cur]! ?? 0) : '—'} />
      <VizStatRow
        k="h(node)"
        v={cur !== null && s.height[cur]! !== null ? s.height[cur]! : '…'}
      />
      <VizStatRow k="tree height" v={s.answer !== null ? s.answer : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-nary-tree-height';
export const title = 'Get height';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-nary-tree-height');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'h1',
      label: 'height 3',
      // root(1) → {2, 3, 6}; node 3 → {4, 5}; node 6 → {7}.
      // Deepest paths 1→3→4 and 1→6→7 reach depth 2, so height = 3.
      value: {
        nodes: [
          { val: 1, children: [1, 2, 5] }, // 0: root, children are nodes 2/3/6
          { val: 2, children: [] }, // 1: leaf
          { val: 3, children: [3, 4] }, // 2: children are nodes 4/5
          { val: 4, children: [] }, // 3: leaf
          { val: 5, children: [] }, // 4: leaf
          { val: 6, children: [6] }, // 5: child is node 7
          { val: 7, children: [] }, // 6: leaf
        ] satisfies TreeNode[],
      },
    },
    {
      id: 'h2',
      label: 'single node',
      value: { nodes: [{ val: 9, children: [] }] satisfies TreeNode[] },
    },
    {
      id: 'h3',
      label: 'height 4 (tallest child 3rd of 4)',
      hint: 'Height 4: root 1 has four children and only the third (4 → 6 → 7) goes deep. Keeping just the first two children, or overwriting the best with each child instead of taking the max, both report 2.',
      // root(1) → {2, 3, 4, 5}; node 4 → {6}; node 6 → {7}.
      value: {
        nodes: [
          { val: 1, children: [1, 2, 3, 4] }, // 0: root, children are nodes 2/3/4/5
          { val: 2, children: [] }, // 1: leaf
          { val: 3, children: [] }, // 2: leaf
          { val: 4, children: [5] }, // 3: child is node 6
          { val: 5, children: [] }, // 4: leaf
          { val: 6, children: [6] }, // 5: child is node 7
          { val: 7, children: [] }, // 6: leaf
        ] satisfies TreeNode[],
      },
    },
  ] satisfies SampleInput<HeightInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as HeightState | undefined;
    const h = s?.answer ?? 0;
    return { ok: true, label: `height ${h}` };
  },
};
