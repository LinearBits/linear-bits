import type { SceneMotifId } from '../sceneMotifs';
import { requireTreeProblemB } from '../problems/sceneTreeProblemsB';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The BST orchard, part one, and the first two benches of the ancestry court:
 * the descending count, the successor walk, the bounds window, the two swapped
 * nodes, the shadowing ancestor and the fork between two descents.
 *
 * A tree here is a royal court. Every scene has to show the SHAPE the algorithm
 * cares about, because a tree drawn without one is a wasted picture: for a
 * traversal that means WHEN the visit happens relative to the children — the
 * kth-largest scenes park a parent in its visit slot, waiting on the right
 * subtree it has already sent a walk into; for a BST it means which side is
 * never entered, so the successor walk banks a candidate on every left turn and
 * the inherited bounds only ever narrow; for an ancestry question it means the
 * two lines of ancestors laid side by side, running together until they fork.
 *
 * Every token here comes from the tree vocabulary: the orchard's standing
 * promise, its strictly rising in-order reading and its inherited bounds; the
 * line of ancestors, its fork and the two legs below it; and, from the walk and
 * codec benches next door, the visit slots, the answer handed up from below,
 * the generation lines and the one shared cursor. Where no token names the
 * picture exactly — the banked candidate, the sentinels outside every real
 * value — the story says the picture in full rather than leaning on a label.
 */

const KTH_LARGEST_MOTIFS = [
  'bst-promise',
  'right-before-left',
  'countdown-to-zero',
] as const satisfies readonly SceneMotifId[];

const INORDER_SUCCESSOR_MOTIFS = [
  'bst-promise',
  'ancestry-line',
  'downward-only-path',
] as const satisfies readonly SceneMotifId[];

const IS_BST_MOTIFS = [
  'bst-promise',
  'inherited-window',
  'ancestry-line',
] as const satisfies readonly SceneMotifId[];

const RECOVER_BST_MOTIFS = [
  'strictly-rising-sequence',
  'visit-between-children',
  'swap-values-not-links',
] as const satisfies readonly SceneMotifId[];

const GOOD_NODES_MOTIFS = [
  'ancestry-line',
  'downward-only-path',
  'visit-slot',
] as const satisfies readonly SceneMotifId[];

const TWO_NODE_DISTANCE_MOTIFS = [
  'ancestry-fork',
  'fork-legs-sum',
  'ancestry-line',
] as const satisfies readonly SceneMotifId[];

/** Trees, BST orchard part one: the ordered sequence, the window, and the fork. */
export const TREE_SCENE_ENTRIES_BST1 = [
  {
    problem: requireTreeProblemB('prep-trees-find-kth-largest-in-bst'),
    eyebrow: 'Descending order, counted',
    method: 'BST · walk right first, count k down',
    accent: 'amber',
    requiredMotifIds: KTH_LARGEST_MOTIFS,
    samples: [
      {
        id: 'prep-trees-find-kth-largest-in-bst-right-before-node',
        title: 'Right Before Node',
        trigger: 'Visit the right subtree first',
        story:
          'Smaller left, larger right parks the biggest value furthest right, so the walk takes the right child first: eight is caught in its visit slot, right subtree finished and left not yet entered, while the counting dial ticks from two to one.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'right, node, then left',
          // BST 5 / 3 8 / 2 4 7 9. Mirrored in-order visits 9 first; 8 is mid-visit,
          // its right subtree finished and its left subtree not yet entered.
          values: [5, 3, 8, 2, 4, 7, 9],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [6],
          focus: 2,
          cursors: [
            { at: 6, label: 'visited first', tone: 'read' },
            { at: 2, label: 'speaks next', tone: 'pivot' },
          ],
          band: { label: 'a node waits for its whole right subtree' },
          note: 'k = 3',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'visit-slot'],
      },
      {
        id: 'prep-trees-find-kth-largest-in-bst-dial-hits-zero',
        title: 'Dial Hits Zero',
        trigger: 'k reaches zero: stop and return',
        story:
          'Taking the right child first, and trusting smaller left, larger right, three visits arrive in descending order; the counting dial reads zero at seven, which is handed straight back up as the finished answer while everything below stays unentered.',
        art: drawn({
          archetype: 'rail',
          caption: 'the descending emission',
          values: [9, 8, 7, 5, 4, 3, 2],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 5, 6],
          cursors: [{ at: 2, label: 'k = 0', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'three visits, then stop' },
          note: 'O(h + k)',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-find-kth-largest-in-bst-mirrored-count',
        title: 'Mirrored Count',
        trigger: 'Plain in-order gives kth smallest',
        story:
          'Smaller left, larger right makes the in-order reading strictly rising, so the same tree answers four when the left child goes first and seven when the right child goes first: the counting dial is simply counting in from the other end.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same values, opposite ends',
          values: [2, 3, 4, 5, 7, 8, 9],
          secondary: [9, 8, 7, 5, 4, 3, 2],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 2, label: '3rd smallest', tone: 'read' },
            { at: 2, label: '3rd largest', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 6 },
          note: 'k = 3',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'strictly-rising-sequence'],
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-inorder-successor-in-bst'),
    eyebrow: 'The last left turn',
    method: 'BST walk · left turns bank a candidate',
    accent: 'ice',
    requiredMotifIds: INORDER_SUCCESSOR_MOTIFS,
    samples: [
      {
        id: 'prep-trees-inorder-successor-in-bst-left-turn-banks',
        title: 'Left Turn Banks',
        trigger: 'Left turn: record, then descend',
        story:
          'Twenty outranks p, so the walk banks it and turns left; smaller left, larger right keeps the descent honest, and because the road only ever runs downhill from parent to child, the answer has to be caught on the way past — it waits on p’s line of ancestors, above where the walk runs out.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'only a left turn banks',
          // 20 / 10 30 / 5 15 25 35, p = 15: left from 20 (candidate), right from 10,
          // then off the bottom. The answer sits ABOVE where the walk ends.
          values: [20, 10, 30, 5, 15, 25, 35],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [0, 1, 4],
          focus: 4,
          cursors: [
            { at: 0, label: 'candidate', tone: 'write' },
            { at: 1, label: 'right, none', tone: 'right' },
            { at: 4, label: 'p = 15', tone: 'pivot' },
          ],
          band: { label: 'the walk ends below p; the answer is above' },
          note: 'answer 20',
        }),
        motifIds: INORDER_SUCCESSOR_MOTIFS,
      },
      {
        id: 'prep-trees-inorder-successor-in-bst-next-in-order',
        title: 'Next In Order',
        trigger: 'The successor is the next value',
        story:
          'Flattened by smaller left, larger right, the row reads strictly rising and the successor is just the next value along: twenty was banked from p’s line of ancestors on the way down, because the downhill road offers no way back up to it once fifteen runs out below.',
        art: drawn({
          archetype: 'rail',
          caption: 'the flattened order',
          // The walk touches 20, 10, 15 only; 10's left child and the whole of 20's
          // right subtree are never entered, so those are the untouched slots.
          values: [5, 10, 15, 20, 25, 30, 35],
          marks: [3],
          hollowMarks: [0, 4, 5, 6],
          cursors: [
            { at: 2, label: 'p = 15', tone: 'read' },
            { at: 3, label: 'successor', tone: 'write' },
          ],
          band: { from: 2, to: 3, label: 'the very next value, one step right' },
          note: 'never examined',
        }),
        motifIds: [...INORDER_SUCCESSOR_MOTIFS, 'strictly-rising-sequence'],
      },
      {
        id: 'prep-trees-inorder-successor-in-bst-all-right-turns',
        title: 'All Right Turns',
        trigger: 'p is the maximum: answer null',
        story:
          'Every step is a right turn down this spine, and smaller left, larger right promises nothing bigger hides on the left, so p’s line of ancestors banks nothing and the downhill road simply ends with no successor to hand back.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a spine of right turns',
          values: [10, 20, 30, 40],
          secondary: [0, 0, 1, 2],
          marks: [0, 1, 2, 3],
          focus: 3,
          cursors: [{ at: 3, label: 'p = max', tone: 'pivot' }],
          band: { label: 'no left turn was ever taken' },
          note: 'answer: null',
        }),
        motifIds: INORDER_SUCCESSOR_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-is-bst'),
    eyebrow: 'Windows, not neighbors',
    method: 'Bounds window · every ancestor judges',
    accent: 'amber',
    requiredMotifIds: IS_BST_MOTIFS,
    samples: [
      {
        id: 'prep-trees-is-bst-inherited-ceiling',
        title: 'Inherited Ceiling',
        trigger: 'Local check passes, ancestor says no',
        story:
          'Six beats its parent three, yet the inherited bounds passed down its line of ancestors already capped it below five, so smaller left, larger right is broken two levels up and the in-order reading dips instead of rising strictly.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the ancestor still judges',
          // [5,3,8,1,6]: 6 passes against its own parent and fails against the 5 it
          // was turned away from, which only the inherited upper bound remembers.
          values: [5, 3, 8, 1, 6],
          secondary: [0, 0, 0, 1, 1],
          marks: [0, 1, 3],
          focus: 4,
          cursors: [
            { at: 1, label: '(−∞, 5)', tone: 'left' },
            { at: 4, label: '6 ≥ 5', tone: 'pivot' },
          ],
          band: { label: 'three hands its right child the window (3, 5)' },
          note: 'not a BST',
        }),
        motifIds: [...IS_BST_MOTIFS, 'strictly-rising-sequence'],
      },
      {
        id: 'prep-trees-is-bst-window-only-narrows',
        title: 'Window Only Narrows',
        trigger: 'Left keeps lo, right keeps hi',
        story:
          'A left step drops the ceiling onto five, a right step lifts the floor to three, and the inherited bounds only narrow as the line of ancestors grows, until smaller left, larger right is one test against one window.',
        art: drawn({
          archetype: 'window',
          caption: 'the legal range narrows',
          // (3, 5) is what one left descent from 5 and then one right descent from 3
          // leave behind, which is the window the offending 6 has to sit inside.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          marks: [3],
          motion: 'inward',
          cursors: [
            { at: 2, label: 'lo = 3', tone: 'left' },
            { at: 4, label: 'hi = 5', tone: 'right' },
          ],
          band: { from: 2, to: 4, label: 'window for 3’s right child' },
          note: '6 is outside',
        }),
        motifIds: IS_BST_MOTIFS,
      },
      {
        id: 'prep-trees-is-bst-guards-at-both-ends',
        title: 'Guards Both Ends',
        trigger: 'The root inherits an infinite window',
        story:
          'The root has no line of ancestors above it, so its inherited bounds are the widest there are — two sentinels standing outside every real value — and they narrow only as smaller left, larger right splits each descent.',
        art: drawn({
          archetype: 'rail',
          caption: 'the widest window',
          values: [0, 1, 3, 5, 8, 9],
          labels: ['−∞', '1', '3', '5', '8', '+∞'],
          marks: [1, 2, 3, 4],
          hollowMarks: [0, 5],
          cursors: [
            { at: 0, label: 'lo', tone: 'left' },
            { at: 5, label: 'hi', tone: 'right' },
          ],
          band: { from: 0, to: 5, label: 'every real value sits strictly inside' },
          note: 'sentinels are not nodes',
        }),
        motifIds: IS_BST_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-recover-binary-search-tree'),
    eyebrow: 'Two nodes, swapped',
    method: 'In-order walk · first and last inversion',
    accent: 'ice',
    requiredMotifIds: RECOVER_BST_MOTIFS,
    samples: [
      {
        id: 'prep-trees-recover-binary-search-tree-two-dips',
        title: 'Two Dips',
        trigger: 'Distant swap: two inversions',
        story:
          'Visiting after the left child and before the right, the walk should read strictly rising, but two dips break it: one shared cursor holding the previously visited node names six at the first dip and two at the last, and those are the values that change hands.',
        art: drawn({
          archetype: 'skyline',
          caption: 'two dips in one climb',
          // 1..7 in order with 6 and 2 swapped: inversions at (6,3) and (5,2).
          values: [1, 6, 3, 4, 5, 2, 7],
          marks: [1, 5],
          bandFit: 'enclose',
          cursors: [
            { at: 1, label: 'first', tone: 'left' },
            { at: 5, label: 'second', tone: 'right' },
          ],
          band: { from: 1, to: 5, label: 'swap these two values' },
          note: 'two inversions',
        }),
        motifIds: [...RECOVER_BST_MOTIFS, 'shared-cursor'],
      },
      {
        id: 'prep-trees-recover-binary-search-tree-one-dip-two-names',
        title: 'One Dip Only',
        trigger: 'Adjacent swap: one inversion',
        story:
          'Four sitting above its own right child three is the only dip in an otherwise strictly rising reading, so that single failure must name both values that change hands before one shared cursor advances past it and the visit between the children moves on.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'both names from one pair',
          // 5 / 3 8 / 2 4 7 9 with 3 and 4 swapped: in-order reads 2, 4, 3, 5, 7, 8, 9,
          // so the offenders are a parent and its own right child — one inversion.
          values: [5, 4, 8, 2, 3, 7, 9],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [1, 4],
          cursors: [
            { at: 1, label: 'first = 4', tone: 'left' },
            { at: 4, label: 'second = 3', tone: 'right' },
          ],
          band: { label: 'in-order reads 2, 4, 3, 5 …' },
          note: 'one inversion',
        }),
        motifIds: [...RECOVER_BST_MOTIFS, 'shared-cursor'],
      },
      {
        id: 'prep-trees-recover-binary-search-tree-values-not-pointers',
        title: 'Values Not Pointers',
        trigger: 'Swap the values, keep the links',
        story:
          'The two offenders change hands and nothing else does: no child link is touched, so the next visit between the children reads strictly rising again all the way through.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'only two values move',
          values: [2, 4, 3, 5, 7, 8, 9],
          secondary: [2, 3, 4, 5, 7, 8, 9],
          // Crossed lines: 4 goes where 3 was and 3 goes where 4 was.
          marks: [1, 2],
          secondaryMarks: [2, 1],
          cursors: [
            { at: 1, label: 'first', tone: 'left' },
            { at: 2, label: 'second', tone: 'right' },
          ],
          band: { from: 0, to: 6 },
          note: 'structure untouched',
        }),
        motifIds: RECOVER_BST_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-count-good-nodes-in-binary-tree'),
    eyebrow: 'Never overshadowed',
    method: 'Root path · carry the maximum downward',
    accent: 'amber',
    requiredMotifIds: GOOD_NODES_MOTIFS,
    samples: [
      {
        id: 'prep-trees-count-good-nodes-in-binary-tree-nobody-above',
        title: 'Nobody Above',
        trigger: 'Good means no taller ancestor',
        story:
          'Four is tested in its visit slot, before either child call, against a maximum of three that came down the downhill road from its line of ancestors alone; because that maximum stops one node short, a tie like three still counts.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'good nodes glow',
          // [3,1,4,3,null,1,5]: root 3, the 4, the 3 under 1, and the 5 under 4.
          values: [3, 1, 4, 3, 1, 5],
          secondary: [0, 0, 0, 1, 2, 2],
          marks: [0, 2, 3, 5],
          cursors: [
            { at: 3, label: '3 ≥ 3 good', tone: 'write' },
            { at: 4, label: '1 < 4', tone: 'pivot' },
          ],
          band: { label: 'the test is ≥, so a tie still counts' },
          note: '4 good nodes',
        }),
        motifIds: GOOD_NODES_MOTIFS,
      },
      {
        id: 'prep-trees-count-good-nodes-in-binary-tree-path-decides',
        title: 'Path Decides',
        trigger: 'Only the root path can shadow you',
        story:
          'Only this line of ancestors feeds the maximum, which travels the downhill road and is tested in each node’s visit slot before that node updates it and passes it on, so a node may tie everything above it and still count.',
        art: drawn({
          archetype: 'rail',
          caption: 'the path above the node',
          values: [3, 1, 3],
          labels: ['root 3', '1', '3'],
          marks: [0, 2],
          cursors: [
            { at: 1, label: 'max 3', tone: 'read' },
            { at: 2, label: '3 ≥ 3', tone: 'write' },
          ],
          band: { from: 0, to: 1, label: 'the maximum comes from here only' },
          note: 'the node is excluded',
        }),
        motifIds: GOOD_NODES_MOTIFS,
      },
      {
        id: 'prep-trees-count-good-nodes-in-binary-tree-no-leak-sideways',
        title: 'No Leak Sideways',
        trigger: 'Pass max down, never share it',
        story:
          'Nine rules its own arm, but the downhill road never runs sideways: the right arm’s line of ancestors still tops out at five, so six passes the test in its visit slot and each arm hands its own tally back up.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one arm cannot judge the other',
          // Root 5 with a tall left arm (9, 2) and a right arm (4, 6). One shared
          // mutable maximum would leave 9 standing over 6 and suppress it.
          values: [5, 9, 2],
          secondary: [5, 4, 6],
          marks: [1],
          secondaryMarks: [2],
          cursors: [
            { at: 1, label: 'max 9', tone: 'read' },
            { at: 2, label: '6 is good', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'shared state hides 6',
        }),
        motifIds: [...GOOD_NODES_MOTIFS, 'subtree-return'],
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-find-distance-of-two-nodes'),
    eyebrow: 'Climb to the fork',
    method: 'LCA fork · add the two downward legs',
    accent: 'ice',
    requiredMotifIds: TWO_NODE_DISTANCE_MOTIFS,
    samples: [
      {
        id: 'prep-trees-find-distance-of-two-nodes-fork-then-count',
        title: 'Fork Then Count',
        trigger: 'Climb to the fork, count down',
        story:
          'The two lines of ancestors run together down to five and part there, and since a tree path only ever runs downhill from parent to child, that ancestry fork is where the trip must bend: two legs from the fork, two steps and one, make the distance three.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the fork, then two arms',
          // 3 / 5 1 / 6 2 0 8 / 7 4. p = 7 (under 2), q = 6: the fork is 5, and the
          // two downward legs are 2 and 1.
          values: [3, 5, 1, 6, 2, 0, 8, 7, 4],
          secondary: [0, 0, 0, 1, 1, 2, 2, 4, 4],
          marks: [3, 4, 7],
          focus: 1,
          cursors: [
            { at: 7, label: 'p = 7', tone: 'left' },
            { at: 3, label: 'q = 6', tone: 'right' },
            { at: 1, label: 'fork', tone: 'pivot' },
          ],
          band: { label: 'two down plus one down' },
          note: 'distance 3',
        }),
        motifIds: [...TWO_NODE_DISTANCE_MOTIFS, 'downward-only-path'],
      },
      {
        id: 'prep-trees-find-distance-of-two-nodes-prefix-counted-twice',
        title: 'Prefix Counted Twice',
        trigger: 'Root depths double-count the shared run',
        story:
          'Laid side by side, the two lines of ancestors share every node above the ancestry fork, and that shared run belongs to neither target, so only the steps below it count as the two legs from the fork.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the shared run belongs to neither',
          values: [3, 5, 2, 7],
          secondary: [3, 5, 6],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 1, label: 'fork = 5', tone: 'pivot' },
            { at: 3, label: 'p', tone: 'left' },
            { at: 2, label: 'q', tone: 'right', lane: 'bottom' },
          ],
          band: { from: 2, to: 3 },
          note: 'root depths lie',
        }),
        motifIds: TWO_NODE_DISTANCE_MOTIFS,
      },
      {
        id: 'prep-trees-find-distance-of-two-nodes-ladder-of-zero',
        title: 'Ladder Of Zero',
        trigger: 'An ancestor sits at level zero',
        story:
          'When the ancestry fork is one of the pair itself, that target’s leg measures zero, so the two legs from the fork add to two — counted one generation line at a time below the fork, with the shared line of ancestors above it worth nothing.',
        art: drawn({
          archetype: 'layers',
          caption: 'levels down from the fork',
          // The level search rooted at the LCA: q IS the fork, so its ladder is 0 and
          // p is dequeued two levels down.
          values: [5, 6, 2, 7, 4],
          secondary: [1, 2, 2],
          secondaryLabels: ['fork', 'one down', 'two down'],
          marks: [0],
          focus: 3,
          band: { label: 'q is the fork itself, so its leg is zero' },
          note: '0 + 2 = 2',
        }),
        motifIds: [...TWO_NODE_DISTANCE_MOTIFS, 'generation-line'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
