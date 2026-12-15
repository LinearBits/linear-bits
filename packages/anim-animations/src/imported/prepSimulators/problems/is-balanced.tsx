import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

// Level-order tree; null marks an absent slot. Children of i are 2i+1, 2i+2.
type Cell = number | null;

interface BalancedInput {
  tree: Cell[];
}

interface BalancedState {
  tree: Cell[];
  visiting: number | null; // node whose subtree we are currently entering
  current: number | null; // node the caption is talking about right now
  done: number[]; // node indices whose height is finalized
  heights: Record<number, number>; // finalized subtree heights by node index
  l: number | null; // left subtree height for the current node
  r: number | null; // right subtree height for the current node
  bad: number | null; // node index where imbalance was detected
  answer: boolean | null; // final verdict
}

const has = (tree: Cell[], i: number) => i >= 0 && i < tree.length && tree[i]! != null;

function record({ tree }: BalancedInput): Frame<BalancedState>[] {
  const done: number[] = [];
  const heights: Record<number, number> = {};
  let bad: number | null = null;

  const { emit, frames } = createPrepRecorder<BalancedState>(() => ({
    tree,
    visiting: null,
    current: null,
    done: done.slice(),
    heights: { ...heights },
    l: null,
    r: null,
    bad,
    answer: null,
  }));

  emit(
    'INIT',
    'post-order',
    `Is Balanced: a tree is height-balanced when every node's left and right subtree heights differ by at most 1. We recurse post-order — each call returns its subtree height, but returns -1 as a sentinel the moment any imbalance is found, so the -1 propagates straight to the root.`,
    {},
  );

  // Returns subtree height, or -1 once an imbalance has been detected anywhere.
  const check = (i: number): number => {
    if (bad !== null) return -1; // short-circuit: imbalance already found
    if (!has(tree, i)) {
      // Only emit a frame for real null children (inside the array bounds),
      // to avoid noise from empty leaves of leaf nodes.
      return 0;
    }

    const val = tree[i]!;
    emit(
      'ENTER',
      `node ${val}`,
      `Enter node ${val}. Before we can measure it we must know both child heights, so we descend left first (post-order: children before parent).`,
      { visiting: i, current: i },
    );

    const l = check(2 * i + 1);
    if (bad !== null) return -1;
    emit(
      'LEFT',
      `L=${l}`,
      `Left subtree of node ${val} has height ${l}. Now measure the right subtree the same way.`,
      { current: i, l },
    );

    const r = check(2 * i + 2);
    if (bad !== null) return -1;
    emit(
      'RIGHT',
      `R=${r}`,
      `Right subtree of node ${val} has height ${r}. Compare the two: is |${l} − ${r}| ≤ 1?`,
      { current: i, l, r },
    );

    if (l - r > 1 || r - l > 1) {
      bad = i;
      emit(
        'IMBALANCE',
        `|${l}-${r}|>1`,
        `Imbalance at node ${val}: left height ${l} and right height ${r} differ by more than 1. Return -1 — this sentinel now short-circuits every ancestor, so the answer is false.`,
        { current: i, l, r, bad: i },
        'bad',
      );
      return -1;
    }

    const h = (l > r ? l : r) + 1;
    heights[i]! = h;
    done.push(i);
    emit(
      'HEIGHT',
      `h=${h}`,
      `Node ${val} is balanced here (|${l} − ${r}| ≤ 1). Its height is max(${l}, ${r}) + 1 = ${h}, which we return to its parent.`,
      { current: i, l, r },
      'good',
    );
    return h;
  };

  const result = check(0);
  const answer = result !== -1;

  if (answer) {
    emit(
      'DONE',
      'balanced',
      `Every node passed the balance test, so no -1 ever bubbled up. The tree is height-balanced → true.`,
      { answer: true },
      'good',
    );
  } else {
    emit(
      'DONE',
      'not balanced',
      `The -1 sentinel reached the root, so at least one node was unbalanced. The tree is NOT height-balanced → false.`,
      { answer: false, bad },
      'bad',
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<BalancedState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.bad === i) return 'team-1';
    if (s.current === i || s.visiting === i) return 'team-1';
    if (s.done.includes(i)) return 'team-2';
    return 'team-0';
  };
  const active = s.current ?? s.visiting;
  const verdictText = s.answer === null ? '…checking' : s.answer ? 'balanced ✓' : 'NOT balanced ✕';
  const verdictCls = s.answer === null ? 'text-ink' : s.answer ? 'text-good' : 'text-bad';
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        answer = <span className={cn('font-mono', verdictCls)}>{verdictText}</span>
        {(s.l !== null || s.r !== null) && s.answer === null && (
          <>
            {' · '}L = <span className="font-mono text-ink">{s.l ?? '·'}</span>
            {' , '}R = <span className="font-mono text-ink">{s.r ?? '·'}</span>
          </>
        )}
      </div>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={active} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        bright = current node · ringed = height finalized
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<BalancedState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const nodeVal = s.current !== null ? s.tree[s.current]! : null;
  return (
    <VizInspector>
      <VizStatRow k="node" v={nodeVal ?? '—'} />
      <VizStatRow k="left height (L)" v={s.l ?? '—'} />
      <VizStatRow k="right height (R)" v={s.r ?? '—'} />
      <VizStatRow k="heights done" v={s.done.length} />
      <VizStatRow k="imbalance at" v={s.bad !== null ? (s.tree[s.bad]! ?? s.bad) : '—'} />
      <VizStatRow
        k="answer"
        v={s.answer === null ? '…' : s.answer ? 'balanced' : 'not balanced'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-is-balanced';
export const title = 'Is balanced';

// Real algorithm, run outside the recorder to compute the honest verdict.
function computeBalanced(tree: Cell[]): boolean {
  const check = (i: number): number => {
    if (!has(tree, i)) return 0;
    const l = check(2 * i + 1);
    if (l === -1) return -1;
    const r = check(2 * i + 2);
    if (r === -1) return -1;
    if (l - r > 1 || r - l > 1) return -1;
    return (l > r ? l : r) + 1;
  };
  return check(0) !== -1;
}










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-is-balanced');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ib-balanced',
      label: 'balanced [3,9,20,#,#,15,7]',
      value: { tree: [3, 9, 20, null, null, 15, 7] },
    },
    {
      id: 'ib-skewed',
      label: 'skewed [1,2,#,3] → false',
      value: { tree: [1, 2, null, 3] },
    },
    {
      id: 'ib-deep-imbalance',
      label: 'root passes, node 2 fails [1,2,3,4,#,5,#,6] → false',
      value: { tree: [1, 2, 3, 4, null, 5, null, 6] },
      hint: 'Not balanced → false. The root’s sides have heights 3 and 2, which pass, but node 2 has a left height of 2 and no right child. Checking only the root would wrongly say true.',
    },
  ] satisfies SampleInput<BalancedInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BalancedState | undefined;
    const ok = s ? computeBalanced(s.tree) : false;
    return { ok, label: ok ? 'balanced' : 'not balanced' };
  },
};
