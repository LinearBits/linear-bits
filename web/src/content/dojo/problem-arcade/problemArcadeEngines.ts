import type { ProblemDojoTrainingFamily } from '../problem/problemDojoTraining';

/**
 * The keyboard games a problem can actually be played as. Each kind names one
 * existing Dojo game engine; a per-problem instance runs that engine on levels
 * generated for that one problem, under its own id and progress.
 */
export const PROBLEM_ARCADE_ENGINE_KINDS = [
  'pincer',
  'bisect',
  'window',
  'flood',
  'signal',
  'topo',
  'bridge',
  'heap',
  'forge',
  'schedule',
  'queens',
  'skyline',
  'canopy',
  'merge',
  'brackets',
  'chain',
  'buckets',
  'grove',
  'bits',
  'ballot',
  'desk',
  'design-lab',
  'digits',
  'ledger',
  'patrol',
  'press',
  'weave',
  'span',
  'mask',
  'faultline',
  'turnstile',
  'threshold',
  'pivot',
  'horizon',
  'glide',
  'halves',
  'fold',
  'tiers',
  'vault',
  'tally',
  'verge',
  'fork',
  'odometer',
  'splice',
  'flip',
  'fuse',
  'seesaw',
  'seam',
  'postfix',
  'stair',
  'walls',
  'trail',
  'delve',
  'choose',
  'plant',
  'valley',
  'ripple',
  'sack',
  'carry',
  'compact',
  'permute',
  'sides',
  'frames',
] as const;

export type ProblemArcadeEngineKind = (typeof PROBLEM_ARCADE_ENGINE_KINDS)[number];

/**
 * Family → game. A family is mapped only when the game can perform its core
 * move. Pincer is a sorted pair-sum game, not every two-pointer algorithm;
 * Flood is a four-neighbor grid path game, not every BFS or graph traversal;
 * Bisect searches a sorted row, not every binary-search state space.
 * Those families keep problem-specific Flow Forge drills unless a narrower
 * reviewed mapping names an exact keyboard game.
 *
 * A family is the COARSE answer. Several families hold problems whose actual
 * algorithm is a distinct sub-technique with its own game — every kind of
 * dynamic programming is one family but Coin Forge only drills the 1-D coin
 * table — so the rules below get the first say.
 */
const PROBLEM_ARCADE_ENGINE_BY_FAMILY: Readonly<
  Partial<Record<ProblemDojoTrainingFamily, ProblemArcadeEngineKind>>
> = {
  'sliding-window': 'window',
  'shortest-path': 'signal',
  'topological-sort': 'topo',
  'union-find': 'bridge',
  heap: 'heap',
  'dynamic-programming': 'forge',
  greedy: 'schedule',
  interval: 'schedule',
  backtracking: 'queens',
  'monotonic-stack': 'skyline',
  'monotonic-deque': 'glide',
  tree: 'canopy',
  sorting: 'merge',
  stack: 'brackets',
  'linked-list': 'chain',
  'hash-map': 'buckets',
  trie: 'grove',
  'bit-manipulation': 'bits',
  voting: 'ballot',
  math: 'digits',
  'prefix-sum': 'ledger',
  simulation: 'patrol',
  string: 'press',
};

/**
 * Technique → game, tested BEFORE the family default and in this order, so a
 * problem lands on the game that drills the algorithm it actually runs rather
 * than the one its broad family averages out to.
 *
 * A rule earns its place only when the game IS that technique. Every needle is
 * a full phrase from the authored pattern or recipe: bare single words misfire
 * (a `burst` meant for interval DP matched a token-bucket rate limiter's
 * `tokens+elapsed*rate; burst`), which is the same trap the training-family
 * classifier documents.
 */
export const PROBLEM_ARCADE_ENGINE_RULES: readonly {
  kind: ProblemArcadeEngineKind;
  test: RegExp;
}[] = [
  // Each phrase is the verbatim pattern of one tree problem whose recipe is a postorder fold: call into every child, then return 1+max(L,R) (height, binary and N-ary), val+sum(L)+sum(R) (sum), -1 on |L-R|>1 or a child's -1 (balance), best=max(best,L+R) beside the height return (diameter), or the height with a leaf at 0 that names each node's removal round (find leaves).
  {
    kind: 'fold',
    test: /post-order height|n-ary tree dfs height|dfs sum|balance check|post-order diameter|height-based dfs/,
  },
  // Each phrase is one problem's own recipe for the queue level-order loop with sz = len(q) snapshots: pop sz nodes (level order), gather the frontier's children as the next row (n-ary), toggle the fill flag per level (zigzag), append pop i == sz-1 (right side view). Verified against all 381 rows: matches exactly these four.
  {
    kind: 'tiers',
    test: /sz=len\(q\); pop sz nodes|next frontier = all children|toggle `lefttoright` flag each level|i==sz-1 -> append node\.val/,
  },
  // Each phrase is a recipe that is a recursive DFS over a state graph with a visited/memo table: memo-on-entry clone (clone graph, random-pointer deep copy), three-colour cycle detection, memo[i][j] = 1 + max over larger neighbours (both longest-increasing-path rows), memoized (i, j) / (i, j, diff) state search (regex, two encodings), and DFS post-order finish list reversed (topological sort with DFS). Verified in node against arcade-problems.json: exactly these 8 ids match and no other.
  {
    kind: 'vault',
    test: /dfs clone with hash map|clone next and random recursively|cycle detection dfs|longest increasing path|memoized string-and-pattern state search|memoized dfs \(i, j, diff\)|topological sort dfs post-order/,
  },
  // Each phrase is one recipe or pattern whose whole algorithm is a count pass over a rack followed by a second pass that spends the counts (anagram cancel, ransom note, subset words), sweeps count buckets (both top-k twins), picks the max cell then collects (popular cost books), rescans the original for a 1 (first unique), or pours cells in a custom order (custom sort string).
  {
    kind: 'tally',
    test: /len match; \+\+s\[i\] --t\[i\]; all counts zero|count magazine; for each note char|count text; word letter freq must stay <= text|frequency map \+ bucket sort|count frequencies, bucket values by frequency|two-pass frequency map|freq map; scan original for cnt==1|frequency counting in custom-order pass/,
  },
  // Each phrase is one problem's full authored pattern, and each is a boundary bisect: first card > target (imp-48), first start >= end (imp-50, whose largest-smaller hunt over the sorted starts answers with the next slot), first card off a[0]+i*d (imp-51), first prefix >= ticket (random pick), last snap <= query (snapshot Get). All five run flip / file the lit card / cut the ruled-out half / read the slot at lo > hi, which is exactly the verge loop; matched against 381 problems it hits exactly these five.
  {
    kind: 'verge',
    test: /binary search first greater|binary search largest smaller|binary search missing ap term|prefix sums plus binary search|per-index version history with binary search/,
  },
  // The four authored LCA recipes: the binary return-at-p-or-q DFS, the n-ary post-order hit count, and the two distance problems that find the LCA first and add the legs below it. Each phrase is verbatim from one problem's pattern/recipe; tested against all 381 rows it matches exactly these four.
  {
    kind: 'fork',
    test: /root == p \|\| root == q|n-ary tree lca post-order|lca \+ heights|lca \+ level distance bfs/,
  },
  // Each phrase is one problem's verbatim pattern; all four are fixed-slot products (one menu per slot, recurse to the next slot, emit when the path is full, return to advance the previous slot) — the odometer loop, not a start-index/swap backtrack.
  {
    kind: 'odometer',
    test: /k-length strings from charset with reuse|dfs generate binary strings|phone keypad letter combinations|dfs cartesian product across lists/,
  },
  // Each phrase is a full verbatim pattern of one of the four problems whose core loop is unlink / link-between on a walked list: LRU (map-jump, unlink, insert-front, evict tail.prev), delete-every-kth in a DLL (prev.Next=next, next.Prev=prev), Josephus on a singly linked ring (cur.Next=cur.Next.Next), and sorted circular insert (walk to gap/seam/full loop, link between prev and curr).
  {
    kind: 'splice',
    test: /hash map \+ doubly linked list lru|dll walk delete|josephus simulation|circular-list boundary scan/,
  },
  // Each phrase is one problem's pattern (or pattern+recipe) for an unconditional in-place mirror swap loop: 'two pointers swap' is reverse-array (i<j: swap, i++ j--), 'reverse segments' is rotate-array's three-reversal ladder, 'in-place byte reversal' is reverse-content-of-file, and 'reverse in place trim; rev(all)' is reverse-words' whole-then-each-word ladder — the pattern joined to its recipe so the split+reverse twin and reverse-suffix tail steps of other problems cannot match. Verified against all 381 rows: matches exactly these four.
  {
    kind: 'flip',
    test: /two pointers swap|reverse segments|in-place byte reversal|reverse in place trim; rev\(all\)/,
  },
  // The three authored pattern phrases whose recipes are one start-sorted extend-or-emit sweep: merge (curr[0] <= last[1] extends last[1] = max), integer coverage (extend while start <= end+1, add end-start+1 per group), and the three-segment insert (copy before, absorb overlappers into x, copy the rest). Meeting-conflict, meeting-rooms, calendar and range-module problems never mutate an interval's bounds and are deliberately not matched.
  {
    kind: 'fuse',
    test: /sort-by-start interval sweep \+ merge|sort \+ merge coverage|three-segment interval insert/,
  },
  // Each phrase is one problem's own pattern for the two-heap boundary: a max-heap low half and min-heap high half kept within one in size for the stream median (compare-and-rebalance or push-low-then-hand-across), or the ranked prefix versus the pool for the ordinal rank tracker. Other 'two heaps' rows (meeting rooms III, stock price fluctuation, kth largest in stream) hold independent or single heaps with no boundary and do not match.
  {
    kind: 'seesaw',
    test: /balanced max-heap and min-heap|two heaps median|two heaps around the current ordinal rank/,
  },
  // The three segmentation-DP recipes: word break's reachability OR over dictionary cuts, word wrap's line-break DP over squared slack, and the bookcase's try-each-shelf-start min over the tallest book — each is dp[i] = best over every legal cut j of dp[j] (+) cost(j..i), the loop this game performs cut by cut. Verified against all 381 rows: matches exactly these three.
  {
    kind: 'seam',
    test: /dp reachability|dynamic programming over line breaks|try each shelf start/,
  },
  // The three authored pattern phrases whose core loop is push-operand / operator-pops-two-pushes-one / singleton answer: numeric evaluation, expression-tree construction, and the right-to-left prefix-to-postfix conversion. Shunting-yard (infix to postfix), the dual-stack infix calculators and the pop-one/push-one basic calculators do not carry these phrases and are not this game.
  {
    kind: 'postfix',
    test: /postfix evaluation stack|postfix stack to expression tree|reverse scan prefix stack/,
  },
  // A key hunted from the top-right corner of a row/column-sorted grid, retiring one full line per compare — the two prep-matrices searches and the leftmost-column 0/1 walk all run exactly this loop; no other cataloged problem's pattern or recipe names a staircase.
  {
    kind: 'stair',
    test: /staircase search|top-right staircase elimination|searches sorted matrix using staircase from top-right/,
  },
  // The two container recipes say 'move shorter side'; the rain-water recipe settles the lower side using maxL and maxR.
  { kind: 'walls', test: /move shorter side|with maxl and maxr; if height\[l\]/ },
  // The three word-search patterns: a marking DFS from every cell that prunes on the next letter (or trie child), tries four directions and restores — the walk Letter Trail drills key by key.
  {
    kind: 'trail',
    test: /backtracking grid search|trie-guided grid backtracking|backtracking word search/,
  },
  // Each phrase is one problem's full recipe line for the path-stack loop: push on descend, read the buffer at the destination or a leaf, pop on return. The three recipes are the three modes the engine runs (all simple paths, first path on a grid with persistent visited, every root-to-leaf path).
  {
    kind: 'delve',
    test: /dfs pushes onto path, snapshots at dest, then backtracks|append cell; dest -> true; else recurse; pop on failure|leaf -> copy path into out; always pop on return/,
  },
  // Each phrase is the full pattern line of a problem whose core loop is start-index take/skip recursion with an emitted answer set: subsets record at every call, combinations record at length k, combination sum II records at remainder 0 with the sorted over-budget break and the duplicate skip. Must be ordered before the family default (backtracking -> queens) so these leave N-Queens.
  {
    kind: 'choose',
    test: /subsets via start-index recursion|combinations 1\.\.n choose k|combination sum without reuse, skip duplicates/,
  },
  // Each phrase is one problem's authored pattern or recipe for rebuilding a tree in a fixed recursion order: plant the middle of a sorted range (array), inorder build consuming the list head (list), preorder rebuild through a shared index over a null-marked token stream (deserialize). Verified against all 381 rows: exactly these three match.
  {
    kind: 'plant',
    test: /mid divide bst|inorder simulation|preorder dfs with a shared index counter/,
  },
  // Full recipe/pattern phrases of the three nearest-smaller-stack problems: the histogram pass pops on a drop and settles width=i-stack.top-1, Maximal Rectangle runs that pass per matrix row (histogram DP), and Max Chunks II pops larger chunk maxima and re-pushes the largest. Each phrase hits exactly its own row across all 381 problems.
  {
    kind: 'valley',
    test: /on drop pop top|histogram dp \+ monotonic stack|merge chunks \(pop\) keeping the largest max/,
  },
  // bubble-sort's pattern is 'Adjacent-swap sorting'; insertion-sort and selection-sort are matched on their pattern name run into the first line of their recipe, because bare 'selection sort' also appears in interval-scheduling's 'greedy selection sort by end time'. Each phrase is the loop the ripple engine's matching mode drills: adjacent-pair verdicts sealed per pass, key carried left by adjacent shifts, running-minimum scan placed once per round.
  {
    kind: 'ripple',
    test: /adjacent-swap sorting|insertion sort take the next key|selection sort find the minimum/,
  },
  // Both are full verbatim recipe lines for the item-outer capacity sweep: 'sweep capacity right-to-left' is 0/1 Knapsack's once-only downward sweep, 'for each coin, unbounded add' is Coin Change II's coin-outer upward counting sweep. Neither phrase appears in any other problem (imp-59 min coins says 'each coin reaches back from a-c' and stays on forge).
  { kind: 'sack', test: /sweep capacity right-to-left|for each coin, unbounded add/ },
  // Each phrase is one problem's verbatim recipe for a single left-to-right pass that carries a tiny running state and makes exactly one update per cell: the cheapest buy behind the cursor and the best sale (stocks), the max/min product pair swapped on a negative (max product subarray), and the farthest reachable index (jump game). Verified against all 381 rows: exactly these three match.
  {
    kind: 'carry',
    test: /minp=min\(minp,p\); best=max\(best,p-minp\)|neg -> swap max\/min; curmax=max\(v,max\*v,min\*v\)|loop while i<=reach; reach=max\(reach,i\+nums\[i\]\)/,
  },
  // The two verbatim recipes of an in-place read/write compaction: r reads every slot, w writes only the keepers (non-zeros, then a zero fill; values that differ from the one before). Verified against all 381 rows: exactly these two match.
  {
    kind: 'compact',
    test: /if v!=0: nums\[w\]=v,w\+\+; then zero-fill from w|if nums\[i\]!=nums\[i-1\]: nums\[w\]=nums\[i\], w\+\+/,
  },
  // Merge Yard's intersection walk: pass over the smaller head, take a tie once and advance both (prep-arrays-find-intersection-of-two-sorted).
  { kind: 'merge', test: /advance the smaller value; on a match record one copy and advance both/ },
  // Dip & Flip's three phases are this recipe's three clauses: the dip from the right, its rightmost bigger successor, and the tail reversal (prep-arrays-next-permutation).
  {
    kind: 'permute',
    test: /i: first nums\[i\]<nums\[i\+1\]; j: rightmost >nums\[i\]; swap; reverse suffix/,
  },
  // Both Sides' two passes: write the left product into out[i], then multiply in the right product going back (prep-arrays-self-exclude-product).
  { kind: 'sides', test: /out\[i\]=prefix products; then \*= suffix going right-to-left/ },
  // Cooldown Frames: the max frequency and its tie count set the frame, and the task count can beat it (prep-arrays-task-scheduler).
  { kind: 'frames', test: /frame=\(maxf-1\)\*\(n\+1\)\+countmax/ },
  // Chain Gang's cycle mode also matches duplicate-number's index-successor cycle.
  { kind: 'chain', test: /floyd fast and slow pointers|floyd cycle/ },
  // Chain Gang's cycle mode: Floyd meeting then slow back to head (prep-linked-lists-detect-loop).
  { kind: 'chain', test: /meet -> slow=head/ },
  // Digit Mill's carry-column add in base 2 (prep-math-add-binary).
  { kind: 'digits', test: /binary string addition/ },
  // Digit Mill's carry-column add (prep-math-add-two-big-string-numbers).
  { kind: 'digits', test: /big integer string addition/ },
  // Digit Mill's carry-column add; the list is only the container (prep-linked-lists-add-two-numbers).
  { kind: 'digits', test: /sum=carry\+l1\+l2/ },
  // Horizon Sweep's open/close count with the end-before-start tie (prep-intervals-meeting-rooms-ii).
  { kind: 'horizon', test: /separate starts and ends/ },
  // Pivot Yard's Lomuto partition is quicksort's inner loop (quick-sort).
  { kind: 'pivot', test: /lomuto partition quicksort/ },
  // Skyline Stack's pop-the-short push-the-tall (prep-stacks-queues-buildings-with-an-ocean-view).
  { kind: 'skyline', test: /right-to-left max scan/ },
  // explicit-stack inorder walk emitted one node at a time — Canopy's inorder order (prep-trees-binary-search-tree-iterator).
  { kind: 'canopy', test: /controlled inorder/ },
  // Merge Yard's two-run merge (prep-linked-lists-merge-two-sorted-lists).
  { kind: 'merge', test: /merge two lists/ },
  // rounds of Merge Yard's two-run merge (prep-linked-lists-merge-k-sorted-lists).
  { kind: 'merge', test: /pairwise divide-and-conquer linked-list merge/ },
  // the merge step is the hand work (prep-linked-lists-sort-linked-list).
  { kind: 'merge', test: /merge sort list/ },
  // an inorder walk, misfiled under binary-search by its title (prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list).
  { kind: 'canopy', test: /inorder dfs \(first\/last tracking\)/ },
  // A table whose every cell is a local choice among three finished neighbours.
  // Narrow on purpose: a recurrence that reaches PAST those three is not this
  // game. Regular-expression matching reads dp[i][j-2] for `*`, and a 2-D
  // prefix sum is inclusion-exclusion rather than a choice, so neither belongs
  // here even though both fill a two-dimensional table.
  {
    kind: 'weave',
    test: /two-dimensional (edit|subsequence|grid)|edit[- ]distance|longest common subsequence|grid dp|grid path dynamic|unique paths|square-side|subsequence-count|maximal square|minimum path sum/,
  },
  // dp[l][r] filled in order of increasing span, never row-major.
  {
    kind: 'span',
    test: /interval dynamic programming|interval dp|palindromic subsequence|dp palindrome|min insertions to form|matrix chain/,
  },
  // A subset IS an integer — so a state that is not a subset does not qualify.
  // A base-3 state counts occupants per slot: adding is `+ 3^i`, not `| 1<<i`,
  // and none of the four identities this game drills holds on it.
  { kind: 'mask', test: /bitmask(?!.*base-3)/ },
  // Discovery time and low-link: the edge that is the only way in.
  { kind: 'faultline', test: /tarjan|critical connection|articulation point|low-link/ },
  // A fixed, tiny set of states and the transitions between them.
  { kind: 'turnstile', test: /state machine|\[2a\]\[3l\]|automaton|dp with \d+ states/ },
  // The search space is the answer; the loop body is a feasibility predicate.
  { kind: 'threshold', test: /binary search on (the )?answer/ },
  // Partition around a pivot, then recurse into one side only.
  { kind: 'pivot', test: /quickselect/ },
  // Turn spans into +1/-1 events and sweep once.
  { kind: 'horizon', test: /sweep line|difference array/ },
  // A deque holding only the candidates that can still win. Belt and braces:
  // the monotonic-deque family already maps here, but this also reads a deque
  // out of a problem's recipe when its pattern and summary never name one.
  { kind: 'glide', test: /monotonic (decreasing |increasing )?deque|max deque/ },
  // Enumerate both halves, sort one, join with a search.
  { kind: 'halves', test: /meet[- ]in[- ]the[- ]middle/ },
  { kind: 'digits', test: /chunk by 1000|three-digit chunks/ },
  { kind: 'press', test: /split \+ reverse|reverse the word list/ },
  // Not a new game: an index stack IS Bracket Bay, whatever family it sits in.
  { kind: 'brackets', test: /index stack/ },
];

/** What a problem tells us about the algorithm it actually runs. */
export interface ProblemArcadeRoutingSource {
  id?: string | undefined;
  pattern?: string | undefined;
  recipe?: string | undefined;
  title?: string | undefined;
}

// A Design game is selected only when its actual level objective rehearses that problem's move.
const DESIGN_ARCADE_ENGINE_BY_ID: Readonly<Record<string, ProblemArcadeEngineKind | null>> = {
  'lru-cache-core': 'splice',
  'prep-design-amount-of-new-area-painted-each-day': 'design-lab',
  'prep-design-design-an-expression-tree-with-evaluate-function': 'postfix',
  'prep-design-design-in-memory-file-system': 'design-lab',
  'prep-design-design-parking-system': 'design-lab',
  'prep-design-design-tic-tac-toe': 'design-lab',
  'prep-design-detect-squares': 'design-lab',
  'prep-design-dictionary-and-spell': 'design-lab',
  'prep-design-dot-product-of-two-sparse-vectors': 'design-lab',
  'prep-design-exclusive-time-of-functions': 'design-lab',
  'prep-design-find-median-from-data-stream': 'seesaw',
  'prep-design-find-servers-that-handled-most-number-of-requests': 'design-lab',
  'prep-design-guess-the-word': 'design-lab',
  'prep-design-insert-delete-getrandom-o1': 'design-lab',
  'prep-design-load-balancer': 'design-lab',
  'prep-design-log-analyzer': 'design-lab',
  'prep-design-logger-rate-limiter': 'design-lab',
  'prep-design-lru-cache': 'splice',
  'prep-design-meeting-rooms-iii': 'design-lab',
  'prep-design-my-calendar-i': 'design-lab',
  'prep-design-phone-directory': 'design-lab',
  'prep-design-random-pick-index': 'design-lab',
  'prep-design-random-pick-with-weight': 'verge',
  'prep-design-range-module': 'design-lab',
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': 'design-lab',
  'prep-design-rle-iterator': 'design-lab',
  'prep-design-sequentially-ordinal-rank-tracker': 'seesaw',
  'prep-design-snapshot-array': 'verge',
  'prep-design-stock-price-fluctuation': 'design-lab',
  'prep-design-tiny-url': 'design-lab',
  'prep-design-version-control-snapshot': 'design-lab',
};

export const PROBLEM_ARCADE_UNMATCHED_DESIGN_IDS = Object.entries(DESIGN_ARCADE_ENGINE_BY_ID)
  .filter(([id, engine]) => id.startsWith('prep-design-') && engine === null)
  .map(([id]) => id);

export const PROBLEM_ARCADE_UNMATCHED_ALGORITHM_IDS = [
  'imp-0-01-bfs-shortest-reach',
  'imp-0-03-find-shortest-path-with-bfs',
  'imp-0-04-graph-traversal',
  'imp-0-05-has-path-from-source-to-destination',
  'imp-0-07-shortest-distance-from-all-buildings',
  'imp-10-word-ladder',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
  'imp-12-shortest-path-in-binary-matrix',
  'imp-16-detonate-the-maximum-bombs',
  'imp-22-find-degree-of-vertex',
  'imp-24-number-of-islands',
  'imp-3-remove-invalid-parentheses',
  'imp-30-decode-numbers',
  'imp-31-expression-add-operators',
  'imp-33-strobogrammatic-number-ii',
  'imp-34-generate-parentheses',
  'imp-38-nested-list-weight-sum',
  'imp-39-different-ways-to-add-parentheses',
  'imp-40-restore-ip-addresses',
  'imp-41-permutations',
  'imp-43-permutations',
  'imp-45-word-search-ii',
  'imp-46-search-in-rotated-sorted-array',
  'imp-53-find-first-and-last-position-of-element-in-sorte',
  'imp-54-find-peak-element',
  'imp-56-squares-of-a-sorted-array',
  'imp-66-longest-increasing-subsequence',
  'imp-7-is-graph-bipartite',
  'imp-80-race-car',
  'prep-hash-maps-find-k-closest-to-center',
  'prep-hash-maps-find-top-k-tweet-words-in-last',
  'prep-hash-maps-sort-pairs',
  'prep-intervals-distance-of-nearest-stores',
  'prep-intervals-draw-skyline',
  'prep-intervals-is-overlapped',
  'prep-intervals-is-square',
  'prep-intervals-schedule-meetings',
  'prep-intervals-weighted-job-scheduler',
  'prep-linked-lists-find-intersection-of-two-lists',
  'prep-math-is-strobogrammatic-number',
  'prep-math-square-root',
  'prep-matrices-battleships-in-a-board',
  'prep-matrices-check-if-word-can-be-placed-in-crossword',
  'prep-matrices-fill-rows-and-columns-with-1s',
  'prep-matrices-longest-line-of-consecutive-one-in-matrix',
  'prep-matrices-max-region',
  'prep-matrices-min-distance-of-meeting-point',
  'prep-matrices-nearest-bikes',
  'prep-matrices-remove-all-ones-with-row-and-column-flips',
  'prep-matrices-rotate-matrix-by-90-degrees',
  'prep-prefix-sum-continuous-subarray-sum',
  'prep-prefix-sum-subarray-sum-equals-k',
  'prep-sorting-3sum',
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
  'prep-sorting-sort-integers-by-the-power-value',
  'prep-sorting-the-number-of-weak-characters-in-the-game',
  'prep-stacks-queues-basic-calculator',
  'prep-stacks-queues-calculate-infix',
  'prep-stacks-queues-decode-string',
  'prep-stacks-queues-find-moving-average-in-sliding',
  'prep-stacks-queues-implement-queue-with-max',
  'prep-stacks-queues-implement-stack-with-min',
  'prep-stacks-queues-infix-to-postfix',
  'prep-stacks-queues-simplify-path',
  'prep-strings-is-palindrome',
  'prep-strings-shortest-way-to-form-string',
  'prep-strings-swap-adjacent-in-lr-string',
  'prep-streams-io-add-spaces-around-parentheses-in',
  'prep-streams-io-binary-tree-in-order-iterator',
  'prep-streams-io-check-palindrome-in-stream',
  'prep-streams-io-clean-directories-recursively',
  'prep-streams-io-count-words-in-file',
  'prep-streams-io-file-line-iterator',
  'prep-streams-io-find-files-size-larger-than-5m',
  'prep-streams-io-find-kth-largest-in-stream',
  'prep-streams-io-merge-k-sorted-streams-in-one',
  'prep-streams-io-rate-limiter-iterator',
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
  'prep-tries-find-distinct-palindromic-sub',
  'prep-tries-longest-repeated-substring',
] as const;
const PROBLEM_ARCADE_UNMATCHED_ALGORITHMS = new Set<string>(PROBLEM_ARCADE_UNMATCHED_ALGORITHM_IDS);

export function problemArcadeEngineForFamily(
  family: ProblemDojoTrainingFamily | null | undefined,
): ProblemArcadeEngineKind | undefined {
  return family ? PROBLEM_ARCADE_ENGINE_BY_FAMILY[family] : undefined;
}

/**
 * The problem's game: its named technique when one of the rules recognises it,
 * and its family's game otherwise.
 */
export function problemArcadeEngineFor(
  source: ProblemArcadeRoutingSource,
  family: ProblemDojoTrainingFamily | null | undefined,
): ProblemArcadeEngineKind | undefined {
  if (source.id === 'lru-cache-core' || source.id?.startsWith('prep-design-')) {
    return DESIGN_ARCADE_ENGINE_BY_ID[source.id] ?? undefined;
  }
  if (source.id?.startsWith('prep-database-')) return undefined;
  if (source.id && PROBLEM_ARCADE_UNMATCHED_ALGORITHMS.has(source.id)) return undefined;
  const haystack =
    `${source.pattern ?? ''} ${source.recipe ?? ''} ${source.title ?? ''}`.toLowerCase();
  const rule = PROBLEM_ARCADE_ENGINE_RULES.find((entry) => entry.test.test(haystack));
  return rule ? rule.kind : problemArcadeEngineForFamily(family);
}

/** Every per-problem arcade instance runs the same five-level ladder. */
const PROBLEM_ARCADE_LEVEL_COUNT = 5;

export const PROBLEM_ARCADE_LEVEL_IDS: readonly string[] = Array.from(
  { length: PROBLEM_ARCADE_LEVEL_COUNT },
  (_, index) => `arcade-${index + 1}`,
);
