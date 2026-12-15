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

interface SymmetricInput {
  // Level-order array; null marks an absent slot. Children of i are 2i+1, 2i+2.
  tree: (number | null)[];
}

interface SymmetricState {
  tree: (number | null)[];
  a: number | null; // level-order index of the left-side node under compare
  b: number | null; // level-order index of the right-side node under compare
  visited: number[]; // indices already confirmed matched
  result: boolean | null; // final answer, once known
  done: boolean;
}

const childL = (i: number) => 2 * i + 1;
const childR = (i: number) => 2 * i + 2;

function valAt(tree: (number | null)[], i: number): number | null {
  if (i < 0 || i >= tree.length) return null;
  return tree[i]!;
}

/** Names an empty level-order slot by its parent, so repeated nil pairs read apart. */
function slotOf(tree: (number | null)[], i: number): string {
  if (i <= 0) return 'the root';
  return `${i % 2 === 1 ? 'left' : 'right'} of ${valAt(tree, (i - 1) >> 1) ?? '∅'}`;
}

function record({ tree }: SymmetricInput): Frame<SymmetricState>[] {
  const visited: number[] = [];

  const { emit, frames } = createPrepRecorder<SymmetricState>(() => ({
    tree,
    a: null,
    b: null,
    visited: visited.slice(),
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    'mirror(root,root)',
    `Is Symmetric: a tree is symmetric when its left subtree mirrors its right subtree. We compare the tree against itself with mirror(a, b), where a walks down-left while b walks down-right.`,
    {},
  );

  // mirror(a,b): a and b are level-order indices (or -1 for a nil node).
  let answer = true;
  const mirror = (a: number, b: number): boolean => {
    const va = valAt(tree, a);
    const vb = valAt(tree, b);
    const aNil = va === null;
    const bNil = vb === null;

    if (aNil && bNil) {
      emit(
        'BOTH_NIL',
        'nil == nil',
        `Both sides are empty (${slotOf(tree, a)} ↔ ${slotOf(tree, b)}), so this pair mirrors trivially — return true and step back up.`,
        { a: aNil ? null : a, b: bNil ? null : b },
        'good',
      );
      return true;
    }
    if (aNil || bNil) {
      emit(
        'SHAPE',
        'one nil',
        `${aNil ? vb : va} sits ${slotOf(tree, aNil ? b : a)}, but its mirror slot (${slotOf(tree, aNil ? a : b)}) is empty, so the shapes differ — this pair fails, the whole tree is not symmetric.`,
        { a: aNil ? null : a, b: bNil ? null : b },
        'bad',
      );
      return false;
    }
    if (va !== vb) {
      emit(
        'VAL',
        `${va} != ${vb}`,
        `Both sides have a node, but the values differ (${va} vs ${vb}) — the mirror breaks, so the tree is not symmetric.`,
        { a, b },
        'bad',
      );
      return false;
    }

    emit(
      'MATCH',
      `${va} == ${vb}`,
      `Values match (${va} == ${vb}). Now recurse the mirrored way: compare a.left with b.right, and a.right with b.left.`,
      { a, b },
      'good',
    );
    visited.push(a);
    if (b !== a) visited.push(b);

    return mirror(childL(a), childR(b)) && mirror(childR(a), childL(b));
  };

  answer = mirror(0, 0);

  emit(
    answer ? 'DONE' : 'FAIL',
    answer ? 'symmetric' : 'not symmetric',
    answer
      ? `Every mirrored pair matched all the way down, so the tree reads the same forwards and backwards — it is symmetric.`
      : `A mirrored pair failed, so the tree cannot be folded onto itself — it is not symmetric.`,
    { result: answer, done: true },
    answer ? 'good' : 'bad',
  );

  return frames;
}

function View({ frame }: PluginViewProps<SymmetricState>) {
  const s = frame.state;
  const nodeClass = (i: number): string => {
    if (s.a === i || s.b === i) return 'team-1';
    if (s.visited.includes(i)) return 'team-2';
    return 'team-0';
  };
  const active = s.a !== null ? s.a : s.b !== null ? s.b : null;
  const label = s.result === null ? 'comparing…' : s.result ? 'symmetric' : 'not symmetric';
  const labelTone = s.result === null ? 'text-ink' : s.result ? 'text-good' : 'text-bad';
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        mirror compare · <span className={cn('font-mono', labelTone)}>{label}</span>
      </div>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={active} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        bright = pair under compare · ringed = matched
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SymmetricState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const av = s.a !== null ? s.tree[s.a]! : null;
  const bv = s.b !== null ? s.tree[s.b]! : null;
  return (
    <VizInspector>
      <VizStatRow k="a (left-walk)" v={s.a ?? '—'} />
      <VizStatRow k="a.val" v={av ?? 'nil'} />
      <VizStatRow k="b (right-walk)" v={s.b ?? '—'} />
      <VizStatRow k="b.val" v={bv ?? 'nil'} />
      <VizStatRow k="matched" v={s.visited.length} />
      <VizStatRow
        k="result"
        v={s.result === null ? '…' : s.result ? 'symmetric' : 'not symmetric'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-is-symmetric';
export const title = 'Is symmetric';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-is-symmetric');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // 4.7 classic symmetric: [1, 2,2, 3,4,4,3]
    { id: 'sym1', label: '[1,2,2,3,4,4,3] symmetric', value: { tree: [1, 2, 2, 3, 4, 4, 3] } },
    // asymmetric: both 2s carry their 3 on the right, so the mirrored shapes differ
    {
      id: 'sym2',
      label: '[1,2,2,·,3,·,3] not symmetric',
      value: { tree: [1, 2, 2, null, 3, null, 3] },
    },
    // asymmetric, yet its in-order sequence 2,2,1,2,2 is a palindrome
    {
      id: 'sym3',
      label: '[1,2,2,2,·,2] not symmetric',
      value: { tree: [1, 2, 2, 2, null, 2] },
      hint: 'Not symmetric → false. Both 2s have a left child 2, so the outer pair is a 2 facing an empty slot. The in-order sequence 2, 2, 1, 2, 2 is a palindrome, so an in-order check would wrongly say true.',
    },
  ] satisfies SampleInput<SymmetricInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SymmetricState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'symmetric' : 'not symmetric' };
  },
};
