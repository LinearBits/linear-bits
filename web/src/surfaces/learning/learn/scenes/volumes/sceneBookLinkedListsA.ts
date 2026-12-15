import { requireLinkedListProblem } from '../problems/sceneLinkedListProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The coupling yard, part one: reversal, the dummy-head zip, the splice bench,
 * the single-pass walk and the ring.
 *
 * A list here is a row of carriages joined by couplings. You may only hold a
 * handle on a carriage you have already reached, which is why every scene shows
 * the handles as pins rather than indices; a dummy carriage in front of the head
 * saves the first group and the first digit from a special case; and a coupling,
 * once relinked, cannot be walked back — so the saved successor in a reversal is
 * the only thing standing between the algorithm and a lost tail.
 *
 * The volume borrows no other cast wholesale. Tokens from elsewhere appear only
 * where the picture is genuinely the same one: two lists walked in step really
 * are twin lanes, a stack of banked returns really is innermost-on-top, and a
 * ring of sorted values really does have exactly one seam that runs downhill.
 */

const REVERSE_LIST_MOTIFS = [
  'next-coupling',
  'saved-successor',
  'one-way-relink',
] as const satisfies readonly SceneMotifId[];

const ADD_TWO_NUMBERS_MOTIFS = [
  'parallel-scan',
  'dummy-head',
  'carry-owed',
] as const satisfies readonly SceneMotifId[];

const DELETE_KTH_DLL_MOTIFS = [
  'fixed-stride',
  'next-coupling',
  'back-coupling',
] as const satisfies readonly SceneMotifId[];

const DELETE_NODE_MOTIFS = [
  'held-handle',
  'value-donation',
  'next-coupling',
] as const satisfies readonly SceneMotifId[];

const FIND_NODE_MOTIFS = [
  'held-handle',
  'next-coupling',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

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

/** Linked lists A: reversal, the dummy-head zip, the splice bench, the walk, the ring. */
export const LINKED_LIST_SCENE_ENTRIES_A = [
  {
    problem: requireLinkedListProblem('reverse-linked-list'),
    eyebrow: 'Whole list, one pass',
    method: 'Chain · flip each link backwards',
    accent: 'amber',
    requiredMotifIds: REVERSE_LIST_MOTIFS,
    samples: [
      {
        id: 'reverse-linked-list-half-flipped',
        title: 'Half Flipped',
        trigger: 'Two links already face backwards',
        story:
          'Two couplings already face backwards and can never be walked forward again; the successor of current is banked in hand before anything is overwritten, and the numbered coupling current still holds is the only way into the untouched suffix ahead.',
        art: drawn({
          archetype: 'chain',
          caption: 'prev grows backwards',
          // 1→2→3→4→5 after three flips: prev = 3, current = 4, links 2→1 and 3→2 reversed.
          values: [1, 2, 3, 4, 5],
          secondaryMarks: [0, 1],
          marks: [3],
          cursors: [
            { at: 2, label: 'prev', tone: 'left' },
            { at: 3, label: 'current', tone: 'read' },
          ],
          band: { label: 'prev heads the reversed part' },
          note: '3 → 4 is already cut',
        }),
        motifIds: [...REVERSE_LIST_MOTIFS, 'held-handle'],
      },
      {
        id: 'reverse-linked-list-handle-in-hand',
        title: 'Handle In Hand',
        trigger: 'Save the successor before you flip',
        story:
          'Carriage four is banked as the saved successor before three’s numbered coupling is relinked backwards, because that relink can never be walked back and the handle in hand is all that still reaches the tail.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the saved handle',
          // Top of the iteration with current = 3: next = 4 is already held.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          secondary: [4],
          secondaryLabels: ['saved next'],
          marks: [2],
          focus: 3,
          cursors: [{ at: 2, label: 'current', tone: 'read' }],
          band: { label: 'flip 3 only once 4 is held' },
          note: 'lose it, lose the tail',
        }),
        motifIds: [...REVERSE_LIST_MOTIFS, 'held-handle'],
      },
      {
        id: 'reverse-linked-list-old-tail-leads',
        title: 'Old Tail Leads',
        trigger: 'Return prev, never the old head',
        story:
          'Every numbered coupling faces backwards now, each relinked exactly once and unwalkable forward, and current has stepped off the end into nothing, so the pass returns prev — the old tail.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same carriages, opposite order',
          values: [1, 2, 3, 4, 5],
          secondary: [5, 4, 3, 2, 1],
          marks: [0, 1, 2],
          secondaryMarks: [4, 3, 2],
          cursors: [{ at: 0, label: 'return prev', tone: 'left', lane: 'bottom' }],
          band: { from: 0, to: 4 },
          note: 'head becomes the tail',
        }),
        motifIds: [...REVERSE_LIST_MOTIFS, 'walk-ends-at-null'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-add-two-numbers'),
    eyebrow: 'Digits, lowest first',
    method: 'Dummy head · add digits, carry the one',
    accent: 'ice',
    requiredMotifIds: ADD_TWO_NUMBERS_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-add-two-numbers-both-lanes-step',
        title: 'Both Lanes Step',
        trigger: 'Ten in a column? Append 0, carry 1',
        story:
          'Both lanes step together behind the dummy carriage: four and six make ten, so zero is appended and a one is still owed to the next column, where the leading three and four wait.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'add the two fronts',
          // 342 + 465 stored low digit first: [2,4,3] + [5,6,4], at the middle column.
          values: [2, 4, 3],
          secondary: [5, 6, 4],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 1, label: 'a', tone: 'left' },
            { at: 1, label: 'b', tone: 'left', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'append 0, carry 1',
        }),
        motifIds: ADD_TWO_NUMBERS_MOTIFS,
      },
      {
        id: 'prep-linked-lists-add-two-numbers-behind-the-dummy',
        title: 'Behind The Dummy',
        trigger: 'Build behind a node you never return',
        story:
          'The dummy carriage holds the front while the tail appends each digit the two lanes produce, so a one still owed always has somewhere to land and the first digit needs no special case.',
        art: drawn({
          archetype: 'chain',
          caption: 'build behind the dummy',
          values: [0, 7, 0, 8],
          labels: ['dummy', '7', '0', '8'],
          marks: [1, 2, 3],
          focus: 0,
          cursors: [{ at: 3, label: 'tail', tone: 'write' }],
          band: { label: 'the answer starts one carriage in' },
          note: 'return dummy.next',
        }),
        motifIds: ADD_TWO_NUMBERS_MOTIFS,
      },
      {
        id: 'prep-linked-lists-add-two-numbers-debt-outlives-both',
        title: 'Debt Outlives Both',
        trigger: 'Both lists empty, carry still owed',
        story:
          'Both lanes have run off the end into nothing and the chain behind the dummy carriage reads zero, zero, yet a one is still owed — so the loop runs once more and pays it into a third carriage.',
        art: drawn({
          archetype: 'rail',
          caption: 'the carry outlives both',
          // [9,9] + [1] = [0,0,1]: the third node exists only because of the carry.
          values: [0, 0, 1],
          labels: ['0', '0', '1'],
          marks: [2],
          cursors: [{ at: 2, label: 'carry 1', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'both lists ended here' },
          note: '99 + 1 = 100',
        }),
        motifIds: [...ADD_TWO_NUMBERS_MOTIFS, 'walk-ends-at-null'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-delete-every-kth-node-in-dll'),
    eyebrow: 'Doubly linked, every kth',
    method: 'Doubly linked list · cut both threads',
    accent: 'amber',
    requiredMotifIds: DELETE_KTH_DLL_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-delete-every-kth-node-in-dll-count-to-k',
        title: 'Count To K',
        trigger: 'Count to k, then cut',
        story:
          'A fixed stride of three counts one, two, three from the head — and later from the carriage just after each cut — and that third carriage dies: its numbered coupling and its back coupling both belong to neighbors who must now find each other.',
        art: drawn({
          archetype: 'chain',
          caption: 'count to k, then cut',
          values: [1, 2, 3, 4, 5, 6, 7],
          marks: [2],
          cursors: [
            { at: 0, label: 'count 1', tone: 'read' },
            { at: 2, label: 'count 3', tone: 'pivot' },
          ],
          band: { label: 'the count restarts at the survivor' },
          note: 'k = 3',
        }),
        motifIds: DELETE_KTH_DLL_MOTIFS,
      },
      {
        id: 'prep-linked-lists-delete-every-kth-node-in-dll-both-threads-cut',
        title: 'Both Threads Cut',
        trigger: 'Rewire forward and backward',
        story:
          'Two survivors close the gap: the predecessor’s numbered coupling skips forward while the successor’s back coupling reaches behind, and the fixed stride of three restarts its count at that survivor.',
        art: drawn({
          archetype: 'rail',
          caption: 'both threads rewired',
          values: [1, 2, 3, 4, 5, 6, 7],
          marks: [1, 3],
          hollowMarks: [2],
          cursors: [
            { at: 1, label: 'prev', tone: 'left' },
            { at: 3, label: 'next', tone: 'right' },
          ],
          band: { from: 1, to: 3, label: 'they must point at each other' },
          note: 'forward and back',
        }),
        motifIds: DELETE_KTH_DLL_MOTIFS,
      },
      {
        id: 'prep-linked-lists-delete-every-kth-node-in-dll-tail-has-no-successor',
        title: 'Nothing To Rewire',
        trigger: 'The kth node is the tail',
        story:
          'The fixed stride lands on the tail, whose numbered coupling is the null terminus, so there is no successor ahead and no back coupling to rewire — only the predecessor’s forward link needs cutting.',
        art: drawn({
          archetype: 'chain',
          caption: 'the tail has no successor',
          // 1..6 with k = 3: 3 is already gone, and the count now falls on 6, the tail.
          values: [1, 2, 4, 5, 6],
          labels: ['1', '2', '4', '5', '6'],
          marks: [4],
          focus: 3,
          cursors: [{ at: 4, label: 'tail dies', tone: 'pivot' }],
          band: { label: 'guard before touching next.prev' },
          note: 'no successor here',
        }),
        motifIds: [...DELETE_KTH_DLL_MOTIFS, 'null-terminus'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-delete-node'),
    eyebrow: 'No head, no predecessor',
    method: 'One handle · copy forward, unlink next',
    accent: 'ice',
    requiredMotifIds: DELETE_NODE_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-delete-node-wear-the-successor',
        title: 'Wear The Successor',
        trigger: 'No predecessor? Become your successor',
        story:
          'Nothing leads backwards from the one handle you hold, so the successor donates its value in through the numbered coupling and this carriage quietly becomes the one ahead of it.',
        art: drawn({
          archetype: 'chain',
          caption: 'wear your successor',
          // 4→5→1→9, delete the node holding 5: it copies 1 in.
          values: [4, 5, 1, 9],
          marks: [1],
          focus: 2,
          cursors: [{ at: 1, label: 'node', tone: 'pivot' }],
          band: { label: 'no predecessor is reachable' },
          note: 'copy 1 into 5',
        }),
        motifIds: DELETE_NODE_MOTIFS,
      },
      {
        id: 'prep-linked-lists-delete-node-one-carriage-fewer',
        title: 'One Value Fewer',
        trigger: 'The donor leaves, the handle stays',
        story:
          'The numbered coupling now skips the donor entirely: the donated value stays, the donor carriage leaves the chain, and any handle still held on it now holds a carriage that is no longer in the list.',
        art: drawn({
          archetype: 'chain',
          caption: 'one value fewer',
          values: [4, 1, 9],
          marks: [1],
          cursors: [{ at: 1, label: 'was 5', tone: 'write' }],
          band: { label: 'the object you held is still in the chain' },
          note: 'the successor is gone',
        }),
        motifIds: DELETE_NODE_MOTIFS,
      },
      {
        id: 'prep-linked-lists-delete-node-tail-refuses',
        title: 'The Tail Refuses',
        trigger: 'Handed the tail? The trick fails',
        story:
          'Handed the last carriage, the handle you hold sits at the null terminus with no successor to donate a value, so the trick cannot delete a tail and the contract has to forbid it.',
        art: drawn({
          archetype: 'rail',
          caption: 'the tail cannot do this',
          values: [4, 5, 1, 9],
          labels: ['4', '5', '1', '9'],
          marks: [3],
          cursors: [{ at: 3, label: 'tail', tone: 'pivot' }],
          band: { from: 3, to: 3, label: 'no successor to impersonate' },
          note: 'excluded by contract',
        }),
        motifIds: [...DELETE_NODE_MOTIFS, 'null-terminus'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-find-node'),
    eyebrow: 'First match wins',
    method: 'Chain · compare, then step',
    accent: 'amber',
    requiredMotifIds: FIND_NODE_MOTIFS,
    samples: [
      {
        id: 'prep-linked-lists-find-node-compare-then-step',
        title: 'Compare Then Step',
        trigger: 'Compare the node, then advance',
        story:
          'The cursor compares the carriage whose handle it holds before following any numbered coupling, so a match at the head returns at once, and the walk ends only at a match or when the couplings run out.',
        art: drawn({
          archetype: 'chain',
          caption: 'compare the carriage you hold',
          values: [4, 7, 2, 7, 9],
          marks: [0],
          cursors: [{ at: 0, label: 'cursor', tone: 'read' }],
          band: { label: 'compare before advancing · target 7' },
          note: 'head is tested too',
        }),
        motifIds: FIND_NODE_MOTIFS,
      },
      {
        id: 'prep-linked-lists-find-node-earliest-match',
        title: 'Earliest Match',
        trigger: 'Duplicates: return the first',
        story:
          'Two sevens ride the same chain, but the handle has already been passed along every numbered coupling before this one and matched nothing, so the earliest match returns long before the walk could run out of chain.',
        art: drawn({
          archetype: 'rail',
          caption: 'the earliest match returns',
          values: [4, 7, 2, 7, 9],
          labels: ['4', '7', '2', '7', '9'],
          marks: [1],
          hollowMarks: [2, 3, 4],
          cursors: [{ at: 1, label: 'return here', tone: 'write', step: 0 }],
          band: { from: 0, to: 1, label: 'everything before is a miss' },
          note: 'the rest is never read',
        }),
        motifIds: FIND_NODE_MOTIFS,
      },
      {
        id: 'prep-linked-lists-find-node-off-the-end',
        title: 'Off The End',
        trigger: 'Cursor null means absent',
        story:
          'The cursor compares the last carriage too, then follows its numbered coupling and finds nothing ahead, so a missing value returns null instead of silently skipping the tail.',
        art: drawn({
          archetype: 'chain',
          caption: 'nothing left ahead',
          values: [4, 7, 2, 9],
          marks: [3],
          cursors: [{ at: 3, label: 'cursor', tone: 'read' }],
          band: { label: 'loop on cursor, not on cursor.next' },
          note: 'target 5 · return null',
        }),
        motifIds: FIND_NODE_MOTIFS,
      },
    ],
  },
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
