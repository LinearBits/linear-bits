import { requireTreeProblemC } from '../problems/sceneTreeProblemsC';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The royal court, second bench: containment and mirroring, the letter-barred
 * path, the two doubly linked conversions, the two balanced builds, and the two
 * codecs.
 *
 * A tree here is a court — a root, children below it, an ancestry line back up,
 * and levels that hold a whole generation. Every scene in this file is chosen to
 * show the one shape its algorithm actually cares about: where the visit falls
 * relative to the children, where a generation ends, which pair is being
 * compared, or which token holds a place that would otherwise slip.
 *
 * Two families sit next to the shape clinic on purpose. The conversion workshop
 * relinks the very same nodes into a chain — so the carriage-and-coupling cast
 * from the linked-list volume is borrowed wholesale, because the picture really
 * is the same one. The codec vault writes a marker for every missing child, and
 * the two variants differ only in the order the markers are read: a queue of
 * parents served from the front, or one cursor walking a preorder stream.
 */

const IS_SUBTREE_MOTIFS = [
  'candidate-root',
  'visit-slot',
  'subtree-return',
  'leaf-verdict',
] as const satisfies readonly SceneMotifId[];

const IS_SYMMETRIC_MOTIFS = [
  'crossed-pair',
  'written-gap',
  'leaf-verdict',
] as const satisfies readonly SceneMotifId[];

const LONGEST_LETTER_PATH_MOTIFS = [
  'whole-litter-scan',
  'top-two-children',
  'bend-node',
  'subtree-return',
] as const satisfies readonly SceneMotifId[];

const BST_TO_DLL_MOTIFS = [
  'visit-between-children',
  'strictly-rising-sequence',
  'next-coupling',
  'back-coupling',
] as const satisfies readonly SceneMotifId[];

const TREE_TO_DLL_MOTIFS = [
  'visit-between-children',
  'held-handle',
  'next-coupling',
  'back-coupling',
  'null-terminus',
] as const satisfies readonly SceneMotifId[];

const SORTED_ARRAY_TO_BST_MOTIFS = [
  'strictly-rising-sequence',
  'bst-promise',
  'inherited-window',
] as const satisfies readonly SceneMotifId[];

const SORTED_LIST_TO_BST_MOTIFS = [
  'visit-between-children',
  'strictly-rising-sequence',
  'shared-cursor',
  'held-handle',
] as const satisfies readonly SceneMotifId[];

const LEVEL_CODEC_MOTIFS = [
  'written-gap',
  'generation-line',
  'queue-lane',
] as const satisfies readonly SceneMotifId[];

const PREORDER_CODEC_MOTIFS = [
  'visit-slot',
  'written-gap',
  'shared-cursor',
  'line-before-sibling',
] as const satisfies readonly SceneMotifId[];

/** Trees, second shape bench: containment, mirrors, conversions and codecs. */
export const TREE_SCENE_ENTRIES_SHAPE2 = [
  {
    problem: requireTreeProblemC('prep-trees-is-subtree'),
    eyebrow: 'Match here, or descend',
    method: 'Tree walk · full match at every node',
    accent: 'ice',
    requiredMotifIds: IS_SUBTREE_MOTIFS,
    samples: [
      {
        id: 'prep-trees-is-subtree-every-candidate',
        title: 'Every Candidate',
        trigger: 'Match fails here? Keep descending',
        story:
          'The root fails its own trial, run before either child call — 3 is not 4 — yet that no settles nothing: every node underneath is still a candidate root, so 4 gets its turn next and fails only deeper, where the host’s 1 still has a child and sub’s 1 has both children absent. The search says no only when every answer from below is no.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'every node is a candidate root',
          // Host [3,4,5,1,2,null,null,0]: the extra 0 hangs under the 1, so the candidate
          // 4 fails only at sub's leaves. Parent index per node; the root points at itself.
          values: [3, 4, 5, 1, 2, 0],
          labels: ['3', '4', '5', '1', '2', '0'],
          secondary: [0, 0, 0, 1, 1, 3],
          // Every node except the root is still an untried candidate; 4 is the one on trial.
          marks: [2, 3, 4, 5],
          focus: 1,
          cursors: [{ at: 5, label: 'extra 0', tone: 'pivot' }],
          band: { label: 'the match must run all the way to sub’s leaves' },
          note: 'sub is [4,1,2]',
        }),
        motifIds: IS_SUBTREE_MOTIFS,
      },
      {
        id: 'prep-trees-is-subtree-node-against-node',
        title: 'Node Against Node',
        trigger: 'One nil facing a real node',
        story:
          'Node against node the values agree, until sub’s 1 shows both children absent where the host’s 1 still carries a zero below it — so this candidate root, judged before either child call, hands a no upward as its answer from below.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'node against node, nils included',
          // Pre-order comparison from the candidate 4: 4, 1, then 1's left child.
          values: [4, 1, 0],
          labels: ['4', '1', '0'],
          secondary: [4, 1, 0],
          secondaryLabels: ['4', '1', 'nil'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 2, label: 'host has 0', tone: 'pivot' },
            { at: 2, label: 'sub has nil', tone: 'right', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'one nil is enough',
        }),
        motifIds: IS_SUBTREE_MOTIFS,
      },
      {
        id: 'prep-trees-is-subtree-shape-for-shape',
        title: 'Shape For Shape',
        trigger: 'Both nils agree: the copy matches',
        story:
          'Here the candidate root matches node for node: the check that ran before either child call passes, both sides reach both children absent together, and with both subtrees reporting the answer from below is finally yes.',
        art: drawn({
          archetype: 'forest',
          caption: 'the same shape, node for node',
          // Two roots side by side: the candidate node inside root, and sub itself.
          values: [4, 1, 2, 4, 1, 2],
          labels: ['4', '1', '2', '4', '1', '2'],
          secondary: [0, 0, 0, 3, 3, 3],
          secondaryLabels: ['candidate node', 'sub'],
          marks: [0, 1, 2, 3, 4, 5],
          focus: 0,
          band: { label: 'both nil pairs agree beneath the leaves' },
          note: 'structural, not value-only',
        }),
        motifIds: [...IS_SUBTREE_MOTIFS, 'post-order-visit'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-is-symmetric'),
    eyebrow: 'Two subtrees, mirrored',
    method: 'Node pairs · outside out, inside in',
    accent: 'amber',
    requiredMotifIds: IS_SYMMETRIC_MOTIFS,
    samples: [
      {
        id: 'prep-trees-is-symmetric-crossed-descent',
        title: 'Crossed Descent',
        trigger: 'a.left against b.right, always',
        story:
          'The recursion crosses left against right: a’s left descends against b’s right, each pair judged before either child call, so two written gaps meeting each other close it happily, while a gap facing a real child sends its no upward as the answer from below.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'left pairs with the far right',
          // [1,2,2,3,4,4,3]: the pair under test is (2, 2), and its crossed children.
          values: [1, 2, 2, 3, 4, 4, 3],
          labels: ['1', '2', '2', '3', '4', '4', '3'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [1, 2],
          focus: 0,
          cursors: [
            { at: 3, label: 'a.left', tone: 'left' },
            { at: 6, label: 'b.right', tone: 'right' },
          ],
          band: { label: 'the root’s value never decides the answer' },
          note: 'a pair, not a node',
        }),
        motifIds: [...IS_SYMMETRIC_MOTIFS, 'visit-slot', 'subtree-return'],
      },
      {
        id: 'prep-trees-is-symmetric-straight-pairs-pass',
        title: 'Straight Pairs Pass',
        trigger: 'Straight pairs let a fake pass',
        story:
          'Pairing straight would let this tree pass; the crossed pair does not — a’s written gap on the left now faces b’s real right child 3, a gap against a node, and that no is the answer from below, decided before either child call.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the crossed pair decides',
          // [1,2,2,null,3,null,3]: both twos carry the same child on the same side.
          values: [2, 0, 3],
          labels: ['a = 2', 'nil', '3'],
          secondary: [2, 0, 3],
          secondaryLabels: ['b = 2', 'nil', '3'],
          marks: [1],
          secondaryMarks: [2],
          cursors: [
            { at: 1, label: 'a.left', tone: 'left' },
            { at: 2, label: 'b.right', tone: 'right', lane: 'bottom' },
          ],
          band: { from: 1, to: 2 },
          note: 'identical is not mirrored',
        }),
        motifIds: [...IS_SYMMETRIC_MOTIFS, 'visit-slot', 'subtree-return'],
      },
      {
        id: 'prep-trees-is-symmetric-each-generation',
        title: 'Each Generation',
        trigger: 'Nil must stay in the row',
        story:
          'Written out one generation line at a time with every gap kept in its slot, level 2 reads nil, 3, nil, 3, and the crossed pairs match it from both ends: the outer pair is a written gap against a real 3, so the row is no palindrome and the tree is not symmetric.',
        art: drawn({
          archetype: 'layers',
          caption: 'read each generation both ways',
          // Level sizes 1, 2, 4 — the nils have to keep their slots or the row lies.
          values: [1, 2, 2, 0, 3, 0, 3],
          labels: ['1', '2', '2', 'nil', '3', 'nil', '3'],
          secondary: [1, 2, 4],
          secondaryLabels: ['root', 'level 1', 'level 2'],
          marks: [3, 6],
          focus: 3,
          band: { label: 'a nil facing a real node fails on shape alone' },
          note: 'no palindrome',
        }),
        motifIds: [...IS_SYMMETRIC_MOTIFS, 'generation-line'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-longest-path-with-different-adjacent-characters'),
    eyebrow: 'Letters bar edges',
    method: 'General tree · two chains meet, one leaves',
    accent: 'ice',
    requiredMotifIds: LONGEST_LETTER_PATH_MOTIFS,
    samples: [
      {
        id: 'prep-trees-longest-path-with-different-adjacent-characters-same-letter-below',
        title: 'Same Letter Below',
        trigger: 'Same letter? Visit, then discard',
        story:
          'Node b has its whole litter scanned; the matching b bars that edge, so only d’s chain — the leaf d itself, a chain of one — reaches the two tallest children, and one chain leaves as the answer from below. The barred child is still walked, in case the best one-bend path hides inside it.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a matching letter bars the edge',
          // parent = [-1,0,0,1,1], s = "abcbd": edge 1→3 is b against b.
          values: [0, 1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'b', 'd'],
          secondary: [0, 0, 0, 1, 1],
          marks: [4],
          focus: 1,
          cursors: [
            { at: 3, label: 'b again', tone: 'pivot' },
            { at: 4, label: 'd, usable', tone: 'write' },
          ],
          band: { label: 'the child is still visited, only its chain is dropped' },
          note: 'letters sit on nodes',
        }),
        motifIds: [...LONGEST_LETTER_PATH_MOTIFS, 'height-from-leaves'],
      },
      {
        id: 'prep-trees-longest-path-with-different-adjacent-characters-where-chains-meet',
        title: 'Where Chains Meet',
        trigger: 'Two chains meet, one leaves',
        story:
          'The whole litter scanned, the one-bend path takes both legs from the fork at once — the two tallest children plus this node, four letters with no barred edge among them — while only the longer leg leaves as the answer from below.',
        art: drawn({
          archetype: 'chain',
          caption: 'two chains meet at the bend',
          // d–b–a–c, the path that bends at node 0 and uses both of its usable children.
          values: [4, 1, 0, 2],
          labels: ['d', 'b', 'a', 'c'],
          marks: [0, 1, 2, 3],
          focus: 2,
          cursors: [{ at: 2, label: 'the bend', tone: 'pivot' }],
          band: { label: 'the bend node is counted exactly once' },
          note: 'count 4 nodes, not 3 edges',
        }),
        motifIds: [...LONGEST_LETTER_PATH_MOTIFS, 'fork-legs-sum'],
      },
      {
        id: 'prep-trees-longest-path-with-different-adjacent-characters-array-of-parents',
        title: 'Array Of Parents',
        trigger: 'Build child lists first',
        story:
          'The tree arrives as one parent entry per node, so the child lists are built before any walk begins: until they exist no node can have its whole litter scanned, no two tallest children kept, no one-bend path measured and no answer from below handed up — and every leaf ends with an empty litter.',
        art: drawn({
          archetype: 'rail',
          caption: 'tree as a parent array',
          values: [0, 1, 2, 3, 4],
          labels: ['−1', '0', '0', '1', '1'],
          marks: [0],
          cursors: [{ at: 0, label: 'root has −1', tone: 'pivot' }],
          band: { from: 1, to: 4, label: 'every other entry names a real parent' },
          note: 'a general tree, not binary',
        }),
        motifIds: [...LONGEST_LETTER_PATH_MOTIFS, 'empty-child-list'],
      },
    ],
  },
  {
    problem: requireTreeProblemC(
      'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
    ),
    eyebrow: 'In-order becomes a ring',
    method: 'BST in-order · trail last, close the ring',
    accent: 'amber',
    requiredMotifIds: BST_TO_DLL_MOTIFS,
    samples: [
      {
        id: 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list-left-then-node',
        title: 'Left Then Node',
        trigger: 'The left subtree links first',
        story:
          'The visit falls between the children, so the whole left subtree is strung on — down the left spine to the smallest node first — before this one takes its turn, and every numbered coupling and back coupling written here extends one strictly rising chain of the same nodes, relinked, not copied.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'visit between the children',
          // BST 4(2(1,3),5): node 1 is already linked, and 2 is being visited now.
          values: [4, 2, 5, 1, 3],
          labels: ['4', '2', '5', '1', '3'],
          secondary: [0, 0, 0, 1, 1],
          marks: [3],
          focus: 1,
          cursors: [{ at: 3, label: 'last', tone: 'left' }],
          band: { label: 'in-order visit order is already sorted order' },
          note: 'left, node, right',
        }),
        motifIds: [...BST_TO_DLL_MOTIFS, 'left-spine', 'relinked-not-copied'],
      },
      {
        id: 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list-trailing-last',
        title: 'Trailing Last',
        trigger: 'last.right = node, node.left = last',
        story:
          'Last is the handle in hand on the largest node linked so far, so one numbered coupling forward and one back coupling home admit the newcomer — the visit between the children keeps the chain strictly rising, and these are the same nodes, relinked, not copied.',
        art: drawn({
          archetype: 'chain',
          caption: 'one chain, two threads',
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [0, 1, 2],
          secondaryMarks: [2],
          focus: 3,
          cursors: [
            { at: 2, label: 'last', tone: 'left' },
            { at: 3, label: 'node', tone: 'write' },
          ],
          band: { label: 'the same nodes, spliced — nothing is rebuilt' },
          note: 'then last = node',
        }),
        motifIds: [...BST_TO_DLL_MOTIFS, 'held-handle', 'relinked-not-copied'],
      },
      {
        id: 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list-both-ends-owe',
        title: 'Both Ends Owe',
        trigger: 'Both ends still point at nothing',
        story:
          'Every interior node has both couplings and the whole chain is strictly rising, yet the ring is still open: first — the bottom of the left spine, the node the between-the-children visit reached before any other — still owes its back coupling, and last still owes its numbered coupling.',
        art: drawn({
          archetype: 'ring',
          caption: 'the seam nobody spot-checks',
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [4, 0],
          cursors: [
            { at: 4, label: 'last', tone: 'left' },
            { at: 0, label: 'first', tone: 'right' },
          ],
          band: { from: 4, to: 0, label: 'only the two ends can reveal an open list' },
          note: 'first.left = last',
        }),
        motifIds: [...BST_TO_DLL_MOTIFS, 'left-spine'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-convert-binary-tree-to-doubly'),
    eyebrow: 'In-order, tail appended',
    method: 'In-order · append to one growing chain',
    accent: 'ice',
    requiredMotifIds: TREE_TO_DLL_MOTIFS,
    samples: [
      {
        id: 'prep-trees-convert-binary-tree-to-doubly-root-in-middle',
        title: 'Root In Middle',
        trigger: 'Return the head, not the root',
        story:
          'The visit falls between the children, so the root lands in the middle of the finished chain and the head is the bottom of the left spine: the one handle in hand worth returning, with a null terminus at each end and every numbered coupling and back coupling in between — each car a fresh copy of a tree node’s value.',
        art: drawn({
          archetype: 'chain',
          caption: 'return the head, not the root',
          // 7(9(2,·),4(8,·)) in-order: 2, 9, 7, 8, 4 — in-order, and not sorted.
          values: [2, 9, 7, 8, 4],
          labels: ['2', '9', '7', '8', '4'],
          marks: [0],
          focus: 2,
          cursors: [
            { at: 0, label: 'return head', tone: 'write' },
            { at: 2, label: 'the root', tone: 'pivot' },
          ],
          band: { label: 'a caller given the root sees only the right half' },
          note: 'in-order, not sorted',
        }),
        motifIds: [...TREE_TO_DLL_MOTIFS, 'left-spine'],
      },
      {
        id: 'prep-trees-convert-binary-tree-to-doubly-prev-trails-behind',
        title: 'Prev Trails Behind',
        trigger: 'prev lives outside the recursion',
        story:
          'Prev is the handle in hand on the tail of everything linked so far, so the visit between the children writes one numbered coupling forward and one back coupling home before the right side runs — the head keeps its null terminus, and each new car is a copy of the node just visited.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'prev trails one node behind',
          values: [7, 9, 4, 2, 8],
          labels: ['7', '9', '4', '2', '8'],
          secondary: [0, 0, 0, 1, 2],
          marks: [3, 1],
          focus: 0,
          cursors: [{ at: 1, label: 'prev', tone: 'left' }],
          band: { label: 'passed by value, every branch starts from a stale tail' },
          note: 'one shared prev',
        }),
        motifIds: [...TREE_TO_DLL_MOTIFS],
      },
      {
        id: 'prep-trees-convert-binary-tree-to-doubly-two-nil-ends',
        title: 'Two Nil Ends',
        trigger: 'No ring here: both ends nil',
        story:
          'Both ends of this chain stop at a null terminus — no ring closes here — so the head, the bottom of the left spine and the first node the between-the-children visit reached, is the one handle in hand that reaches every numbered coupling and every back coupling.',
        art: drawn({
          archetype: 'rail',
          caption: 'both ends stop at nil',
          // The same in-order chain, drawn with its two nil terminators in place.
          values: [0, 2, 9, 7, 8, 4, 0],
          labels: ['nil', '2', '9', '7', '8', '4', 'nil'],
          marks: [1, 5],
          hollowMarks: [0, 6],
          cursors: [
            { at: 1, label: 'head', tone: 'write' },
            { at: 5, label: 'tail', tone: 'left' },
          ],
          band: { from: 1, to: 5, label: 'contrast the BST variant, which must be closed' },
          note: 'not circular',
        }),
        motifIds: [...TREE_TO_DLL_MOTIFS, 'left-spine'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-convert-sorted-array-to-bst'),
    eyebrow: 'Sorted array, balanced tree',
    method: 'Sorted array · middle up, halves down',
    accent: 'amber',
    requiredMotifIds: SORTED_ARRAY_TO_BST_MOTIFS,
    samples: [
      {
        id: 'prep-trees-convert-sorted-array-to-bst-middle-rules',
        title: 'Middle Rules',
        trigger: 'The middle of the range is root',
        story:
          'The row is already the strictly rising order a correct in-order walk would read, so its middle goes up as the root — smaller left, larger right — and each half recurses inside the bounds it inherits, the two differing by at most one element and so by at most one in height above the ground.',
        art: drawn({
          archetype: 'tree',
          caption: 'the middle rules the range',
          // The middle leaves the row entirely — it is drawn in the root box — so the
          // two halves below hold exactly the elements each subtree owns.
          values: [1, 2, 3, 5, 6, 7],
          labels: ['1', '2', '3', '5', '6', '7'],
          secondaryLabels: ['1 2 3', '5 6 7'],
          band: { label: 'root 4' },
          note: 'halves differ by at most one',
        }),
        motifIds: [...SORTED_ARRAY_TO_BST_MOTIFS, 'height-from-leaves'],
      },
      {
        id: 'prep-trees-convert-sorted-array-to-bst-the-two-slices',
        title: 'The Two Slices',
        trigger: 'Pass m−1 and m+1, never m',
        story:
          'The chosen middle never travels into either half: l..m−1 and m+1..r are the inherited bounds each child must sit inside — smaller left, larger right — and each slice is still strictly rising on its own.',
        art: drawn({
          archetype: 'rail',
          caption: 'each subtree owns a slice',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['1', '2', '3', '4', '5', '6', '7'],
          marks: [3],
          cursors: [
            { at: 0, label: 'l', tone: 'left' },
            { at: 3, label: 'm', tone: 'pivot' },
            { at: 6, label: 'r', tone: 'right' },
          ],
          band: { from: 0, to: 2, label: 'the left child owns exactly l..m−1' },
          note: 'm = l + (r − l) / 2',
        }),
        motifIds: SORTED_ARRAY_TO_BST_MOTIFS,
      },
      {
        id: 'prep-trees-convert-sorted-array-to-bst-balanced-free',
        title: 'Balanced Free',
        trigger: 'Halves make it balanced free',
        story:
          'Every node’s inherited bounds are half its parent’s and its two halves differ by at most one, so the strictly rising row stacks — smaller left, larger right — into a tree whose height above the ground evens out without a single rotation.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'balanced by construction',
          values: [4, 2, 6, 1, 3, 5, 7],
          labels: ['4', '2', '6', '1', '3', '5', '7'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [1, 2],
          focus: 0,
          band: { label: 'each level halves the slice its parent held' },
          note: 'no rotations needed',
        }),
        motifIds: [...SORTED_ARRAY_TO_BST_MOTIFS, 'height-from-leaves'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-convert-sorted-linked-list-to-bst'),
    eyebrow: 'List read once, forward',
    method: 'Sorted list · build left, take head, right',
    accent: 'ice',
    requiredMotifIds: SORTED_LIST_TO_BST_MOTIFS,
    samples: [
      {
        id: 'prep-trees-convert-sorted-linked-list-to-bst-count-first',
        title: 'Count First',
        trigger: 'Count n, then build by bounds',
        story:
          'Only the node already in hand is reachable and only its numbered coupling leads on, so this strictly rising list is counted once and the build then runs on inherited bounds alone, taking each node between its two child builds while one shared cursor advances.',
        art: drawn({
          archetype: 'chain',
          caption: 'no random access here',
          values: [-10, -3, 0, 5, 9],
          labels: ['−10', '−3', '0', '5', '9'],
          marks: [0],
          cursors: [{ at: 0, label: 'head', tone: 'read' }],
          band: { label: 'the recursion is driven by counts, never by pointers' },
          note: 'n = 5',
        }),
        motifIds: [...SORTED_LIST_TO_BST_MOTIFS, 'next-coupling', 'inherited-window'],
      },
      {
        id: 'prep-trees-convert-sorted-linked-list-to-bst-list-order-wins',
        title: 'List Order Wins',
        trigger: 'Build left, take head, build right',
        story:
          'Taking the node between the two child builds asks for nodes in exactly list order, so one shared cursor follows each numbered coupling once — the strictly rising list read forward, the handle in hand never reaching backwards.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'build order is list order',
          values: [-10, -3, 0, 5, 9],
          labels: ['−10', '−3', '0', '5', '9'],
          secondary: [1, 2, 3, 4, 5],
          secondaryLabels: ['1st', '2nd', '3rd', '4th', '5th'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 2, label: 'head now', tone: 'read' },
            { at: 2, label: '3rd asked for', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 4 },
          note: 'one cursor, advanced once',
        }),
        motifIds: [...SORTED_LIST_TO_BST_MOTIFS, 'next-coupling'],
      },
      {
        id: 'prep-trees-convert-sorted-linked-list-to-bst-shape-from-counts',
        title: 'Shape From Counts',
        trigger: 'Counts shape it, the walk fills it',
        story:
          'The inherited bounds fix the shape from counts alone while the walk fills the values: taken between its two child builds, each node is whatever the handle in hand points at before the one shared cursor advances, so the strictly rising list lands in order.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'counts shape, the walk fills',
          // [−10,−3,0,5,9] with n = 5: the third node consumed becomes the root, so the
          // whole left subtree (−10, then −3) is already built when the root takes its turn.
          values: [0, -10, 5, -3, 9],
          labels: ['0', '−10', '5', '−3', '9'],
          secondary: [0, 0, 0, 1, 2],
          marks: [1, 3],
          focus: 0,
          cursors: [{ at: 3, label: '2nd taken', tone: 'read' }],
          band: { label: 'the lower middle makes −10 the parent of −3' },
          note: 'root is the 3rd node',
        }),
        motifIds: [...SORTED_LIST_TO_BST_MOTIFS, 'inherited-window'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-serialize-and-deserialize'),
    eyebrow: 'Level order, gaps written',
    method: 'Level order · a marker for every gap',
    accent: 'amber',
    requiredMotifIds: LEVEL_CODEC_MOTIFS,
    samples: [
      {
        id: 'prep-trees-serialize-and-deserialize-levels-with-gaps',
        title: 'Levels With Gaps',
        trigger: 'Push nil children too',
        story:
          'One generation line closes before the next begins, gaps included: a missing child is written rather than skipped and pushes nothing, while real children join the back as the front leaves — and the two leaves here, both children absent, write four markers between them.',
        art: drawn({
          archetype: 'layers',
          caption: 'levels, gaps included',
          values: [1, 2, 3, 0, 0, 0, 0],
          labels: ['1', '2', '3', '#', '#', '#', '#'],
          secondary: [1, 2, 4],
          secondaryLabels: ['root', 'level 1', 'level 2'],
          marks: [0, 1, 2],
          focus: 0,
          band: { label: 'every gap is written, so position never slips' },
          note: '1,2,3,#,#,#,#',
        }),
        motifIds: [...LEVEL_CODEC_MOTIFS, 'leaf-verdict'],
      },
      {
        id: 'prep-trees-serialize-and-deserialize-front-takes-two',
        title: 'Front Takes Two',
        trigger: 'Hand out tokens in pairs',
        story:
          'Only the front leaves, so the parent waiting there claims the next two tokens: a written gap among them adds nothing to the back, one whole generation line is served before the next begins, and a parent handed two gaps is a node with both children absent.',
        art: drawn({
          archetype: 'queue',
          caption: 'the front is owed two tokens',
          values: [2, 3],
          labels: ['2', '3'],
          marks: [0],
          focus: 0,
          cursors: [{ at: 0, label: 'takes the next two', tone: 'read' }],
          band: { from: 0, to: 1, label: 'real nodes still owed their children' },
          note: 'a # pushes nothing',
        }),
        motifIds: [...LEVEL_CODEC_MOTIFS, 'leaf-verdict'],
      },
      {
        id: 'prep-trees-serialize-and-deserialize-position-is-shape',
        title: 'Position Is Shape',
        trigger: 'Drop one #, lose every subtree',
        story:
          'The string is one generation line after another: the k-th real node, reached when it is served from the front, owns the next pair, and every missing child is written rather than skipped — drop one and every parent behind it claims the wrong two.',
        art: drawn({
          archetype: 'rail',
          caption: 'position carries the shape',
          values: [1, 2, 3, 0, 0, 0, 0],
          labels: ['1', '2', '3', '#', '#', '#', '#'],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 5, 6],
          cursors: [{ at: 1, label: 'owns the next pair', tone: 'read' }],
          band: { from: 3, to: 4, label: 'node 2 takes exactly these two' },
          note: 'drop one # and all of it shifts',
        }),
        motifIds: LEVEL_CODEC_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-serialize-and-deserialize-binary-tree'),
    eyebrow: 'Preorder with nulls',
    method: 'Preorder · explicit nulls, one shared cursor',
    accent: 'ice',
    requiredMotifIds: PREORDER_CODEC_MOTIFS,
    samples: [
      {
        id: 'prep-trees-serialize-and-deserialize-binary-tree-node-written-first',
        title: 'Node Written First',
        trigger: 'Write the node, then both sides',
        story:
          'The visit slot sits before both child calls, so a node is written first and read first; the whole left line of descent finishes before its sibling on the right begins, every missing child is written as a token of its own, and one shared cursor advances once per token.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the node, then its two sides',
          // 1(2, 3(4, 5)): the left subtree finishes entirely before the right begins.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          secondary: [0, 0, 0, 2, 2],
          marks: [0],
          focus: 0,
          cursors: [
            { at: 1, label: 'all of this next', tone: 'read' },
            { at: 2, label: 'then this', tone: 'right' },
          ],
          band: { label: 'a node is written before either of its children' },
          note: 'left finishes first',
        }),
        motifIds: PREORDER_CODEC_MOTIFS,
      },
      {
        id: 'prep-trees-serialize-and-deserialize-binary-tree-eleven-for-five',
        title: 'Eleven For Five',
        trigger: 'Nulls are tokens, not silence',
        story:
          'Eleven tokens carry five nodes because every written gap costs one too: node 2 is followed at once by both of its nulls — both children absent — since its whole left line finishes before the sibling, and one shared cursor walks the lot, each node before its children.',
        art: drawn({
          archetype: 'rail',
          caption: 'every gap is a token',
          values: [1, 2, 0, 0, 3, 4, 0, 0, 5, 0, 0],
          labels: ['1', '2', 'null', 'null', '3', '4', 'null', 'null', '5', 'null', 'null'],
          marks: [0, 1, 4, 5, 8],
          hollowMarks: [2, 3, 6, 7, 9, 10],
          cursors: [{ at: 0, label: 'one cursor', tone: 'read' }],
          band: { from: 1, to: 3, label: 'node 2 and both of its nulls' },
          note: 'split on the comma',
        }),
        motifIds: [...PREORDER_CODEC_MOTIFS, 'leaf-verdict'],
      },
      {
        id: 'prep-trees-serialize-and-deserialize-binary-tree-frames-share-one',
        title: 'Frames Share One',
        trigger: 'One index, never a copy',
        story:
          'Every frame reads from the one shared cursor, never a copy, so a written gap returns at once as an empty answer from below — and each frame, having consumed its own node before either child call, sees its whole left line finish before its right side is even read.',
        art: drawn({
          archetype: 'stack',
          caption: 'one cursor for every frame',
          values: [1, 3, 4],
          secondary: [1, 3, 4],
          secondaryLabels: ['open frames'],
          marks: [2],
          cursors: [{ at: 2, label: 'reads the next token', tone: 'read' }],
          note: 'a copied index re-reads tokens',
        }),
        motifIds: [...PREORDER_CODEC_MOTIFS, 'subtree-return'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
