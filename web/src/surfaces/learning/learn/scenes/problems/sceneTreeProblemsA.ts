import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical tree memory records, volume A: the traversal and level families.
 *
 * Arrays and DP each own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) that the Scene Book adapts; graphs, stacks & queues and
 * linked lists are authored directly in Scene Book shape
 * (`sceneGraphProblems.ts`, `sceneStackQueueProblems.ts`,
 * `sceneLinkedListProblems.ts`). Trees had neither — the only text in the app
 * was whatever `buildDataStructureMemoryHub.ts` synthesized from
 * `problemBriefs.ts`, and "During <Pattern>, preserve this rule: …" is not a
 * sentence anyone recalls with a recursion half-written. These records are
 * hand-authored and are the canonical source: the memory hub, the Scene Book,
 * and any future `memorize-tree` palace should read from here rather than
 * restate an invariant, because two copies of an invariant is one copy too many.
 * The hand-written `tree-traversals` override that already lived in
 * `dataStructureMemoryCardManifest.ts` (choose the order, move only the visit
 * line, dry-run a one-node and a skewed tree) is folded into its steps here
 * rather than dropped.
 *
 * Families follow `memory-hub-trees`: `tree-traversal-trails` (the order in
 * which single nodes come out — depth-first, column-indexed, or path-shaped)
 * and `tree-level-balcony` (problems whose unit of work is a whole level).
 * `trie` is listed under the traversal family in the manifest but belongs to the
 * tries volume, so it is authored there, not here.
 *
 * Several problems arrive as binary/n-ary or BFS/DFS pairs. Their invariants are
 * written to differ in the thing that actually differs — one child pair versus
 * an ordered child list, a frozen level size versus a depth watermark — because
 * a pair whose cards read the same teaches that the pair does not matter.
 *
 * Ids are catalog item ids; every one of them currently has a `pluginId` equal
 * to its id, so each `studioItemId` restates the id rather than redirecting it.
 */
const TREE_SCENE_PROBLEMS_A = [
  {
    id: 'tree-traversals',
    family: 'tree-traversal-trails',
    title: 'Tree traversals (pre, in, post, level)',
    invariant:
      'All three depth-first orders follow exactly the same edges in the same sequence — only the moment a node records itself, before its two child calls, between them, or after them, changes — while level order is the one shape that abandons the call stack for a queue.',
    steps: [
      'Pick the order before writing a line: preorder, inorder, postorder, or level order.',
      'For the depth-first three, keep the recursion identical (left, then right) and move only the visit line — before the calls, between them, or after them.',
      'For level order, seed a queue with the root (none for an empty tree), then dequeue a node, record it, and enqueue its non-null children, left then right.',
    ],
    mnemonic: 'Same walk, three visit slots; level order trades the stack for a queue.',
    pitfall:
      'Recursing without a null base case — the first absent child dereferences null, so any tree with a missing child crashes, not just the empty tree.',
    edgeCases: [
      'An empty tree yields an empty sequence in all four orders.',
      'A single node yields the same one-element sequence in all four orders, so it cannot tell you which one you implemented.',
      'A left-skewed chain separates preorder (top-down) from inorder (bottom-up), but postorder also reads it bottom-up and level order top-down; [1,2,3,4], a root with two children whose left child has its own, gives four different orders.',
      'Inorder on a BST comes out sorted ([4,2,6,1,3,5,7] gives 1 to 7), a quick check that the visit line sits between the calls; on a non-BST it need not be sorted.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h) for the recursion stack; O(width) for the level-order queue',
    studioItemId: 'tree-traversals',
  },
  {
    id: 'prep-trees-binary-tree-traversal-iteratively',
    family: 'tree-traversal-trails',
    title: 'Binary tree inorder traversal, iteratively',
    invariant:
      'Every node on the stack is still waiting on its left subtree — the nodes above it and cur all lie there — with its own value and right subtree untouched; once cur is null the top’s left side is done, so popping it and speaking is safe.',
    steps: [
      'While cur is non-null, push cur and move cur = cur.left — this stacks the whole left spine.',
      'When cur is null, pop, emit the popped value, and set cur = popped.right.',
      'Repeat while cur is non-null or the stack is non-empty.',
    ],
    mnemonic: 'Dive left pushing, pop to speak, step right once.',
    pitfall:
      'Looping on a non-empty stack alone — right after a pop steps into a right subtree the stack can be empty while cur is not, so the remaining subtree is dropped; the condition must be (cur !== null || stack is non-empty).',
    edgeCases: [
      'An empty tree emits nothing, which requires the loop condition to be tested before the first push.',
      'A right-skewed tree never holds more than one node on the stack; a left-skewed tree holds all n — that is the O(h) bound doing its job.',
      'Emitting on push instead of on pop turns this into preorder: same stack, one moved line.',
      'A node with no right child pushes nothing after its pop and hands the next value straight back to its ancestor.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-binary-tree-traversal-iteratively',
  },
  {
    id: 'prep-trees-binary-search-tree-iterator',
    family: 'tree-traversal-trails',
    title: 'Binary Search Tree Iterator',
    invariant:
      'The stack holds the next node on top and, beneath it, exactly its ancestors whose values are still unspoken, so its top is always the next node in inorder — the iterator is a paused inorder traversal, not a precomputed list.',
    steps: [
      'pushLeft(node): push node and then every left child down the spine.',
      'Construct with pushLeft(root); hasNext() is simply "the stack is non-empty".',
      'next(): pop the top, call pushLeft(top.right), and return the popped value.',
    ],
    mnemonic: 'The stack is a left spine; every pop opens the next spine to its right.',
    pitfall:
      'Popping without then pushing the left spine of the popped node’s right subtree — the entire right half of the tree is never emitted, and on a left-leaning test the truncated output is still sorted, so it looks right.',
    edgeCases: [
      'An empty tree makes hasNext() false before next() is ever called.',
      'A left-skewed tree puts all n nodes on the stack during construction — that is the worst case the O(h) bound describes.',
      'A right-skewed tree keeps the stack at one node, so it cannot expose a broken pushLeft.',
      'Calling next() past the end is a contract decision to state, not a crash to discover.',
    ],
    timeComplexity: 'O(1) amortized per next(); O(h) to construct',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-binary-search-tree-iterator',
  },
  {
    id: 'prep-trees-nary-tree-traversal-iteratively',
    family: 'tree-traversal-trails',
    title: 'N-ary tree traversal, iteratively',
    invariant:
      'A node’s children are pushed as one whole group in reverse, so the stack top is always the leftmost unvisited child — with no fixed arity there is no "push right, then left", only "push the list backwards".',
    steps: [
      'Preorder: pop, emit the value, then push the node’s children in reverse list order.',
      'Postorder: pop, prepend the value to the output, then push the children in forward list order.',
      'Stop when the stack empties; a node with an empty child list simply pushes nothing.',
    ],
    mnemonic:
      'Preorder pushes the children backwards; postorder pushes them forwards and writes the answer backwards.',
    pitfall:
      'Pushing children in forward order for a preorder walk — the youngest child comes off first, so the output is a mirrored preorder that is still correct at the root and wrong inside every sibling group.',
    edgeCases: [
      'There is no null child here, only an empty children list — the binary null guard has no counterpart.',
      'A node with exactly one child behaves like a linked-list step and cannot distinguish the two push orders.',
      'Postorder by prepending is O(1) per node only if the container supports it; otherwise append and reverse once at the end.',
      'A missing root returns an empty list before the stack is seeded.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) — one node may push its entire child list at once',
    studioItemId: 'prep-trees-nary-tree-traversal-iteratively',
  },
  {
    id: 'prep-trees-nary-tree-monarchy-succession',
    family: 'tree-traversal-trails',
    title: 'N-ary tree monarchy succession',
    invariant:
      'The line of succession is the preorder walk of the family tree: a person is followed by their entire line of descent before any younger sibling of theirs appears.',
    steps: [
      'Parse each "parent child child …" line into a map from name to its ordered children.',
      'Take the parent named on the first line as the monarch — everyone else appears as someone’s child.',
      'Run an iterative preorder from that root, pushing each person’s heirs in reverse so the eldest comes off the stack first.',
    ],
    mnemonic: 'The eldest’s whole line first; push the heirs in reverse so the eldest sits on top.',
    pitfall:
      'Walking the family level by level instead of in preorder — for "king alice bob / alice carol dave" that yields king, alice, bob, carol, dave, which is a plausible-looking ordering and the wrong one (bob inherits only after alice’s descendants).',
    edgeCases: [
      'A person with no line of their own has no children and simply ends that branch.',
      'Only the first line’s position matters: it names the monarch, and the other lines may come in any order because the walk follows the map, not the input.',
      'Child order within a line is birth order and is part of the answer — never sort it.',
      'A name appearing as a child twice is malformed input, and nothing in the walk detects it.',
    ],
    timeComplexity: 'O(n) over the names, after an O(input) parse',
    spaceComplexity: 'O(n) for the map and the stack',
    studioItemId: 'prep-trees-nary-tree-monarchy-succession',
  },
  {
    id: 'prep-trees-print-all-root-to-leaf-paths',
    family: 'tree-traversal-trails',
    title: 'Print all root-to-leaf paths',
    invariant:
      'The path buffer always holds exactly the nodes on the root-to-current chain, which stays true only because every push is undone on the way back out.',
    steps: [
      'Push node.val on entry.',
      'At a leaf — both children null — copy the buffer into the output; a copy, never the buffer itself.',
      'Recurse into each existing child, then pop before returning.',
    ],
    mnemonic: 'Push on the way in, copy at the leaf, pop on the way out.',
    pitfall:
      'Storing the buffer itself rather than a copy — every recorded path aliases the same array, so after the pops unwind the output is N identical (usually empty) paths.',
    edgeCases: [
      'A node with exactly one child is not a leaf; testing only "left is null" emits a truncated half-path.',
      'An empty tree produces no paths at all, not one empty path.',
      'A single node is itself a complete root-to-leaf path.',
      'The pop has to run on every return route, including any early return added later.',
    ],
    timeComplexity: 'O(n · h) — each of up to n/2 leaves copies a path of length h',
    spaceComplexity: 'O(h) for the buffer and stack, plus the output',
    studioItemId: 'prep-trees-print-all-root-to-leaf-paths',
  },
  {
    id: 'prep-trees-print-leaves',
    family: 'tree-traversal-trails',
    title: 'Print leaves',
    invariant:
      'A node contributes exactly when both child links are null, so the output is the left-to-right sequence of childless nodes and nothing else.',
    steps: [
      'Return immediately on a null node.',
      'Emit node.val when left and right are both null.',
      'Otherwise recurse left, then right — that order is what makes the output left-to-right.',
    ],
    mnemonic: 'No children, no exceptions — one child still means not a leaf.',
    pitfall:
      'Checking left === null instead of left === null && right === null — for [5,3,8,1,·,·,9] that also admits 8, which still has a right child, so the output becomes [1,8,9] (or [1,8] if the check returns early) instead of [1,9].',
    edgeCases: [
      'An empty tree has no leaves, so the null check must precede the leaf test.',
      'A single node is a leaf: a root with no children qualifies.',
      'A skewed chain has exactly one leaf, the bottom node.',
      'Swapping the two recursive calls silently reverses the output while every value stays correct.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-print-leaves',
  },
  {
    id: 'prep-trees-sum-of-nodes',
    family: 'tree-traversal-trails',
    title: 'Sum of nodes',
    invariant:
      'Every call returns the total of its own subtree and nothing outside it, so the root’s return value is the whole answer and no shared accumulator is involved.',
    steps: [
      'Return 0 at a null node — the identity for addition.',
      'Otherwise return node.val + sum(left) + sum(right).',
      'Mutate nothing; the answer travels upward on the return values alone.',
    ],
    mnemonic: 'Null returns zero; every node returns its own subtree.',
    pitfall:
      'Recursing into a child but dropping its return value — if every call ignores sum(right), only the left spine is counted, so a root 2 with children 1 and 1 returns 3 instead of 4.',
    edgeCases: [
      'An empty tree sums to 0, which the null base case gives for free.',
      'Values may be negative, so never seed with anything but 0 and never prune a "small" subtree.',
      'A single node sums to its own value.',
      'A deep skewed tree needs O(n) call frames; the iterative variant keeps an explicit stack and a running total instead, which avoids recursion-depth limits.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-sum-of-nodes',
  },
  {
    id: 'prep-trees-print-vertical',
    family: 'tree-traversal-trails',
    title: 'Print a tree vertically',
    invariant:
      'A node’s column is right-steps minus left-steps along its root path, and because each step changes the column by exactly one, the columns from the minimum seen to the maximum are contiguous — no bucket in that range can be empty.',
    steps: [
      'BFS from (root, 0), enqueuing (left, col − 1) and (right, col + 1).',
      'Append each value into bucket[col] while updating minCol and maxCol.',
      'Emit bucket[c] for c running from minCol to maxCol.',
    ],
    mnemonic: 'Count right minus left, then sweep the buckets leftmost to rightmost.',
    pitfall:
      'Emitting in the map’s own key order instead of sweeping minCol..maxCol — hash iteration order is arbitrary (Go deliberately randomizes it), so every column’s contents are right and the columns come back shuffled.',
    edgeCases: [
      'Columns are negative, so a plain array needs an offset; a map keyed by int does not.',
      'An empty tree has no columns — return (nil/None/null here) before enqueuing the root; starting minCol = maxCol = 0 is safe only because the root sits in column 0.',
      'A single node produces one column holding the root.',
      'A left-skewed chain of n nodes produces n columns of one node each.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    studioItemId: 'prep-trees-print-vertical',
  },
  {
    id: 'prep-trees-binary-tree-vertical-order-traversal',
    family: 'tree-traversal-trails',
    title: 'Binary Tree Vertical Order Traversal',
    invariant:
      'Because BFS reaches every node of a row before any node of the next row and left-to-right within a row, appending in visit order already puts each column in top-to-bottom, left-to-right order — this version needs no sort at all.',
    steps: [
      'BFS a queue of (node, col) pairs, starting from (root, 0).',
      'Append node.val to map[col], then enqueue (left, col − 1) and (right, col + 1).',
      'Return the columns in increasing column order, tracking min and max as you go.',
    ],
    mnemonic: 'Left is −1, right is +1; BFS supplies the order inside each column for free.',
    pitfall:
      'Substituting DFS for BFS — each column still collects the right nodes, but a deeper node from an earlier-visited subtree lands ahead of a shallower one: in [3,9,8,4,0,1,7,null,null,null,2,5] column 1 comes out [2, 8] instead of [8, 2].',
    edgeCases: [
      'Two nodes in the same column at the same depth come out in BFS order here — the sorted-tiebreak variant of this problem is a different problem, so read the statement.',
      'An empty tree returns an empty list of columns.',
      'A node with only a right child still shifts the column by +1; column is about the path, not about siblings.',
      'The output order is by column, so relying on map iteration order rather than min/max is a correctness bug, not a style one.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    studioItemId: 'prep-trees-binary-tree-vertical-order-traversal',
  },
  {
    id: 'prep-trees-vertical-order-traversal-of-a-binary-tree',
    family: 'tree-traversal-trails',
    title: 'Vertical Order Traversal of a Binary Tree (sorted ties)',
    invariant:
      'Two nodes can share the same (row, column) cell, and the tiebreak is the smaller value — so visit order alone does not determine the answer here, and every column must be sorted by (row, value).',
    steps: [
      'Walk the tree recording a triple (col, row, val) per node: left is (col − 1, row + 1), right is (col + 1, row + 1).',
      'Group the triples by column.',
      'Sort each column by row and then by value, and emit the columns in increasing column order.',
    ],
    mnemonic: 'Same cell, smaller number first — that tiebreak is the whole difference.',
    pitfall:
      'Reusing the plain BFS vertical-order solution — it agrees on every tree until two nodes share a row and a column, and then it reports them in visit order instead of value order.',
    edgeCases: [
      'A tree with no two nodes in the same cell cannot distinguish this from plain vertical order, so it proves nothing.',
      'Sorting the whole triple list once by (col, row, val) is an equivalent formulation and usually easier to get right than per-column sorts.',
      'The row must be tracked explicitly; column alone cannot order a column.',
      'An empty tree has no columns (these solutions return nil/None/null), and a single node returns one column of one value.',
    ],
    timeComplexity: 'O(n log n), dominated by the sort',
    spaceComplexity: 'O(n)',
    studioItemId: 'prep-trees-vertical-order-traversal-of-a-binary-tree',
  },
  {
    id: 'prep-trees-print-side-view',
    family: 'tree-traversal-trails',
    title: 'Print the side view',
    invariant:
      'Each level is drained as a fixed-size batch, so the last node popped in that batch is the level’s rightmost node — which is exactly what an observer standing to the right sees.',
    steps: [
      'Seed a queue with the root and loop while it is non-empty.',
      'Take size = queue length, then pop exactly that many nodes, enqueuing left then right for each.',
      'Record the value of the last node popped in the batch.',
    ],
    mnemonic: 'Snapshot the level; only the last one out gets to speak.',
    pitfall:
      'Re-reading the queue length inside the batch instead of freezing it first — children pushed during the batch join the count, the level boundary dissolves, and "last" stops meaning rightmost.',
    edgeCases: [
      'The visible node on a level may arrive through a left link only, so "always follow the right child" is a different and wrong algorithm.',
      'An empty tree has no view — return (nil/None/null here) before seeding the queue, or the first pop reads a null root.',
      'Enqueue left before right; the batch’s last element is the rightmost only because of that order.',
      'A single node contributes one value and the queue empties in one batch.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(width)',
    studioItemId: 'prep-trees-print-side-view',
  },
  {
    id: 'prep-trees-level-order',
    family: 'tree-level-balcony',
    title: 'Level order traversal',
    invariant:
      'At the top of each outer iteration the queue holds exactly one complete level, so freezing its length before popping is what defines that level’s node count.',
    steps: [
      'Seed the queue with the root, if there is one.',
      'Each round: size = queue length; pop exactly size nodes into one row, enqueuing each one’s non-null children.',
      'Append the finished row and repeat until the queue is empty.',
    ],
    mnemonic: 'Freeze the size, drain exactly that many, and the rows fall out by themselves.',
    pitfall:
      'Enqueuing null children and skipping them on the way out — the frozen size then counts phantom slots, so [3,9,20,null,null,15,7] ends with an extra empty row, and a row pre-sized to that count fills with zeros.',
    edgeCases: [
      'An empty tree has no rows: return at once (the reference returns null), never a list holding one empty row.',
      'A skewed tree produces n rows of one node each — a genuine level order, not a case to special-case.',
      'The queue peaks at the widest level, roughly n/2 for a complete tree.',
      'The recursive form (pass depth, append into rows[depth]) is equivalent but must create each row on first arrival at that depth.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(width)',
    studioItemId: 'prep-trees-level-order',
  },
  {
    id: 'prep-trees-nary-tree-level-order',
    family: 'tree-level-balcony',
    title: 'N-ary tree level order',
    invariant:
      'The frontier is a whole level held as a list, and the next frontier is every node’s children concatenated in list order — with no fixed arity there is no left/right to enqueue, only "all children, in order".',
    steps: [
      'Start with frontier = [root], if the root exists.',
      'Emit the frontier’s values as one row.',
      'Build the next frontier by appending every node’s children in list order, then repeat while it is non-empty.',
    ],
    mnemonic: 'One list per level: read it, then flatten its children into the next.',
    pitfall:
      'Draining one queue while comparing against its live length — the children just added count as part of the current level, so the rows blur: the first example comes out [[1,3,2],[4,5],[6]]. Freeze the level size first, or build a separate next list and swap.',
    edgeCases: [
      'A missing root has no rows (the reference returns null).',
      'A node with an empty children list contributes nothing to the next frontier and is not an error.',
      'Child order inside a node is part of the answer and must be preserved.',
      'One root with n − 1 children makes the widest level nearly the whole tree, so the space bound is O(n), not a small constant.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(width), up to O(n)',
    studioItemId: 'prep-trees-nary-tree-level-order',
  },
  {
    id: 'prep-trees-binary-tree-right-side-view',
    family: 'tree-level-balcony',
    title: 'Binary Tree Right Side View',
    invariant:
      'Visiting the right child before the left makes the first node reached at any depth the rightmost node of that depth, so a node belongs in the answer exactly when its depth equals the current answer length.',
    steps: [
      'DFS carrying depth, starting the root at depth 0.',
      'Append node.val when depth === result.length — that is the first arrival at a new depth.',
      'Recurse right first, then left.',
    ],
    mnemonic: 'Right child first; the first arrival at each new depth is the one you can see.',
    pitfall:
      'Recursing left first while keeping the same first-at-this-depth rule — that quietly computes the left side view, and on a right-leaning test tree the two answers are identical.',
    edgeCases: [
      'A visible node can sit deep inside the left subtree, which is why the depth watermark and not "follow the right link" is the mechanism.',
      'result.length is the watermark, so appending unconditionally (or outside the equality test) breaks the rule immediately.',
      'An empty tree returns an empty list.',
      'The BFS last-of-level formulation reaches the same answer by a different mechanism — pick one and be able to say why the other works.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(h)',
    studioItemId: 'prep-trees-binary-tree-right-side-view',
  },
  {
    id: 'prep-trees-binary-tree-zigzag-level-order-traversal',
    family: 'tree-level-balcony',
    title: 'Binary Tree Zigzag Level Order Traversal',
    invariant:
      'The traversal never changes direction — every level is still drained left to right — only the index each value is written to flips, so the jth node of a level lands at index j or at size − 1 − j.',
    steps: [
      'Drain the queue level by level with a frozen size, exactly as in plain level order.',
      'Allocate the row up front at length size and write the jth value to (leftToRight ? j : size − 1 − j).',
      'Flip leftToRight after each completed level.',
    ],
    mnemonic: 'Walk the same way on every level; write backwards on the odd ones.',
    pitfall:
      'Reversing the enqueue order (pushing right before left on alternating levels) instead of reversing the write — the flip then leaks into the next level’s ordering and rows two levels down come out scrambled.',
    edgeCases: [
      'Level 0 holds one node, so the first flip is invisible; level 1 is the first real evidence.',
      'Any level with a single node reads the same in both directions and cannot confirm the toggle.',
      'An empty tree returns an empty list of rows.',
      'Building each row forward and reversing the odd ones afterwards is equivalent and the same asymptotic cost; positional writes only avoid the extra pass.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(width)',
    studioItemId: 'prep-trees-binary-tree-zigzag-level-order-traversal',
  },
  {
    id: 'prep-trees-populate-next-pointers-to-right',
    family: 'tree-level-balcony',
    title: 'Populate next pointers to the right',
    invariant:
      'By the time the walk reaches a level, that level’s next pointers are already complete, and that is precisely what lets the level below be wired from the level above with no queue at all.',
    steps: [
      'Hold leftmost, the head of the current level, starting at the root.',
      'Walk cur across the level via next: set cur.left.next = cur.right, and when cur.next exists, cur.right.next = cur.next.left.',
      'Drop to leftmost = leftmost.left and repeat until that is null.',
    ],
    mnemonic: 'Wire the children from the parents’ already-linked row, then fall to the leftmost.',
    pitfall:
      'Setting cur.left.next = cur.right and skipping the cross-parent link — every sibling pair is joined but the pairs are islands, so a row that should read 4 → 5 → 6 → 7 stops at 5.',
    edgeCases: [
      'The rightmost node of every level keeps next = null; the guard is "cur.next exists", not a counted width.',
      'A single-node tree sets no pointers and must not dereference root.left.',
      'The last level has no children to wire, which is exactly where leftmost.left becomes null and the descent stops.',
      'This wiring assumes a perfect tree; with missing children you must scan forward along the parent level for the next available child instead.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    studioItemId: 'prep-trees-populate-next-pointers-to-right',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  TREE_SCENE_PROBLEMS_A.map((problem) => [problem.id, problem]),
);

export function requireTreeProblemA(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book trees (volume A) problem is missing: ${id}`);
  return problem;
}
