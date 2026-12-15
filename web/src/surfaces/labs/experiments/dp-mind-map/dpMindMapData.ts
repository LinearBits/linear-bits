import { DP_MEMORY_PROBLEMS, type DpMemoryProblem } from '@/lib/memory/memorizeDpData';

export type DpMindMapAccent = 'blue' | 'amber' | 'mint' | 'violet' | 'pink' | 'lime' | 'rose';

export type DpMindMapBranch = {
  id: string;
  index: string;
  verb: string;
  title: string;
  question: string;
  signature: string;
  accent: DpMindMapAccent;
  learnProblemIds: readonly string[];
  frontier: readonly string[];
};

export type DpMindMapSource = { label: string; href: string };

export const DP_MIND_MAP_BRANCHES = [
  {
    id: 'sequence-prefix',
    index: '01',
    verb: 'Walk',
    title: 'Sequence · Prefix',
    question: 'Does one position summarize everything before it?',
    signature: 'dp[i] ← earlier positions',
    accent: 'blue',
    learnProblemIds: [
      'climbing-stairs',
      'decode-ways',
      'word-break',
      'longest-increasing-subsequence',
    ],
    frontier: ['Frog / min-cost', 'Text justification', 'Weighted intervals'],
  },
  {
    id: 'choice-capacity',
    index: '02',
    verb: 'Pack',
    title: 'Choice · Capacity',
    question: 'Are you taking, skipping, spending, or saving?',
    signature: 'dp[item][budget] ← take | skip',
    accent: 'amber',
    learnProblemIds: [
      'zero-one-knapsack',
      'coin-change',
      'house-robber',
      'partition-equal-subset-sum',
    ],
    frontier: ['Bounded distribution', 'Value-indexed knapsack', 'Counting knapsack'],
  },
  {
    id: 'grid-alignment',
    index: '03',
    verb: 'Cross',
    title: 'Grid · Alignment',
    question: 'Do two coordinates locate the smaller question?',
    signature: 'dp[r][c] ← ready neighbors',
    accent: 'mint',
    learnProblemIds: [
      'unique-paths',
      'minimum-path-sum',
      'maximal-square',
      'longest-common-subsequence',
      'edit-distance',
    ],
    frontier: ['Obstacle grids', 'Regex matching', 'Grid DFS + memo'],
  },
  {
    id: 'interval-split',
    index: '04',
    verb: 'Close',
    title: 'Interval · Split',
    question: 'Can choosing the last move freeze both sides?',
    signature: 'dp[l][r] ← inner range | split k',
    accent: 'violet',
    learnProblemIds: ['count-palindromic-substrings', 'burst-balloons'],
    frontier: ['Matrix chain / Slimes', 'Deque game', 'Optimal merge'],
  },
  {
    id: 'dag-tree',
    index: '05',
    verb: 'Follow',
    title: 'DAG · Tree',
    question: 'Are dependencies already an acyclic graph?',
    signature: 'dp[node] ← children | predecessors',
    accent: 'pink',
    learnProblemIds: [],
    frontier: ['DAG longest path', 'Tree independent set', 'Rerooting / subtree'],
  },
  {
    id: 'encoded-state',
    index: '06',
    verb: 'Encode',
    title: 'Subset · Digit · Profile',
    question: 'Can a compact mask remember the whole frontier?',
    signature: 'dp[mask][pos] ← encoded history',
    accent: 'lime',
    learnProblemIds: [],
    frontier: ['Bitmask matching', 'Digit DP', 'Profile / Tetris', 'Subset grouping'],
  },
  {
    id: 'modes-chance-games',
    index: '07',
    verb: 'Carry',
    title: 'Modes · Chance · Games',
    question: 'Does today change what tomorrow is allowed to do?',
    signature: 'dp[step][mode] ← legal prior modes',
    accent: 'rose',
    learnProblemIds: ['stock-with-cooldown'],
    frontier: ['Vacation / fingering', 'Probability DP', 'Expected value', 'Stone game'],
  },
] as const satisfies readonly DpMindMapBranch[];

const PROBLEMS_BY_ID = new Map(DP_MEMORY_PROBLEMS.map((problem) => [problem.id, problem]));

export function learnProblemsForBranch(branch: DpMindMapBranch): readonly DpMemoryProblem[] {
  return branch.learnProblemIds.flatMap((id) => {
    const problem = PROBLEMS_BY_ID.get(id);
    return problem ? [problem] : [];
  });
}

export const DP_MIND_MAP_LEARN_COUNT = DP_MIND_MAP_BRANCHES.reduce(
  (count, branch) => count + branch.learnProblemIds.length,
  0,
);

export const DP_MIND_MAP_FRONTIER_COUNT = DP_MIND_MAP_BRANCHES.reduce(
  (count, branch) => count + branch.frontier.length,
  0,
);

export const DP_MIND_MAP_SOURCES: readonly DpMindMapSource[] = [];
