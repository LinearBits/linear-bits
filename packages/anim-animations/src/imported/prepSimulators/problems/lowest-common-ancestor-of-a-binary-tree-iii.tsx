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
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { ChipList, HashTree, TreeSplit, type TreeLooks } from './hash-family-kit';

interface LcaInput {
  // Binary tree in level-order form; null marks an absent slot.
  // Children of index i live at 2i+1 and 2i+2, its parent at (i-1)/2.
  // Each node carries a Parent pointer, so no root is passed to the algorithm.
  // p and q are node VALUES (values are unique), matching how the judge picks the nodes.
  tree: (number | null)[];
  p: number; // value of node p
  q: number; // value of node q
}

interface LcaState {
  tree: (number | null)[];
  p: number; // start of pointer a
  q: number; // start of pointer b
  a: number | null; // pointer a position (index), null = walked off the top
  b: number | null; // pointer b position (index), null = walked off the top
  visitedA: number[]; // indices pointer a has stood on
  visitedB: number[]; // indices pointer b has stood on
  answer: number | null; // meeting index once found
  done: boolean;
}

const parentOf = (i: number): number | null => {
  if (i <= 0) return null;
  return (i - 1) >> 1;
};

function record({ tree, p: pValue, q: qValue }: LcaInput): Frame<LcaState>[] {
  // Slot index of each target; the walk below moves between slot indexes.
  const p = tree.indexOf(pValue);
  const q = tree.indexOf(qValue);
  const visitedA: number[] = [];
  const visitedB: number[] = [];

  const valAt = (i: number | null) => (i !== null && tree[i]! != null ? (tree[i]! as number) : '·');

  const { emit, frames } = createPrepRecorder<LcaState>(() => ({
    tree,
    p,
    q,
    a: null,
    b: null,
    visitedA: visitedA.slice(),
    visitedB: visitedB.slice(),
    answer: null,
    done: false,
  }));

  if (p < 0 || q < 0) {
    emit(
      'DONE',
      'target missing',
      `Node ${p < 0 ? pValue : qValue} is not in this tree, so it has no ancestors to compare.`,
      { done: true },
      'bad',
    );
    return frames;
  }

  let a: number | null = p;
  let b: number | null = q;
  visitedA.push(a);
  visitedB.push(b);

  emit(
    'INIT',
    `p=${valAt(p)} q=${valAt(q)}`,
    `LCA III uses only parent pointers (no root). Same trick as intersecting two linked lists: pointer a starts at p (${valAt(p)}), pointer b starts at q (${valAt(q)}). Each walks up to its parent; when one falls off the top it restarts at the other's start, so both travel the same total distance and meet at the LCA.`,
    { a, b },
  );

  let guard = 0;
  while (a !== b && guard < 64) {
    guard++;
    // Advance a.
    let aNext: number | null;
    if (a === null) {
      aNext = q;
      emit(
        'REDIRECT_A',
        `a → q=${valAt(q)}`,
        `Pointer a walked past the top (null), so redirect it to q's start (${valAt(q)}). This is what equalizes the two path lengths.`,
        { a, b },
      );
    } else {
      aNext = parentOf(a);
      emit(
        'UP_A',
        `a: ${valAt(a)} → ${valAt(aNext)}`,
        `Move pointer a up from ${valAt(a)} to its parent ${valAt(aNext)}.`,
        { a, b },
      );
    }
    a = aNext;
    if (a !== null) visitedA.push(a);

    // Advance b.
    let bNext: number | null;
    if (b === null) {
      bNext = p;
      emit(
        'REDIRECT_B',
        `b → p=${valAt(p)}`,
        `Pointer b walked past the top (null), so redirect it to p's start (${valAt(p)}). Now both pointers have queued up the same remaining distance.`,
        { a, b },
      );
    } else {
      bNext = parentOf(b);
      emit(
        'UP_B',
        `b: ${valAt(b)} → ${valAt(bNext)}`,
        `Move pointer b up from ${valAt(b)} to its parent ${valAt(bNext)}.`,
        { a, b },
      );
    }
    b = bNext;
    if (b !== null) visitedB.push(b);

    if (a === b) {
      if (a === null) {
        emit(
          'DONE',
          'no LCA',
          `Both pointers reached null together — the nodes are in different trees, so there is no common ancestor.`,
          { a, b, done: true },
          'bad',
        );
        return frames;
      }
      emit(
        'MEET',
        `LCA = ${valAt(a)}`,
        `The pointers landed on the same node ${valAt(a)} — that is the lowest common ancestor of ${valAt(p)} and ${valAt(q)}. Return it.`,
        { a, b, answer: a, done: true },
        'good',
      );
      return frames;
    }
  }

  // Already equal before the loop (p === q).
  emit(
    'MEET',
    `LCA = ${valAt(a)}`,
    `p and q are the same node, so the LCA is that node itself (${valAt(a)}).`,
    { a, b, answer: a, done: true },
    'good',
  );
  return frames;
}

const WALK_STEPS = [
  { id: 'up', label: 'Walk up' },
  { id: 'swap', label: 'Swap start' },
  { id: 'meet', label: 'Meet' },
] as const;

/** Edges a walker climbed: consecutive stops where the next one is the parent. */
function climbed(stops: readonly number[]): Set<number> {
  const out = new Set<number>();
  for (let t = 1; t < stops.length; t++) {
    const from = stops[t - 1]!;
    if (from > 0 && stops[t] === (from - 1) >> 1) out.add(from);
  }
  return out;
}

function walkLooks(s: LcaState): TreeLooks {
  const upA = climbed(s.visitedA);
  const upB = climbed(s.visitedB);
  const onA = new Set(s.visitedA);
  const onB = new Set(s.visitedB);
  const met = s.answer;
  // Once they meet, both climbs into the meeting node are the answer route.
  const routeA = met !== null ? upA : new Set<number>();
  const routeB = met !== null ? upB : new Set<number>();
  return {
    node: (i) => {
      const atA = s.a === i;
      const atB = s.b === i;
      const tag = atA && atB ? 'ab' : atA ? 'a' : atB ? 'b' : undefined;
      return {
        tone:
          i === met
            ? 'good'
            : atA
              ? 'now'
              : atB
                ? 'look'
                : onA.has(i)
                  ? 'path'
                  : onB.has(i)
                    ? 'trail'
                    : 'idle',
        tag,
        ring: i === met ? 'answer' : i === s.p || i === s.q ? 'target' : undefined,
        badge: i === s.p ? 'p' : i === s.q ? 'q' : undefined,
        badgeTone: 'look',
      };
    },
    edge: (c) => {
      if (routeA.has(c) || routeB.has(c)) return 'good';
      if (upA.has(c)) return 'path';
      if (upB.has(c)) return 'look';
      return 'idle';
    },
  };
}

function View({ frame, previousFrame }: PluginViewProps<LcaState>) {
  const s = frame.state;
  const move = frame.move.type;
  const valAt = (i: number | null) =>
    i !== null && i >= 0 && s.tree[i] != null ? String(s.tree[i]) : 'null';
  const step = s.done ? 3 : move.startsWith('REDIRECT') ? 1 : 0;
  const looks = walkLooks(s);
  const previous = previousFrame ? walkLooks(previousFrame.state) : null;
  const parent = (i: number | null) => (i !== null && i > 0 ? (i - 1) >> 1 : null);
  const bubble =
    move === 'UP_A' && s.a !== null && parent(s.a) !== null
      ? { from: s.a, to: parent(s.a)!, label: 'a↑', tone: 'now' as const }
      : move === 'UP_B' && s.b !== null && parent(s.b) !== null
        ? { from: s.b, to: parent(s.b)!, label: 'b↑', tone: 'look' as const }
        : null;
  const story =
    s.answer !== null
      ? `LCA = ${valAt(s.answer)}`
      : s.done
        ? 'no common ancestor'
        : move === 'UP_A'
          ? `a: ${valAt(s.a)} → ${valAt(parent(s.a))}`
          : move === 'UP_B'
            ? `b: ${valAt(s.b)} → ${valAt(parent(s.b))}`
            : move === 'REDIRECT_A'
              ? `a fell off → restart at q`
              : move === 'REDIRECT_B'
                ? `b fell off → restart at p`
                : `a at p · b at q`;
  const walk = (stops: readonly number[], at: number | null, tone: 'now' | 'look') =>
    stops.map((i, t) => ({
      id: `${t}:${i}`,
      v: valAt(i),
      tone:
        s.answer !== null && i === s.answer
          ? ('hit' as const)
          : t === stops.length - 1 && at === i
            ? tone === 'now'
              ? ('bump' as const)
              : ('look' as const)
            : undefined,
    }));
  return (
    <ArrayCanvas
      className="hk-board hk-tree-board"
      steps={WALK_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'a', v: valAt(s.a) },
        { k: 'b', v: valAt(s.b) },
        {
          k: 'lca',
          v: s.answer !== null ? valAt(s.answer) : s.done ? 'none' : '…',
          ...(s.answer !== null ? { tone: 'yes' as const } : s.done ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <TreeSplit
        tree={<HashTree tree={s.tree} looks={looks} previous={previous} bubble={bubble} />}
        side={
          <>
            <ChipList label="a walk" items={walk(s.visitedA, s.a, 'now')} empty="—" />
            <ChipList label="b walk" items={walk(s.visitedB, s.b, 'look')} empty="—" />
          </>
        }
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LcaState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const valAt = (i: number | null) =>
    i !== null && s.tree[i]! != null ? (s.tree[i]! as number) : 'null';
  return (
    <VizInspector>
      <VizStatRow k="p" v={valAt(s.p)} />
      <VizStatRow k="q" v={valAt(s.q)} />
      <VizStatRow k="a" v={valAt(s.a)} />
      <VizStatRow k="b" v={valAt(s.b)} />
      <VizStatRow k="a steps" v={Math.max(0, s.visitedA.length - 1)} />
      <VizStatRow k="b steps" v={Math.max(0, s.visitedB.length - 1)} />
      <VizStatRow k="LCA" v={s.answer !== null ? valAt(s.answer) : s.done ? 'none' : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii';
export const title = 'Lowest Common Ancestor of a Binary Tree III';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'lca3-1',
      // Tree: [3,5,1,6,2,0,8,·,·,7,4]. p = node 7 (idx 9), q = node 8 (idx 6). LCA = 3.
      label: 'p=7, q=8 → 3',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 7, q: 8 },
    },
    {
      id: 'lca3-2',
      // Tree: [3,5,1,6,2,0,8,·,·,7,4]. p = node 6 (idx 3), q = node 4 (idx 10). LCA = 5.
      label: 'p=6, q=4 → 5',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 6, q: 4 },
    },
    {
      id: 'lca3-3',
      // Same tree. p = node 5 (idx 1) is an ancestor of q = node 4 (idx 10). LCA = 5.
      label: 'p=5, q=4 → 5',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 5, q: 4 },
      hint: 'Answer 5: p = 5 is itself an ancestor of q = 4, and a node counts as its own ancestor. The walkers still need the track swap: they meet at 5 after five steps each.',
    },
  ] satisfies SampleInput<LcaInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LcaState | undefined;
    if (!s || s.answer === null) return { ok: false, label: 'no LCA' };
    const v = s.tree[s.answer]!;
    return { ok: true, label: `LCA = ${v == null ? '?' : v}` };
  },
};
