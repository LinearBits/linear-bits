import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import prettier from 'prettier';
import { IMPORTED_DATA } from '../../../packages/anim-animations/src/imported/manifest';
import { ARRAY_MEMORY_PROBLEMS } from '../../src/content/memorizeArrayData';
import { DP_MEMORY_PROBLEMS } from '../../src/lib/memory/memorizeDpData';
import { problemMemoryCardFor } from '../../src/content/problemMemoryCards';

type Profile = {
  title: string;
  family: string;
  room: string;
  invariant: string;
};

const dpExtra: Record<string, { family: string; room: string }> = {
  'imp-57-check-if-an-original-string-exists-given-two-enc': {
    family: 'state-machine',
    room: 'Two coded scrolls run through a length-difference dial.',
  },
  'imp-60-coin-change-ii': {
    family: 'choice-cabinet',
    room: 'Coin trays fill amount jars without counting a rearrangement twice.',
  },
  'imp-62-filling-bookcase-shelves': {
    family: 'choice-cabinet',
    room: 'A bookbinder tries each possible start of the last shelf.',
  },
  'imp-64-perfect-squares': {
    family: 'choice-cabinet',
    room: 'Square floor tiles compete to cover the final part of an amount.',
  },
  'imp-67-longest-palindromic-subsequence': {
    family: 'range-theater',
    room: 'Two mirrors close around a string while the interior answer is kept.',
  },
  'imp-68-longest-string-chain': {
    family: 'growth-garden',
    room: 'Short word tiles sprout a longer word when one letter is inserted.',
  },
  'imp-69-longest-valid-parentheses': {
    family: 'range-theater',
    room: 'Hinged arches use an index stack to measure the longest closed span.',
  },
  'imp-70-maximal-rectangle': {
    family: 'grid-greenhouse',
    room: 'Each new grid row grows a skyline of consecutive lit squares.',
  },
  'imp-72-maximum-and-sum-of-array': {
    family: 'state-machine',
    room: 'Each numbered basket has two seats; a base-three dial remembers occupancy.',
  },
  'imp-73-maximum-number-of-points-with-cost': {
    family: 'grid-greenhouse',
    room: 'A score token crossing a row pays one coin per sideways step.',
  },
  'imp-75-minimum-deletions-to-make-string-balanced': {
    family: 'state-machine',
    room: 'A one-way A gate closes after B; a deletion counter repairs crossings.',
  },
  'imp-76-distinct-subsequences': {
    family: 'string-loom',
    room: 'Two letter ribbons cross; a matching tile opens a diagonal route.',
  },
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': {
    family: 'choice-cabinet',
    room: 'Two weight trays list half-array loads and seek the closest balancing partner.',
  },
  'imp-80-race-car': {
    family: 'state-machine',
    room: 'A toy car doubles speed on acceleration and flips direction on reverse.',
  },
  'imp-81-range-sum-query-2d-immutable': {
    family: 'grid-greenhouse',
    room: 'A ledger grid stores every rectangle from the origin.',
  },
  'imp-82-regular-expression-matching': {
    family: 'string-loom',
    room: 'A pattern stamp branches between skipping and repeating a starred tile.',
  },
  'imp-83-sentence-screen-fitting': {
    family: 'state-machine',
    room: 'A sentence ribbon wraps across a fixed-width theater screen.',
  },
  'imp-84-student-attendance-record-ii': {
    family: 'state-machine',
    room: 'A school punchcard carries one absence slot and three late-streak slots.',
  },
  'imp-85-valid-palindrome-iii': {
    family: 'range-theater',
    room: 'A mirrored ribbon survives if few enough letters must be removed.',
  },
};

const dpExtraInvariants: Record<string, string> = {
  'imp-57-check-if-an-original-string-exists-given-two-enc':
    'The memoized pair of scroll positions and their unmatched length difference completely determines whether the remaining encoded suffixes can describe the same original string.',
  'imp-60-coin-change-ii':
    'After each coin denomination, dp[a] counts combinations totaling a using only denominations processed so far; walking amounts upward lets that coin be used again without counting a reorder.',
  'imp-62-filling-bookcase-shelves':
    'dp[i] is the minimum total shelf height needed for the first i books in their original order.',
  'imp-64-perfect-squares':
    'dp[a] is the fewest square numbers whose sum is a after all smaller amounts have been solved.',
  'imp-67-longest-palindromic-subsequence':
    'dp[i][j] is the longest palindromic subsequence inside the closed interval from i through j.',
  'imp-68-longest-string-chain':
    'dp[word] is the longest valid chain ending at that word after all shorter predecessors have been considered.',
  'imp-69-longest-valid-parentheses':
    'The stack keeps unmatched opening positions above the latest invalid closing boundary, so the current valid suffix length is measured from its top.',
  'imp-70-maximal-rectangle':
    'At each row, height[c] is the number of consecutive filled cells ending at that row in column c; every rectangle ending there is a histogram rectangle.',
  'imp-72-maximum-and-sum-of-array':
    'The base-three digits record each slot’s occupancy; a state’s digit sum gives how many numbers have been placed, and dp[state] keeps the best score for those placements.',
  'imp-73-maximum-number-of-points-with-cost':
    'For each column, the rolling row value is the best score of any path ending at that column after paying for every horizontal move.',
  'imp-75-minimum-deletions-to-make-string-balanced':
    'After scanning a prefix, the deletion count is the minimum needed to keep every surviving a before every surviving b, while bCount tracks seen b characters.',
  'imp-76-distinct-subsequences':
    'dp[i][j] counts ways the first i source characters form the first j target characters as a subsequence.',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-':
    'A valid final partition selects exactly half the values; candidate sums from each half are paired by how many values they select.',
  'imp-80-race-car':
    'The BFS queue explores reachable position-and-speed states by instruction count, so the first target position reached uses the fewest instructions.',
  'imp-81-range-sum-query-2d-immutable':
    'prefix[r][c] stores the sum of the rectangle from the origin through row r and column c, so four prefixes recover any query rectangle.',
  'imp-82-regular-expression-matching':
    'A memo entry for string position i and pattern position j answers whether those two remaining suffixes match.',
  'imp-83-sentence-screen-fitting':
    'The cursor counts consumed characters in the endlessly repeated sentence ribbon; after each row it is moved back to a whole-word boundary.',
  'imp-84-student-attendance-record-ii':
    'Each state counts records of the current length with a fixed absence count and current trailing-late streak, under the allowed limits.',
  'imp-85-valid-palindrome-iii':
    'The rolling interval value is the longest palindromic subsequence of the current substring; its length determines the minimum deletions.',
};

function compact(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function graphFamily(pattern: string): string {
  if (/topological|kahn|alien dictionary/i.test(pattern)) return 'topology-shop';
  if (/union.find|dsu|kruskal/i.test(pattern)) return 'union-yard';
  if (/clone/i.test(pattern)) return 'clone-workshop';
  if (/bfs/i.test(pattern)) return 'bfs-pool';
  if (/dfs|tarjan/i.test(pattern)) return 'dfs-cave';
  if (/dijkstra|floyd|shortest/i.test(pattern)) return 'shortest-path';
  return 'graph-workshop';
}

const profiles: Record<string, Profile> = {};
const arrayFamilyOverrides: Record<string, string> = {
  'prep-arrays-find-intersection-of-two-sorted': 'intersection-turnstiles',
  'prep-arrays-self-exclude-product': 'product-except-self',
  'prep-arrays-max-product-of-subarray': 'product-rolling',
  'prep-arrays-find-duplicate-and-missing': 'duplicate-missing',
  'prep-arrays-find-duplicate-number': 'duplicate-cycle',
  'prep-arrays-find-majority-element': 'majority-vote',
  'prep-arrays-task-scheduler': 'task-cooldown',
  'prep-arrays-max-rectangle-in-histogram': 'histogram-rectangle',
  'bubble-sort': 'bubble-sort',
  'selection-sort': 'selection-sort',
  'insertion-sort': 'insertion-sort',
  'merge-sort': 'merge-sort',
  'quick-sort': 'quick-sort',
  'heap-sort': 'heap-sort',
};
for (const problem of ARRAY_MEMORY_PROBLEMS) {
  const family = arrayFamilyOverrides[problem.id] ?? problem.family;
  profiles[problem.id] = {
    title: problem.title,
    family: `array/${family}`,
    room: compact(problem.storyBeat),
    invariant: compact(problem.invariant),
  };
}

const dpByTitle = new Map(
  DP_MEMORY_PROBLEMS.map((problem) => [problem.title.toLowerCase(), problem]),
);
for (const problem of IMPORTED_DATA) {
  if (problem.category === 'graph') {
    const card = problemMemoryCardFor(problem.id);
    if (!card) throw new Error(`Missing graph memory card: ${problem.id}`);
    profiles[problem.id] = {
      title: problem.title,
      family: `graph/${graphFamily(problem.pattern ?? '')}`,
      room: compact(card.story ?? card.anchor),
      invariant: compact(card.invariant),
    };
  }
  if (problem.category === 'dynamic-programming') {
    const authored = dpByTitle.get(problem.title.toLowerCase());
    const extra = dpExtra[problem.id];
    if (!authored && !extra) throw new Error(`Missing DP memory hook: ${problem.id}`);
    if (extra && !dpExtraInvariants[problem.id])
      throw new Error(`Missing DP invariant: ${problem.id}`);
    profiles[problem.id] = authored
      ? {
          title: problem.title,
          family: `dp/${authored.family}`,
          room: compact(authored.memoryHook),
          invariant: compact(authored.state),
        }
      : {
          title: problem.title,
          family: `dp/${extra.family}`,
          room: compact(extra.room),
          invariant: compact(dpExtraInvariants[problem.id]),
        };
  }
}

const curatedAliases: Record<string, string> = {
  'is-bipartite': 'imp-7-is-graph-bipartite',
  'number-of-islands': 'imp-24-number-of-islands',
  'topological-sort': 'imp-0-08-topological-sort-with-dfs',
  'course-schedule': 'imp-20-course-schedule',
  dijkstra: 'imp-6-find-shortest-path-with-dijkstra-s',
  'climbing-stairs': 'imp-58-climbing-stairs',
  'edit-distance': 'imp-61-edit-distance',
};
for (const [alias, source] of Object.entries(curatedAliases)) {
  profiles[alias] = profiles[source];
}
const unionCard = problemMemoryCardFor('union-find');
if (!unionCard) throw new Error('Missing Union-Find memory card');
profiles['union-find'] = {
  title: 'Union-Find · Kruskal MST',
  family: 'graph/union-yard',
  room: compact(unionCard.story ?? unionCard.anchor),
  invariant: compact(unionCard.invariant),
};

const raw = `// AUTO-GENERATED by scripts/generators/build-typealong-memory-profiles.mts — do not edit.\nexport type BroadMemoryProfile = {\n  title: string;\n  family: string;\n  room: string;\n  invariant: string;\n};\nexport const BROAD_MEMORY_PROFILES: Record<string, BroadMemoryProfile | undefined> = ${JSON.stringify(Object.fromEntries(Object.entries(profiles).sort(([a], [b]) => a.localeCompare(b))), null, 2)};\n`;
const path = resolve(
  'src/surfaces/learning/learn/studio/components/typealong/broadMemoryProfiles.ts',
);
// lint-staged runs Prettier on every staged .ts file, so the committed artifact is the
// formatted one; the check must compare against the same bytes.
const output = await prettier.format(raw, {
  ...(await prettier.resolveConfig(path)),
  filepath: path,
});
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== output)
    throw new Error('Type Along memory profiles are stale; run build:typealong-memory-profiles');
  console.log(`Checked ${Object.keys(profiles).length} Type Along memory profiles`);
  process.exit(0);
}
writeFileSync(path, output);
console.log(`Wrote ${Object.keys(profiles).length} Type Along memory profiles`);
