import { requireLinkedListProblem } from '../problems/sceneLinkedListProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const LINKED_LIST_SCENE_ENTRIES_A_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
