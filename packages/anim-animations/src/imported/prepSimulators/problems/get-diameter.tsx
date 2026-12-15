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

// Input: level order with nulls — a null marks an absent child and has no
// child slots of its own. The board and the walk use heap slots instead (children
// of i live at 2i+1 and 2i+2), so record() converts first.
interface DiameterInput {
  tree: (number | null)[];
}

function toHeapSlots(levelOrder: (number | null)[]): (number | null)[] {
  const heap: (number | null)[] = [];
  if (levelOrder.length === 0 || levelOrder[0] == null) return heap;
  heap[0] = levelOrder[0];
  const queue: number[] = [0];
  let next = 1;
  while (queue.length > 0 && next < levelOrder.length) {
    const at = queue.shift()!;
    for (const slot of [2 * at + 1, 2 * at + 2]) {
      if (next >= levelOrder.length) break;
      const value = levelOrder[next++];
      if (value != null) {
        heap[slot] = value;
        queue.push(slot);
      }
    }
  }
  return Array.from(heap, (value) => value ?? null);
}

interface DiameterState {
  tree: (number | null)[];
  active: number | null; // node currently being processed (ring)
  visited: number[]; // node indices whose height has been returned
  l: number | null; // left subtree height at the active node
  r: number | null; // right subtree height at the active node
  best: number; // best diameter (edge count) seen so far
  height: number | null; // height this node returns (1 + max(l, r))
  bestNode: number | null; // node the current best path bends through
  done: boolean;
}

function record({ tree: levelOrder }: DiameterInput): Frame<DiameterState>[] {
  const tree = toHeapSlots(levelOrder);
  const visited: number[] = [];
  let best = 0;
  let bestNode: number | null = null;

  const has = (i: number) => i >= 0 && i < tree.length && tree[i]! != null;

  const { emit, frames } = createPrepRecorder<DiameterState>(() => ({
    tree,
    active: null,
    visited: visited.slice(),
    l: null,
    r: null,
    best,
    height: null,
    bestNode,
    done: false,
  }));

  emit(
    'INIT',
    'best=0',
    `Diameter = the longest path (counted in edges) between any two nodes. Any such path bends at exactly one node, where it uses that node's left height + right height. We post-order DFS: compute each subtree's height, and at every node update best = max(best, L + R).`,
    {},
  );

  const height = (i: number): number => {
    if (!has(i)) return 0; // null child contributes height 0

    emit(
      'ENTER',
      `node ${tree[i]!}`,
      `Visit node ${tree[i]!}. Before we can measure the path bending here, recurse into its children to get their heights (post-order — children first).`,
      { active: i },
    );

    const l = height(2 * i + 1);
    const r = height(2 * i + 2);

    const through = l + r;
    const improved = through > best;
    if (improved) {
      best = through;
      bestNode = i;
    }
    emit(
      improved ? 'BEST' : 'COMBINE',
      `L+R=${through}`,
      `At node ${tree[i]!}: left height L = ${l}, right height R = ${r}. A path bending here spans L + R = ${through} edge${through === 1 ? '' : 's'}. ${
        improved
          ? `That beats the old best, so best = ${best}.`
          : `That is not more than the current best ${best}, so best stays ${best}.`
      }`,
      { active: i, l, r, best, bestNode },
      improved ? 'good' : undefined,
    );

    const h = Math.max(l, r) + 1;
    visited.push(i);
    emit(
      'RETURN',
      `h=${h}`,
      i === 0
        ? `Root ${tree[i]!} computes its height 1 + max(L, R) = 1 + max(${l}, ${r}) = ${h} like any other node, but no parent will bend through it — the answer is the global best, not this height.`
        : `Node ${tree[i]!} returns its own height to its parent: 1 + max(L, R) = 1 + max(${l}, ${r}) = ${h}. This is how tall the subtree rooted at ${tree[i]!} is.`,
      { active: i, l, r, best, height: h, bestNode },
    );
    return h;
  };

  height(0);

  emit(
    'DONE',
    `diameter=${best}`,
    `Every node has been processed. The diameter is the largest L + R found: ${best} edge${best === 1 ? '' : 's'}${
      bestNode !== null ? `, bending through node ${tree[bestNode]!}` : ''
    }.`,
    { done: true, best, bestNode },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<DiameterState>) {
  const s = frame.state;
  const visitedSet = new Set(s.visited);
  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1'; // current node
    if (visitedSet.has(i)) return 'team-2'; // height returned
    return 'team-0'; // not yet processed
  };
  const bendVal = s.bestNode !== null ? s.tree[s.bestNode]! : null;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.done ? 'diameter' : 'best diameter'} ={' '}
        <span className={cn('font-mono', s.done ? 'text-good' : 'text-ink')}>{s.best}</span>
        {bendVal !== null && (
          <>
            {' · '}bends at <span className="font-mono text-ink">{bendVal}</span>
          </>
        )}
        {s.active !== null && s.l !== null && s.r !== null && (
          <>
            {' · '}here L+R = <span className="font-mono text-ink">{s.l + s.r}</span>
          </>
        )}
      </div>
      <TreeBoard
        tree={s.tree}
        nodeClass={nodeClass}
        activeNode={s.active}
        pickedNode={s.bestNode}
      />
      <div className={cn('mt-1 font-mono', vizText.sm, s.done ? 'text-good' : 'text-ink3')}>
        {s.done
          ? `${s.best} edge${s.best === 1 ? '' : 's'} on the longest node-to-node path`
          : s.active === null
            ? 'diameter = edges on the longest node-to-node path'
            : s.l === null || s.r === null
              ? 'children first: L and R not known yet'
              : `L=${s.l} R=${s.r}${s.height !== null ? ` → h=${s.height}` : ''}`}
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        bright = current · ringed = returned · thick ring = bend
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DiameterState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const label = (i: number | null) => (i !== null && s.tree[i]! != null ? s.tree[i]! : '—');
  return (
    <VizInspector>
      <VizStatRow k="node" v={label(s.active)} />
      <VizStatRow k="L (left height)" v={s.l ?? '—'} />
      <VizStatRow k="R (right height)" v={s.r ?? '—'} />
      <VizStatRow k="L + R (path here)" v={s.l !== null && s.r !== null ? s.l + s.r : '—'} />
      <VizStatRow k="returns h" v={s.height ?? '—'} />
      <VizStatRow k="best diameter" v={s.best} />
      <VizStatRow k="bends through" v={label(s.bestNode)} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-get-diameter';
export const title = 'Get diameter';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-get-diameter');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'gd1', label: '[1,2,3,4,5]', value: { tree: [1, 2, 3, 4, 5] } },
    { id: 'gd2', label: 'chain [1,2,·,3]', value: { tree: [1, 2, null, 3] } },
    // 1 → 2; 2 → 4, 5; 4 → 6 (left); 5 → 7 (right). The longest path bends at 2.
    {
      id: 'gd3',
      label: 'bend below the root',
      hint: 'Diameter 4: the longest path 6-4-2-5-7 bends at node 2 (L = 2, R = 2). The root only sees L + R = 3 + 0 = 3, so measuring at the root alone is wrong.',
      value: { tree: [1, 2, null, 4, 5, 6, null, null, 7] },
    },
  ] satisfies SampleInput<DiameterInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DiameterState | undefined;
    const d = s?.best ?? 0;
    return { ok: true, label: `diameter ${d}` };
  },
};
