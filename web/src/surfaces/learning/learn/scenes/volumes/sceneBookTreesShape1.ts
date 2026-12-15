import type { SceneMotifId } from '../sceneMotifs';
import { requireTreeProblemC } from '../problems/sceneTreeProblemsC';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The shape clinic, part one: the measuring recursions.
 *
 * A tree here is a royal court — a root, children below it, an ancestry line
 * back up, and levels that hold a whole generation. Every problem in this file
 * measures the court's shape with one post-order pass, so each scene has to say
 * *when* the visit happens relative to the children: a node is scored only after
 * both sides have finished, and the single number it hands back is what its
 * parent is allowed to build on.
 *
 * That is also why the pictures alternate between the tree itself and the thing
 * the tree hands upward. A binary-tree plate shows the shape and the bend; a
 * `layers` plate cuts the same tree into generations; a `chain` or a `rail`
 * shows the one value that climbs the ancestry line while the two-branch answer
 * stays behind in a global.
 *
 * The vocabulary is the tree vocabulary: a height measured up from the farthest
 * leaf, a path that turns at exactly one node, a running top two over a child
 * list, a −1 that is a verdict rather than a measurement. A few tokens come from
 * elsewhere, and only where the picture is genuinely the same one: a global
 * maximum really is a best-so-far lantern, a height used to file a node really is
 * a count used as a shelf index, a link banked before it is overwritten really is
 * a saved successor, and a level-order walk that enqueues its nils really is a
 * queue whose front is served first.
 */

const MAX_PATH_SUM_MOTIFS = [
  'post-order-visit',
  'subtree-return',
  'bend-node',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const FIND_LEAVES_MOTIFS = [
  'post-order-visit',
  'height-from-leaves',
  'subtree-return',
  'group-answer',
] as const satisfies readonly SceneMotifId[];

const FLIP_TREE_MOTIFS = [
  'post-order-visit',
  'crossed-pair',
  'subtree-return',
  'saved-successor',
] as const satisfies readonly SceneMotifId[];

const GET_DIAMETER_MOTIFS = [
  'post-order-visit',
  'height-from-leaves',
  'bend-node',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const NARY_DIAMETER_MOTIFS = [
  'post-order-visit',
  'whole-litter-scan',
  'top-two-children',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const GET_HEIGHT_MOTIFS = [
  'post-order-visit',
  'height-from-leaves',
  'subtree-return',
] as const satisfies readonly SceneMotifId[];

const NARY_HEIGHT_MOTIFS = [
  'post-order-visit',
  'whole-litter-scan',
  'height-from-leaves',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const IS_BALANCED_MOTIFS = [
  'post-order-visit',
  'height-from-leaves',
  'verdict-sentinel',
  'subtree-return',
] as const satisfies readonly SceneMotifId[];

const IS_COMPLETE_MOTIFS = [
  'queue-lane',
  'written-gap',
  'generation-line',
  'greedy-single-state',
] as const satisfies readonly SceneMotifId[];

/** Trees, shape clinic A: the recursions that measure a court and report upward. */
export const TREE_SCENE_ENTRIES_SHAPE1 = [
  {
    problem: requireTreeProblemC('prep-trees-binary-tree-maximum-path-sum'),
    eyebrow: 'One bend, one branch',
    method: 'Post-order · score two, return one',
    accent: 'amber',
    requiredMotifIds: MAX_PATH_SUM_MOTIFS,
    samples: [
      {
        id: 'prep-trees-binary-tree-maximum-path-sum-gains-come-home',
        title: 'Gains Come Home',
        trigger: 'Both child gains known? Score the node',
        story:
          'Node twenty is scored in the slot after both child calls return, where a negative gain contributes nothing, the running best keeps the two-branch bend, and exactly one branch is handed upward.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'children first, then the node',
          // [-10,9,20,null,null,15,7]: both gains reach 20 before 20 is scored.
          values: [-10, 9, 20, 15, 7],
          secondary: [0, 0, 0, 2, 2],
          marks: [3, 4],
          focus: 2,
          cursors: [
            { at: 3, label: 'gain 15', tone: 'read' },
            { at: 4, label: 'gain 7', tone: 'read' },
          ],
          band: { label: 'a node is scored after both children, never before' },
          note: 'clamp at 0',
        }),
        motifIds: [...MAX_PATH_SUM_MOTIFS, 'visit-slot'],
      },
      {
        id: 'prep-trees-binary-tree-maximum-path-sum-bend-at-twenty',
        title: 'Bend At Twenty',
        trigger: 'The path bends at exactly one node',
        story:
          'Both gains arrive before twenty scores, so the running best takes fifteen plus twenty plus seven: two downward legs added at the one node where the path turns, with only the larger leg handed to the parent.',
        art: drawn({
          archetype: 'chain',
          caption: 'the path that bends here',
          values: [15, 20, 7],
          labels: ['15', '20', '7'],
          marks: [0, 1, 2],
          focus: 1,
          cursors: [{ at: 1, label: 'bends here', tone: 'pivot' }],
          band: { label: 'the answer path visits twenty exactly once' },
          note: '15 + 20 + 7 = 42',
        }),
        motifIds: [...MAX_PATH_SUM_MOTIFS, 'fork-legs-sum'],
      },
      {
        id: 'prep-trees-binary-tree-maximum-path-sum-one-branch-leaves',
        title: 'One Branch Leaves',
        trigger: 'Never return the two-branch sum',
        story:
          'Twenty scores forty-two across both branches once its children finish, yet hands up only thirty-five, its larger side alone: a tree path runs parent to child, so the bend can never climb, and the running best, not the return, holds the answer.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'score two, return one',
          values: [15, 20, 7],
          labels: ['15', '20', '7'],
          secondary: [20, 15],
          secondaryLabels: ['node', 'one branch'],
          // marks pair with secondaryMarks in order, so 20 gates to `node` and 15 to
          // `one branch`; 7 is marked last and deliberately has no partner below.
          marks: [1, 0, 2],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 1, label: 'scores 42', tone: 'write' },
            { at: 1, label: 'returns 35', tone: 'left', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'a fork cannot climb',
        }),
        motifIds: [...MAX_PATH_SUM_MOTIFS, 'downward-only-path'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-find-leaves-of-binary-tree'),
    eyebrow: 'Peeled from the bottom',
    method: 'Post-order · bucket a node by its height',
    accent: 'ice',
    requiredMotifIds: FIND_LEAVES_MOTIFS,
    samples: [
      {
        id: 'prep-trees-find-leaves-of-binary-tree-ground-floor-zero',
        title: 'Ground Floor Zero',
        trigger: 'Leaves fall in round zero, any depth',
        story:
          'An absent child answers minus one, so a node with both children absent finishes at zero and hands that zero up however deep it sits, and every node standing that far above the leaves shares one shelf: the whole first harvest.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'height zero, whatever the depth',
          // [1,2,3,4,5]: leaf 3 sits a level above leaves 4 and 5, and still falls first.
          values: [1, 2, 3, 4, 5],
          secondary: [0, 0, 0, 1, 1],
          marks: [2, 3, 4],
          focus: 2,
          cursors: [
            { at: 2, label: 'round 0', tone: 'write' },
            { at: 4, label: 'round 0', tone: 'write' },
          ],
          band: { label: 'measured from the leaves upward, never from the root' },
          note: 'depth is not height',
        }),
        motifIds: [...FIND_LEAVES_MOTIFS, 'leaf-verdict'],
      },
      {
        id: 'prep-trees-find-leaves-of-binary-tree-buckets-by-height',
        title: 'Buckets By Height',
        trigger: 'Height is the bucket index',
        story:
          'A node is filed only after both children have reported, and the height it hands back — measured up from the farthest leaf below it — is the shelf number whose whole bucket is one harvested round.',
        art: drawn({
          archetype: 'layers',
          caption: 'one bucket per round',
          values: [4, 5, 3, 2, 1],
          secondary: [3, 1, 1],
          secondaryLabels: ['round 0', 'round 1', 'round 2'],
          marks: [0, 1, 2],
          focus: 3,
          band: { label: 'the buckets read in index order are the harvests' },
          note: 'append, never sort',
        }),
        motifIds: [...FIND_LEAVES_MOTIFS, 'count-as-index'],
      },
      {
        id: 'prep-trees-find-leaves-of-binary-tree-chain-peels-slowly',
        title: 'Chain Peels Slowly',
        trigger: 'A chain gives every node its own round',
        story:
          'A left spine of only-children finishes bottom-up, each node handing up a height one above its child, so every node stands a different distance above the leaf and each shelf answers with the single node that shares it.',
        art: drawn({
          archetype: 'chain',
          caption: 'a chain peels slowly',
          values: [1, 2, 3, 4],
          labels: ['1', '2', '3', '4'],
          marks: [3],
          cursors: [
            { at: 3, label: 'round 0', tone: 'write' },
            { at: 0, label: 'round 3', tone: 'read' },
          ],
          band: { label: 'n nodes, n rounds, one node each' },
          note: 'the slow case',
        }),
        motifIds: [...FIND_LEAVES_MOTIFS, 'left-spine'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-flip-tree'),
    eyebrow: 'Cross the two sides',
    method: 'Post-order · flip both sides, then cross',
    accent: 'amber',
    requiredMotifIds: FLIP_TREE_MOTIFS,
    samples: [
      {
        id: 'prep-trees-flip-tree-both-sides-sealed',
        title: 'Both Sides Sealed',
        trigger: 'Flip both sides, then cross them',
        story:
          'Each side hands back a subtree already mirrored down to the nil that returns itself, so in the slot after both child calls node four crosses left against right, banking the old left pointer before it is overwritten.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'sides return already flipped',
          // [4,2,7,1,3,6,9] after both child calls: 2 and 7 already hold mirrored
          // children (3,1 and 9,6), while 4 has not crossed its own two sides yet.
          values: [4, 2, 7, 3, 1, 9, 6],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [3, 4, 5, 6],
          focus: 0,
          cursors: [
            { at: 1, label: 'flipped', tone: 'left' },
            { at: 2, label: 'flipped', tone: 'right' },
          ],
          band: { label: 'a node only crosses two subtrees that are already done' },
          note: 'nil returns nil',
        }),
        motifIds: [...FLIP_TREE_MOTIFS, 'visit-slot'],
      },
      {
        id: 'prep-trees-flip-tree-one-line-late',
        title: 'One Line Late',
        trigger: 'Overwrite left and the right is lost',
        story:
          'Writing the left side first destroys the pointer the next line reads, so the old left is banked before the two are crossed; each side must come back finished on its own, and nil still returns nil.',
        art: drawn({
          archetype: 'rail',
          caption: 'one line too early',
          values: [1, 2],
          labels: ['left ← old right', 'right ← old left'],
          marks: [0],
          cursors: [
            { at: 0, label: 'overwrites left', tone: 'pivot' },
            { at: 1, label: 'reads it back', tone: 'read' },
          ],
          band: { from: 0, to: 1, label: 'bank one side first' },
          note: 'one subtree lost',
        }),
        motifIds: [...FLIP_TREE_MOTIFS],
      },
      {
        id: 'prep-trees-flip-tree-symmetric-proves-nothing',
        title: 'Symmetric Proves Nothing',
        trigger: 'Symmetric input can hide the bug',
        story:
          'Read one whole generation before the next, the flipped tree reverses every row once each side comes back finished and left is crossed against right, yet a symmetric tree returns identical and never catches a pointer overwritten before it was banked.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same nodes, mirrored order',
          values: [4, 2, 7, 1, 3, 6, 9],
          secondary: [4, 7, 2, 9, 6, 3, 1],
          marks: [1, 2],
          secondaryMarks: [1, 2],
          cursors: [{ at: 0, label: 'root holds still', tone: 'pivot' }],
          band: { from: 0, to: 6 },
          note: 'each generation reverses',
        }),
        motifIds: [...FLIP_TREE_MOTIFS, 'mirror-swap', 'generation-line'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-get-diameter'),
    eyebrow: 'Two heights meet',
    method: 'Height recursion · add both at the bend',
    accent: 'ice',
    requiredMotifIds: GET_DIAMETER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-get-diameter-bend-below-root',
        title: 'Bend Below Root',
        trigger: 'The diameter can miss the root',
        story:
          'Both child heights, counted up from the leaves, finish before node two adds them into four edges, so the path turns at exactly one node; the running best keeps a diameter the root never sees while each node hands up one number only, its taller side plus one.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the bend below the root',
          // Root 1 has one child; the longest path 6-4-2-5-7 bends at 2, not at 1.
          values: [1, 2, 4, 5, 6, 7],
          secondary: [0, 0, 1, 1, 2, 3],
          marks: [1, 2, 3, 4, 5],
          focus: 1,
          cursors: [
            { at: 1, label: 'bend here', tone: 'pivot' },
            { at: 0, label: 'root misses it', tone: 'read' },
          ],
          band: { label: 'the answer is global because the bend can be anywhere' },
          note: '4 edges',
        }),
        motifIds: [...GET_DIAMETER_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-get-diameter-two-numbers-leave',
        title: 'Two Numbers Leave',
        trigger: 'Return the height, not the diameter',
        story:
          'Two different numbers leave one node: the running best takes both finished child heights added together at the single node where the path turns, while only one more than the taller child climbs to the parent as a height above the leaves.',
        art: drawn({
          archetype: 'rail',
          caption: 'two numbers, one node',
          values: [4, 3],
          labels: ['best 2 + 2 = 4', 'height 1 + 2 = 3'],
          marks: [0],
          cursors: [
            { at: 0, label: 'stays global', tone: 'write' },
            { at: 1, label: 'climbs upward', tone: 'left' },
          ],
          band: { from: 0, to: 1, label: 'return the height only' },
          note: 'never the diameter',
        }),
        motifIds: [...GET_DIAMETER_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-get-diameter-chain-bends-once',
        title: 'Chain Bends Once',
        trigger: 'Skewed tree bends at its head',
        story:
          'A skewed chain leaves every node at least one empty side, so the two legs added at the turn are a finished height counted up from the last node and a zero, and the running best takes that single bend at the head.',
        art: drawn({
          archetype: 'chain',
          caption: 'a chain bends once',
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [0, 1, 2, 3, 4],
          cursors: [{ at: 0, label: 'bend here', tone: 'pivot' }],
          band: { label: 'one arm of the bend has no partner' },
          note: 'n − 1 edges',
        }),
        motifIds: [...GET_DIAMETER_MOTIFS, 'fork-legs-sum'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-nary-tree-diameter'),
    eyebrow: 'Two tallest children',
    method: 'Child list · running top two, then bend',
    accent: 'amber',
    requiredMotifIds: NARY_DIAMETER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-nary-tree-diameter-two-tallest-meet',
        title: 'Two Tallest Meet',
        trigger: 'Join the two tallest child subtrees',
        story:
          'The whole child list is read, four finished heights in all, but the running top two keeps only the tallest pair — two and one — so the running best records five edges through the one node where the path turns.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the two tallest children',
          // Root 1 has four children; the path 7-6-3-1-4-8 uses only the tallest two.
          values: [1, 2, 3, 4, 5, 6, 7, 8],
          secondary: [0, 0, 0, 0, 0, 2, 5, 3],
          marks: [0, 2, 3, 5, 6, 7],
          focus: 0,
          cursors: [
            { at: 2, label: 'top1 = 2', tone: 'left' },
            { at: 3, label: 'top2 = 1', tone: 'right' },
          ],
          band: { label: 'four children, and only the two tallest matter' },
          note: '2 + 1 + 2 edges',
        }),
        motifIds: [...NARY_DIAMETER_MOTIFS, 'bend-node'],
      },
      {
        id: 'prep-trees-nary-tree-diameter-pair-survives-loop',
        title: 'Pair Survives Loop',
        trigger: 'Three or more children? Keep a top two',
        story:
          'Five children each hand up one finished height, so the running top two must carry the tallest pair across the whole child list, dropping the weaker of the two as a taller child arrives, before the running best can add them and two edges.',
        art: drawn({
          archetype: 'rail',
          caption: 'the pair carries across',
          values: [1, 0, 2, 0, 1],
          labels: ['h 1', 'h 0', 'h 2', 'h 0', 'h 1'],
          marks: [0, 2],
          cursors: [
            { at: 2, label: 'top1', tone: 'left' },
            { at: 0, label: 'top2', tone: 'right' },
          ],
          band: { from: 0, to: 4, label: 'the pair must survive every child' },
          note: 'never reset it',
        }),
        motifIds: [...NARY_DIAMETER_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-nary-tree-diameter-empty-child-list',
        title: 'Empty Child List',
        trigger: 'No children, and no nil to stop on',
        story:
          'A node reads its entire child list and finds it empty, finishing at height zero with no nil to bottom out on, and a single child leaves the second of the top two at minus one, so the running best sees one branch only: top1 + 1.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a leaf with no children',
          values: [1, 2, 3],
          secondary: [0, 0, 1],
          marks: [2],
          focus: 2,
          cursors: [
            { at: 0, label: 'top2 = −1', tone: 'right' },
            { at: 2, label: 'height 0', tone: 'write' },
          ],
          band: { label: 'an empty children list, not a nil pointer' },
          note: 'one child only',
        }),
        motifIds: [...NARY_DIAMETER_MOTIFS, 'empty-child-list'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-get-height'),
    eyebrow: 'One above the taller',
    method: 'Post-order · one above the taller child',
    accent: 'ice',
    requiredMotifIds: GET_HEIGHT_MOTIFS,
    samples: [
      {
        id: 'prep-trees-get-height-nil-pays-zero',
        title: 'Nil Pays Zero',
        trigger: 'Nil is zero, so a leaf is one',
        story:
          'Each nil child hands back zero, so the leaf nine finishes at one; node twenty stands one above its taller child in the slot after both child calls, leaving the root at height three — its own level plus the two below — once both sides have reported.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'nil returns zero',
          values: [3, 9, 20, 15, 7],
          secondary: [0, 0, 0, 2, 2],
          marks: [3, 4],
          focus: 2,
          cursors: [
            { at: 1, label: 'leaf = 1', tone: 'write' },
            { at: 2, label: '1 + max', tone: 'left' },
            { at: 0, label: 'height 3', tone: 'pivot' },
          ],
          band: { label: 'a nil side returns zero, so no leaf case is needed' },
          note: 'no shortcut',
        }),
        motifIds: [...GET_HEIGHT_MOTIFS, 'visit-slot'],
      },
      {
        id: 'prep-trees-get-height-three-levels-tall',
        title: 'Three Levels Tall',
        trigger: 'Nil = 0 counts nodes, not edges',
        story:
          'Counting up from a nil that pays zero makes the height a count of generations rather than edges, so three levels answer three, not two; each node still finishes after both children and hands up one above the taller.',
        art: drawn({
          archetype: 'layers',
          caption: 'three levels, height three',
          values: [3, 9, 20, 15, 7],
          secondary: [1, 2, 2],
          secondaryLabels: ['level 1', 'level 2', 'level 3'],
          marks: [0, 2, 3],
          focus: 3,
          band: { label: 'nodes or edges is a contract, fixed before coding' },
          note: 'not 2 edges',
        }),
        motifIds: [...GET_HEIGHT_MOTIFS, 'generation-line'],
      },
      {
        id: 'prep-trees-get-height-chain-fills-stack',
        title: 'Chain Fills Stack',
        trigger: 'A chain is the deepest call stack',
        story:
          'A five-node left spine leaves every node at least one nil side paying zero, so each finishes one above the taller of its two sides and the height counted up from the deepest node, five, is also the call-stack depth.',
        art: drawn({
          archetype: 'stack',
          caption: 'a chain fills the stack',
          // Bars are the finished heights down the chain, so the last one is the
          // deepest node (height 1) while the frame plates pile up to five.
          values: [5, 4, 3, 2, 1],
          secondary: [1, 2, 3, 4, 5],
          secondaryLabels: ['open frames'],
          marks: [4],
          cursors: [{ at: 4, label: 'deepest', tone: 'read' }],
          note: 'depth = height',
        }),
        motifIds: [...GET_HEIGHT_MOTIFS, 'left-spine'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-nary-tree-height'),
    eyebrow: 'Tallest of the list',
    method: 'Child list · fold, seeded at zero',
    accent: 'amber',
    requiredMotifIds: NARY_HEIGHT_MOTIFS,
    samples: [
      {
        id: 'prep-trees-nary-tree-height-fold-the-list',
        title: 'Fold The List',
        trigger: 'Fold the children, seeded at zero',
        story:
          'The whole child list folds into one largest-so-far that starts at zero, four finished heights each handed up in turn, so the node answers one above three; starting at the first child instead breaks the moment the list is empty.',
        art: drawn({
          archetype: 'tally',
          caption: 'fold the whole list',
          values: [2, 1, 3, 1],
          labels: ['child 1', 'child 2', 'child 3', 'child 4'],
          marks: [2],
          band: { from: 0, to: 3 },
          note: '1 + 3 = 4',
        }),
        motifIds: [...NARY_HEIGHT_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-nary-tree-height-leaf-reads-one',
        title: 'Leaf Reads One',
        trigger: 'Empty children list? Height one',
        story:
          'A node reads its entire child list, finds an empty list rather than two nils, and finishes at one because the largest-so-far never leaves zero; the root then stands one above the largest height its own list handed back, counted up from its deepest leaf.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the empty list bottoms out',
          values: [1, 2, 3, 4, 5],
          secondary: [0, 0, 0, 0, 1],
          marks: [2, 3],
          focus: 2,
          cursors: [
            { at: 2, label: 'no children', tone: 'write' },
            { at: 0, label: '1 + 2', tone: 'left' },
          ],
          band: { label: 'the base case is an empty list, not a nil pointer' },
          note: 'leaf height 1',
        }),
        motifIds: [...NARY_HEIGHT_MOTIFS, 'empty-child-list'],
      },
      {
        id: 'prep-trees-nary-tree-height-wide-costs-nothing',
        title: 'Wide Costs Nothing',
        trigger: 'Width is free; only height costs',
        story:
          'Six children widen one generation without opening another below it, so reading the whole list still leaves the largest-so-far at one, the root finishes at height two, and the call stack never holds more than two frames.',
        art: drawn({
          archetype: 'layers',
          caption: 'wide costs nothing',
          values: [1, 2, 3, 4, 5, 6, 7],
          secondary: [1, 6],
          secondaryLabels: ['root', 'six children'],
          marks: [1, 2, 3, 4, 5, 6],
          focus: 0,
          band: { label: 'recursion depth follows the height, not the fan-out' },
          note: 'height 2',
        }),
        motifIds: [...NARY_HEIGHT_MOTIFS, 'generation-line'],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-is-balanced'),
    eyebrow: 'Height doubles as verdict',
    method: 'Post-order · a height, or −1 for failed',
    accent: 'ice',
    requiredMotifIds: IS_BALANCED_MOTIFS,
    samples: [
      {
        id: 'prep-trees-is-balanced-two-pans-apart',
        title: 'Sides Two Apart',
        trigger: 'Heights differ by more than one',
        story:
          'Both child heights come back, counted up from the leaves, in the slot after the two calls — three against one — and a gap wider than one turns the number handed up into a minus-one verdict instead of a measurement.',
        art: drawn({
          archetype: 'scale',
          caption: 'the two sides differ by two',
          values: [3, 1],
          labels: ['left height 3', 'right height 1'],
          band: { label: '|3 − 1| > 1, so this node fails' },
          note: 'return −1',
        }),
        motifIds: [...IS_BALANCED_MOTIFS, 'visit-slot'],
      },
      {
        id: 'prep-trees-is-balanced-sentinel-climbs-clean',
        title: 'Sentinel Climbs Clean',
        trigger: 'Never do arithmetic on the −1',
        story:
          'Node four finishes with a height of two on one side and nothing on the other, so the number it hands up is a minus-one verdict, and it climbs the line of ancestors untouched instead of being fed into their height arithmetic.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the sentinel climbs untouched',
          // The chain 4-5-6 hangs under node 2. Node 4 is the first node whose two
          // sides differ by more than one (height 2 against 0), so the −1 is raised
          // there and node 2 and the root only relay it.
          values: [1, 2, 3, 4, 5, 6],
          secondary: [0, 0, 0, 1, 3, 4],
          marks: [3, 4, 5],
          focus: 3,
          cursors: [
            { at: 3, label: '−1 here', tone: 'pivot' },
            { at: 1, label: 'relays it', tone: 'left' },
            { at: 0, label: '−1 arrives', tone: 'read' },
          ],
          band: { label: 'balance is required at every node, not only at the root' },
          note: 'short-circuit',
        }),
        motifIds: [...IS_BALANCED_MOTIFS, 'ancestry-line'],
      },
      {
        id: 'prep-trees-is-balanced-measured-twice-over',
        title: 'Measured Twice Over',
        trigger: 'Recomputing heights costs O(n²)',
        story:
          'Measuring every node’s height afresh re-walks subtrees that already finished once, where a single pass up from the leaves lets the one number a node hands back be its height and its minus-one verdict together.',
        art: drawn({
          archetype: 'tally',
          caption: 'the same height, remeasured',
          values: [5, 4, 3, 2, 1],
          labels: ['1', '2', '3', '4', '5'],
          marks: [0],
          band: { from: 0, to: 4 },
          note: 'one pass instead',
        }),
        motifIds: [...IS_BALANCED_MOTIFS],
      },
    ],
  },
  {
    problem: requireTreeProblemC('prep-trees-is-complete'),
    eyebrow: 'Level order with holes',
    method: 'Queue · enqueue nils, then watch the gap',
    accent: 'amber',
    requiredMotifIds: IS_COMPLETE_MOTIFS,
    samples: [
      {
        id: 'prep-trees-is-complete-nils-ride-along',
        title: 'Nils Ride Along',
        trigger: 'Push nil children into the queue too',
        story:
          'Both children of every real node join the back of the queue, the missing ones written in rather than skipped, so one whole generation waits there before the next, every slot is pushed and served exactly once, and the first hole to leave the front only sets a carried flag instead of ending the walk.',
        art: drawn({
          archetype: 'queue',
          caption: 'nils join the queue too',
          // After 1, 2 and 3 are served: 3 pushed 6 and one nil.
          values: [4, 5, 6, 0],
          labels: ['4', '5', '6', '#'],
          marks: [0, 1, 2],
          focus: 3,
          cursors: [{ at: 3, label: 'first hole', tone: 'pivot' }],
          band: { from: 3, to: 3, label: 'the gap is here' },
          note: 'skip them and all pass',
        }),
        motifIds: [...IS_COMPLETE_MOTIFS, 'amortized-once'],
      },
      {
        id: 'prep-trees-is-complete-real-after-hole',
        title: 'Real After Hole',
        trigger: 'A real node after the gap fails',
        story:
          'One whole generation closes before the next, and the last one reads four, hole, hole, seven — the holes written in, not skipped — so a real node leaves the front of the queue after the carried flag is already set and the tree is rejected.',
        art: drawn({
          archetype: 'layers',
          caption: 'a real node after holes',
          values: [1, 2, 3, 4, 0, 0, 7],
          labels: ['1', '2', '3', '4', '#', '#', '7'],
          secondary: [1, 2, 4],
          secondaryLabels: ['level 1', 'level 2', 'level 3'],
          marks: [0, 1, 2, 3, 6],
          focus: 4,
          band: { label: 'once a hole appears, nothing real may follow it' },
          note: 'rejected',
        }),
        motifIds: [...IS_COMPLETE_MOTIFS],
      },
      {
        id: 'prep-trees-is-complete-ragged-but-legal',
        title: 'Ragged But Legal',
        trigger: 'Last level fills from the left only',
        story:
          'A last generation filled only from the left still passes: node three has a left child, six, and no right, so its missing right child is written into the queue behind six, and the front is served on past that first hole — true only if the queue drains with no real node arriving after the carried flag.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'ragged, filled from the left',
          values: [1, 2, 3, 4, 5, 6],
          secondary: [0, 0, 0, 1, 1, 2],
          marks: [3, 4, 5],
          focus: 5,
          cursors: [{ at: 5, label: 'left child', tone: 'write' }],
          band: { label: 'a partial last level is legal, but only from the left' },
          note: 'a perfect tree proves nothing',
        }),
        motifIds: [...IS_COMPLETE_MOTIFS, 'leaf-verdict'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
