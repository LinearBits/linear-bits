import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the graphs that are really bookkeeping problems.
 *
 * `sceneGraphProblems.ts` owns the six cataloged graph classics — traversal,
 * ordering, weighted paths and the union-find primitive itself. The nine
 * problems below are the ones the catalog ships but no palace covers: five that
 * are a disjoint-set structure wearing a story, two that are a peel order, and
 * two that are pure degree arithmetic. None of them has a memory-hub card to
 * adapt, so the invariants are authored here rather than restated from a
 * templated brief, and the union-find core record in `sceneGraphProblems.ts`
 * stays the one place `find` and `union` themselves are explained.
 *
 * Ids are catalog item ids from `src/content/courses.ts`; none of them needs a
 * `studioItemId`, because the plugin id and the catalog id already agree.
 */
const GRAPH_SETS_SCENE_PROBLEMS = [
  {
    id: 'imp-8-merging-communities',
    family: 'disjoint-sets',
    title: 'Merging Communities',
    invariant:
      'A size is stored on roots only, and it is exact: after every merge the surviving root holds the count of every person beneath it, so a query is one climb and one read and no member is ever enumerated.',
    steps: [
      'Seed parent[i] = i and size[i] = 1 for all n people — a person nobody has merged is already a community of one.',
      'M a b: find both roots, and when they differ hang the smaller root under the larger and add the loser’s size into the survivor’s slot.',
      'Q x: climb from x to its root and print size[root], repointing every node the climb passes straight at that root.',
    ],
    mnemonic: 'Size lives on the root; the merge pours the loser’s tally into the winner’s.',
    pitfall:
      'Writing the merged total onto the operand instead of onto its root — size[a] = size[rootA] + size[rootB] rather than size[rootA] += size[rootB]. In the six-person run, M 2 4 hangs root 3 under root 1 but parks 4 on person 2, which is nobody’s root, while root 1 still reads 2, so the next Q 3 climbs to root 1 and answers 2 where the true community size is 4.',
    edgeCases: [
      'M 4 4 unions a node with itself: both finds return one root, so the merge must return before touching any size — example 2’s final Q 4 still answers 1.',
      'A person named by no M at all is a community of one, because make-set seeded size 1 rather than 0.',
      'Repeating a merge that already happened finds one shared root and changes nothing, so duplicate M lines cannot drift the tally upward.',
      'People are numbered 1 through n, so parent and size need n + 1 slots; sizing them n drops person n and every query about them reads out of bounds.',
    ],
    timeComplexity:
      'O(q · α(n)) over q operations — effectively constant per find, union and query',
    spaceComplexity: 'O(n) for the parent and size arrays',
  },
  {
    id: 'imp-9-similar-string-groups',
    family: 'disjoint-sets',
    title: 'Similar String Groups',
    invariant:
      'Similarity is not transitive but membership is: two strings share a group when a chain of one-swap neighbors links them, so the answer is the number of roots left standing, never the number of similar pairs found.',
    steps: [
      'Walk all n(n−1)/2 unordered pairs and count differing positions, aborting the compare the moment a third one appears.',
      'Union the pair when the count is 0 or exactly 2 — two differing positions is one swap, and no other count can be repaired by a swap.',
      'Start the count at n and subtract one only when a union joins two different roots — a similar pair that is already grouped changes nothing — and return what is left.',
    ],
    mnemonic: 'Zero or two mismatches is an edge; the groups are the roots left over.',
    pitfall:
      'Putting each string into the first group whose leader it is directly similar to — tars leads, rats joins, but arts differs from tars at three positions and opens its own group, so tars, rats, arts, star reports 3 groups instead of 2 even though rats bridges tars and arts.',
    edgeCases: [
      'Two anagrams can never differ at exactly one position, so a count of 1 is impossible; the test must still reject everything that is not 0 or 2.',
      'Identical strings differ at 0 positions and are similar, so duplicates merge into one group rather than each becoming their own.',
      'abcd, abdc, bacd, badc, cdab, cdab answers 2 — the first four link in a square of one-swap edges, so abcd and badc share a group despite four mismatches, and the identical cdab pair is the second group.',
      'A single string answers 1 and an empty list answers 0, because the answer counts roots and there is nothing to count.',
    ],
    timeComplexity: 'O(n²·L) for the pairwise similarity scan, plus near-constant union-find',
    spaceComplexity: 'O(n) for the parent and size arrays',
  },
  {
    id: 'imp-14-the-earliest-moment-when-everyone-become-friends',
    family: 'disjoint-sets',
    title: 'The Earliest Moment When Everyone Become Friends',
    invariant:
      'The component counter only ever falls, and it falls by exactly one for each log that joins two different roots, so the first log that drives it to 1 is final — no later log can raise it again.',
    steps: [
      'Sort the logs by timestamp; the order the logs are listed in is not the order the friendships happen in.',
      'Start a counter at n and walk the sorted logs, unioning x and y but decrementing the counter only when their roots actually differed.',
      'Return the timestamp of the log that takes the counter to 1, and return −1 when the walk ends with the counter still above 1.',
    ],
    mnemonic: 'Count down from n; the log that reaches 1 is the answer.',
    pitfall:
      'Decrementing the counter on every log rather than only on real merges — in the six-person run, 20190224 links 2 and 4, who already share a root, so the counter hits 1 one log early and the answer comes back 20190224 instead of 20190301.',
    edgeCases: [
      'A log whose two people already share a root is a no-op: 20190224 joins 2 and 4 inside one community and leaves the count at 2.',
      'A person named by no log is never reachable, so the five-person run with four logs answers −1 — person 4 keeps the count at 2 forever.',
      'Logs listed out of time order must be sorted first: n = 4 with [[9,0,3],[2,0,1],[4,1,2],[7,2,3]] answers 7, while reading them as listed stops at 4.',
      'Two people and one log answers that log’s timestamp at once, because the counter starts at n = 2 and the single real merge takes it to 1.',
    ],
    timeComplexity: 'O(m log m) to sort m logs, then near-constant per union',
    spaceComplexity: 'O(n) for parent and size, plus the sorted log order',
  },
  {
    id: 'imp-18-number-of-good-paths',
    family: 'disjoint-sets',
    title: 'Number of Good Paths',
    invariant:
      'Values are processed in ascending order and a component only ever contains nodes whose value is at most the current one, so two nodes of the current value sharing a component are joined by a path whose maximum is exactly that value.',
    steps: [
      'Sort node indices by value ascending and handle one whole value per round, ties together.',
      'For every node of the current value, union it with each neighbor whose value is not larger — the component now has the current value as its ceiling.',
      'Group this round’s nodes by root and add c·(c−1)/2 for each root holding c of them; the n single-node paths were counted up front.',
    ],
    mnemonic: 'Ascending rounds; equal peaks meeting under one root pair up.',
    pitfall:
      'Pairing two equal endpoints as soon as they share a component instead of when the component’s ceiling is their own value — in vals = [1, 3, 2, 1, 3] nodes 0 and 3 both hold 1 and do end up in one component, but the path between them climbs through 3, so counting that pair answers 7 where the answer is 6.',
    edgeCases: [
      'The n single-node paths always count: a tree whose values are all distinct answers exactly n.',
      'All values equal: vals = [1, 1, 1, 1] on a path pairs every two nodes, so 6 pairs plus 4 singles answers 10.',
      'The ceiling is inclusive at the ends, so 3 → 2 → 3 is good — only a strictly larger interior value kills a path.',
      'Equal values must be processed as one round; taking them one node at a time misses every pair that only forms once the last of them joins.',
    ],
    timeComplexity:
      'O(n log n): the sort dominates, and each find or union costs at most amortized O(log n)',
    spaceComplexity:
      'O(n) for the adjacency lists, parent pointers and each round’s per-root counts',
  },
  {
    id: 'imp-1-subset-component',
    family: 'disjoint-sets',
    title: 'Subset Component',
    invariant:
      'The 64 bit positions are the nodes and each chosen number is a hyperedge over its own set bits, so a subset’s component count is 64 minus the merges its numbers make — bits nobody set still count as components.',
    steps: [
      'Set aside every number with fewer than two set bits: it can never merge anything, so it only doubles the number of subsets and becomes one left shift at the end.',
      'Recurse over the rest: first skip the number, then take it on a copy of the 64-slot DSU, uniting each of its set bits with its lowest and dropping the count only when the two roots differ.',
      'At each leaf add the count — 64 minus the merges — to the total, and return the total shifted left once per set-aside number.',
    ],
    mnemonic: 'Skip or take; union the bits; add 64 minus the merges.',
    pitfall:
      'Dropping the count for every bit pair instead of only when two roots differ — in 3, 6, 5 the bits 0 and 2 are already joined through bit 1, so {3, 6, 5} counts 61 instead of 62 and [3, 6, 5, 0] answers 1000 instead of 1002.',
    edgeCases: [
      'The empty subset counts 64: every bit is its own component, and untouched bits keep counting in every subset.',
      'A 0 or a single-bit number merges nothing: in [2, 5, 9] the subsets of 5 and 9 sum to 252, and the 2 doubles that to 504.',
      'A repeated number merges nothing only when its twin is also taken — every find already returns one root — so it is not a free doubling: [3, 3] sums 64 + 63 + 63 + 63 = 253, not 2 × 127.',
      'Numbers sharing no bit stay apart: taking 3 and 12 merges bits 0–1 and bits 2–3 separately, 64 − 2 = 62 components.',
    ],
    timeComplexity:
      'O(2ⁿ · 64²) — up to 2ⁿ subsets, and each take does at most 63 unions whose finds walk up to 64 parents (no path compression)',
    spaceComplexity: 'O(64 · n) — one copied 64-slot DSU per recursion level',
  },
  {
    id: 'imp-15-find-all-possible-recipes-from-given-supplies',
    family: 'supply-ordering',
    title: 'Find All Possible Recipes from Given Supplies',
    invariant:
      'A recipe leaves the board only after every one of its ingredients is already on the shelf, and the shelf only ever grows, so anything still carrying a positive count when the queue empties is genuinely unmakeable.',
    steps: [
      'Give every recipe and every ingredient name a node, point each ingredient at the recipes that need it, and set indegree[recipe] to its ingredient count.',
      'Seed the queue with the supplies — they carry indegree 0 by construction — and pop one name at a time.',
      'For each recipe waiting on the popped name, drop its count by one and push it as a made recipe the instant that count reaches zero.',
    ],
    mnemonic: 'Ingredients point at recipes; a recipe cooks when its count hits zero.',
    pitfall:
      'Testing each recipe against the supply list alone — bread passes on yeast and flour, but sandwich asks for bread, which is a recipe and never joins the supplies, so the single pass reports 1 made where the answer is 2.',
    edgeCases: [
      'An ingredient that is neither a supply nor a recipe has no source, so every recipe depending on it keeps a positive count and is never made.',
      'Two recipes listing each other form a cycle: both counts stall above zero, the queue empties, and both are correctly left out.',
      'List order does not matter: burger listed before sandwich and bread is still made, because the queue follows availability, not the order of the recipes array.',
      'When no recipe can be completed the answer is an empty list: bread needing yeast and flour with only yeast supplied answers [].',
    ],
    timeComplexity: 'O(V + E) over the recipe and ingredient names',
    spaceComplexity: 'O(V + E) for the reverse adjacency and the indegree board',
  },
  {
    id: 'imp-23-detect-cycle',
    family: 'supply-ordering',
    title: 'Detect Cycle',
    invariant:
      'The on-stack set is exactly the current root-to-node path, so an edge into a node still on it closes a loop, while an edge into a finished node only re-reaches work that is already safely behind the walk.',
    steps: [
      'Give each node three states rather than one flag: unseen, on-stack, finished.',
      'Mark a node on-stack when the walk enters it, recurse into every neighbor, and mark it finished only when that recursion returns.',
      'Answer true the moment an edge reaches an on-stack node; in the undirected reading, answer true when a neighbor is already visited and is not the parent the walk arrived from.',
    ],
    mnemonic: 'Grey is the path you are standing on; an edge into grey is the cycle.',
    pitfall:
      'Collapsing on-stack and finished into one visited flag — in adj = [[1, 2], [3], [3], [4], []] the walk reaches node 3 down both arms of the diamond, and the single flag reports a cycle where the directed answer is false.',
    edgeCases: [
      'adj = [[1], [2], [0, 3], [4], []] answers true: 0 → 1 → 2 are all on the stack when the edge 2 → 0 is read, and node 4 never takes part.',
      'A self-loop is a cycle of length one under both readings and must not be dismissed as “the node I am already on”.',
      'Two parallel undirected edges between one pair are a cycle: the child skips its parent at every appearance, but the parent’s own row lists the child a second time, and that visited non-parent entry reports it.',
      'The outer loop must restart from every still-unseen node, or a cycle living in a component unreachable from node 0 is never walked at all.',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V) for the state array and the recursion stack',
  },
  {
    id: 'imp-22-find-degree-of-vertex',
    family: 'degree',
    title: 'Find Degree of Vertex',
    invariant:
      'An undirected edge writes itself into exactly two rows, so the length of row v is the degree of v and all the row lengths together sum to twice the edge count.',
    steps: [
      'Undirected: return len(adj[v]) — no other row has to be read.',
      'Directed: len(adj[v]) is only the out-degree, so the in-degree needs one pass over every row counting appearances of v, or a prebuilt indegree board.',
      'Fix the self-loop convention before counting: undirected degree adds 2, which means the row must hold v twice for its length to say so.',
    ],
    mnemonic: 'Undirected, read the row; directed, the row is only half.',
    pitfall:
      'Returning len(adj[v]) for a graph that is actually directed — read that way, adj = [[1, 2, 3], [0, 2], [0, 1, 3, 4], [0, 2], [2, 5], [4]] gives deg(2) = 4 out-edges and drops the four in-edges from 0, 1, 3 and 4, so the answer is 4 where in + out is 8.',
    edgeCases: [
      'deg(2) in adj = [[1, 2, 3], [0, 2], [0, 1, 3, 4], [0, 2], [2, 5], [4]] is 4 — the row holds 0, 1, 3 and 4.',
      'An isolated vertex has an empty row and degree 0, but it still needs a row, or the lookup indexes past the end of the list.',
      'A self-loop appears twice in its own row by the undirected convention; storing it once quietly undercounts that vertex’s degree by one.',
      'Parallel edges are real degree: two roads between 2 and 3 put 3 in row 2 twice, and a set-backed adjacency silently loses one of them.',
    ],
    timeComplexity:
      'O(1) per query when the lists are given (in and out lists for the directed reading); counting in-degrees from out-lists alone costs O(V + E)',
    spaceComplexity: 'O(1) extra; the adjacency list itself holds O(V + E)',
  },
  {
    id: 'imp-17-maximal-network-rank',
    family: 'degree',
    title: 'Maximal Network Rank',
    invariant:
      'A pair’s rank is deg[i] + deg[j] minus one exactly when a road joins them, because that one road is already counted inside both degrees and may only be paid for once.',
    steps: [
      'Count degrees in one pass over the roads and put the roads themselves in a set keyed by the pair.',
      'Try every pair i < j: take deg[i] + deg[j] and subtract 1 when that pair is in the road set.',
      'Keep the running maximum rather than trusting the two largest degrees — the discount can apply to exactly that pair and to no other.',
    ],
    mnemonic: 'Add both hubs; give back the shared road.',
    pitfall:
      'Dropping the discount and reporting deg[i] + deg[j] — in adj = [[1, 2], [0, 2, 3], [0, 1], [1, 4], [3]] cities 1 and 2 sum to 5, but road 1–2 is one road counted in both degrees, so the true rank is 4 and every directly joined pair is over-reported by exactly one.',
    edgeCases: [
      'The winner need not be joined: in the six-city run, 0 and 4 have no road between them and reach 3 + 2 = 5, matching every discounted pair of hubs.',
      'A city with no roads still enters the pairs; pairing it with the busiest hub yields exactly that hub’s degree.',
      'With no roads at all every degree is 0, so the answer is 0 even though every pair is still tried.',
      'Hubs can tie: with roads 0–1, 0–2, 1–3 and 2–4 the joined pairs 0·1 and 0·2 give 3 but 1·2 gives 4, so taking the first two busiest cities answers 3.',
    ],
    timeComplexity: 'O(n²) over the pairs, after O(E) to build the degrees and the road set',
    spaceComplexity: 'O(n + E) for the degree array and the road set',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  GRAPH_SETS_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireGraphSetsProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book graph-sets problem is missing: ${id}`);
  return problem;
}
