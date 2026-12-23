import type { SceneMotifId } from '../sceneMotifs';
import { requireTreeProblemA } from '../problems/sceneTreeProblemsA';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const TREE_SCENE_ENTRIES_WALKS1_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
