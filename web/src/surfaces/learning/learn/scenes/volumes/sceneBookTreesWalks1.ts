import type { SceneMotifId } from '../sceneMotifs';
import { requireTreeProblemA } from '../problems/sceneTreeProblemsA';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The royal court, part one: the four traversal orders, the two iterative
 * stacks, the succession line, the path buffer, the leaves, the subtree total
 * and the column sweep.
 *
 * A tree here is a court: one root, children below it, an ancestry line back up,
 * and levels that hold a whole generation. Every scene in this file has to show
 * the thing the algorithm actually turns on — for a depth-first order, *when*
 * the node speaks relative to its two child calls; for an iterative walk, which
 * ancestors are still unclosed on the stack; for succession, that a whole line
 * of descent lands before any younger sibling; for the column sweep, that the
 * column is a running net of right steps minus left steps. A tree drawn with no
 * such distinction would be a wasted picture, so no scene here draws one.
 *
 * Tokens are borrowed from elsewhere only where the picture is honestly the
 * same one. An explicit stack really does hold unclosed work with only its top
 * plate reachable, each node entering once and leaving once. The monarch really
 * is the unpointed slot, the one name that is never anyone's destination. An
 * n-ary postorder written by prepending really does place every node after
 * everything downstream of it. Everything the court owns outright — the visit
 * slot and which side of the child calls it sits on, the left spine, the answer
 * a subtree hands upward, the copy taken where both children are absent, the
 * column key of right steps minus left steps — is named with its own word.
 */

const TRAVERSALS_MOTIFS = [
  'visit-slot',
  'post-order-visit',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

const ITERATIVE_INORDER_MOTIFS = [
  'left-spine',
  'visit-between-children',
  'top-only-reach',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

const BST_ITERATOR_MOTIFS = [
  'left-spine',
  'visit-between-children',
  'strictly-rising-sequence',
  'top-only-reach',
  'amortized-once',
] as const satisfies readonly SceneMotifId[];

const NARY_ITERATIVE_MOTIFS = [
  'top-only-reach',
  'line-before-sibling',
  'sibling-order',
] as const satisfies readonly SceneMotifId[];

const SUCCESSION_MOTIFS = [
  'chain-head',
  'line-before-sibling',
  'reverse-push',
] as const satisfies readonly SceneMotifId[];

const ROOT_TO_LEAF_MOTIFS = [
  'path-backtrack',
  'snapshot-copy',
  'leaf-verdict',
] as const satisfies readonly SceneMotifId[];

const PRINT_LEAVES_MOTIFS = [
  'leaf-verdict',
  'walk-ends-at-null',
  'emitted-order',
] as const satisfies readonly SceneMotifId[];

const SUM_OF_NODES_MOTIFS = [
  'subtree-return',
  'post-order-visit',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

const PRINT_VERTICAL_MOTIFS = [
  'column-key',
  'queue-lane',
  'emitted-order',
] as const satisfies readonly SceneMotifId[];

/** Trees, walks one: the visit slot, the two iterative stacks, and the column sweep. */
export const TREE_SCENE_ENTRIES_WALKS1 = [
  {
    problem: requireTreeProblemA('tree-traversals'),
    eyebrow: 'Same walk, three slots',
    method: 'Binary tree · move only the visit line',
    accent: 'amber',
    requiredMotifIds: TRAVERSALS_MOTIFS,
    samples: [
      {
        id: 'tree-traversals-speak-on-entry',
        title: 'Speak On Entry',
        trigger: 'Visit before both child calls',
        story:
          'Preorder fills the visit slot before either child call, so the node speaks the moment it arrives; slide that one line to after both calls and it would instead wait until both subtrees had reported, and a missing child simply ends the descent with nothing ahead.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'visit, then descend',
          // Root 1 over (2 → 4, 5) and (3 → 6, 7); index order is preorder here.
          values: [1, 2, 4, 5, 3, 6, 7],
          secondary: [0, 0, 1, 1, 0, 4, 4],
          marks: [0, 1, 2],
          focus: 3,
          cursors: [{ at: 3, label: 'speak now', tone: 'write' }],
          band: { label: 'the visit line sits before both calls' },
          note: 'preorder',
        }),
        motifIds: TRAVERSALS_MOTIFS,
      },
      {
        id: 'tree-traversals-one-moved-line',
        title: 'One Moved Line',
        trigger: 'Move the visit between the calls',
        story:
          'Inorder makes the same two child calls in the same order and moves only the visit line between them — after the left, before the right — so a left child with nothing ahead speaks before its parent, and no node waits for both subtrees to report.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same edges, two orders',
          // Preorder above, inorder below, for the tree in the first scene.
          values: [1, 2, 4, 5, 3, 6, 7],
          secondary: [4, 2, 5, 1, 6, 3, 7],
          marks: [0, 1, 2],
          secondaryMarks: [3, 1, 0],
          cursors: [
            { at: 0, label: 'root first', tone: 'read' },
            { at: 3, label: 'root fourth', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 6 },
          note: 'one moved line',
        }),
        motifIds: [...TRAVERSALS_MOTIFS, 'visit-between-children'],
      },
      {
        id: 'tree-traversals-whole-generation',
        title: 'Whole Generation',
        trigger: 'Level order swaps stack for queue',
        story:
          'Level order gives up the visit slot altogether: a front-served, back-receiving queue serves nodes in the order they arrived, so every member of one generation is served before any child it enqueued, nothing waits on both subtrees, and an absent child adds nothing behind it.',
        art: drawn({
          archetype: 'layers',
          caption: 'one generation at a time',
          values: [1, 2, 3, 4, 5, 6, 7],
          secondary: [1, 2, 4],
          secondaryLabels: ['level 0', 'level 1', 'level 2'],
          marks: [0, 1, 2],
          focus: 3,
          band: { label: 'serve the front, children join the back' },
          note: 'queue, not stack',
        }),
        motifIds: [...TRAVERSALS_MOTIFS, 'queue-lane', 'generation-line'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-binary-tree-traversal-iteratively'),
    eyebrow: 'Stack replaces recursion',
    method: 'Explicit stack · dive left, pop to speak',
    accent: 'ice',
    requiredMotifIds: ITERATIVE_INORDER_MOTIFS,
    samples: [
      {
        id: 'prep-trees-binary-tree-traversal-iteratively-left-spine-stacked',
        title: 'Left Spine Stacked',
        trigger: 'Push all the way down the left',
        story:
          'Diving left stacks the whole left spine, the chain of left children, innermost on top, until the next left link has nothing ahead; only that top plate is ever reachable, and no value speaks until a pop puts the visit after a left child and before a right one.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'stack the left spine',
          // 5 over (3 → 2, 4) and (8 → 7, 9); cur has dived 5 → 3 → 2.
          values: [5, 3, 2, 4, 8, 7, 9],
          secondary: [0, 0, 1, 1, 0, 4, 4],
          marks: [0, 1, 2],
          focus: 2,
          cursors: [{ at: 2, label: 'left is null', tone: 'pivot' }],
          band: { label: 'push, then step left again' },
          note: 'stack: 5, 3, 2',
        }),
        motifIds: ITERATIVE_INORDER_MOTIFS,
      },
      {
        id: 'prep-trees-binary-tree-traversal-iteratively-pop-to-speak',
        title: 'Pop To Speak',
        trigger: 'A pop is always safe to speak',
        story:
          'Popping the top plate — the only one reachable — speaks two after its left side and before its right, then steps once right into nothing ahead, leaving three and five still stacked down the left spine beneath it.',
        art: drawn({
          archetype: 'stack',
          caption: 'pop, speak, step right',
          values: [5, 3, 2],
          secondary: [5, 3, 2],
          secondaryLabels: ['unspoken ancestors'],
          marks: [2],
          cursors: [{ at: 2, label: 'pop and speak', tone: 'write' }],
          note: '2 has no right child',
        }),
        motifIds: ITERATIVE_INORDER_MOTIFS,
      },
      {
        id: 'prep-trees-binary-tree-traversal-iteratively-guarded-too-soon',
        title: 'Guarded Too Soon',
        trigger: 'Empty stack, cur still non-null',
        story:
          'A right-skewed tree gives a left spine of one: the root pops, speaks between its two sides, and the stack empties while cur still points at two, so a loop guarded only on the top plate quits early and calls that nothing ahead.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the stack empties early',
          // Right-skewed 1 → 2 → 3: the root pops, the stack empties, cur = 2.
          values: [1, 2, 3],
          secondary: [0, 0, 1],
          marks: [0],
          focus: 1,
          cursors: [
            { at: 0, label: 'stack empty', tone: 'pivot' },
            { at: 1, label: 'cur', tone: 'read' },
          ],
          band: { label: 'loop while cur is non-null OR the stack is not' },
          note: 'right-skewed',
        }),
        motifIds: [...ITERATIVE_INORDER_MOTIFS, 'empty-stack-guard'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-binary-search-tree-iterator'),
    eyebrow: 'Paused inorder walk',
    method: 'BST · a paused walk, one pop at a time',
    accent: 'amber',
    requiredMotifIds: BST_ITERATOR_MOTIFS,
    samples: [
      {
        id: 'prep-trees-binary-search-tree-iterator-spine-on-construction',
        title: 'Spine On Construction',
        trigger: 'Construct by pushing the left spine',
        story:
          'Construction stacks only the left spine, innermost on top, each node entering once and leaving once, so the top plate — the only reachable one — already holds the smallest value; every pop after it speaks between a left side and a right, which is why the values only ever rise.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'construction stacks a spine',
          // BST 7 over (3 → 1, 5) and (15 → 9, 20); pushLeft(root) stacks 7, 3, 1.
          values: [7, 3, 1, 5, 15, 9, 20],
          secondary: [0, 0, 1, 1, 0, 4, 4],
          marks: [0, 1, 2],
          focus: 2,
          cursors: [{ at: 2, label: 'top: 1', tone: 'pivot' }],
          band: { label: 'the left spine, and nothing else yet' },
          note: 'hasNext = non-empty',
        }),
        motifIds: BST_ITERATOR_MOTIFS,
      },
      {
        id: 'prep-trees-binary-search-tree-iterator-pop-opens-right',
        title: 'Pop Opens Right',
        trigger: 'Every pop opens the next spine',
        story:
          'Popping three speaks it between its two sides, then its right child stacks a fresh left spine, so five becomes the reachable top; every node still enters once and leaves once, and the values still climb without repeating or dipping.',
        art: drawn({
          archetype: 'stack',
          caption: 'one pop, one new spine',
          values: [7, 3, 5],
          secondary: [7, 5],
          secondaryLabels: ['unspoken ancestors'],
          marks: [2],
          cursors: [
            { at: 1, label: '3 just spoke', tone: 'write' },
            { at: 2, label: '5 opens', tone: 'pivot' },
          ],
          note: 'pushLeft(3.right)',
        }),
        motifIds: BST_ITERATOR_MOTIFS,
      },
      {
        id: 'prep-trees-binary-search-tree-iterator-right-half-lost',
        title: 'Right Half Lost',
        trigger: 'Pop without pushing: still sorted',
        story:
          'Skipping the fresh left spine after a pop still yields values that only rise: the four stacked nodes enter once and leave once, the reachable top empties, and six — the right side a between-the-children visit would have opened — is simply never reached.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a truncated answer looks sorted',
          // BST 4 over a left spine 3 → 2 → 1, and 6 on the right. Construction
          // stacks 4, 3, 2, 1; with no pushLeft after a pop, only 6 is lost.
          values: [4, 3, 2, 1, 6],
          secondary: [0, 0, 1, 2, 0],
          marks: [0, 1, 2, 3],
          focus: 4,
          cursors: [{ at: 4, label: 'never opened', tone: 'pivot' }],
          band: { label: '1, 2, 3, 4 is sorted — and incomplete' },
          note: 'left-leaning tests pass',
        }),
        motifIds: [...BST_ITERATOR_MOTIFS, 'discard-one-side'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-nary-tree-traversal-iteratively'),
    eyebrow: 'No fixed arity',
    method: 'N-ary stack · push the child list backwards',
    accent: 'ice',
    requiredMotifIds: NARY_ITERATIVE_MOTIFS,
    samples: [
      {
        id: 'prep-trees-nary-tree-traversal-iteratively-pushed-backwards',
        title: 'Pushed Backwards',
        trigger: 'Push the whole list in reverse',
        story:
          'The root pops, speaks, and its child list goes onto the stack backwards, youngest in first, so the eldest ends up the only reachable top; the list is ordered and that order is the answer, so the eldest’s whole line of descent finishes before any sibling starts.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the eldest ends up on top',
          // Root 1 with children 2, 3, 4; 3 owns 5 and 6.
          values: [1, 2, 3, 4, 5, 6],
          secondary: [0, 0, 0, 0, 2, 2],
          marks: [0],
          focus: 1,
          cursors: [
            { at: 3, label: 'pushed first', tone: 'left' },
            { at: 1, label: 'top: 2', tone: 'pivot' },
          ],
          band: { label: 'the child list walked right to left' },
          note: 'youngest in first',
        }),
        motifIds: [...NARY_ITERATIVE_MOTIFS, 'reverse-push'],
      },
      {
        id: 'prep-trees-nary-tree-traversal-iteratively-mirrored-siblings',
        title: 'Mirrored Siblings',
        trigger: 'Forward push mirrors every group',
        story:
          'Pushing the child list forwards instead of backwards leaves the youngest on the reachable top, so every line of descent still finishes before its sibling, yet each ordered group comes out mirrored under a correct-looking root.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'right root, wrong siblings',
          // Correct preorder above; the forward-push output below.
          values: [1, 2, 3, 5, 6, 4],
          secondary: [1, 4, 3, 6, 5, 2],
          marks: [0, 1, 5],
          secondaryMarks: [0, 5, 1],
          cursors: [
            { at: 0, label: 'root agrees', tone: 'read' },
            { at: 1, label: 'youngest first', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 5 },
          note: 'wrong inside every group',
        }),
        motifIds: [...NARY_ITERATIVE_MOTIFS, 'reverse-push'],
      },
      {
        id: 'prep-trees-nary-tree-traversal-iteratively-written-backwards',
        title: 'Written Backwards',
        trigger: 'Postorder prepends every value',
        story:
          'Postorder pops the reachable top and writes its value onto the front, so the output grows right to left and every node lands after everything downstream of it; read forwards, each line of descent still finishes before the sibling that follows, with every child list in its own order.',
        art: drawn({
          archetype: 'rail',
          caption: 'the answer grows leftwards',
          // Postorder 2, 5, 6, 3, 4, 1 built by prepending 1, then 4, then 3, …
          values: [2, 5, 6, 3, 4, 1],
          labels: ['2', '5', '6', '3', '4', '1'],
          marks: [3, 4, 5],
          hollowMarks: [0, 1, 2],
          cursors: [{ at: 2, label: 'next lands here', tone: 'write', step: -1 }],
          band: { from: 3, to: 5, label: 'written right to left' },
          note: 'reverse of a walk',
        }),
        motifIds: [...NARY_ITERATIVE_MOTIFS, 'finish-stack'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-nary-tree-monarchy-succession'),
    eyebrow: 'Succession is preorder',
    method: 'Family tree · eldest line before any sibling',
    accent: 'amber',
    requiredMotifIds: SUCCESSION_MOTIFS,
    samples: [
      {
        id: 'prep-trees-nary-tree-monarchy-succession-never-a-child',
        title: 'Never A Child',
        trigger: 'The root is the unnamed heir',
        story:
          'The one name that is never anyone’s heir is the monarch, an unpointed slot, and from there the eldest line runs to its end before any sibling, so heirs are pushed in reverse.',
        art: drawn({
          archetype: 'rail',
          caption: 'derive the monarch',
          values: [1, 2, 3, 4, 5],
          labels: ['king', 'alice', 'bob', 'carol', 'dave'],
          marks: [0],
          hollowMarks: [1, 2, 3, 4],
          cursors: [{ at: 0, label: 'never a child', tone: 'pivot' }],
          band: { from: 1, to: 4, label: 'every one of these is someone’s heir' },
          note: 'derive, never assume',
        }),
        motifIds: SUCCESSION_MOTIFS,
      },
      {
        id: 'prep-trees-nary-tree-monarchy-succession-eldest-on-top',
        title: 'Eldest On Top',
        trigger: 'A whole line, then the sibling',
        story:
          'Alice’s whole line — carol, then dave — lands before bob, because her heirs are pushed on top of bob in reverse, dave first, so carol sits on top and bob waits underneath.',
        art: drawn({
          archetype: 'chain',
          caption: 'the line of succession',
          values: [1, 2, 3, 4, 5],
          labels: ['king', 'alice', 'carol', 'dave', 'bob'],
          marks: [1, 2, 3],
          cursors: [
            { at: 1, label: 'alice', tone: 'left' },
            { at: 4, label: 'bob waits', tone: 'pivot' },
          ],
          band: { label: 'alice’s whole line, and only then bob' },
          note: 'birth order kept',
        }),
        motifIds: [...SUCCESSION_MOTIFS, 'top-only-reach'],
      },
      {
        id: 'prep-trees-nary-tree-monarchy-succession-plausible-and-wrong',
        title: 'Plausible And Wrong',
        trigger: 'Level by level looks right',
        story:
          'Reading the family level by level gives king, alice, bob, carol, dave — wrong, because bob inherits only after alice’s whole line, so the walk needs a stack-driven preorder, not a queue.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'preorder over level order',
          values: [1, 2, 3, 4, 5],
          labels: ['king', 'alice', 'carol', 'dave', 'bob'],
          secondary: [1, 2, 5, 3, 4],
          secondaryLabels: ['king', 'alice', 'bob', 'carol', 'dave'],
          marks: [2, 4],
          secondaryMarks: [3, 2],
          cursors: [
            { at: 4, label: 'bob is fifth', tone: 'pivot' },
            { at: 2, label: 'bob is third', tone: 'read', lane: 'bottom' },
          ],
          band: { from: 0, to: 4 },
          note: 'the same names',
        }),
        motifIds: [...SUCCESSION_MOTIFS, 'emitted-order'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-print-all-root-to-leaf-paths'),
    eyebrow: 'One buffer, many paths',
    method: 'Path buffer · push in, copy, pop out',
    accent: 'ice',
    requiredMotifIds: ROOT_TO_LEAF_MOTIFS,
    samples: [
      {
        id: 'prep-trees-print-all-root-to-leaf-paths-live-chain-only',
        title: 'Live Chain Only',
        trigger: 'Copy at the leaf, never the buffer',
        story:
          'Push on the way in and the buffer holds exactly the live chain one, two, four, standing on a node with both children absent; what is recorded there is a copy, not the buffer, so the later pops that rewrite the buffer cannot touch it.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the buffer is the live chain',
          // 1 over (2 → 4, 5) and 3; the walk is standing on leaf 4.
          values: [1, 2, 4, 5, 3],
          secondary: [0, 0, 1, 1, 0],
          marks: [0, 1, 2],
          focus: 2,
          cursors: [{ at: 2, label: 'leaf', tone: 'write' }],
          band: { label: 'the buffer is exactly the root-to-here chain' },
          note: '1 → 2 → 4',
        }),
        motifIds: ROOT_TO_LEAF_MOTIFS,
      },
      {
        id: 'prep-trees-print-all-root-to-leaf-paths-pop-before-returning',
        title: 'Pop Before Returning',
        trigger: 'Every return route pops',
        story:
          'Every return route pops, restoring the buffer to the live chain one, two, so the sibling five starts clean — and the copy already taken where both children were absent survives the rewrite, because it was never the buffer.',
        art: drawn({
          archetype: 'rail',
          caption: 'restored for the sibling',
          values: [1, 2, 5],
          labels: ['1', '2', '5'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'pop, then push', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'unchanged by the branch just finished' },
          note: '4 popped, 5 pushed',
        }),
        motifIds: ROOT_TO_LEAF_MOTIFS,
      },
      {
        id: 'prep-trees-print-all-root-to-leaf-paths-one-child-trap',
        title: 'One Child Trap',
        trigger: 'One child is not a leaf',
        story:
          'Node two has only a right child — one child still means not a leaf — so testing left alone copies the live chain one, two out of the buffer while the real path runs on to five, where both children really are absent.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a half-path is not a path',
          // 1 over (2 → · , 5) and 3: node 2 has one child and is not a leaf.
          values: [1, 2, 5, 3],
          secondary: [0, 0, 1, 0],
          marks: [0, 1],
          focus: 1,
          cursors: [
            { at: 1, label: 'not a leaf', tone: 'pivot' },
            { at: 2, label: 'real leaf', tone: 'write' },
          ],
          band: { label: 'both children null, or it is not a leaf' },
          note: 'left null is not enough',
        }),
        motifIds: ROOT_TO_LEAF_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-print-leaves'),
    eyebrow: 'Childless nodes only',
    method: 'Binary tree · both children absent, in order',
    accent: 'amber',
    requiredMotifIds: PRINT_LEAVES_MOTIFS,
    samples: [
      {
        id: 'prep-trees-print-leaves-both-halves-empty',
        title: 'Both Children Absent',
        trigger: 'A leaf owns no child at all',
        story:
          'Only one and nine have both children absent, nothing ahead on either side, so the departure board reads one then nine — three and eight each still hold one child, and one child is enough to bar them.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'only the childless speak',
          // 5 over (3 → 1, ·) and (8 → ·, 9): two leaves, two one-child nodes.
          values: [5, 3, 1, 8, 9],
          secondary: [0, 0, 1, 0, 3],
          marks: [2, 4],
          focus: 2,
          cursors: [
            { at: 2, label: 'leaf', tone: 'write' },
            { at: 4, label: 'leaf', tone: 'write' },
          ],
          band: { label: '3 and 8 each still hold one child' },
          note: 'answer: 1, 9',
        }),
        motifIds: PRINT_LEAVES_MOTIFS,
      },
      {
        id: 'prep-trees-print-leaves-left-test-only',
        title: 'Left Test Only',
        trigger: 'Testing left alone admits imposters',
        story:
          'Testing only the left admits eight, which has nothing ahead on that side yet still owns a right child, so the departure board gains a node that is no leaf at all: both children have to be absent.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one extra value slips in',
          values: [1, 9],
          labels: ['1', '9'],
          secondary: [1, 8, 9],
          secondaryLabels: ['1', '8', '9'],
          marks: [0, 1],
          secondaryMarks: [0, 2],
          cursors: [
            { at: 0, label: 'true leaves', tone: 'write' },
            { at: 1, label: '8 has a right child', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'left === null only',
        }),
        motifIds: PRINT_LEAVES_MOTIFS,
      },
      {
        id: 'prep-trees-print-leaves-one-leaf-deep',
        title: 'One Leaf Deep',
        trigger: 'A skewed chain has one leaf',
        story:
          'A left spine of any length has exactly one leaf, at the bottom, where both children are finally absent with nothing ahead, so the departure board holds a single value however deep the tree runs.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'n nodes, one leaf',
          values: [7, 6, 5, 4],
          secondary: [0, 0, 1, 2],
          marks: [3],
          focus: 3,
          cursors: [{ at: 3, label: 'the only leaf', tone: 'write' }],
          band: { label: 'every node above still holds one child' },
          note: 'depth is not the answer',
        }),
        motifIds: [...PRINT_LEAVES_MOTIFS, 'left-spine'],
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-sum-of-nodes'),
    eyebrow: 'Answers travel upward',
    method: 'Subtree returns · null is zero, then add up',
    accent: 'ice',
    requiredMotifIds: SUM_OF_NODES_MOTIFS,
    samples: [
      {
        id: 'prep-trees-sum-of-nodes-answers-climb',
        title: 'Answers Climb',
        trigger: 'Each call returns its own subtree',
        story:
          'Each call hands one finished answer upward — fourteen from the left subtree, two from the right — and the node returns its own value plus those two answers, with a null child ending the descent at zero.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'totals return upward',
          // 1 over (7 → 3, 4) and 2: subtree totals 14 and 2 meet at the root.
          values: [1, 7, 3, 4, 2],
          secondary: [0, 0, 1, 1, 0],
          marks: [1, 2, 3],
          focus: 0,
          cursors: [
            { at: 1, label: '14', tone: 'write' },
            { at: 4, label: '2', tone: 'read' },
            { at: 0, label: '17', tone: 'pivot' },
          ],
          band: { label: 'no shared accumulator, only return values' },
          note: '1 + 14 + 2 = 17',
        }),
        motifIds: SUM_OF_NODES_MOTIFS,
      },
      {
        id: 'prep-trees-sum-of-nodes-zero-from-nothing',
        title: 'Zero From Nothing',
        trigger: 'Null returns the additive identity',
        story:
          'A null child ends the descent and returns zero, so a leaf’s subtree answer is just itself, and the root — scored only once both subtrees have reported — adds its own value to the two answers handed up.',
        art: drawn({
          archetype: 'tree',
          caption: 'whole equals root plus both subtree answers',
          // The two leaves are the subtree answers handed up, not the raw
          // node values: 14 comes back from 7 → (3, 4), and 2 from the leaf 2.
          values: [14, 2],
          labels: ['14', '2'],
          secondaryLabels: ['left returns 14', 'right returns 2'],
          marks: [0, 1],
          band: { label: 'root adds its own 1 → 17' },
          note: 'null → 0',
        }),
        motifIds: SUM_OF_NODES_MOTIFS,
      },
      {
        id: 'prep-trees-sum-of-nodes-discarded-return',
        title: 'Discarded Return',
        trigger: 'Recursing without using the result',
        story:
          'Calling sum on the right child but never adding what it returns drops that whole subtree: this tree comes back as 2 + 1 = 3 instead of 4, and on any tree only the chain of left children from the root is counted.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'one path, not one tree',
          values: [2, 1, 1],
          secondary: [0, 0, 0],
          marks: [0, 1],
          focus: 0,
          cursors: [{ at: 2, label: 'never added', tone: 'pivot' }],
          band: { label: 'the right total is computed, then thrown away' },
          note: 'reads 3, not 4',
        }),
        motifIds: SUM_OF_NODES_MOTIFS,
      },
    ],
  },
  {
    problem: requireTreeProblemA('prep-trees-print-vertical'),
    eyebrow: 'Columns, left to right',
    method: 'BFS · right minus left, then sweep',
    accent: 'amber',
    requiredMotifIds: PRINT_VERTICAL_MOTIFS,
    samples: [
      {
        id: 'prep-trees-print-vertical-right-minus-left',
        title: 'Right Minus Left',
        trigger: 'Left is −1, right is +1',
        story:
          'A node’s column key is right-steps minus left-steps along its path from the root, not a depth, so the front-served, back-receiving queue reaches nine at minus one and seven at plus two before any departure board is swept.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the column is a net, not a depth',
          // 3 over (9 → 4, 6) and (8 → 1, 7): 6 and 1 both step back to column 0.
          values: [3, 9, 4, 6, 8, 1, 7],
          secondary: [0, 0, 1, 1, 0, 4, 4],
          marks: [0, 3, 5],
          cursors: [
            { at: 2, label: '−2', tone: 'left' },
            { at: 1, label: '−1', tone: 'left' },
            { at: 0, label: '0', tone: 'pivot' },
            { at: 4, label: '+1', tone: 'right' },
            { at: 6, label: '+2', tone: 'right' },
          ],
          band: { label: 'three nodes share column 0' },
          note: 'path, not siblings',
        }),
        motifIds: PRINT_VERTICAL_MOTIFS,
      },
      {
        id: 'prep-trees-print-vertical-sweep-the-buckets',
        title: 'Sweep The Buckets',
        trigger: 'Never emit in map order',
        story:
          'Emitting in map order shuffles the columns, so the departure board must sweep from minCol to maxCol — a contiguous run, because one more right step or left step moves a child’s key into a neighboring bucket as the front-served queue reaches it.',
        art: drawn({
          archetype: 'rail',
          caption: 'minCol to maxCol, in order',
          // Bucket sizes for 3 over (9 → 4, 6) and (8 → 1, 7): 4 | 9 | 3, 6, 1 | 8 | 7.
          values: [1, 1, 3, 1, 1],
          labels: ['col −2', 'col −1', 'col 0', 'col +1', 'col +2'],
          marks: [0, 1, 2, 3, 4],
          cursors: [
            { at: 0, label: 'minCol', tone: 'left' },
            { at: 4, label: 'maxCol', tone: 'right' },
          ],
          band: { from: 0, to: 4, label: 'no bucket in the range can be empty' },
          note: 'hash order is arbitrary',
        }),
        motifIds: [...PRINT_VERTICAL_MOTIFS, 'group-answer'],
      },
      {
        id: 'prep-trees-print-vertical-pairs-in-line',
        title: 'Pairs In Line',
        trigger: 'The queue carries (node, col)',
        story:
          'The queue carries pairs, not nodes: each entry joins the back already holding its parent’s key one right step up or one left step down, so the front-served order alone fills every bucket for the final departure board.',
        art: drawn({
          archetype: 'queue',
          caption: 'each entry brings its column',
          // The queue just after 8 is served: 3 and 9 have already left, 9's two
          // children wait at the front, and 8's two have just joined the back.
          values: [4, 6, 1, 7],
          labels: ['4 : −2', '6 : 0', '1 : 0', '7 : +2'],
          marks: [0],
          focus: 0,
          cursors: [
            { at: 0, label: 'served next', tone: 'write' },
            { at: 2, label: 'joins at 0', tone: 'read' },
          ],
          band: { from: 2, to: 3, label: '8’s children, columns already attached' },
          note: 'pairs, not nodes',
        }),
        motifIds: [...PRINT_VERTICAL_MOTIFS, 'shadow-structure'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
