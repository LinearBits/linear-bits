import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder, mergeState } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

// A multilevel doubly linked list node, given as an adjacency-style description.
// `next` / `child` index into the `nodes` array; -1 means nil. We rebuild the
// real linked structure inside `record` so the DFS mirrors the Go solution.
interface NodeSpec {
  val: number;
  next: number; // index of the next sibling, or -1
  child: number; // index of the child head, or -1
}

interface FlattenInput {
  nodes: NodeSpec[];
}

interface FlattenState {
  // Final flattened order of node values, revealed progressively. Slots not yet
  // stitched into the flat chain show '·'.
  chain: (number | string)[];
  nodeIds: number[]; // stable input-node ids
  nodeValues: number[]; // value indexed by stable node id
  flatOrder: number[]; // stable node ids in final DFS/preorder layout order
  originalNext: (number | null)[]; // immutable source Next topology
  originalPrev: (number | null)[]; // immutable source Prev topology
  originalChild: (number | null)[]; // immutable source Child topology
  next: (number | null)[]; // live Next topology indexed by stable node id
  prev: (number | null)[]; // live Prev topology indexed by stable node id
  child: (number | null)[]; // live Child topology indexed by stable node id
  prevPos: number | null; // position in `chain` of the running tail (`prev`)
  curPos: number | null; // position in `chain` of the node being processed
  linkedCount: number; // how many leading positions are now stitched
  descending: boolean; // are we about to splice a child sublist in?
  done: boolean;
}

// Runtime node used during the faithful DFS re-implementation.
interface MNode {
  id: number;
  val: number;
  prev: MNode | null;
  next: MNode | null;
  child: MNode | null;
}

function build(nodes: NodeSpec[]): { head: MNode | null; nodes: MNode[] } {
  if (nodes.length === 0) return { head: null, nodes: [] };
  const ms: MNode[] = nodes.map((n, id) => ({
    id,
    val: n.val,
    prev: null,
    next: null,
    child: null,
  }));
  nodes.forEach((n, id) => {
    ms[id]!.next = n.next >= 0 ? ms[n.next]! : null;
    ms[id]!.child = n.child >= 0 ? ms[n.child]! : null;
    if (n.next >= 0) ms[n.next]!.prev = ms[id]!;
  });
  return { head: ms[0]!, nodes: ms };
}

function record({ nodes }: FlattenInput): Frame<FlattenState>[] {
  const built = build(nodes);
  const head = built.head;
  const runtimeNodes = built.nodes;
  const nodeIds = runtimeNodes.map((node) => node.id);
  const nodeValues = runtimeNodes.map((node) => node.val);
  const originalNext = nodes.map((node) => (node.next >= 0 ? node.next : null));
  const originalPrev = new Array<number | null>(nodes.length).fill(null);
  nodes.forEach((node, id) => {
    if (node.next >= 0) originalPrev[node.next] = id;
  });
  const originalChild = nodes.map((node) => (node.child >= 0 ? node.child : null));

  // The flattened order is exactly DFS preorder (node, then child subtree, then
  // the saved next). Precompute it so the View can show each value in its final
  // column while we reveal the stitching one link at a time.
  const order: MNode[] = [];
  const preorder = (node: MNode | null) => {
    while (node) {
      order.push(node);
      if (node.child) preorder(node.child);
      node = node.next;
    }
  };
  preorder(head);

  const posOf = new Map<number, number>();
  order.forEach((nd, i) => posOf.set(nd.id, i));
  const allVals = order.map((nd) => nd.val);
  const flatOrder = order.map((nd) => nd.id);
  const total = order.length;

  const { emit, frames } = createPrepRecorder<FlattenState>(
    () => ({
      chain: allVals.map(() => '·'),
      nodeIds: nodeIds.slice(),
      nodeValues: nodeValues.slice(),
      flatOrder: flatOrder.slice(),
      originalNext: originalNext.slice(),
      originalPrev: originalPrev.slice(),
      originalChild: originalChild.slice(),
      next: runtimeNodes.map((node) => node.next?.id ?? null),
      prev: runtimeNodes.map((node) => node.prev?.id ?? null),
      child: runtimeNodes.map((node) => node.child?.id ?? null),
      prevPos: null,
      curPos: null,
      linkedCount: 0,
      descending: false,
      done: false,
    }),
    {
      merge: (base, partial) => {
        const merged = mergeState(base, partial);
        const linkedCount = merged.linkedCount;
        const chain = allVals.map((v, i) => (i < linkedCount ? v : '·'));
        return { ...merged, chain, linkedCount };
      },
    },
  );

  if (!head) {
    emit(
      'DONE',
      'empty',
      'The list is empty, so the flattened list is also empty.',
      { done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `${total} nodes`,
    `Flatten the multilevel doubly linked list into a single level. We DFS in preorder: each time a node has a child, splice that whole child sublist in right after it, then continue with the saved next. We keep a running tail "prev" and link prev↔node as we go.`,
    { linkedCount: 0 },
  );

  // Faithful re-implementation of the Go DFS, but emitting a frame per stitch.
  let prev: MNode | null = null;
  let linked = 0;

  const dfs = (node: MNode | null): MNode | null => {
    if (!node) return null;
    const pos = posOf.get(node.id)!;
    if (prev) {
      // prev.next = node; node.prev = prev — splice this node onto the tail.
      prev.next = node;
      node.prev = prev;
      linked = Math.max(linked, pos + 1);
      emit(
        'LINK',
        `${prev.val}→${node.val}`,
        `Link the running tail ${prev.val} to ${node.val}: prev.next = node and node.prev = prev. ${node.val} is now stitched into the flat chain at position ${pos}.`,
        { prevPos: posOf.get(prev.id)!, curPos: pos, linkedCount: linked },
      );
    } else {
      // First node: it heads the chain, nothing before it.
      linked = Math.max(linked, pos + 1);
      emit(
        'HEAD',
        `head=${node.val}`,
        `${node.val} is the head of the flattened list — there is no previous node, so prev starts here.`,
        { prevPos: null, curPos: pos, linkedCount: linked },
      );
    }
    prev = node;
    const next = node.next;
    // Tail of the flattened run that starts here: a child sublist ends it when there is no next.
    let last: MNode = node;

    if (node.child) {
      emit(
        'DESCEND',
        `child of ${node.val}`,
        next
          ? `${node.val} has a child list. Save its next (${next.val}) and descend into the child first (DFS); once that level is flattened, its tail links back to ${next.val}.`
          : `${node.val} has a child list and no next, so nothing needs saving: descend into the child first (DFS), and its tail becomes the tail of this level.`,
        { prevPos: pos, curPos: pos, linkedCount: linked, descending: true },
      );
      const tail = dfs(node.child)!;
      node.next = node.child;
      node.child.prev = node;
      node.child = null;
      if (next) {
        tail.next = next;
        next.prev = tail;
      }
      emit(
        'ATTACH',
        `tail=${tail.val}`,
        next
          ? `The child sublist of ${node.val} is flattened; its tail is ${tail.val}. The saved next (${next.val}) goes right after that tail, and ${node.val}'s child pointer is cleared. Continue with prev = ${tail.val}.`
          : `The child sublist of ${node.val} is flattened; its tail is ${tail.val}. ${node.val} had no next, so nothing is re-attached; its child pointer is cleared. Continue with prev = ${tail.val}.`,
        { prevPos: posOf.get(tail.id)!, curPos: posOf.get(tail.id)!, linkedCount: linked },
      );
      prev = tail;
      last = tail;
    }

    if (next) return dfs(next);
    return last;
  };

  dfs(head);
  linked = total;

  emit(
    'DONE',
    `${total} nodes`,
    `Every level is spliced into one chain, with every child pointer cleared. The flattened order is ${allVals.join(' → ')}. Time O(n) — each node is linked once; Space O(h) — at most one saved next per open level, h = number of levels.`,
    { linkedCount: total, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<FlattenState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.prevPos !== null)
    pointers.push({ i: s.prevPos, label: 'prev', tone: 'warn', place: 'below' });
  if (s.curPos !== null)
    pointers.push({ i: s.curPos, label: 'node', tone: 'accent', place: 'above' });

  const tone = (i: number) => {
    if (s.done) return 'found';
    if (i === s.curPos) return 'match';
    if (i < s.linkedCount) return 'in-window';
    return 'dead';
  };

  const linkedVals = s.chain.filter((c) => c !== '·');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        flattened so far:{' '}
        <span className="font-mono text-ink">
          {linkedVals.length ? linkedVals.join(' → ') : '—'}
        </span>
      </div>
      <ArrayRow values={s.chain} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1', vizText.sm, 'text-ink3')}>
        {s.descending
          ? 'descending into a child sublist…'
          : 'columns are the final flat order; · = not stitched yet'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FlattenState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const val = (pos: number | null) =>
    pos !== null && pos >= 0 && pos < s.chain.length ? s.chain[pos]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="total nodes" v={s.chain.length} />
      <VizStatRow k="prev (tail)" v={val(s.prevPos)} />
      <VizStatRow k="node (current)" v={val(s.curPos)} />
      <VizStatRow k="linked" v={`${s.linkedCount}/${s.chain.length}`} />
      <VizStatRow k="phase" v={s.descending ? 'descend child' : s.done ? 'done' : 'walk'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-flatten-doubly-linked-list';
export const title = 'Flatten doubly linked list';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-flatten-doubly-linked-list');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      // 1 - 2 - 3 - 4 with 2 owning a child sublist 7 - 8 - 9.
      // Flattened: 1 2 7 8 9 3 4
      id: 'fl1',
      label: '1-2-3-4, child 7-8-9 under 2',
      value: {
        nodes: [
          { val: 1, next: 1, child: -1 }, // 0
          { val: 2, next: 2, child: 4 }, //  1
          { val: 3, next: 3, child: -1 }, // 2
          { val: 4, next: -1, child: -1 }, // 3
          { val: 7, next: 5, child: -1 }, // 4 (child head of 2)
          { val: 8, next: 6, child: -1 }, // 5
          { val: 9, next: -1, child: -1 }, // 6
        ],
      },
    },
    {
      // 1 - 2 - 3 ; 2 has child 4 ; 4 has child 5. Flattened: 1 2 4 5 3
      id: 'fl2',
      label: '1-2-3, nested children 4→5',
      value: {
        nodes: [
          { val: 1, next: 1, child: -1 }, // 0
          { val: 2, next: 2, child: 3 }, //  1
          { val: 3, next: -1, child: -1 }, // 2
          { val: 4, next: -1, child: 4 }, // 3 (child of 2)
          { val: 5, next: -1, child: -1 }, // 4 (child of 4)
        ],
      },
    },
  ] satisfies SampleInput<FlattenInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FlattenState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const vals = s.chain.filter((c) => c !== '·');
    return { ok: true, label: vals.length ? vals.join(' ') : 'empty' };
  },
};
