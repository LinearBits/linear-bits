import { requireTreeProblemC } from '../problems/sceneTreeProblemsC';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const TREE_SCENE_ENTRIES_SHAPE2_PART_2 = [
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
