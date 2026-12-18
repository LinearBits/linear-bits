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
import {
  ancestry,
  diffMap,
  HashTree,
  MapShelf,
  preorder,
  TreeSplit,
  type TreeLooks,
} from './hash-family-kit';

interface PathSumInput {
  /** Level-order tree; null marks an absent slot. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
  k: number;
}

interface PathSumState {
  tree: (number | null)[];
  k: number;
  node: number | null; // index of the node being processed (null = between/after DFS)
  visited: number[]; // node indices already entered (cnt[sum]! added for these)
  sum: number | null; // running root-to-node prefix sum at this node
  need: number | null; // sum - k, the ancestor prefix we look up
  hits: number; // how many matching prefixes cnt[need]! contributed this step
  cnt: [number, number][]; // prefix-sum -> occurrences on the current path
  ans: number;
  done: boolean;
}

function record({ tree, k }: PathSumInput): Frame<PathSumState>[] {
  const cnt = new Map<number, number>([[0, 1]]);
  const visited: number[] = [];
  let ans = 0;

  const { emit, frames } = createPrepRecorder<PathSumState>(() => ({
    tree,
    k,
    node: null,
    visited: [...visited],
    sum: null,
    need: null,
    hits: 0,
    cnt: [...cnt.entries()],
    ans,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `Path sum to K: count downward paths (from any node down to one of its descendants, or a single node) whose values sum to ${k}. We DFS once, tracking the running root-to-node prefix sum. cnt holds how many ancestor prefixes we have seen, seeded with cnt[0] = 1 for the empty prefix.`,
    {},
  );

  const dfs = (i: number, parentSum: number) => {
    if (i >= tree.length || tree[i]! == null) return;
    const val = tree[i]!;
    const sum = parentSum + val;
    const need = sum - k;
    const hits = cnt.get(need) ?? 0;

    emit(
      'LOOKUP',
      `sum=${sum}, need=${need}`,
      `Enter node ${val}. Running prefix sum from the root is ${sum}. A path ending here sums to ${k} whenever some ancestor prefix equals sum − k = ${sum} − ${k} = ${need}. cnt has ${hits} such prefix${hits === 1 ? '' : 'es'}, so add ${hits} to the answer (${ans} → ${ans + hits}).`,
      { node: i, sum, need, hits },
      hits > 0 ? 'good' : undefined,
    );

    ans += hits;
    cnt.set(sum, (cnt.get(sum) ?? 0) + 1);
    visited.push(i);

    emit(
      'RECORD',
      `cnt[${sum}]++`,
      `Record this node's prefix sum: cnt[${sum}] is now ${cnt.get(sum)}. Then recurse into its children so deeper nodes can look back at this prefix.`,
      { node: i, sum, need: null, hits: 0 },
    );

    dfs(2 * i + 1, sum);
    dfs(2 * i + 2, sum);

    cnt.set(sum, (cnt.get(sum) ?? 0) - 1);
    if (cnt.get(sum) === 0) cnt.delete(sum);
    const vi = visited.indexOf(i);
    if (vi !== -1) visited.splice(vi, 1);

    emit(
      'UNDO',
      `cnt[${sum}]--`,
      `Both subtrees of node ${val} are done. Backtrack: remove this node's prefix (cnt[${sum}]--) so it can't be seen by unrelated branches. cnt[${sum}] is now ${cnt.get(sum) ?? 0}.`,
      { node: i, sum },
    );
  };

  dfs(0, 0);

  emit(
    'DONE',
    `${ans} path${ans === 1 ? '' : 's'}`,
    `DFS complete. ${ans} downward path${ans === 1 ? ' sums' : 's sum'} to ${k}.`,
    { done: true },
    'good',
  );
  return frames;
}

const PATH_STEPS = [
  { id: 'lookup', label: 'Enter · look up' },
  { id: 'record', label: 'Record prefix' },
  { id: 'undo', label: 'Backtrack' },
] as const;

function pathLooks(s: PathSumState, move: string): TreeLooks {
  const value = (i: number) => s.tree[i] as number;
  const onPath = new Set(s.visited);
  const cur = s.done ? null : s.node;
  const order = preorder(s.tree);
  // Before the DFS starts nothing is finished; after it, everything is.
  const curPos = cur === null ? (s.done ? Number.POSITIVE_INFINITY : -1) : (order.get(cur) ?? 0);
  // Backtracking out of a node means its whole subtree is explored.
  const explored = (i: number) =>
    move === 'UNDO' && cur !== null && i !== cur && ancestry(i).includes(cur);
  const sumAt = (i: number) => ancestry(i).reduce((acc, j) => acc + value(j), 0);
  // On a hit, every ancestor prefix equal to sum − k starts a path down to here.
  const good = new Set<number>();
  const lookedUp = new Set<number>();
  if (move === 'LOOKUP' && s.hits > 0 && cur !== null && s.need !== null) {
    const chain = ancestry(cur);
    let pre = 0;
    for (let t = 0; t < chain.length; t++) {
      if (pre === s.need) {
        for (const j of chain.slice(t)) good.add(j);
        if (t > 0) lookedUp.add(chain[t - 1]!);
      }
      pre += value(chain[t]!);
    }
  }
  const parent = (c: number) => (c - 1) >> 1;
  return {
    node: (i) => {
      const live = i === cur;
      const finished =
        s.done || explored(i) || (!onPath.has(i) && !live && (order.get(i) ?? 0) < curPos);
      const showSum = onPath.has(i) || (live && move !== 'UNDO');
      return {
        tone: good.has(i)
          ? 'good'
          : live
            ? 'now'
            : onPath.has(i)
              ? 'path'
              : finished
                ? 'done'
                : 'idle',
        badge: showSum ? `Σ${sumAt(i)}` : undefined,
        badgeTone: lookedUp.has(i) ? 'look' : good.has(i) ? 'good' : live ? 'now' : 'mem',
      };
    },
    edge: (c) => {
      if (good.has(c) && good.has(parent(c))) return 'good';
      if (c === cur) return move === 'UNDO' ? 'idle' : 'live';
      return onPath.has(c) ? 'path' : 'idle';
    },
  };
}

function View({ frame, previousFrame }: PluginViewProps<PathSumState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'UNDO' ? 2 : move === 'RECORD' ? 1 : 0;
  const diff = diffMap(s.cnt, previousFrame?.state.cnt);
  const looks = pathLooks(s, move);
  const previous = previousFrame ? pathLooks(previousFrame.state, previousFrame.move.type) : null;
  const story = s.done
    ? `${s.ans} path${s.ans === 1 ? '' : 's'} sum to ${s.k}`
    : move === 'LOOKUP'
      ? `Σ${s.sum} − ${s.k} = ${s.need} → +${s.hits}`
      : move === 'RECORD'
        ? `cnt[${s.sum}]++ · go deeper`
        : move === 'UNDO'
          ? `cnt[${s.sum}]-- · back up`
          : `k = ${s.k} · cnt {0:1}`;
  const probe =
    move === 'LOOKUP' && s.need !== null
      ? s.hits > 0
        ? { k: s.need, state: 'hit' as const, note: `+${s.hits}` }
        : { k: s.need, state: 'miss' as const, note: '+0' }
      : null;
  return (
    <ArrayCanvas
      className="hk-board hk-tree-board"
      steps={PATH_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'sum', v: s.sum == null || s.done ? '—' : String(s.sum) },
        {
          k: 'paths',
          v: String(s.ans + (move === 'LOOKUP' ? s.hits : 0)),
          ...(s.done || (move === 'LOOKUP' && s.hits > 0) ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <TreeSplit
        tree={<HashTree tree={s.tree} looks={looks} previous={previous} />}
        side={
          <MapShelf
            vertical
            label="cnt"
            kv="prefix → ×"
            probe={probe}
            tiles={s.cnt.map(([sum, times]) => ({
              id: String(sum),
              k: sum,
              v: times,
              tag: sum === 0 ? 'seed' : undefined,
              tone:
                move === 'LOOKUP' && s.hits > 0 && sum === s.need
                  ? 'hit'
                  : (move === 'RECORD' || move === 'UNDO') && sum === s.sum
                    ? diff.added.has(sum)
                      ? 'new'
                      : 'bump'
                    : undefined,
              ...(diff.was.has(sum) ? { was: diff.was.get(sum) as number } : {}),
            }))}
            gone={diff.gone.map(([sum, times]) => ({
              id: String(sum),
              k: sum,
              v: times as number,
            }))}
          />
        }
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PathSumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const val = s.node !== null ? s.tree[s.node]! : null;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="node value" v={val ?? '—'} />
      <VizStatRow k="sum (prefix)" v={s.sum ?? '—'} />
      <VizStatRow k="need (sum−k)" v={s.need ?? '—'} />
      <VizStatRow k="cnt[need]" v={s.need !== null ? s.hits : '—'} />
      <VizStatRow k="ans" v={s.done ? `${s.ans} paths` : s.ans} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-path-sum-to-k';
export const title = 'Path sum to K';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-path-sum-to-k');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // Tree:  10 / (5, -3) ; 5 / (3, 2) ; -3 / (_, 11). Two downward paths sum to 8:
    // 5+3 and -3+11, so the answer is 2.
    { id: 'ps1', label: 'k = 8', value: { tree: [10, 5, -3, 3, 2, null, 11], k: 8 } },
    // Tree: 7 / (4, 2) ; 4 / (3, _) ; 2 / (5, _). Three paths sum to 7:
    // 7 (root alone), 4+3, and 2+5 → answer 3.
    { id: 'ps2', label: 'k = 7', value: { tree: [7, 4, 2, 3, null, 5, null], k: 7 } },
    // Same tree as ps1 with k = 3: only node 3 counts. Node 11 (prefix 18) needs a prefix
    // of 15, which only node 5 had — a solution that never undoes prefixes answers 2.
    {
      id: 'ps3',
      label: 'k = 3 · stale prefix',
      value: { tree: [10, 5, -3, 3, 2, null, 11], k: 3 },
      hint: 'Answer 1: only the single node 3 sums to 3. At 11 the running sum is 18, which would need an earlier prefix of 15 — but that was node 5’s, and 5 is not above 11. Skip the undo when leaving 5’s branch and the stale 15 wrongly makes it 2.',
    },
  ] satisfies SampleInput<PathSumInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PathSumState | undefined;
    const n = s?.ans ?? 0;
    return { ok: true, label: `${n} path${n === 1 ? '' : 's'}` };
  },
};
