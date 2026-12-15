import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical tree memory records — part B: the BST orchard and the ancestry court.
 *
 * Arrays and DP each own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) that the Scene Book adapts; graphs, stacks & queues and
 * linked lists are authored directly in Scene Book shape. Trees had neither —
 * every card the app showed was synthesized by `buildDataStructureMemoryHub.ts`
 * out of `problemBriefs.ts`, and "During <Pattern>, preserve this rule: …" is
 * not a sentence anyone recalls with a null child in hand. These records are
 * hand-authored and are the canonical source: the memory hub, the Scene Book,
 * and any future `memorize-tree` palace should read from here rather than
 * restate an invariant, because two copies of an invariant is one copy too many.
 *
 * Families keep the manifest's `memory-hub-trees` grouping, because both of
 * these already group by mechanism rather than by label:
 * `tree-bst-orchard` — everything that leans on the ordered in-order sequence;
 * `tree-ancestry-court` — everything answered by where two descents fork.
 *
 * Several problems come in binary and n-ary pairs. Their records deliberately
 * diverge on the detail that actually differs — one child pair versus a child
 * list — since that is the only place a solution written for one breaks on the
 * other: `left ?? right` has no meaning over k children, and an n-ary leaf
 * carries an empty child list rather than two null pointers.
 *
 * Ids are catalog item ids; every one currently has a matching plugin id, so
 * `studioItemId` repeats the id rather than redirecting anywhere.
 */
const TREE_SCENE_PROBLEMS_B = [
  {
    id: 'prep-trees-find-kth-largest-in-bst',
    family: 'tree-bst-orchard',
    title: 'Find Kth largest in BST',
    invariant:
      'A right-node-left walk emits the values in strictly descending order, so at the moment the countdown reaches zero the node being visited is the kth largest and every node still unvisited is smaller than it.',
    steps: [
      'Recurse into the right child first, so the largest value is visited first.',
      'On visiting a node, decrement k; when k hits 0, record that node as the answer.',
      'Recurse into the left child only while the answer is still unfound.',
    ],
    mnemonic: 'Right first is descending — count k down, never up.',
    pitfall:
      'Running a plain in-order walk and taking the kth visit — that is the kth SMALLEST; the kth largest needs the mirrored right-node-left order, or a full count of the nodes first so you can ask for the (n − k + 1)th.',
    edgeCases: [
      'k = 1 is the maximum, the node reached by following right children until there is no right child.',
      'k equal to the node count is the minimum; k larger than the node count has no answer, which is a contract to state rather than a null to return by accident.',
      'The early exit is what makes this O(h + k); without it a large tree is fully traversed for k = 1.',
      'A right-skewed tree makes the recursion depth n, so the "O(h)" stack claim is O(n) in the worst case.',
    ],
    timeComplexity: 'O(h + k) with the early exit, O(n) worst case',
    spaceComplexity: 'O(h) for the recursion stack',
    studioItemId: 'prep-trees-find-kth-largest-in-bst',
  },
  {
    id: 'prep-trees-inorder-successor-in-bst',
    family: 'tree-bst-orchard',
    title: 'Inorder Successor in BST',
    invariant:
      'candidate always holds the smallest value seen so far that is strictly greater than p’s, so when the walk falls off the bottom of the tree that candidate is exactly p’s in-order successor.',
    steps: [
      'Start curr = root with candidate = null.',
      'When p.val < curr.val, record curr as the new candidate and go left; otherwise go right and record nothing.',
      'Return candidate once curr becomes null — null itself when no left turn was ever taken.',
    ],
    mnemonic: 'Only a left turn earns a candidate; a right turn earns nothing.',
    pitfall:
      'Returning the last node the walk visited instead of the last node it turned LEFT from — when p has no right subtree the walk ends on p itself, so p = 14 in [20,8,22,4,12,null,null,null,null,10,14] reports 14 instead of 20, and the maximum reports itself instead of null.',
    edgeCases: [
      'p is the maximum (the rightmost node): every step is a right turn, no candidate is ever set, and the answer is null.',
      'p has a right subtree: the successor is that subtree’s leftmost node, which this walk reaches without a special case.',
      'The comparison must be strict — with p.val ≤ curr.val, p records itself as its own successor.',
      'With duplicate keys the strict walk returns the next larger value and skips equal keys; if an equal key that follows p in order must count, use the identity-based in-order scan.',
    ],
    timeComplexity: 'O(h)',
    spaceComplexity: 'O(1) — the walk is iterative',
    studioItemId: 'prep-trees-inorder-successor-in-bst',
  },
  {
    id: 'prep-trees-is-bst',
    family: 'tree-bst-orchard',
    title: 'Is BST',
    invariant:
      'Every node must sit strictly inside the open window (lo, hi) it inherited, where the window narrows on each descent — left keeps lo and takes hi = node.val, right keeps hi and takes lo = node.val.',
    steps: [
      'Call the root with the widest possible window, (−∞, +∞).',
      'Reject immediately when node.val is not strictly inside its own window.',
      'Recurse left with (lo, node.val) and right with (node.val, hi); a null subtree is valid.',
    ],
    mnemonic: 'A node must sit on the correct side of its parent and of every ancestor above it.',
    pitfall:
      'Checking each node only against its two children — that local test passes [5,3,8,1,6] even though the 6 sits inside 5’s LEFT subtree, and only the inherited upper bound of 5 catches it.',
    edgeCases: [
      'An empty tree and a single node are both valid BSTs.',
      'Duplicates are a contract decision: strict bounds reject equal values, so decide whether they belong left, right, or nowhere before coding.',
      'Values at the integer extremes make ±∞ sentinels wrong — carry nullable bounds (or the ancestor nodes) instead of numbers.',
      'A fully skewed chain can still be a valid BST (1 → 2 → 3 down right links); it costs O(n) recursion depth, but depth is not evidence of a violation.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-is-bst',
  },
  {
    id: 'prep-trees-recover-binary-search-tree',
    family: 'tree-bst-orchard',
    title: 'Recover Binary Search Tree',
    invariant:
      'The in-order sequence of a correct BST is strictly increasing, so the two swapped nodes are pinned by its descents: the FIRST descent names the larger offender (the earlier node) and the LAST descent names the smaller one (the later node).',
    steps: [
      'Walk in order with prev holding the previously visited node.',
      'On prev.val > node.val, set first = prev only if first is still unset, and set second = node every time.',
      'After the walk, swap first.val and second.val — the structure is never relinked.',
    ],
    mnemonic: 'First inversion names the high node; the last inversion names the low one.',
    pitfall:
      'Stopping at the first inversion, or letting the second inversion overwrite `first` — a distant swap makes TWO inversions, and the offenders are the first one’s prev and the last one’s node (1 6 3 4 5 2 7 must swap 6 and 2, not 6 and 3). An adjacent swap makes only one, so set `second` on that same comparison.',
    edgeCases: [
      'Adjacent swap: one inversion, so second must be assigned on that same comparison rather than waiting for a later one.',
      'Distant swap: exactly two inversions, and it is the first prev and the last node that are wrong, not the pair from either single inversion.',
      'prev starts null, so the leftmost node can never trigger a comparison — guard the very first visit.',
      'Swapping values rather than nodes leaves every child pointer intact, which is what keeps the fix O(1) beyond the walk.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h), or O(1) with a Morris in-order walk',
    studioItemId: 'prep-trees-recover-binary-search-tree',
  },
  {
    id: 'prep-trees-count-good-nodes-in-binary-tree',
    family: 'tree-ancestry-court',
    title: 'Count Good Nodes in Binary Tree',
    invariant:
      'maxSoFar is the maximum value on the root-to-node path down to but not including the node itself, so the node is good exactly when node.val ≥ maxSoFar — and the value handed to each child is max(maxSoFar, node.val).',
    steps: [
      'Descend from the root with maxSoFar seeded from the root (or from −∞).',
      'Count the node when node.val ≥ maxSoFar.',
      'Recurse into both children passing max(maxSoFar, node.val) down as a parameter.',
    ],
    mnemonic: 'Good means never overshadowed by an ancestor.',
    pitfall:
      'Keeping maxSoFar in one shared mutable variable instead of passing it down — a tall left branch’s maximum then leaks sideways into the right branch and suppresses good nodes that no ancestor of theirs ever shadowed.',
    edgeCases: [
      'The root is always good, whatever its value.',
      'Ties count: the test is ≥, not >, so a node equal to its running maximum still passes and [3,3] answers 2.',
      'Values can be negative, so the seed must be the root or −∞, never 0.',
      'A null child contributes 0 and must return before anything is compared — it is not a node with an implicit value.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-count-good-nodes-in-binary-tree',
  },
  {
    id: 'prep-trees-find-distance-of-two-nodes',
    family: 'tree-ancestry-court',
    title: 'Find distance of two nodes (binary tree)',
    invariant:
      'The single path between two nodes in a tree passes through their LCA exactly once, so the distance is depth(p) + depth(q) measured DOWNWARD from that LCA — the shared root-to-LCA prefix is on neither node’s side of the fork.',
    steps: [
      'Find the LCA of p and q with the post-order "both sides non-null" return.',
      'From the LCA, search for p and return its level; do the same for q.',
      'Add the two levels — that sum is the distance.',
    ],
    mnemonic: 'Climb to the fork, then count down both arms.',
    pitfall:
      'Adding the depths measured from the ROOT — that counts the root-to-LCA prefix twice, so two siblings deep in the tree report roughly twice their depth instead of 2 (the root-based formula needs the extra − 2 × depth(LCA)).',
    edgeCases: [
      'p equal to q gives distance 0, and the LCA is that node.',
      'One node being an ancestor of the other makes the LCA that node, so one of the two downward levels is 0.',
      'The level search must report "not found" as −1, not 0, or a missing node reads as a hit sitting on the LCA itself.',
      'A node absent from the tree has no answer at all — decide that contract rather than returning a half-measured depth.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-find-distance-of-two-nodes',
  },
  {
    id: 'prep-trees-nary-tree-distance-of-two-nodes',
    family: 'tree-ancestry-court',
    title: 'Find distance of two nodes (n-ary tree)',
    invariant:
      'The fork rule is unchanged, but a "level" here is one hop into ANY entry of a child list rather than a step left or right, so the distance is hops(LCA → a) + hops(LCA → b) counted over the child lists.',
    steps: [
      'Find the LCA by counting, at each node, how many of its children report a hit — two or more makes that node the fork.',
      'Run a BFS rooted at the LCA that expands each node’s whole child list, and record the level at which a is dequeued.',
      'Repeat for b and add the two levels.',
    ],
    mnemonic: 'Fan out over the whole litter; two ladders down from the fork.',
    pitfall:
      'Carrying the binary habit of "recurse if left is not null, recurse if right is not null" — an n-ary leaf holds an EMPTY child list, not two null pointers, so the loop must be driven by the list’s length and a nil entry inside it is a data bug, not a missing child.',
    edgeCases: [
      'a equal to b gives 0, and the LCA is that node.',
      'One node being an ancestor of the other makes its ladder length 0 and the other the full drop.',
      'A node with exactly one child can never collect two hits, so unless it is a target itself it only passes that child’s hit upward.',
      'Leaves are the base case by virtue of an empty child list — there is no null child to test for.',
    ],
    timeComplexity: 'O(n) — each node is visited a constant number of times',
    spaceComplexity: 'O(n) for the BFS frontier, O(h) for the LCA recursion',
    studioItemId: 'prep-trees-nary-tree-distance-of-two-nodes',
  },
  {
    id: 'prep-trees-nary-tree-lowest-common-ancestor',
    family: 'tree-ancestry-court',
    title: 'Find lowest common ancestor (n-ary tree)',
    invariant:
      'A node that is itself a target answers with itself at once — the other target is either below it (so it is the LCA) or elsewhere. Any other node is the LCA exactly when two different children report a hit, so it must hear its entire child list before answering.',
    steps: [
      'If this node is a or b, return it immediately without searching below.',
      'Otherwise recurse into every child, counting the non-null answers and remembering the last one.',
      'Return this node when the count is ≥ 2; otherwise return the single hit that came back, or null when there was none.',
    ],
    mnemonic: 'Two hits in the litter means you are the fork.',
    pitfall:
      'Returning as soon as one child reports a hit — with the targets under the 2nd and 5th children, the scan stops at the 2nd and hands up that child’s hit (p itself) instead of this node, so the true fork is never named.',
    edgeCases: [
      'One target being an ancestor of the other: that target returns itself without searching below, no node above it collects a second hit, and it is the answer.',
      'A node with a single child is never a two-hit fork; it is the answer only when it is a target itself, otherwise it relays whatever that child returned.',
      'A leaf has an empty child list and can only answer by being a target itself.',
      'If a target may be absent, a lone hit propagates all the way to the root and would be returned as an LCA — presence must be guaranteed or verified separately.',
    ],
    timeComplexity: 'O(n) over all nodes and child-list entries',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-nary-tree-lowest-common-ancestor',
  },
  {
    id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree',
    family: 'tree-ancestry-court',
    title: 'Lowest Common Ancestor of a Binary Tree',
    invariant:
      'Each call returns null when its subtree holds neither p nor q, that target when it holds exactly one, and their lowest common ancestor when it holds both — so a node whose left and right calls BOTH come back non-null is the answer, and a node with exactly one is merely relaying it upward.',
    steps: [
      'Return the node itself when it is null, p, or q.',
      'Recurse into both children.',
      'Return this node when both results are non-null; otherwise return whichever result is non-null.',
    ],
    mnemonic: 'Both hands full means you are the fork; one hand full means pass it up.',
    pitfall:
      'Letting a node that is p or q hand up what its subtree returned instead of itself — when q lies below p, that subtree reports q, so the ancestor case answers q instead of p. Returning a matched node before its child calls rules this out.',
    edgeCases: [
      'p an ancestor of q answers p, produced by the early return and not by the both-sides rule.',
      'p equal to q answers that node.',
      'A null node returns null, which is the base case every leaf’s two children rely on.',
      'Nodes are matched by identity, not by value — values may repeat, and a value comparison silently answers about a different node.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-lowest-common-ancestor-of-a-binary-tree',
  },
  {
    id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
    family: 'tree-ancestry-court',
    title: 'Lowest Common Ancestor of a Binary Tree III',
    invariant:
      'Walker a follows p’s path to the root and then q’s, walker b follows q’s and then p’s: both walks are equally long and end on the same stretch from the LCA up to the root, so the walkers stay level and first coincide at the LCA.',
    steps: [
      'Set a = p and b = q.',
      'Each turn: a = a.parent, but when a is null send it to q instead; do the mirrored thing for b.',
      'Stop when a === b — that node is the LCA.',
    ],
    mnemonic: 'Swap tracks at the root; equal mileage lands on the fork.',
    pitfall:
      'Sending walker a back to its OWN start while b correctly swaps to p — the two walks lose their equal length, so for p = 7 and q = 6 the walkers circle p’s line forever, one stop apart, and the loop never ends.',
    edgeCases: [
      'p an ancestor of q still needs the track swap — p = 5 and q = 4 meet at 5 only on the fifth step; just p === q returns before any climb.',
      'Equal-depth nodes meet without either walker ever switching tracks, so they are the wrong pair to test with.',
      'A null parent at the root is the switch signal, not a stop signal — stopping there fails every pair at different depths, because the shallower walker reaches null before the two can meet.',
      'Comparison is node identity: two distinct nodes holding the same value are not a meeting.',
    ],
    timeComplexity: 'O(depth(p) + depth(q)), bounded by O(h)',
    spaceComplexity: 'O(1)',
    studioItemId: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
  },
  {
    id: 'prep-trees-path-sum-to-k',
    family: 'tree-ancestry-court',
    title: 'Path sum to K',
    invariant:
      'counts holds the prefix sums of the CURRENT root-to-node path, plus the seeded empty prefix 0, and nothing from finished branches — so counts[runningSum − k] is exactly the number of downward paths of sum k that end at this node.',
    steps: [
      'Seed counts[0] = 1 and descend with runningSum accumulating node values.',
      'At each node add counts[runningSum − k] to the answer, then increment counts[runningSum].',
      'Decrement counts[runningSum] again as the call returns, before unwinding to the parent.',
    ],
    mnemonic: 'Prefix sums, but the array is the path you are standing on — undo on the way out.',
    pitfall:
      'Skipping the decrement on the way back up — prefixes from a finished left branch stay in the map and manufacture paths that jump sideways between siblings, which are not downward paths at all and which a straight-line prefix-sum intuition gives no warning about.',
    edgeCases: [
      'counts[0] = 1 is what lets a path starting at the root itself be counted; without it every such path is missed.',
      'Negative values (and k = 0) let the same running sum recur on one path, so counts must be a multiset — a set of seen sums undercounts.',
      'Paths run strictly parent-to-child; a route that bends upward through an ancestor is not an answer even though its values sum to k.',
      'A null child must return before touching the map, or it registers a phantom prefix.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity:
      'O(n) for the map, which keeps a key for every prefix sum it has seen, plus O(h) for the recursion stack',
    studioItemId: 'prep-trees-path-sum-to-k',
  },
  {
    id: 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
    family: 'tree-ancestry-court',
    title: 'Step-By-Step Directions From a Binary Tree Node to Another',
    invariant:
      'The only route between two nodes climbs to their LCA and then descends, so once the two root paths share a common prefix that prefix is exactly the road to the LCA — every start step left over becomes a "U", and every destination step left over is copied unchanged.',
    steps: [
      'DFS from the root building the root-to-start path and the root-to-destination path as strings of "L" and "R".',
      'Strip the longest common prefix from both — what it removes is the shared climb to the LCA.',
      'Emit "U" once per remaining start step, then append the remaining destination steps verbatim.',
    ],
    mnemonic: 'Cancel the shared prefix: the rest of yours turns to U, the rest of theirs stays.',
    pitfall:
      'Not popping the direction character when the DFS backtracks out of a subtree that did not contain the target — the path string then carries dead ends, and the "route" walks through branches the answer never touches.',
    edgeCases: [
      'Start an ancestor of destination: the common prefix consumes the whole start path, so the answer is pure descent with no "U".',
      'Destination an ancestor of start: nothing of the destination path survives, so the answer is all "U".',
      'Start equal to destination is the empty string, not a single step.',
      'The problem guarantees distinct values, which is the only reason a value-based DFS is legal here; with duplicates the search must key on node identity.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the two root paths',
    studioItemId: 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  TREE_SCENE_PROBLEMS_B.map((problem) => [problem.id, problem]),
);

export function requireTreeProblemB(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book trees (part B) problem is missing: ${id}`);
  return problem;
}
