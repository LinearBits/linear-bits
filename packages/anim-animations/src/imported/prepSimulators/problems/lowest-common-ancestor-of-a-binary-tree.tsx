import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { ancestry, HashTree, MapShelf, TreeSplit, type TreeLooks } from './hash-family-kit';

interface LcaInput {
  // Level-order binary tree; null marks an absent slot. Children of i are 2i+1, 2i+2.
  tree: (number | null)[];
  p: number; // index of target node p
  q: number; // index of target node q
}

interface LcaState {
  tree: (number | null)[];
  p: number;
  q: number;
  current: number | null; // node index currently being visited (pre-order enter)
  returned: number | null; // index this call is returning up to its parent (-1 for nil)
  visited: number[]; // indices whose DFS has fully returned
  path: number[]; // active recursion-stack indices (root → current)
  lca: number | null; // the discovered LCA index
  done: boolean;
}

const NIL = -1;

function record({ tree, p, q }: LcaInput): Frame<LcaState>[] {
  const visited: number[] = [];
  const path: number[] = [];
  let lca: number | null = null;

  const { emit, frames } = createPrepRecorder<LcaState>(() => ({
    tree,
    p,
    q,
    current: null,
    returned: null,
    visited: visited.slice(),
    path: path.slice(),
    lca,
    done: false,
  }));

  const valOf = (i: number) => (i >= 0 && i < tree.length ? tree[i]! : null);

  const pVal = valOf(p);
  const qVal = valOf(q);

  emit(
    'INIT',
    'start DFS',
    `Lowest Common Ancestor: find the deepest node that is an ancestor of both p (node ${pVal ?? '—'}) and q (node ${qVal ?? '—'}). We run a post-order DFS: a call returns a target the moment it lands on p or q, and any node that catches a non-nil result from BOTH sides is the LCA.`,
    { current: 0 },
  );

  // Faithful re-implementation of the Go lowestCommonAncestor(root, p, q).
  // Returns an index (or NIL) instead of a *TreeNode.
  const dfs = (i: number): number => {
    if (i >= tree.length || tree[i]! == null) {
      emit(
        'NIL',
        'root == nil',
        `Reached an empty slot (${i <= 0 ? 'the root' : `${i % 2 === 1 ? 'left' : 'right'} of ${valOf((i - 1) >> 1) ?? '∅'}`}) — there is no node here, so this branch returns nil and contributes nothing upward.`,
        { current: null, returned: NIL },
      );
      return NIL;
    }

    const val = tree[i]! as number;
    path.push(i);

    if (i === p || i === q) {
      const who = i === p ? 'p' : 'q';
      emit(
        'HIT',
        `found ${who}`,
        `Enter node ${val}. It is ${who} (a target), so per the base case we return this node immediately without recursing further — its own subtree can't hold a lower common ancestor than itself.`,
        { current: i, returned: i },
        'good',
      );
      path.pop();
      visited.push(i);
      return i;
    }

    emit(
      'VISIT',
      `visit ${val}`,
      `Enter node ${val}. It isn't p or q, so recurse into its left and right subtrees and see what each side sends back.`,
      { current: i },
    );

    const left = dfs(2 * i + 1);
    const right = dfs(2 * i + 2);

    path.pop();
    visited.push(i);

    if (left !== NIL && right !== NIL) {
      const lVal = valOf(left);
      const rVal = valOf(right);
      lca = i;
      emit(
        'SPLIT',
        `LCA = ${val}`,
        `Node ${val} received a target from BOTH sides: ${lVal} came up the left, ${rVal} came up the right. p and q live in different subtrees here, so node ${val} is their lowest common ancestor.`,
        { current: i, returned: i, lca: i },
        'good',
      );
      return i;
    }

    if (left !== NIL) {
      emit(
        'PASS',
        `bubble ${valOf(left)}`,
        `Only the left side returned something (${valOf(left)}); the right returned nil. Node ${val} passes that non-nil result straight up — both targets (or the single one found so far) are on the left.`,
        { current: i, returned: left },
      );
      return left;
    }

    emit(
      'PASS',
      right === NIL ? 'return nil' : `bubble ${valOf(right)}`,
      right === NIL
        ? `Both sides returned nil — neither p nor q is under node ${val}. It returns nil to its parent.`
        : `Only the right side returned something (${valOf(right)}); the left returned nil. Node ${val} passes that result up unchanged.`,
      { current: i, returned: right },
    );
    return right;
  };

  const result = dfs(0);
  const ansVal = valOf(result);
  const ancestorCase =
    result === p || result === q
      ? ` It is ${result === p ? 'p' : 'q'} itself: that call returned at once, so ${result === p ? qVal : pVal} was never visited — it must lie below ${ansVal}, because both targets are guaranteed to be in the tree.`
      : '';

  emit(
    'DONE',
    ansVal == null ? 'no LCA' : `LCA = ${ansVal}`,
    ansVal == null
      ? `DFS finished without both targets bubbling into one node — no common ancestor was found.`
      : `DFS complete. The value that bubbled to the top is ${ansVal}, so the lowest common ancestor of p (${pVal}) and q (${qVal}) is node ${ansVal}.${ancestorCase} Time O(n) — each node is visited at most once; Space O(h) — the recursion stack is as deep as the tree.`,
    { current: null, returned: null, lca: result === NIL ? null : result, done: true },
    ansVal == null ? 'bad' : 'good',
  );

  return frames;
}

const LCA_STEPS = [
  { id: 'descend', label: 'Descend' },
  { id: 'bubble', label: 'Bubble up' },
  { id: 'meet', label: 'Meet' },
] as const;

/** What dfs(i) hands back to its parent — the same post-order rule, no side effects. */
function returnsOf(tree: readonly (number | null)[], p: number, q: number) {
  const memo = new Map<number, number>();
  const ret = (i: number): number => {
    if (i >= tree.length || tree[i] == null) return NIL;
    const hit = memo.get(i);
    if (hit !== undefined) return hit;
    let out: number;
    if (i === p || i === q) out = i;
    else {
      const left = ret(2 * i + 1);
      const right = ret(2 * i + 2);
      out = left !== NIL && right !== NIL ? i : left !== NIL ? left : right;
    }
    memo.set(i, out);
    return out;
  };
  return ret;
}

function lcaLooks(s: LcaState): TreeLooks {
  const ret = returnsOf(s.tree, s.p, s.q);
  const onStack = new Set(s.path);
  const returned = new Set(s.visited);
  const value = (i: number) => s.tree[i];
  const under = (top: number, i: number) => ancestry(i).includes(top);
  const label = (r: number) => (r === NIL ? 'nil' : `↑${value(r)}`);
  return {
    node: (i) => {
      const live = i === s.current;
      const carries = returned.has(i) && ret(i) !== NIL;
      const shown = returned.has(i) || (live && s.returned !== null);
      const r = live && s.returned !== null ? s.returned : ret(i);
      return {
        tone:
          i === s.lca
            ? 'good'
            : live
              ? 'now'
              : onStack.has(i)
                ? 'path'
                : carries
                  ? 'look'
                  : returned.has(i)
                    ? 'done'
                    : 'idle',
        tag: i === s.p && i === s.q ? 'pq' : i === s.p ? 'p' : i === s.q ? 'q' : undefined,
        ring: i === s.lca ? 'answer' : i === s.p || i === s.q ? 'target' : undefined,
        badge: shown ? label(r) : undefined,
        badgeTone: r === NIL ? 'dim' : i === s.lca ? 'good' : 'look',
      };
    },
    edge: (c) => {
      if (c === s.current && onStack.has(c)) return 'live';
      if (onStack.has(c)) return 'path';
      if (returned.has(c) && ret(c) !== NIL) {
        return s.lca !== null && under(s.lca, c) && c !== s.lca ? 'good' : 'done';
      }
      return 'idle';
    },
  };
}

function View({ frame, previousFrame }: PluginViewProps<LcaState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : s.lca !== null ? 2 : move === 'HIT' || move === 'PASS' ? 1 : 0;
  const val = (i: number | null) => (i !== null && i >= 0 && i < s.tree.length ? s.tree[i] : null);
  const pVal = val(s.p);
  const qVal = val(s.q);
  const lcaVal = val(s.lca);
  const looks = lcaLooks(s);
  const previous = previousFrame ? lcaLooks(previousFrame.state) : null;
  const retLabel = s.returned == null ? null : s.returned === NIL ? 'nil' : `↑${val(s.returned)}`;
  const bubble =
    s.current !== null &&
    s.current > 0 &&
    retLabel &&
    (move === 'HIT' || move === 'PASS' || move === 'SPLIT')
      ? {
          from: s.current,
          to: (s.current - 1) >> 1,
          label: retLabel,
          tone: s.returned === NIL ? ('dim' as const) : ('good' as const),
        }
      : null;
  const cur = val(s.current);
  const story = s.done
    ? lcaVal == null
      ? 'no common ancestor'
      : `LCA(${pVal}, ${qVal}) = ${lcaVal}`
    : move === 'VISIT'
      ? `visit ${cur} → ask both sides`
      : move === 'HIT'
        ? `${cur} is ${s.current === s.p ? 'p' : 'q'} → return it`
        : move === 'SPLIT'
          ? `targets meet at ${cur}`
          : move === 'PASS'
            ? s.returned === NIL
              ? `${cur} returns nil`
              : `${cur} passes ${retLabel}`
            : move === 'NIL'
              ? 'empty slot → nil'
              : `p = ${pVal} · q = ${qVal}`;
  // Call stack, newest on top; frames popped this step fade out with their result.
  const before = previousFrame?.state.path ?? [];
  const popped = before.filter((i) => !s.path.includes(i)).reverse();
  const ret = returnsOf(s.tree, s.p, s.q);
  return (
    <ArrayCanvas
      className="hk-board hk-tree-board"
      steps={LCA_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'p', v: String(pVal ?? '—') },
        { k: 'q', v: String(qVal ?? '—') },
        {
          k: 'lca',
          v: lcaVal == null ? '…' : String(lcaVal),
          ...(lcaVal != null ? { tone: 'yes' as const } : s.done ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <TreeSplit
        tree={<HashTree tree={s.tree} looks={looks} previous={previous} bubble={bubble} />}
        side={
          <MapShelf
            vertical
            label="call stack"
            kv="top = now"
            empty={s.done ? 'returned' : 'empty'}
            tiles={s.path
              .slice()
              .reverse()
              .map((i) => ({
                id: String(i),
                k: `dfs(${val(i)})`,
                v: i === s.current ? (retLabel ?? 'here') : '…',
                tone: i === s.current ? ('bump' as const) : undefined,
                tag: i === s.p ? 'p' : i === s.q ? 'q' : undefined,
              }))}
            goneFirst
            gone={popped.map((i) => ({
              id: String(i),
              k: `dfs(${val(i)})`,
              v:
                i === s.current && retLabel ? retLabel : ret(i) === NIL ? 'nil' : `↑${val(ret(i))}`,
            }))}
          />
        }
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LcaState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curVal = s.current !== null ? s.tree[s.current]! : null;
  const retVal = s.returned == null ? null : s.returned === NIL ? 'nil' : s.tree[s.returned]!;
  const lcaVal = s.lca !== null ? s.tree[s.lca]! : null;
  const pVal = s.p >= 0 && s.p < s.tree.length ? s.tree[s.p]! : null;
  const qVal = s.q >= 0 && s.q < s.tree.length ? s.tree[s.q]! : null;
  return (
    <VizInspector>
      <VizStatRow k="p / q" v={`${pVal ?? '—'} / ${qVal ?? '—'}`} />
      <VizStatRow k="current node" v={curVal ?? '—'} />
      <VizStatRow k="returns" v={retVal ?? '—'} />
      <VizStatRow k="stack depth" v={s.path.length} />
      <VizStatRow k="visited" v={s.visited.length} />
      <VizStatRow k="LCA" v={lcaVal ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-lowest-common-ancestor-of-a-binary-tree';
export const title = 'Lowest Common Ancestor of a Binary Tree';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-trees-lowest-common-ancestor-of-a-binary-tree',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // Tree: [3,5,1,6,2,0,8,null,null,7,4]; p = node 5 (index 1), q = node 1 (index 2) → LCA 3.
    {
      id: 'lca1',
      label: 'LCA(5,1) → 3',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 1, q: 2 },
    },
    // Same tree; p = node 5 (index 1), q = node 4 (index 10) → LCA 5 (5 is ancestor of 4).
    {
      id: 'lca2',
      label: 'LCA(5,4) → 5',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 1, q: 10 },
    },
    // Same tree; p = node 6 (index 3), q = node 4 (index 10) → LCA 5, a fork below the root.
    {
      id: 'lca3',
      label: 'LCA(6,4) → 5',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 3, q: 10 },
      hint: 'Answer 5: 6 is in the left subtree of 5 and 4 is in its right subtree (under 2), so 5 is the deepest node holding both. The root 3 only passes 5 up — the targets do not split at the root.',
    },
  ] satisfies SampleInput<LcaInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LcaState | undefined;
    if (!s || s.lca === null) return { ok: false, label: 'no LCA' };
    const v = s.tree[s.lca]!;
    return { ok: true, label: `LCA = ${v}` };
  },
};
