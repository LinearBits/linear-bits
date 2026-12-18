import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  ancestry,
  HashTree,
  MapShelf,
  preorder,
  TreeSplit,
  type TreeLooks,
} from './hash-family-kit';

// Level-order tree: children of i are 2i+1 and 2i+2; null marks an absent slot.
// `p` and `q` are the VALUES of the two nodes to measure between (values are unique):
// the judge's harness selects tree nodes by value, so the sample must too.
interface DistInput {
  tree: (number | null)[];
  p: number;
  q: number;
}

type Phase = 'INIT' | 'LCA' | 'DEPTH_P' | 'DEPTH_Q' | 'DONE';

interface DistState {
  tree: (number | null)[];
  p: number;
  q: number;
  phase: Phase;
  active: number | null; // node currently under inspection (ring)
  visited: number[]; // nodes already resolved / on the settled path
  lca: number | null; // LCA index once found
  depthP: number | null; // depth from lca down to p
  depthQ: number | null; // depth from lca down to q
  answer: number | null; // depthP + depthQ
}

// Children helpers over the level-order array.
const left = (i: number) => 2 * i + 1;
const right = (i: number) => 2 * i + 2;
const exists = (tree: (number | null)[], i: number) =>
  i >= 0 && i < tree.length && tree[i]! != null;
const val = (tree: (number | null)[], i: number) => (exists(tree, i) ? tree[i]! : '·');

function record({ tree, p: pValue, q: qValue }: DistInput): Frame<DistState>[] {
  const visited: number[] = [];
  // Work with array indices internally; the state keeps indices for the board.
  const p = tree.indexOf(pValue);
  const q = tree.indexOf(qValue);

  const { emit, frames } = createPrepRecorder<DistState>(() => ({
    tree,
    p,
    q,
    phase: 'INIT',
    active: null,
    visited: visited.slice(),
    lca: null,
    depthP: null,
    depthQ: null,
    answer: null,
  }));

  emit(
    'INIT',
    'start',
    'The distance is the two depths measured down from the lowest common ancestor.',
    { active: 0 },
  );

  // --- Phase 1: post-order LCA search (mirrors findLCA). ---
  // Returns the found index, or -1 when p/q not present in this subtree.
  const findLCA = (i: number): number => {
    if (!exists(tree, i)) return -1;
    emit(
      'LCA',
      `visit ${val(tree, i)}`,
      `LCA search visits node ${val(tree, i)}. If it equals a target we return it; otherwise we recurse into both children and let the answers bubble up.`,
      { active: i },
    );
    if (i === p || i === q) {
      visited.push(i);
      emit(
        'LCA',
        `hit ${val(tree, i)}`,
        `Node ${val(tree, i)} is one of the two targets, so this subtree reports itself upward as a candidate.`,
        { active: i },
        'good',
      );
      return i;
    }
    const l = findLCA(left(i));
    const r = findLCA(right(i));
    if (l >= 0 && r >= 0) {
      visited.push(i);
      emit(
        'LCA',
        `lca=${val(tree, i)}`,
        `One target came back from the left subtree and the other from the right — node ${val(tree, i)} is where they split, so it is the lowest common ancestor.`,
        { active: i, lca: i },
        'good',
      );
      return i;
    }
    const up = l >= 0 ? l : r;
    if (up >= 0) {
      emit(
        'LCA',
        `pass up ${val(tree, up)}`,
        `Only one side found a target under node ${val(tree, i)}, so we pass that candidate (${val(tree, up)}) up unchanged.`,
        { active: i },
      );
    }
    return up;
  };

  const lca = findLCA(0);

  // --- depth helper (mirrors depth): steps DOWN from `from` to `target`. ---
  // Records each node on the descent; returns hop count or -1 if not found.
  const measure = (from: number, target: number, targetPhase: Phase): number => {
    const search = (i: number): number => {
      if (!exists(tree, i)) return -1;
      emit(
        targetPhase,
        `at ${val(tree, i)}`,
        `Measuring depth from the LCA (${val(tree, lca)}) down to ${val(tree, target)}: currently standing on node ${val(tree, i)}.`,
        { active: i, lca },
      );
      if (i === target) return 0;
      const dl = search(left(i));
      if (dl >= 0) {
        visited.push(i);
        return dl + 1;
      }
      const dr = search(right(i));
      if (dr >= 0) {
        visited.push(i);
        return dr + 1;
      }
      return -1;
    };
    if (!visited.includes(target)) visited.push(target);
    return search(from);
  };

  const other = lca === p ? q : p;
  emit(
    'DEPTH_P',
    'measure p',
    lca === p || lca === q
      ? `LCA settled at node ${val(tree, lca)}, which is a target itself: the search stopped there, and ${val(tree, other)} was not found anywhere else, so it lies below ${val(tree, lca)}. Now walk down from ${val(tree, lca)} to node ${val(tree, p)}, counting one hop per edge.`
      : `LCA settled at node ${val(tree, lca)}. Now walk down from it to node ${val(tree, p)}, counting one hop per edge.`,
    { active: lca, lca },
  );
  const depthP = measure(lca, p, 'DEPTH_P');
  emit(
    'DEPTH_P',
    `depthP=${depthP}`,
    `Reached node ${val(tree, p)} — it sits ${depthP} edge${depthP === 1 ? '' : 's'} below the LCA. depth(LCA→${val(tree, p)}) = ${depthP}.`,
    { active: p, lca, depthP },
    'good',
  );

  emit(
    'DEPTH_Q',
    'measure q',
    `Now walk down from the LCA (${val(tree, lca)}) to the other node, ${val(tree, q)}.`,
    { active: lca, lca, depthP },
  );
  const depthQ = measure(lca, q, 'DEPTH_Q');
  emit(
    'DEPTH_Q',
    `depthQ=${depthQ}`,
    `Reached node ${val(tree, q)} — ${depthQ} edge${depthQ === 1 ? '' : 's'} below the LCA. depth(LCA→${val(tree, q)}) = ${depthQ}.`,
    { active: q, lca, depthP, depthQ },
    'good',
  );

  const answer = depthP + depthQ;
  emit(
    'DONE',
    `distance=${answer}`,
    `Distance = depth(LCA→${val(tree, p)}) + depth(LCA→${val(tree, q)}) = ${depthP} + ${depthQ} = ${answer}. That is the number of edges on the path between the two nodes.`,
    { lca, depthP, depthQ, answer },
    'good',
  );

  return frames;
}

const DIST_STEPS = [
  { id: 'lca', label: 'Find LCA' },
  { id: 'p', label: 'Hops to p' },
  { id: 'q', label: 'Hops to q' },
] as const;

/** Nodes from `top` down to `i`, inclusive (empty when `i` is not under `top`). */
function downFrom(top: number | null, i: number | null): number[] {
  if (top === null || i === null) return [];
  const chain = ancestry(i);
  const at = chain.indexOf(top);
  return at < 0 ? [] : chain.slice(at);
}

function distLooks(s: DistState, move: string): TreeLooks {
  const order = preorder(s.tree);
  const active = move === 'DONE' ? null : s.active;
  const settledP = s.depthP !== null ? downFrom(s.lca, s.p) : [];
  const settledQ = s.depthQ !== null ? downFrom(s.lca, s.q) : [];
  const settled = new Set([...settledP, ...settledQ]);
  const measuring = move === 'DEPTH_P' || move === 'DEPTH_Q';
  // The recursion stack: from the root while finding the LCA, from the LCA while measuring.
  const stack = measuring ? downFrom(s.lca, active) : active === null ? [] : ancestry(active);
  const onStack = new Set(stack);
  const curPos = active === null ? -1 : (order.get(active) ?? -1);
  const resolved = new Set(s.visited);
  return {
    node: (i) => {
      const depth = measuring && onStack.has(i) && s.lca !== null ? stack.indexOf(i) : -1;
      const finalBadge =
        i === s.p && s.depthP !== null
          ? `d${s.depthP}`
          : i === s.q && s.depthQ !== null
            ? `d${s.depthQ}`
            : undefined;
      return {
        tone:
          i === s.lca && s.lca !== null
            ? 'good'
            : i === active
              ? 'now'
              : settled.has(i)
                ? 'good'
                : onStack.has(i)
                  ? 'path'
                  : move === 'LCA' && resolved.has(i)
                    ? 'look'
                    : move === 'LCA' && curPos >= 0 && (order.get(i) ?? 0) < curPos
                      ? 'done'
                      : 'idle',
        tag: i === s.p && i === s.q ? 'pq' : i === s.p ? 'p' : i === s.q ? 'q' : undefined,
        ring:
          i === s.lca && s.lca !== null ? 'answer' : i === s.p || i === s.q ? 'target' : undefined,
        badge: finalBadge ?? (depth > 0 ? `+${depth}` : undefined),
        badgeTone: finalBadge ? 'good' : i === active ? 'now' : 'mem',
      };
    },
    edge: (c) => {
      const parent = (c - 1) >> 1;
      if (settled.has(c) && settled.has(parent)) return 'good';
      if (onStack.has(c) && onStack.has(parent)) return c === active ? 'live' : 'path';
      return 'idle';
    },
  };
}

/** The same post-order rule as findLCA, without its side effects. */
function lcaOf(tree: readonly (number | null)[], p: number, q: number): number {
  const walk = (i: number): number => {
    if (!exists(tree as (number | null)[], i)) return -1;
    if (i === p || i === q) return i;
    const l = walk(left(i));
    const r = walk(right(i));
    return l >= 0 && r >= 0 ? i : l >= 0 ? l : r;
  };
  return walk(0);
}

/**
 * Frames only carry what their own emit passed: pass-up frames after the split
 * drop `lca`, and the q search drops `depthP`. Both were already settled, so
 * keep them on the board.
 */
function settledState(s: DistState, move: string): DistState {
  let out = s;
  if (out.lca === null && move === 'LCA') {
    const found = lcaOf(s.tree, s.p, s.q);
    if (found >= 0 && found !== s.p && found !== s.q && s.visited.includes(found))
      out = { ...out, lca: found };
  }
  if (out.depthP === null && move === 'DEPTH_Q' && out.lca !== null) {
    const hops = downFrom(out.lca, s.p).length - 1;
    if (hops >= 0) out = { ...out, depthP: hops };
  }
  return out;
}

function View({ frame, previousFrame }: PluginViewProps<DistState>) {
  const move = frame.move.type;
  const s = settledState(frame.state, move);
  const step = move === 'DONE' ? 3 : move === 'DEPTH_Q' ? 2 : move === 'DEPTH_P' ? 1 : 0;
  const looks = distLooks(s, move);
  const previous = previousFrame
    ? distLooks(settledState(previousFrame.state, previousFrame.move.type), previousFrame.move.type)
    : null;
  const pv = val(s.tree, s.p);
  const qv = val(s.tree, s.q);
  const story =
    move === 'DONE'
      ? `${s.depthP} + ${s.depthQ} = ${s.answer} edges`
      : move === 'LCA'
        ? s.lca !== null
          ? `LCA = ${val(s.tree, s.lca)}`
          : `visit ${val(s.tree, s.active ?? 0)}`
        : move === 'DEPTH_P'
          ? s.depthP !== null
            ? `depth to ${pv} = ${s.depthP}`
            : `down to ${pv} · at ${val(s.tree, s.active ?? 0)}`
          : move === 'DEPTH_Q'
            ? s.depthQ !== null
              ? `depth to ${qv} = ${s.depthQ}`
              : `down to ${qv} · at ${val(s.tree, s.active ?? 0)}`
            : `p = ${pv} · q = ${qv}`;
  const lit = (set: boolean, now: boolean) =>
    set ? (now ? ('hit' as const) : ('pick' as const)) : undefined;
  return (
    <ArrayCanvas
      className="hk-board hk-tree-board"
      steps={DIST_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'p', v: String(pv) },
        { k: 'q', v: String(qv) },
        {
          k: 'distance',
          v: s.answer === null ? '…' : String(s.answer),
          ...(s.answer !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <TreeSplit
        tree={<HashTree tree={s.tree} looks={looks} previous={previous} />}
        side={
          <MapShelf
            vertical
            label="hops"
            kv="below LCA"
            tiles={[
              {
                id: 'lca',
                k: 'lca',
                v: s.lca === null ? '…' : val(s.tree, s.lca),
                tone: lit(s.lca !== null, move === 'LCA'),
              },
              {
                id: 'p',
                k: `→ ${pv}`,
                v: s.depthP ?? '…',
                tone: lit(s.depthP !== null, move === 'DEPTH_P'),
              },
              {
                id: 'q',
                k: `→ ${qv}`,
                v: s.depthQ ?? '…',
                tone: lit(s.depthQ !== null, move === 'DEPTH_Q'),
              },
              {
                id: 'sum',
                k: 'sum',
                v: s.answer ?? '…',
                tone: lit(s.answer !== null, move === 'DONE'),
              },
            ]}
          />
        }
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<DistState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="p" v={val(s.tree, s.p)} />
      <VizStatRow k="q" v={val(s.tree, s.q)} />
      <VizStatRow k="current" v={s.active !== null ? val(s.tree, s.active) : '—'} />
      <VizStatRow k="LCA" v={s.lca !== null ? val(s.tree, s.lca) : '…'} />
      <VizStatRow k="depth(LCA→p)" v={s.depthP ?? '…'} />
      <VizStatRow k="depth(LCA→q)" v={s.depthQ ?? '…'} />
      <VizStatRow k="distance" v={s.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-find-distance-of-two-nodes';
export const title = 'Find distance of two nodes';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The tree is [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4]. What is the distance between 6 and 4?',
    choices: [
      { label: '3. The ancestor is 5, and the depths are 1 and 2', correct: true },
      { label: '5. The root depths of 6 and 4 are added and the shared path is kept' },
      { label: '2. Only the deeper node is counted' },
      { label: '4. The path is counted in nodes rather than edges' },
    ],
    explain:
      '6 is the left child of 5. 4 sits under 2, which sits under 5. That path has three edges.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '6 is one edge below 5, and 4 is reached by 5, then 2, then 4. What is the distance?',
    choices: [
      { label: '3. Add 1 and 2', correct: true },
      { label: '5. Add the root depths 2 and 3' },
      { label: '2. The edge from 5 to 6 is not on the path' },
      { label: '2. Multiply the depths' },
    ],
    explain: 'One edge reaches 6, and two edges reach 4. Their sum is the path 6–5–2–4.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '5 is the ancestor of 6 and 4. Where do the depths start?',
    choices: [
      { label: 'At 5. The root 3 is not the start of either depth', correct: true },
      { label: 'At 3. The ancestor does not change the starting point' },
      { label: 'After the sum. The ancestor is found last' },
      { label: 'At 2. Both 4 and 6 sit under 2' },
    ],
    explain: '6 and 4 split at 5. Node 2 is an ancestor of 4 only.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The nodes are 7 and 5, and 5 is an ancestor of 7. What is the distance?',
    choices: [
      { label: '2. The depths from 5 are 2 and 0. The root depths sum to 4', correct: true },
      { label: '4. Both root depths are added' },
      { label: '0. An ancestor means the nodes are the same' },
      { label: '3. The root depth of 7 is the whole distance' },
    ],
    explain: 'The path is 7–2–5. Node 5 contributes no extra edges below itself.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each node is visited once, and the recursion follows the height of the tree. What is the cost?',
    choices: [
      { label: 'O(n) time and O(h) space', correct: true },
      { label: 'O(n²) time and O(1) space — every pair of nodes is compared' },
      { label: 'O(n) time and O(n) space — a depth is stored for every node' },
      { label: 'O(h) time and O(h) space — only the two root-to-node paths are walked' },
    ],
    explain: 'The search visits each node once, and the call stack is the height of the tree.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'fd1',
      label: '6 ↔ 4 in [3,5,1,6,2,0,8,·,·,7,4]',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 6, q: 4 },
    },
    {
      id: 'fd2',
      label: '4 ↔ 8 (deeper split)',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 4, q: 8 },
    },
    {
      id: 'fd3',
      label: '7 ↔ 5 (5 is an ancestor of 7)',
      value: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 7, q: 5 },
      hint: 'Distance 2. 5 is an ancestor of 7, so their LCA is 5 itself: its own leg is 0 and 7 sits two edges below it (5 → 2 → 7). Code that assumes p lies left of the LCA and q right of it fails here.',
    },
  ] satisfies SampleInput<DistInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DistState | undefined;
    return s && s.answer !== null
      ? { ok: true, label: `distance = ${s.answer}` }
      : { ok: false, label: 'no path' };
  },
};
