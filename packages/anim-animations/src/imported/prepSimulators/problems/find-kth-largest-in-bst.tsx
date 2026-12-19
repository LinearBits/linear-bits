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
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface KthLargestInput {
  /** Level-order array of the BST; null marks an absent child. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
  k: number;
}

interface KthLargestState {
  tree: (number | null)[];
  k: number; // the original k (for display)
  kLeft: number; // remaining countdown (Go's mutating k)
  active: number | null; // node currently being visited (index into tree)
  visited: number[]; // indices already counted (reverse-inorder order)
  ans: number | null; // answer once found
  done: boolean;
}

function record({ tree, k }: KthLargestInput): Frame<KthLargestState>[] {
  const visited: number[] = [];
  let kLeft = k;
  let ans: number | null = null;

  const { emit, frames } = createPrepRecorder<KthLargestState>(() => ({
    tree,
    k,
    kLeft,
    active: null,
    visited: visited.slice(),
    ans,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    'Visit the right subtree, then the node, then the left subtree. Stop when k nodes have been counted.',
    { active: 0 },
  );

  // Reverse in-order DFS, mirroring the Go solution's mutating `k`.
  const dfs = (i: number): void => {
    if (i >= tree.length || tree[i]! == null || kLeft === 0) return;

    const right = 2 * i + 2;
    const left = 2 * i + 1;
    const val = tree[i]! as number;

    emit(
      'DESCEND',
      `enter ${val}`,
      `Enter node ${val}. Reverse in-order means we recurse into the RIGHT subtree first (larger values) before counting this node.`,
      { active: i },
    );

    dfs(right);
    if (kLeft === 0) return; // answer already found deeper on the right

    // Visit this node: k--
    kLeft--;
    visited.push(i);
    if (kLeft === 0) {
      ans = val;
      emit(
        'VISIT',
        `${val} is #${k}`,
        `Count node ${val}: this is the ${k}${ordinal(k)} largest value visited, so k has reached 0. The answer is ${val}.`,
        { active: i, ans: val, done: true },
        'good',
      );
      return;
    }

    emit(
      'VISIT',
      `count ${val}`,
      left < tree.length && tree[left]! != null
        ? `Count node ${val} — that is the ${visited.length}${ordinal(visited.length)} largest so far. k drops to ${kLeft}, so keep going: now recurse into the LEFT subtree (smaller values).`
        : `Count node ${val} — that is the ${visited.length}${ordinal(visited.length)} largest so far. k drops to ${kLeft}, so keep going; ${val} has no left subtree, so the walk climbs back up.`,
      { active: i },
    );

    dfs(left);
  };

  dfs(0);

  if (ans === null) {
    emit(
      'DONE',
      'not found',
      `The whole tree was walked but fewer than ${k} nodes exist, so there is no ${k}${ordinal(k)} largest value.`,
      { done: true },
      'bad',
    );
  }

  return frames;
}

function ordinal(n: number): string {
  const rem10 = n % 10;
  const rem100 = n % 100;
  if (rem10 === 1 && rem100 !== 11) return 'st';
  if (rem10 === 2 && rem100 !== 12) return 'nd';
  if (rem10 === 3 && rem100 !== 13) return 'rd';
  return 'th';
}

function View({ frame }: PluginViewProps<KthLargestState>) {
  const s = frame.state;
  const visitedSet = new Set(s.visited);
  const nodeClass = (i: number): string => {
    if (s.active === i && !s.done) return 'team-1';
    if (visitedSet.has(i)) return 'team-2';
    if (s.done && s.active === i) return 'team-1';
    return 'team-0';
  };
  const descending = s.visited.map((i) => s.tree[i]! as number);
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        k = <span className="font-mono text-ink">{s.k}</span>
        {' · '}remaining = <span className="font-mono text-ink">{s.kLeft}</span>
        {' · '}visit right → node → left (descending)
      </div>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        seen: {descending.length ? descending.join(' → ') : '·'}
      </div>
      {s.ans !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → {s.k}
          {ordinal(s.k)} largest = {s.ans}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<KthLargestState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="k remaining" v={s.kLeft} />
      <VizStatRow k="node" v={s.active !== null ? (s.tree[s.active]! ?? '—') : '—'} />
      <VizStatRow k="counted" v={s.visited.length} />
      <VizStatRow k="answer" v={s.ans ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-find-kth-largest-in-bst';
export const title = 'Find Kth largest in BST';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is 5, 3, 8, 2, 4, 7, 9 and k is 2. What is the 2nd largest?',
    choices: [
      { label: '8. The walk counts 9 first, then 8, and stops', correct: true },
      { label: '9. The largest value is the 2nd largest' },
      { label: '3. The 2nd node in a left-first walk is the answer' },
      { label: '7. The left child of 8 is the next largest after 9' },
    ],
    explain: 'Descending order starts 9, 8, 7. The second of those is 8, and 7 is not visited.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '8 has just been counted and k is now 0. What happens next?',
    choices: [
      { label: 'Return 8. Do not visit 7, and do not visit the left subtree of 5', correct: true },
      { label: 'Continue to 7. Every child of the current node is counted' },
      { label: 'Continue to 5. The root is always counted before the answer is returned' },
      { label: 'Return 9. The first counted node stays the answer' },
    ],
    explain: 'k reaching 0 means later descending values are not needed. 7 is smaller than 8.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '9 has been counted. What stays true?',
    choices: [
      { label: 'k is 1. The next node counted is 8, and 7 has not been counted', correct: true },
      { label: '9 is already the answer. The first node visited finishes k = 2' },
      { label: '7 is next. The left child comes before its parent' },
      { label: 'k resets to 2 at node 8. Each subtree starts its own count' },
    ],
    explain: '9 used one of the two counts. The parent 8 is the next descending value.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The tree is 4, 2, 6, 1, 3, 5, 7 and k is 3. What is the 3rd largest?',
    choices: [
      { label: '5. The counts are 7, then 6, then 5', correct: true },
      { label: '6. The right child of the root is the 3rd largest' },
      { label: '7. The largest value is the answer for every k' },
      { label: '3. A left-first walk reaches the answer on the third count' },
    ],
    explain: '7 and 6 use two counts. One remains, so the walk enters the left child of 6.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'The walk stops after k counts, and the call stack follows the height. What is the cost?',
    choices: [
      { label: 'O(h+k) time and O(h) space', correct: true },
      { label: 'O(h) time and O(1) space — every node is visited with no stack' },
      { label: 'O(h+k) time and O(n) space — the whole descending list is stored' },
      { label: 'O(n log n) time and O(n) space — the values are copied and sorted' },
    ],
    explain:
      'Only the path to the kth descending node is walked, and that path fits in O(h) stack space.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // BST level-order:        5
    //                       /   \
    //                      3     8
    //                     / \   / \
    //                    2   4 7   9
    { id: 'kb1', label: '[5,3,8,2,4,7,9], k=2', value: { tree: [5, 3, 8, 2, 4, 7, 9], k: 2 } },
    // BST level-order:        4
    //                       /   \
    //                      2     6
    //                     / \   / \
    //                    1   3 5   7
    { id: 'kb2', label: '[4,2,6,1,3,5,7], k=3', value: { tree: [4, 2, 6, 1, 3, 5, 7], k: 3 } },
  ] satisfies SampleInput<KthLargestInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KthLargestState | undefined;
    return s && s.ans !== null
      ? { ok: true, label: `${s.k}${ordinal(s.k)} largest = ${s.ans}` }
      : { ok: false, label: 'not found' };
  },
};
