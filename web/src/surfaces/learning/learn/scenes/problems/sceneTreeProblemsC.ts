import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical tree memory records — shape, conversion, and codec families.
 *
 * Trees had no authored palace at all: `buildDataStructureMemoryHub.ts`
 * synthesized every card from `problemBriefs.ts`, and a generated invariant
 * ("During Postorder one-side gain, preserve this rule: …") is not a sentence
 * anyone recalls with a recursion half-written. These records are hand-authored
 * and are the canonical source for the three families below; the memory hub and
 * the Scene Book should read from here rather than restate an invariant.
 *
 * Hand-written overrides that already lived in
 * `dataStructureMemoryCardManifest.ts` are folded in rather than dropped — the
 * binary-tree-maximum-path-sum card's "return one branch, score two" framing is
 * kept intact here.
 *
 * Families follow the manifest's tree groups, which already cut by mechanism:
 * `tree-shape-clinic` (one post-order pass that measures or compares structure),
 * `tree-conversion-workshop` (rebuild the same ordering as a different
 * structure), `tree-codec-vault` (a lossless string round trip).
 *
 * Binary and n-ary siblings are deliberately adjacent — get-height vs
 * nary-tree-height, get-diameter vs nary-tree-diameter — and their invariants
 * differ where the structures actually differ: a fixed pair of possibly-nil
 * children versus a child list that may be empty and needs a running top-two.
 *
 * Every id here is also its plugin id, so `studioItemId` simply restates it.
 */
const TREE_SCENE_PROBLEMS_C = [
  {
    id: 'prep-trees-binary-tree-maximum-path-sum',
    family: 'tree-shape-clinic',
    title: 'Binary Tree Maximum Path Sum',
    invariant:
      'Each call returns only the best single-branch gain a parent can extend — the node value plus the larger non-negative child gain — while a separate global maximum records the two-branch path that bends at this node.',
    steps: [
      'Recurse post-order so both child gains are known before the node is scored.',
      'Clamp each child gain at zero: a negative branch is worth dropping, not attaching.',
      'Update the global best with node + left + right, then return node + max(left, right).',
    ],
    mnemonic: 'Bend once for the answer; hand one branch to the parent.',
    pitfall:
      'Returning the two-branch sum upward — a parent can extend a child through one branch only, so the reported "path" would fork and visit the node twice.',
    edgeCases: [
      'An all-negative tree answers with the single largest node, so the global best must start at −∞, never at 0.',
      'A one-node tree answers with that node’s value even when it is negative.',
      'The best path often never touches the root, which is exactly why the answer is global rather than returned.',
      'A leaf returns its own value, not 0 — only the child gains are clamped.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-binary-tree-maximum-path-sum',
  },
  {
    id: 'prep-trees-find-leaves-of-binary-tree',
    family: 'tree-shape-clinic',
    title: 'Find Leaves of Binary Tree',
    invariant:
      'A node’s height above its farthest leaf is exactly the round in which it would be plucked, so appending each node to bucket[height] reproduces the whole peel order in one post-order pass.',
    steps: [
      'Post-order: height(nil) = −1, so every leaf computes 1 + max(−1, −1) = 0.',
      'Append the node’s value to result[height], creating that bucket the first time the height appears.',
      'Return the height upward; the buckets read in index order are the successive harvests.',
    ],
    mnemonic: 'Your height above the ground is the round you fall in.',
    pitfall:
      'Grouping by depth from the root instead of height above the leaves — in [1,2,3,4,5] the shallow leaf 3 then lands beside interior node 2 ([[4,5],[2,3],[1]]) instead of in round 0 with 4 and 5.',
    edgeCases: [
      'A nil root produces an empty list, not a list holding one empty group.',
      'A single node produces [[root]] — one round.',
      'A skewed chain gives every node its own group, so the answer has n groups.',
      'Leaves at wildly different depths still share round 0; that is the whole point of measuring from the bottom.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the buckets, plus O(height) recursion',
    studioItemId: 'prep-trees-find-leaves-of-binary-tree',
  },
  {
    id: 'prep-trees-flip-tree',
    family: 'tree-shape-clinic',
    title: 'Flip tree',
    invariant:
      'Each call hands back a subtree in which every node’s children are already swapped, so a node only has to cross over its two returned subtrees.',
    steps: [
      'Return nil for a nil node — that is the entire base case.',
      'Flip the left subtree and the right subtree independently.',
      'Assign node.left = flippedRight and node.right = flippedLeft, then return the node.',
    ],
    mnemonic: 'Flip both sides, then cross them over.',
    pitfall:
      'Writing node.left = flip(node.right) and then node.right = flip(node.left) — the second line reads the pointer the first line just overwrote, so one subtree is flipped twice and the other is lost.',
    edgeCases: [
      'A nil root returns nil rather than crashing on the swap.',
      'A single node is unchanged, and so is any perfectly symmetric tree — such an input cannot tell a correct flip from doing nothing at all.',
      'A node with one child ends up with that child on the other side; the nil travels with it.',
      'The flip is in place: callers holding the old root still hold the right node, but their child pointers have moved.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-flip-tree',
  },
  {
    id: 'prep-trees-get-diameter',
    family: 'tree-shape-clinic',
    title: 'Get diameter',
    invariant:
      'Every path bends at exactly one node, and there it measures leftHeight + rightHeight, so a plain height recursion carrying a running maximum sees every candidate bend once.',
    steps: [
      'height(nil) = 0; otherwise recurse into both children first.',
      'Update best = max(best, leftHeight + rightHeight) — the edge count of the path bending here.',
      'Return 1 + max(leftHeight, rightHeight), a height, so the parent can bend in turn.',
    ],
    mnemonic: 'Add the two heights where the path bends; return only the taller one.',
    pitfall:
      'Returning the diameter instead of the height from the recursion — the parent then adds two full path lengths together and reports a shape that is not a path at all.',
    edgeCases: [
      'The diameter need not pass through the root: in [1,2,null,4,5,6,null,null,7] the 4-edge path 6-4-2-5-7 bends at 2, while the root sees only 3 + 0 = 3.',
      'A nil root has diameter 0, and so does a single node when the answer counts edges.',
      'Edges versus nodes is a contract decision (nodes = edges + 1) and has to be fixed before coding.',
      'A perfectly skewed tree has diameter n − 1 in edges, with the bend at the root of the chain.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-get-diameter',
  },
  {
    id: 'prep-trees-nary-tree-diameter',
    family: 'tree-shape-clinic',
    title: 'N-ary tree diameter',
    invariant:
      'The longest path bending at an n-ary node joins its two tallest child subtrees, so each node needs a running top-two over a child list rather than the fixed left/right pair a binary node gets for free.',
    steps: [
      'Measure every child’s height in edges (a leaf child is 0) and keep a running top two, top1 ≥ top2, both starting at −1 for “no branch”.',
      'The longest path bending here is top1 + top2 + 2 edges — a missing second branch (top2 = −1) leaves top1 + 1, and a leaf gets 0.',
      'Recurse into every child for its own diameter and return the largest of those and the bend here.',
    ],
    mnemonic: 'Two tallest children, one edge each, meeting at their parent.',
    pitfall:
      'Keeping only the first two children, or overwriting top1 without first demoting it to top2 — when a node’s child heights arrive as 0, 1, 2, either slip bends through 3 edges instead of 2 + 1 + 2 = 5.',
    edgeCases: [
      'A node with exactly one child has top2 = −1, so the candidate is that single branch: top1 + 1 edges.',
      'A childless node is a leaf of height 0; there is no nil pointer to bottom out on, unlike the binary version.',
      'The best path can sit entirely inside one child, which only the global maximum catches.',
      'Edges versus nodes must be stated: this recipe counts edges, and the bend adds 2 because each child’s height is measured from the child, one edge below the node.',
    ],
    timeComplexity:
      'O(n·h) as written — every node re-measures its children’s heights; returning heights from one post-order pass makes it O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-nary-tree-diameter',
  },
  {
    id: 'prep-trees-get-height',
    family: 'tree-shape-clinic',
    title: 'Get height',
    invariant:
      'A node’s height is one more than the taller of its two child slots, with a nil child contributing 0, so the value traveling upward is always a finished height for the subtree beneath it.',
    steps: [
      'Return 0 for nil — the only base case needed.',
      'Recurse into the left child and the right child.',
      'Return 1 + max(left, right).',
    ],
    mnemonic: 'Nil is zero; a node stands one above its taller child.',
    pitfall:
      'Returning −1 for nil (the edge-count convention) when this contract counts nodes — every answer comes out one short: [3,9,20,null,null,15,7] gives 2 instead of 3, and a single node gives 0.',
    edgeCases: [
      'A nil root is 0, and a single node is 1.',
      'A node with one child stands one above that child; the nil side returns 0 and never wins the max, so no leaf special-case is needed.',
      'A chain of n nodes has height n and recursion depth n — the worst case for the call stack.',
      'Both children must be visited even when one side is obviously taller; there is no shortcut to skip.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-get-height',
  },
  {
    id: 'prep-trees-nary-tree-height',
    family: 'tree-shape-clinic',
    title: 'N-ary tree height',
    invariant:
      'A node’s height is one more than the tallest height in its children list, and that list may be empty, so the recursion bottoms out on an empty list rather than on a nil child pointer.',
    steps: [
      'Return 0 for a nil node.',
      'Fold over the children keeping the largest returned height, seeding that fold at 0.',
      'Return 1 + that largest child height.',
    ],
    mnemonic: 'One above the tallest child — and an empty children list is a tallest child of 0.',
    pitfall:
      'Seeding the child maximum with the first child’s height, or with a sentinel an empty list never overwrites — a leaf then reports 0 (or throws on children[0]) instead of 1.',
    edgeCases: [
      'A node with an empty children list is a leaf of height 1; contrast the binary version, where the same case is handled by the nil base case.',
      'A nil root is 0.',
      'A nil entry inside a children list is harmless here: it measures 0, which never beats the running best.',
      'A very wide tree is cheap on the stack — recursion depth follows height, not the number of children.',
    ],
    timeComplexity: 'O(n) across all children',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-nary-tree-height',
  },
  {
    id: 'prep-trees-is-balanced',
    family: 'tree-shape-clinic',
    title: 'Is balanced',
    invariant:
      'The recursion returns a genuine height only for subtrees that are balanced all the way down, and −1 as soon as any node’s two child heights differ by more than one, so a single −1 propagates untouched to the root.',
    steps: [
      'Return 0 for nil.',
      'Compute the left height, then the right; return −1 immediately if either is already −1.',
      'Return −1 when |left − right| > 1, otherwise 1 + max(left, right).',
    ],
    mnemonic: 'The height doubles as the verdict: −1 means stop measuring.',
    pitfall:
      'Letting −1 flow into the arithmetic instead of short-circuiting — beside an empty sibling, |−1 − 0| = 1 passes and max(−1, 0) + 1 = 1 looks like a real height, so the imbalance is masked and the root can report balanced.',
    edgeCases: [
      'A nil root and a single node are both balanced.',
      'Balance is required at every node, not only at the root: in [1,2,3,4,null,5,null,6] the root’s sides (3 and 2) pass, but node 2’s (2 and 0) do not, so the answer is false.',
      'A tree that looks balanced near the top can fail because of one long chain far below.',
      'Recomputing height from scratch at every node is the O(n²) version of the same idea; the sentinel is what makes it one pass.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-is-balanced',
  },
  {
    id: 'prep-trees-is-complete',
    family: 'tree-shape-clinic',
    title: 'Is complete',
    invariant:
      'In a level-order walk that enqueues nil children too, a complete tree emits every real node before its first nil, so one real node dequeued after the first gap is proof of incompleteness.',
    steps: [
      'BFS from the root, pushing both children of every real node — nil ones included.',
      'The first nil dequeued raises a "gap seen" flag but does not end the walk.',
      'Return false if any real node is dequeued after the flag is set; return true when the queue drains first.',
    ],
    mnemonic: 'Once a hole appears in the level order, nothing real may follow it.',
    pitfall:
      'Skipping nil children instead of enqueueing them — the queue then holds only real nodes, the gap is invisible, and every tree in the world looks complete.',
    edgeCases: [
      'A nil root counts as complete.',
      'The last level may be partially filled, but only from the left: [1,2,3,4,5,6] passes and [1,2,3,4,null,null,7] fails.',
      'Returning true at the first nil is the same bug from the other side — the walk has to continue and check what follows.',
      'A perfect tree passes, so it proves nothing; the discriminating tests are the ragged last levels.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(width) for the queue',
    studioItemId: 'prep-trees-is-complete',
  },
  {
    id: 'prep-trees-is-subtree',
    family: 'tree-shape-clinic',
    title: 'Is subtree',
    invariant:
      'root contains sub exactly when some node of root is the root of a structurally identical copy, so this is an ordinary traversal whose per-node test is a complete same-tree comparison down to the leaves.',
    steps: [
      'A nil sub is contained by convention, even by a nil root; a nil root contains nothing else.',
      'At each node run sameTree(node, sub): both nil is true, one nil is false, otherwise the values match and both child pairs match.',
      'When that fails, recurse: isSubtree(node.left, sub) or isSubtree(node.right, sub).',
    ],
    mnemonic: 'Try to match right here; if not, try both children.',
    pitfall:
      'Committing to the first node whose value equals sub’s root and returning that comparison’s verdict — a failed match there says nothing about a match deeper down, so the search must keep descending.',
    edgeCases: [
      'The match must run to sub’s leaves: [3,4,5,1,2,null,null,0] does not contain [4,1,2], because of the extra 0 hanging below.',
      'Duplicate values create several candidate start nodes, all of which must be tried.',
      'sub equal to the whole tree is a legitimate match.',
      'Whether a nil sub counts as a subtree is a contract decision to state, not to discover in a test.',
    ],
    timeComplexity: 'O(n × m) worst case',
    spaceComplexity: 'O(height of root) call stack',
    studioItemId: 'prep-trees-is-subtree',
  },
  {
    id: 'prep-trees-is-symmetric',
    family: 'tree-shape-clinic',
    title: 'Is symmetric',
    invariant:
      'The question is never about a single node but about a pair: (a, b) is mirrored when their values agree and a’s left mirrors b’s right while a’s right mirrors b’s left.',
    steps: [
      'Start the pair test with (root, root) — a nil root becomes the pair (nil, nil), which is mirrored; starting from (root.left, root.right) also works once a nil root is handled first.',
      'A pair is mirrored when both are nil, and fails when exactly one is nil or the values differ.',
      'Recurse on the crossed pairs (a.left, b.right) and (a.right, b.left).',
    ],
    mnemonic: 'Outside against outside, inside against inside.',
    pitfall:
      'Recursing on the straight pairs (a.left, b.left) and (a.right, b.right) — that asks whether the two subtrees are identical rather than mirrored, so [1,2,2,null,3,null,3] passes when it must fail.',
    edgeCases: [
      'A nil root and a single node are both symmetric.',
      'Shape counts as much as values: a nil facing a real node fails on shape alone, whatever the values above it.',
      'The root’s value is only ever compared with itself, so it never decides the answer — symmetry is a statement about its two subtrees.',
      'A tree can be shape-symmetric with mismatched values, so both checks are needed at every pair.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-is-symmetric',
  },
  {
    id: 'prep-trees-longest-path-with-different-adjacent-characters',
    family: 'tree-shape-clinic',
    title: 'Longest Path With Different Adjacent Characters',
    invariant:
      'The best path through a node is 1 plus the two longest downward chains coming from children whose letter differs from the node’s, while only 1 plus the single longest such chain may be returned upward.',
    steps: [
      'Build child lists from the parent array and DFS from node 0 — this is a general tree, so children arrive as a list.',
      'Take a child’s returned chain length only when s[child] ≠ s[node]; keep the top two, defaulting to 0.',
      'Update the global answer with top1 + top2 + 1 nodes, and return top1 + 1.',
    ],
    mnemonic: 'Same letter, no edge; two chains meet at a node, one chain leaves it.',
    pitfall:
      'Not recursing into a same-letter child at all, instead of visiting it and merely discarding its contribution — the longest path may lie entirely inside that child, and skipping it loses the answer silently.',
    edgeCases: [
      'A single node answers 1.',
      'A tree where every child shares its parent’s letter also answers 1, since no edge is ever usable.',
      'The answer counts nodes, not edges — the +1 at the bend is the node itself.',
      'Recursion depth equals the tree height, so a 10⁵-node chain wants an explicit stack rather than native recursion.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the child lists and the stack',
    studioItemId: 'prep-trees-longest-path-with-different-adjacent-characters',
  },
  {
    id: 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
    family: 'tree-conversion-workshop',
    title: 'Convert Binary Search Tree to Sorted Doubly Linked List',
    invariant:
      'At every moment of the in-order walk, `last` is the largest node already linked, so linking last.right = node and node.left = last extends one sorted chain by exactly one element.',
    steps: [
      'Walk in-order, so a node is visited only after its whole left subtree is already linked.',
      'On visit, link last.right = node and node.left = last — or record the node as `first` when last is nil — then set last = node.',
      'After the walk, close the ring: first.left = last and last.right = first, and return first.',
    ],
    mnemonic: 'In-order is sorted order; trail one `last` pointer and close the ring at the end.',
    pitfall:
      'Leaving the list open — first.left and last.right stay nil, so every spot check in the middle of the list passes and only the two ends reveal that the required circular structure was never built.',
    edgeCases: [
      'A nil root returns nil, with no ring to close.',
      'A single node links to itself in both directions; it is a one-element ring, not a bare node.',
      'The head is the leftmost (smallest) node, which is the root only when the root has no left child — returning the root hands back a ring that starts mid-list.',
      'A fully skewed BST still has to be closed into a ring, so the final step is never optional.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack, O(1) extra links',
    studioItemId: 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
  },
  {
    id: 'prep-trees-convert-binary-tree-to-doubly',
    family: 'tree-conversion-workshop',
    title: 'Convert binary tree to a doubly linked list',
    invariant:
      'Each visited tree node is copied into a new list node and appended at the tail through prev.Next = cur and cur.Prev = prev, so at every moment the list is exactly the in-order prefix of the tree.',
    steps: [
      'Recurse left first, so the leftmost node reaches the chain first.',
      'On visit, copy the value into a new list node cur and link prev.Next = cur and cur.Prev = prev; when prev is nil, cur is the head.',
      'Set prev = cur, then recurse right; after the walk, return the head, not the root’s list node.',
    ],
    mnemonic: 'In-order visit order is list order, with prev trailing one node behind.',
    pitfall:
      'Returning the root’s list node instead of the recorded head — the root sits in the middle of the finished list, so a caller walking Next sees only the root and its right subtree.',
    edgeCases: [
      'A nil root gives an empty list.',
      'A single node is a one-element list with both pointers nil — this list is not circular, unlike the BST-to-sorted-DLL variant.',
      '`prev` must live outside the recursion (a field or closure); passed by value, each branch starts from a stale tail.',
      'The output is in-order, which is sorted only when the tree is a BST — [7,9,4,2,null,8] gives 2 ↔ 9 ↔ 7 ↔ 8 ↔ 4.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(height) call stack',
    studioItemId: 'prep-trees-convert-binary-tree-to-doubly',
  },
  {
    id: 'prep-trees-convert-sorted-array-to-bst',
    family: 'tree-conversion-workshop',
    title: 'Convert sorted array to BST',
    invariant:
      'Making the middle of a range its root leaves the two halves as the two subtrees, so every subtree owns a contiguous slice half the size of its parent’s and the tree is height-balanced by construction.',
    steps: [
      'build(l, r) returns nil when l > r.',
      'Take m = l + (r − l) / 2 and make nums[m] the node.',
      'Set node.left = build(l, m − 1) and node.right = build(m + 1, r).',
    ],
    mnemonic: 'The middle is the root; the two halves are its children.',
    pitfall:
      'Off-by-one in the two ranges — passing m instead of m − 1 or m + 1 keeps the middle inside a child’s range, so a one-element range calls itself forever and the build overflows the stack.',
    edgeCases: [
      'An empty array gives nil, and one element gives a leaf.',
      'An even-length range has two valid middles, so more than one correct BST exists; a checker must accept every height-balanced BST over the same values, not just one fixed tree.',
      'The input is assumed sorted — that assumption alone is what makes the BST ordering free.',
      'Computing (l + r) / 2 can overflow in fixed-width integer languages; l + (r − l) / 2 does not.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(log n) call stack',
    studioItemId: 'prep-trees-convert-sorted-array-to-bst',
  },
  {
    id: 'prep-trees-convert-sorted-linked-list-to-bst',
    family: 'tree-conversion-workshop',
    title: 'Convert sorted linked list to BST',
    invariant:
      'Building the tree in in-order means nodes are needed in exactly sorted order, so the list head can be consumed one step at a time and no random access into the list is ever required.',
    steps: [
      'Count the list length n once, then drive the build with index bounds: build(0, n − 1).',
      'build recurses left first, then takes the current head as this node’s value and advances the head by one.',
      'Then it builds the right subtree, which keeps the shared head cursor aligned with the in-order position.',
    ],
    mnemonic: 'Build left, consume the head, build right — the list is read once, forward only.',
    pitfall:
      'Passing the head by value into the recursion — each branch then restarts from the same node and the tree fills with duplicates; the head must be one shared, mutable cursor advanced exactly once per node.',
    edgeCases: [
      'An empty list gives nil; one node gives a leaf.',
      'The length has to be counted before the build, because the recursion is driven by counts rather than by pointers.',
      'The rounding convention decides the root only for an even-length range: [1,2,3,4] gets root 2 from (l + r) / 2 but root 3 from the slow/fast split, while [1..7] has the single middle 4.',
      'The slow/fast midpoint alternative is correct but costs O(n log n) and must sever the list at the midpoint; mixing it with the cursor walk corrupts the list.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(log n) call stack',
    studioItemId: 'prep-trees-convert-sorted-linked-list-to-bst',
  },
  {
    id: 'prep-trees-serialize-and-deserialize',
    family: 'tree-codec-vault',
    title: 'Serialize and deserialize',
    invariant:
      'The token stream is the tree’s level order with "#" written for every missing child, so position alone carries the shape: after the root token the rest comes in pairs, and the k-th pair holds the two children of the k-th real node in level order.',
    steps: [
      'Serialize by BFS: append the value for a real node and push both of its children (nils included); append "#" for a nil and push nothing.',
      'Join the tokens with commas — that string is the whole encoding.',
      'Deserialize by reading the first token as the root, then handing the remaining tokens out in pairs to a queue of real nodes still waiting for children.',
    ],
    mnemonic:
      'Level order plus a "#" per missing child; rebuild by feeding pairs to a queue of parents.',
    pitfall:
      'Not emitting "#" for a nil child — the tokens stop lining up with positions, so every node after the first gap receives the wrong subtree while the string still looks plausible.',
    edgeCases: [
      'A nil root encodes to the empty string (or a lone "#") and must round-trip back to nil.',
      'Leaves still emit two "#" tokens, which is why a three-node tree ends "1,2,3,#,#,#,#".',
      'Values can be negative or multi-digit, so split on the comma rather than reading a character at a time.',
      'The decoder also stops when the tokens run out, so a stream with its trailing "#" markers trimmed still decodes: a missing token is a missing child.',
    ],
    timeComplexity: 'O(n) to encode and O(n) to decode',
    spaceComplexity: 'O(n) for the string, O(width) for the queue',
    studioItemId: 'prep-trees-serialize-and-deserialize',
  },
  {
    id: 'prep-trees-serialize-and-deserialize-binary-tree',
    family: 'tree-codec-vault',
    title: 'Serialize and Deserialize Binary Tree',
    invariant:
      'A preorder stream that writes an explicit "null" for every missing child determines the tree uniquely, because a decoder consuming tokens in that same preorder always builds a node before either of its children.',
    steps: [
      'Serialize with a preorder DFS: append "val," for a node and "null," for nil.',
      'Deserialize by splitting on the comma and walking the tokens with one shared index.',
      'At each token, "null" returns nil; otherwise build the node, then recurse left and right in that order.',
    ],
    mnemonic: 'Preorder with explicit nulls, rebuilt by a single cursor moving in the same order.',
    pitfall:
      'Giving each recursive call its own copy of the index instead of one shared cursor — a right child re-reads the tokens its left sibling already consumed, so "1,2,null,null,3,null,null," decodes as 1 with two children 2 instead of 2 and 3.',
    edgeCases: [
      'A nil root serializes to "null," and has to round-trip back to nil.',
      'The trailing comma leaves an empty final token after splitting; filter it or bound the walk by the token count.',
      'Negative and multi-digit values require whole-token parsing, never per-character reads.',
      'Preorder without null markers does not determine a binary tree — the markers are exactly what makes this codec lossless (contrast the level-order variant, which encodes the same shape by position).',
    ],
    timeComplexity: 'O(n) to encode and O(n) to decode',
    spaceComplexity: 'O(n) for the string, O(height) call stack',
    studioItemId: 'prep-trees-serialize-and-deserialize-binary-tree',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  TREE_SCENE_PROBLEMS_C.map((problem) => [problem.id, problem]),
);

export function requireTreeProblemC(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book tree problem is missing: ${id}`);
  return problem;
}
