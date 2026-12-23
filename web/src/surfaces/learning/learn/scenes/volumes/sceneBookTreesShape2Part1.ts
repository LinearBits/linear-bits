import { requireTreeProblemC } from '../problems/sceneTreeProblemsC';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const TREE_SCENE_ENTRIES_SHAPE2_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
