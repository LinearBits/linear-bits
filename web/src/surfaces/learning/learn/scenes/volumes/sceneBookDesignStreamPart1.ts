import { requireDesignStreamProblem } from '../problems/sceneDesignStreamProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const RLE_MOTIFS = [
  'resumable-cursor',
  'leftover-buffer',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const READ4_MOTIFS = [
  'leftover-buffer',
  'resumable-cursor',
  'protected-unread',
] as const satisfies readonly SceneMotifId[];

const SPARSE_DOT_MOTIFS = [
  'sparse-pairs',
  'parallel-scan',
  'smaller-advances',
] as const satisfies readonly SceneMotifId[];

const PICK_INDEX_MOTIFS = [
  'index-buckets',
  'uniform-draw',
  'group-answer',
] as const satisfies readonly SceneMotifId[];

const PICK_WEIGHT_MOTIFS = [
  'prefix-weight-line',
  'uniform-draw',
  'first-true-boundary',
] as const satisfies readonly SceneMotifId[];

export const DESIGN_STREAM_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireDesignStreamProblem('prep-design-rle-iterator'),
    eyebrow: 'A bookmark in the reel',
    method: 'Run-length pairs · decrement the bitten pair in place',
    accent: 'amber',
    requiredMotifIds: RLE_MOTIFS,
    samples: [
      {
        id: 'rle-bite-the-pair',
        title: 'Bite The Pair',
        trigger: 'Spend whole pairs, then bite one',
        story:
          'next(4) on the encoding 3,0,2,2,1,1 spends the whole pair of three 0s, then bites a single copy off the pair 2,2, so that pair stays parked under idx still owing one 2 and the call hands back 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'spend whole, bite one',
          // Copies still owed by each (count, value) pair before next(4) runs.
          values: [3, 2, 1],
          labels: ['3 × 0', '2 × 2', '1 × 1'],
          marks: [0],
          cursors: [
            { at: 0, label: 'idx', tone: 'read', step: 1 },
            { at: 1, label: 'bitten', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 1, label: 'next(4) spends 3, then takes 1' },
          note: 'pair 2,2 keeps one',
        }),
        motifIds: [...RLE_MOTIFS, 'amortized-once'],
      },
      {
        id: 'rle-last-one-out',
        title: 'Last One Out',
        trigger: 'The answer is the final item taken',
        story:
          'The reel that 3,0,2,2,1,1 stands for reads 0,0,0,2,2,1, and next(4) drags four items off the front, yet it reports only the last of them, so the call answers 2 while the trailing 2 and 1 stay bookmarked for the next one.',
        art: drawn({
          archetype: 'queue',
          caption: 'four taken, one reported',
          // The stream the encoding expands to, one cell per element.
          values: [0, 0, 0, 2, 2, 1],
          labels: ['0', '0', '0', '2', '2', '1'],
          // Still on the reel when next(4) returns.
          marks: [4, 5],
          focus: 3,
          band: { from: 0, to: 3, label: 'next(4) drains these four' },
          note: 'returns 2, not 0',
        }),
        motifIds: [...RLE_MOTIFS, 'read-scout'],
      },
      {
        id: 'rle-leftover-on-the-floor',
        title: 'Leftover Dumped',
        trigger: 'Idx moved on a pair it only half ate',
        story:
          'Sliding idx two places past the pair 2,2 when next(4) took only one of its copies drops the surviving 2 on the floor, so the following next(2) finds nothing but the lone 1 and answers −1 where the honest count still answers 1.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the dumped leftover',
          // Top lane: copies still owed under the correct rule after next(4).
          values: [0, 1, 1],
          labels: ['3 × 0 spent', '2 × 2 owes 1', '1 × 1 owes 1'],
          // Bottom lane: the same three pairs after idx skipped the bitten one.
          secondary: [0, 0, 1],
          secondaryLabels: ['3 × 0 spent', '2 × 2 dumped', '1 × 1 owes 1'],
          marks: [1],
          secondaryMarks: [1],
          band: { from: 1, to: 2 },
          note: 'next(2) → −1',
        }),
        motifIds: [...RLE_MOTIFS, 'protected-unread'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem(
      'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
    ),
    eyebrow: 'Crumbs kept in the tin',
    method: 'Four-slot tin · drain it before you refill it',
    accent: 'ice',
    requiredMotifIds: READ4_MOTIFS,
    samples: [
      {
        id: 'read4-two-left-in-the-tin',
        title: 'Two Left In Tin',
        trigger: 'Serve one, guard the rest of the four',
        story:
          'read4 drops a, b and c into the four-slot tin and reports three, Read(1) hands out only a, and the offset parks on b, so the pair bc sits guarded in the tin while the fourth slot stays empty.',
        art: drawn({
          archetype: 'rail',
          caption: 'one out, two kept',
          // The four tin slots; read4 filled three of them.
          values: [0, 1, 2, 3],
          labels: ['a', 'b', 'c', ''],
          marks: [1, 2],
          hollowMarks: [3],
          cursors: [
            { at: 1, label: 'offset', tone: 'read', step: 1 },
            { at: 2, label: 'filled 3', tone: 'write', step: 0 },
          ],
          band: { from: 1, to: 2, label: 'kept for the next Read' },
          note: 'Read(1) → "a"',
        }),
        motifIds: [...READ4_MOTIFS, 'bounded-keep'],
      },
      {
        id: 'read4-second-tin-finishes',
        title: 'Second Tin Finishes',
        trigger: 'Tin empty and n unfilled? Refill once',
        story:
          'On the file abcde the second Read(3) serves the d left in the tin, finds the tin empty with a slot still to fill, refills it with e, copies that, and stops when the next read4 returns 0 — two characters, not three.',
        art: drawn({
          archetype: 'crane',
          caption: 'drain, refill, then stop',
          // The caller's three-character destination buffer: d, e, and an unfilled slot.
          values: [1, 1, 0],
          labels: ['d', 'e', ''],
          // The tin after the refill: read4 delivered only e, the last character of the file.
          secondary: [0, 1, 2, 3],
          secondaryLabels: ['e', '', '', ''],
          secondaryMarks: [0],
          marks: [0, 1],
          cursors: [{ at: 1, label: 'wrote 2', tone: 'write', step: 0 }],
          note: 'Read(3) → "de"',
        }),
        motifIds: [...READ4_MOTIFS, 'write-boundary'],
      },
      {
        id: 'read4-tin-clobbered',
        title: 'Tin Clobbered',
        trigger: 'Never call read4 on a tin that still holds',
        story:
          'Calling read4 at the top of the second Read(3) writes its empty result straight over the tin still holding b and c, so those two characters are gone and the call reports 0 where the drain-first order reports 2.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'refill before drain',
          // Top lane: the tin as the second Read should find it.
          values: [1, 1, 0, 0],
          labels: ['b', 'c', '', ''],
          // Bottom lane: the same tin after an eager read4 returned nothing.
          secondary: [0, 0, 0, 0],
          secondaryLabels: ['–', '–', '–', '–'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          band: { from: 0, to: 1 },
          note: 'answers 0, not 2',
        }),
        motifIds: [...READ4_MOTIFS, 'one-pass-only'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem('prep-design-dot-product-of-two-sparse-vectors'),
    eyebrow: 'Only the lit sockets',
    method: 'Compressed pairs · advance the smaller index',
    accent: 'amber',
    requiredMotifIds: SPARSE_DOT_MOTIFS,
    samples: [
      {
        id: 'sparse-dot-smaller-walks-alone',
        title: 'Smaller Walks Alone',
        trigger: 'Indices differ? Step the smaller one',
        story:
          'A lists 0:1, 3:2 and 4:3 while B lists 1:3 and 3:4, so the cursors open on index 0 against index 1 and only A’s cursor steps; index 3 against index 1 then steps only B’s, and the two stand on index 3 where 2 and 4 multiply.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'index 0 walks alone',
          // A's nonzero entries, stored as index:value.
          values: [0, 3, 4],
          labels: ['0:1', '3:2', '4:3'],
          // B's nonzero entries in the same form.
          secondary: [1, 3],
          secondaryLabels: ['1:3', '3:4'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 0, label: 'i', tone: 'left', step: 1 },
            { at: 0, label: 'j', tone: 'right', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: 'meet at index 3',
        }),
        motifIds: [...SPARSE_DOT_MOTIFS, 'pointer-penguins', 'zip-merge'],
      },
      {
        id: 'sparse-dot-one-column-lit',
        title: 'One Column Lit',
        trigger: 'Count only the columns lit twice',
        story:
          'The vectors 1,0,0,2,3 and 0,3,0,4,0 hang as one wall of ten sockets where only five are lit, and index 3 is the single column lit on both rows, so 2 × 4 = 8 is the entire dot product.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'both rows lit at index 3',
          // Row one is vector a, row two is vector b; dark sockets are the zeros.
          values: [1, 0, 0, 2, 3, 0, 3, 0, 4, 0],
          labels: ['1', '', '', '2', '3', '', '3', '', '4', ''],
          marks: [3, 8],
          focus: 3,
          secondary: [8],
          secondaryLabels: ['2 × 4'],
          band: { label: 'every other index contributes 0' },
          note: 'dot = 8',
        }),
        motifIds: [...SPARSE_DOT_MOTIFS, 'shared-match-gate'],
      },
      {
        id: 'sparse-dot-zipped-by-position',
        title: 'Zipped By Position',
        trigger: 'Pair by stored index, never by slot',
        story:
          'Zipping the two compressed lists slot by slot marries A’s first pair 0:1 to B’s first pair 1:3 and invents the term 1 × 3, so the sum climbs to 11 while index 3 is the only index both vectors actually list.',
        art: drawn({
          archetype: 'rail',
          caption: 'a term that does not exist',
          // The two products a positional zip would add.
          values: [3, 8],
          labels: ['1 × 3', '2 × 4'],
          marks: [1],
          hollowMarks: [0],
          cursors: [{ at: 0, label: 'index 0 vs 1', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'the zip invents 1 × 3' },
          note: 'sums to 11, not 8',
        }),
        motifIds: [...SPARSE_DOT_MOTIFS, 'shared-match-gate', 'pointer-penguins'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem('prep-design-random-pick-index'),
    eyebrow: 'Every match, equal odds',
    method: 'Reservoir scan · the k-th match wins one time in k',
    accent: 'ice',
    requiredMotifIds: PICK_INDEX_MOTIFS,
    samples: [
      {
        id: 'pick-index-filed-by-value',
        title: 'Filed By Value',
        trigger: 'Which indices even qualify?',
        story:
          'Filing [1,2,3,3,3] by value gives cubby 1 a single index, cubby 2 a single index and cubby 3 the three indices 2, 3 and 4, and the pick may only ever come out of that last cubby.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'filed by value',
          // Top row: the distinct values. Bottom row: how many indices each holds.
          values: [1, 2, 3, 1, 1, 3],
          labels: ['1', '2', '3', '×1', '×1', '×3'],
          marks: [2, 5],
          focus: 2,
          secondary: [3],
          secondaryLabels: ['target 3'],
          band: { label: 'cubby 3 holds indices 2, 3 and 4' },
          note: 'three candidates',
        }),
        motifIds: [...PICK_INDEX_MOTIFS, 'shadow-structure'],
      },
      {
        id: 'pick-index-twelve-picks',
        title: 'Twelve Picks',
        trigger: 'k-th match takes the seat with 1/k',
        story:
          'Index 2 takes the seat outright, index 3 steals it one time in two and index 4 one time in three, which leaves all three holding it equally, so twelve picks over [1,2,3,3,3] are expected to land four apiece.',
        art: drawn({
          archetype: 'tally',
          caption: 'four each, on average',
          // Twelve draws split across the three occurrences of the target.
          values: [4, 4, 4],
          labels: ['i = 2', 'i = 3', 'i = 4'],
          marks: [0, 1, 2],
          band: { from: 0, to: 2 },
          note: 'each exactly 1/3',
        }),
        motifIds: [...PICK_INDEX_MOTIFS, 'one-pass-only', 'running-best'],
      },
      {
        id: 'pick-index-coin-flip-tilt',
        title: 'Coin Flip Tilt',
        trigger: 'Replace on 1/k, never on a coin',
        story:
          'Seating the first match and then replacing the held index on a coin flip rather than one chance in k leaves index 4 holding the seat half the time, so on [1,2,3,3,3] it alone balances indices 2 and 3 together instead of taking one third.',
        art: drawn({
          archetype: 'scale',
          caption: 'the last match takes half',
          // Equal pans: index 4 alone weighs as much as indices 2 and 3 together.
          values: [3, 3],
          labels: ['i = 4 alone', 'i = 2 with i = 3'],
          band: { label: 'a coin flip is not one in k' },
          note: '1/4, 1/4, 1/2',
        }),
        motifIds: [...PICK_INDEX_MOTIFS, 'one-pass-only'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem('prep-design-random-pick-with-weight'),
    eyebrow: 'A ruler of stacked weights',
    method: 'Prefix sums · lower-bound the drawn ticket',
    accent: 'amber',
    requiredMotifIds: PICK_WEIGHT_MOTIFS,
    samples: [
      {
        id: 'pick-weight-four-tickets',
        title: 'Four Tickets',
        trigger: 'Give each weight that many tickets',
        story:
          'Weights 1 and 3 stack into the prefix ruler 1,4, which cuts four tickets so that ticket 1 belongs to index 0 while tickets 2, 3 and 4 all belong to index 1 — three times the line for three times the weight.',
        art: drawn({
          archetype: 'rail',
          caption: 'one ticket, then three',
          // The ticket line 1..total, coloured by the index that owns each ticket.
          values: [1, 2, 3, 4],
          labels: ['t1', 't2', 't3', 't4'],
          marks: [1, 2, 3],
          cursors: [
            { at: 0, label: 'index 0', tone: 'left', step: 0 },
            { at: 2, label: 'index 1', tone: 'right', step: 0 },
          ],
          band: { from: 1, to: 3, label: 'weight 3 owns three tickets' },
          note: 'prefix [1,4]',
        }),
        motifIds: [...PICK_WEIGHT_MOTIFS, 'running-total'],
      },
      {
        id: 'pick-weight-first-mark-not-passed',
        title: 'First Mark Held',
        trigger: 'Find the first prefix at least the ticket',
        story:
          'Ticket 4 sails past the prefix mark 1 and is stopped by the mark 4, so the lower-bound search settles on index 1, while ticket 1 is stopped by the very first mark and settles on index 0.',
        art: drawn({
          archetype: 'sweep',
          caption: 'first mark not passed',
          // The prefix ruler itself: the marks the search halves over.
          values: [1, 4],
          labels: ['prefix 1', 'prefix 4'],
          marks: [1],
          cursors: [{ at: 1, label: 'ticket 4', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'first prefix ≥ ticket' },
          note: 'ticket 4 → index 1',
        }),
        motifIds: [...PICK_WEIGHT_MOTIFS, 'halving-window', 'straddling-bounds'],
      },
      {
        id: 'pick-weight-line-shifted',
        title: 'Line Shifted',
        trigger: 'Draw 1..total, not 0..total − 1',
        story:
          'Drawing the ticket from 0,1,2,3 instead of 1,2,3,4 slides the whole ruler one place left, so tickets 0 and 1 both stop at the prefix mark 1 and index 0 wins half the draws on weights 1 and 3.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the ruler slides one left',
          // Top lane: tickets 1..4 and the index each resolves to.
          values: [1, 2, 3, 4],
          labels: ['1 → i0', '2 → i1', '3 → i1', '4 → i1'],
          // Bottom lane: the same search over tickets 0..3.
          secondary: [0, 1, 2, 3],
          secondaryLabels: ['0 → i0', '1 → i0', '2 → i1', '3 → i1'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          band: { from: 0, to: 1 },
          note: 'index 0 gets 1/2',
        }),
        motifIds: [...PICK_WEIGHT_MOTIFS, 'running-total'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
