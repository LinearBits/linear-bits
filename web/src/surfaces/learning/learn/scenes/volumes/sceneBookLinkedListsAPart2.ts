import { requireLinkedListProblem } from '../problems/sceneLinkedListProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const FLATTEN_MULTILEVEL_MOTIFS = [
  'level-descent',
  'pending-openers',
  'next-coupling',
  'back-coupling',
] as const satisfies readonly SceneMotifId[];

const CIRCULAR_INSERT_MOTIFS = [
  'sorted-rails',
  'wrap-seam',
  'next-coupling',
  'cycle-loop',
] as const satisfies readonly SceneMotifId[];

const PRINT_FROM_END_MOTIFS = [
  'finish-stack',
  'walk-ends-at-null',
  'next-coupling',
] as const satisfies readonly SceneMotifId[];

const THREE_POINTER_DRILL_MOTIFS = [
  'saved-successor',
  'next-coupling',
  'one-way-relink',
] as const satisfies readonly SceneMotifId[];

const K_GROUP_MOTIFS = [
  'complete-block-only',
  'dummy-head',
  'fixed-stride',
  'next-coupling',
] as const satisfies readonly SceneMotifId[];

export const LINKED_LIST_SCENE_ENTRIES_A_PART_2 = [
  {
    problem: requireLinkedListProblem('prep-linked-lists-flatten-doubly-linked-list'),
    eyebrow: 'Levels become one line',
    method: 'Multilevel list · splice child, bank sibling',
    accent: 'ice',
    requiredMotifIds: FLATTEN_MULTILEVEL_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-flatten-doubly-linked-list-sibling-banked',
        title: 'Sibling Banked',
        trigger: 'Child found? Bank the sibling',
        story:
          'Node two owns a child level, so its numbered coupling is banked as an unclosed return while the descent begins and the child’s back coupling is repointed at its new parent.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'descend, bank the sibling',
          // Level 1: 1 2 3 4, with 7 8 9 hanging under 2. Parent index per node, listed in
          // preorder so the child branch (7 8 9) draws left of the banked sibling branch (3 4).
          values: [1, 2, 7, 8, 9, 3, 4],
          labels: ['1', '2', '7', '8', '9', '3', '4'],
          secondary: [0, 0, 1, 2, 3, 1, 5],
          marks: [2, 3, 4],
          focus: 1,
          cursors: [{ at: 1, label: 'has a child', tone: 'pivot' }],
          band: { label: 'node 3 waits until the child level ends' },
          note: 'child before sibling',
        }),
        motifIds: FLATTEN_MULTILEVEL_MOTIFS,
      },
      {
        id: 'prep-linked-lists-flatten-doubly-linked-list-spliced-in-order',
        title: 'Spliced In Order',
        trigger: 'Child level ends, sibling returns',
        story:
          'The child level runs out at nine, so the innermost unclosed return hands back sibling three: nine’s numbered coupling now leads to three and three’s back coupling to nine — the same carriages spliced in, never rebuilt.',
        art: drawn({
          archetype: 'chain',
          caption: 'child first, sibling after',
          values: [1, 2, 7, 8, 9, 3, 4],
          marks: [2, 3, 4],
          cursors: [
            { at: 4, label: 'level ends', tone: 'read' },
            { at: 5, label: 'banked 3', tone: 'write' },
          ],
          band: { label: 'depth-first, and doubly linked again' },
          note: 'child pointers cleared',
        }),
        motifIds: [...FLATTEN_MULTILEVEL_MOTIFS, 'relinked-not-copied'],
      },
      {
        id: 'prep-linked-lists-flatten-doubly-linked-list-two-descents-open',
        title: 'Two Descents Open',
        trigger: 'A child inside a child',
        story:
          'Had eight owned a child level too, two descents would be open at once: sibling nine is banked on top of sibling three, and the innermost unclosed return is paid back first, each owing a numbered coupling and a back coupling to some level’s tail.',
        art: drawn({
          archetype: 'rail',
          caption: 'each descent owes a return',
          // One level deeper than the other two scenes: descending through 2 banks
          // sibling 3, and a child hanging off 8 then banks sibling 9 on top of it.
          values: [3, 9],
          labels: ['3', '9'],
          marks: [1],
          cursors: [{ at: 1, label: 'innermost', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'banked returns' },
          note: 'one bank is not enough',
        }),
        motifIds: [...FLATTEN_MULTILEVEL_MOTIFS, 'top-only-reach'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem(
      'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
    ),
    eyebrow: 'Ring stays sorted',
    method: 'Sorted ring · bracketing pair or the downhill seam',
    accent: 'amber',
    requiredMotifIds: CIRCULAR_INSERT_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-insert-into-a-sorted-circular-linked-list-bracketing-pair',
        title: 'Bracketing Pair',
        trigger: 'prev ≤ v ≤ curr? Splice it here',
        story:
          'The ordered path climbs round the looping corridor and drops only at the wrap seam, so five belongs to the one pair that brackets it and a new numbered coupling is spliced in there.',
        art: drawn({
          archetype: 'ring',
          caption: 'the pair that brackets it',
          values: [1, 3, 4, 7, 9],
          marks: [2, 3],
          cursors: [
            { at: 2, label: 'prev 4', tone: 'left' },
            { at: 3, label: 'curr 7', tone: 'right' },
          ],
          band: { from: 2, to: 3, label: '4 ≤ 5 ≤ 7' },
          note: 'insert v = 5',
        }),
        motifIds: CIRCULAR_INSERT_MOTIFS,
      },
      {
        id: 'prep-linked-lists-insert-into-a-sorted-circular-linked-list-downhill-edge',
        title: 'Downhill Edge',
        trigger: 'Outside the range? Use the wrap',
        story:
          'Eleven outranks every value on the ordered path, so it lands on the wrap seam where nine’s numbered coupling drops back to one, the only downhill edge in the looping corridor.',
        art: drawn({
          archetype: 'ring',
          caption: 'one edge runs downhill',
          values: [1, 3, 4, 7, 9],
          marks: [4, 0],
          cursors: [
            { at: 4, label: 'max 9', tone: 'left' },
            { at: 0, label: 'min 1', tone: 'right' },
          ],
          band: { from: 4, to: 0, label: 'outliers land here' },
          note: 'v = 11 or v = 0',
        }),
        motifIds: CIRCULAR_INSERT_MOTIFS,
      },
      {
        id: 'prep-linked-lists-insert-into-a-sorted-circular-linked-list-full-lap',
        title: 'Full Lap',
        trigger: 'All equal: stop after one lap',
        story:
          'Every value is five, so the ordered path is flat and the looping corridor has no wrap seam: no pair brackets two, so the walk stops after one full lap and splices its numbered coupling in beside the start.',
        art: drawn({
          archetype: 'ring',
          caption: 'every edge looks the same',
          // No pair satisfies prev ≤ 2 ≤ curr, and no edge runs downhill, so the
          // walk only terminates on the lap counter.
          values: [5, 5, 5, 5],
          marks: [0, 1, 2, 3],
          cursors: [{ at: 0, label: 'start', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'a lap with no match' },
          note: 'v = 2 · stop or spin',
        }),
        motifIds: [...CIRCULAR_INSERT_MOTIFS, 'lap-guard'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-print-from-end'),
    eyebrow: 'Output, tail first',
    method: 'Recursion · speak on the way back up',
    accent: 'ice',
    requiredMotifIds: PRINT_FROM_END_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-print-from-end-all-the-way-down',
        title: 'Down To Null',
        trigger: 'Recurse first, append nothing',
        story:
          'Each frame follows the numbered coupling deeper and speaks only after everything downstream has spoken, so the descent halts where nothing lies ahead and hands back an empty result.',
        art: drawn({
          archetype: 'chain',
          caption: 'descend before you speak',
          values: [1, 2, 3, 4],
          marks: [3],
          cursors: [{ at: 3, label: 'deepest', tone: 'read' }],
          band: { label: 'nothing is appended on the way down' },
          note: 'links untouched',
        }),
        motifIds: PRINT_FROM_END_MOTIFS,
      },
      {
        id: 'prep-linked-lists-print-from-end-speak-coming-back',
        title: 'Speak Coming Back',
        trigger: 'The deepest frame speaks first',
        story:
          'Coming back up, each caller appends its own value only after everything its numbered coupling reached has spoken, so the frame that found nothing ahead speaks first.',
        art: drawn({
          archetype: 'rail',
          caption: 'deepest frame speaks first',
          values: [1, 2, 3, 4],
          labels: ['1', '2', '3', '4'],
          marks: [3],
          cursors: [{ at: 3, label: 'returns first', tone: 'write' }],
          band: { from: 0, to: 3, label: 'open frames' },
          note: 'output starts at 4',
        }),
        motifIds: [...PRINT_FROM_END_MOTIFS, 'top-only-reach'],
      },
      {
        id: 'prep-linked-lists-print-from-end-same-links-new-order',
        title: 'Links Unchanged',
        trigger: 'Order reverses, links do not',
        story:
          'No numbered coupling is ever rewritten here: the chain still reads one to four while the finish stack, unwinding from the frame that ran out of chain, prints four to one.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'order changes, links do not',
          values: [1, 2, 3, 4],
          secondary: [4, 3, 2, 1],
          marks: [0, 1, 2, 3],
          secondaryMarks: [3, 2, 1, 0],
          band: { from: 0, to: 3 },
          note: 'this is not a reversal',
        }),
        motifIds: PRINT_FROM_END_MOTIFS,
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-reverse-linked-list'),
    eyebrow: 'Three names, one order',
    method: 'Three handles · next, flip, prev, head',
    accent: 'amber',
    requiredMotifIds: THREE_POINTER_DRILL_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-reverse-linked-list-four-assignments',
        title: 'Four Assignments',
        trigger: 'next first, then flip, then walk',
        story:
          'Next is banked before any numbered coupling is overwritten, because a relinked coupling can never be walked back and the saved successor is the only handle left on the remainder.',
        art: drawn({
          archetype: 'rail',
          caption: 'four assignments, one order',
          values: [1, 2, 3, 4],
          labels: ['save next', 'flip back', 'prev←head', 'head←next'],
          marks: [0],
          cursors: [{ at: 0, label: 'first, always', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'this order only' },
          note: 'four statements',
        }),
        motifIds: [...THREE_POINTER_DRILL_MOTIFS, 'held-handle'],
      },
      {
        id: 'prep-linked-lists-reverse-linked-list-length-three-catches',
        title: 'Last Flip',
        trigger: 'next reads null: the last flip',
        story:
          'On the last turn the saved successor reads null: one numbered coupling already faces back for good, carriage three’s coupling flips onto prev, and head then steps off into nothing — so the answer is prev, never head.',
        art: drawn({
          archetype: 'chain',
          caption: 'the last flip',
          // 1→2→3 after two flips: prev = 2, head = 3, and next reads null this turn.
          values: [1, 2, 3],
          secondaryMarks: [0],
          marks: [2],
          cursors: [
            { at: 1, label: 'prev', tone: 'left' },
            { at: 2, label: 'head', tone: 'read' },
          ],
          band: { label: 'head ends at null; return prev' },
          note: 'next is null now',
        }),
        motifIds: [...THREE_POINTER_DRILL_MOTIFS, 'walk-ends-at-null'],
      },
      {
        id: 'prep-linked-lists-reverse-linked-list-one-broken-coupling',
        title: 'One Broken Coupling',
        trigger: 'At most one link broken at a time',
        story:
          'Only the coupling from head to its successor is ever broken, and while it is, the banked successor is the single handle keeping the remainder reachable at all.',
        art: drawn({
          archetype: 'rail',
          caption: 'one broken coupling',
          // Mid-turn with head = 3: head.next already points back at prev = 2, so the cut
          // coupling is 3→4 and only the saved next still reaches carriage 4.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [1, 2, 3],
          cursors: [
            { at: 1, label: 'prev', tone: 'left' },
            { at: 2, label: 'head', tone: 'read' },
            { at: 3, label: 'next', tone: 'right' },
          ],
          band: { from: 2, to: 3, label: 'the one broken coupling' },
          note: 'next is the sole handle',
        }),
        motifIds: [...THREE_POINTER_DRILL_MOTIFS, 'held-handle'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-reverse-nodes-in-k-group'),
    eyebrow: 'Complete blocks only',
    method: 'Dummy head · count k, then reverse',
    accent: 'ice',
    requiredMotifIds: K_GROUP_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-reverse-nodes-in-k-group-count-before-cutting',
        title: 'Count Before Cutting',
        trigger: 'Walk k first, or leave it alone',
        story:
          'A dummy carriage guards the head, and the walk takes a fixed stride of three numbered couplings to confirm a whole block before one coupling moves, so a short final group is never flipped by accident.',
        art: drawn({
          archetype: 'chain',
          caption: 'find the kth or quit',
          // 1..7 with k = 3, first group: groupPrev is the dummy, kth is node 3.
          values: [0, 1, 2, 3, 4, 5, 6, 7],
          labels: ['dummy', '1', '2', '3', '4', '5', '6', '7'],
          marks: [1, 2, 3],
          focus: 0,
          cursors: [
            { at: 0, label: 'groupPrev', tone: 'left' },
            { at: 3, label: 'kth', tone: 'pivot' },
          ],
          band: { label: 'walk k first, touch nothing' },
          note: 'k = 3',
        }),
        motifIds: K_GROUP_MOTIFS,
      },
      {
        id: 'prep-linked-lists-reverse-nodes-in-k-group-block-against-groupnext',
        title: 'Block Against GroupNext',
        trigger: 'Reverse the block into groupNext',
        story:
          'The confirmed block of three reverses against groupNext — each successor banked, then its numbered coupling relinked backwards for good — and groupPrev, the dummy carriage on the first pass, repoints at the block’s new head.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'reversed',
          caption: 'flip the block only',
          values: [0, 1, 2, 3, 4, 5, 6, 7],
          labels: ['dummy', '1', '2', '3', '4', '5', '6', '7'],
          marks: [1, 2, 3],
          cursors: [
            { at: 0, label: 'groupPrev', tone: 'left' },
            { at: 4, label: 'groupNext', tone: 'read' },
          ],
          band: { from: 1, to: 3, label: 'reverse only this block' },
          note: 'then groupPrev moves to 1',
        }),
        motifIds: [...K_GROUP_MOTIFS, 'saved-successor', 'one-way-relink'],
      },
      {
        id: 'prep-linked-lists-reverse-nodes-in-k-group-short-tail-stays',
        title: 'Short Tail Stays',
        trigger: 'Fewer than k left? Leave them',
        story:
          'Seven carriages at a stride of three leave a short final block: the count runs out before k, so with no whole block confirmed those numbered couplings stay exactly as they are behind the finished prefix the dummy carriage anchors.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'blocks flip, tail stays',
          values: [1, 2, 3, 4, 5, 6, 7],
          secondary: [3, 2, 1, 6, 5, 4, 7],
          marks: [0, 1, 2],
          secondaryMarks: [2, 1, 0],
          cursors: [{ at: 6, label: 'kept as is', tone: 'pivot', lane: 'bottom' }],
          band: { from: 0, to: 2 },
          note: 'n mod k = 1',
        }),
        motifIds: K_GROUP_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
