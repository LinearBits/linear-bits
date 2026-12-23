import { requireIntervalProblem } from '../problems/sceneIntervalProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const MEETING_ROOMS_MOTIFS = [
  'sweep-events',
  'room-counter',
  'sort-by-start',
] as const satisfies readonly SceneMotifId[];

const SKYLINE_MOTIFS = [
  'sweep-events',
  'height-change',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const OVERLAP_MOTIFS = [
  'axis-separation',
  'gap-test',
  'overlap-test',
] as const satisfies readonly SceneMotifId[];

const SQUARE_MOTIFS = [
  'pairwise-distances',
  'squared-distance',
  'frequency-ledger',
] as const satisfies readonly SceneMotifId[];

const NEAREST_STORE_MOTIFS = [
  'squared-distance',
  'running-best',
  'pairwise-distances',
] as const satisfies readonly SceneMotifId[];

export const INTERVAL_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireIntervalProblem('prep-intervals-meeting-rooms-ii'),
    eyebrow: 'Endpoints, not pairs',
    method: 'Sort starts and ends apart · count the peak',
    accent: 'amber',
    requiredMotifIds: MEETING_ROOMS_MOTIFS,
    samples: [
      {
        id: 'meeting-rooms-unpaired-endpoints',
        title: 'Unpaired Endpoints',
        trigger: 'Split the endpoints, then sort each',
        story:
          'The three meetings are shredded into starts 0, 5, 15 and ends 10, 20, 30, each sorted on its own, so the 5 opens a second room against the earliest end 10 and the 15 then reuses that same room — matched to a departure from another meeting entirely, never to its own 20.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two lists, no pairs',
          // Top lane: every start time, sorted.
          values: [0, 5, 15],
          labels: ['0', '5', '15'],
          // Bottom lane: every end time, sorted independently.
          secondary: [10, 20, 30],
          secondaryLabels: ['10', '20', '30'],
          // The one reuse: the start at 15 claims the room freed at 10.
          marks: [2],
          secondaryMarks: [0],
          cursors: [
            { at: 1, label: '5 < 10 · new room', tone: 'pivot' },
            { at: 0, label: 'endIdx', tone: 'read', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: '2 rooms',
        }),
        motifIds: [...MEETING_ROOMS_MOTIFS, 'sort-by-end'],
      },
      {
        id: 'meeting-rooms-the-peak-counts',
        title: 'The Peak Counts',
        trigger: 'The answer is the tallest column',
        story:
          'Counting the meetings alive at 0, 5, 10, 15, 20 and 30 gives 1, 2, 1, 2, 1 and 0, so two columns tie for tallest and the answer is that peak of 2, even though three meetings are booked and the count falls back to 1 twice.',
        art: drawn({
          archetype: 'tally',
          caption: 'the busiest instant',
          // Meetings alive at each event time on the clock.
          values: [1, 2, 1, 2, 1, 0],
          labels: ['t0', 't5', 't10', 't15', 't20', 't30'],
          marks: [1, 3],
          band: { from: 1, to: 3 },
          note: 'peak 2',
        }),
        motifIds: [...MEETING_ROOMS_MOTIFS, 'enter-exit-meter', 'busiest-anchor'],
      },
      {
        id: 'meeting-rooms-overlaps-are-not-rooms',
        title: 'Overlaps Are Not Rooms',
        trigger: 'Overlap count? [5,10] already left',
        story:
          '[0,30] overlaps both [5,10] and [15,20], so booking a room for it and one more for each overlapping neighbor charges three, yet [5,10] has vacated by 10 and [15,20] moves straight into the room it left, and only two are ever occupied at once.',
        art: drawn({
          archetype: 'interval',
          caption: 'counting overlaps overcounts',
          values: [0, 5, 15],
          labels: ['0-30', '5-10', '15-20'],
          marks: [1, 2],
          band: { from: 0, to: 2, label: '[0,30] overlaps both of them' },
          cursors: [
            { at: 1, label: 'overlap 1', tone: 'pivot' },
            { at: 2, label: 'overlap 2', tone: 'pivot' },
          ],
          note: 'says 3, needs 2',
        }),
        motifIds: [...MEETING_ROOMS_MOTIFS, 'free-and-busy'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-draw-skyline'),
    eyebrow: 'Only the changes print',
    method: 'Event sweep · emit on a new maximum',
    accent: 'ice',
    requiredMotifIds: SKYLINE_MOTIFS,
    samples: [
      {
        id: 'draw-skyline-entry-and-exit',
        title: 'Entry And Exit',
        trigger: 'Left edge is -h, right edge is +h',
        story:
          'Each building splits into two events, so [2,9,10] enters at 2 and leaves at 9 while [3,7,15] enters at 3 and leaves at 7, and the roofline drawn across x = 2 to 12 steps 10, then 15, then 12, then 0.',
        art: drawn({
          archetype: 'skyline',
          caption: 'roofline over 2 to 12',
          // Height of the tallest active building at each x from 2 to 12.
          values: [10, 15, 15, 15, 15, 12, 12, 12, 12, 12, 0],
          labels: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
          // The four x positions where the maximum actually moves.
          marks: [0, 1, 5, 10],
          bandFit: 'rectangle',
          band: { from: 1, to: 4, label: '15 holds while 12 arrives' },
          cursors: [{ at: 3, label: '[5,12,12] enters', tone: 'read' }],
          note: '4 key points',
        }),
        motifIds: [...SKYLINE_MOTIFS, 'sort-by-start'],
      },
      {
        id: 'draw-skyline-silence-at-five',
        title: 'Silence At Five',
        trigger: 'Max unchanged? Emit nothing',
        story:
          'At x = 5 the height 12 of [5,12,12] joins 10 and 15 in the active pile, but the pile’s maximum is still the 15 belonging to [3,7,15], so the roofline does not move and no key point is written for 5.',
        art: drawn({
          archetype: 'heap',
          caption: 'the max does not move',
          // The active-height multiset, with its maximum at the root.
          values: [15, 10, 12],
          labels: ['15', '10', '12'],
          marks: [0],
          // What the sweep reads off the root after the event.
          secondary: [15],
          secondaryLabels: ['max 15'],
          cursors: [{ at: 2, label: '12 joins', tone: 'read' }],
          band: { label: 'read, not popped' },
          note: 'x = 5 is silent',
        }),
        motifIds: [...SKYLINE_MOTIFS, 'root-crate', 'heap-dome'],
      },
      {
        id: 'draw-skyline-six-events-four-points',
        title: 'Six Events, Four Points',
        trigger: 'Print per event? Duplicate heights',
        story:
          'Six events fire at x = 2, 3, 5, 7, 9 and 12, but the entry at 5 leaves the maximum at 15 and the exit at 9 leaves it at 12, so a sweep printing every event emits (5,15) and (9,12) on top of the four real points.',
        art: drawn({
          archetype: 'rail',
          caption: 'events are not points',
          // The x coordinate of each sorted event.
          values: [2, 3, 5, 7, 9, 12],
          labels: ['2 in', '3 in', '5 in', '7 out', '9 out', '12 out'],
          marks: [0, 1, 3, 5],
          hollowMarks: [2, 4],
          band: { from: 0, to: 5, label: 'six events, four key points' },
          cursors: [
            { at: 2, label: 'still 15', tone: 'pivot' },
            { at: 4, label: 'still 12', tone: 'pivot' },
          ],
          note: 'two false points',
        }),
        motifIds: [...SKYLINE_MOTIFS, 'sort-by-start'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-is-overlapped'),
    eyebrow: 'Two shadows, one AND',
    method: 'Project per axis · both must overlap',
    accent: 'amber',
    requiredMotifIds: OVERLAP_MOTIFS,
    samples: [
      {
        id: 'is-overlapped-shadows-on-two-walls',
        title: 'Shadows On Two Walls',
        trigger: 'min(rights) > max(lefts) · both axes',
        story:
          'P spans x 1 to 6 and y 1 to 6 while Q spans x 4 to 9 and y 3 to 7, so the x wall shows min(6, 9) = 6 clearing max(1, 4) = 4 and the y wall shows 6 clearing 3 — both true, so the boxes share area.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'both walls agree',
          // Top lane: the two x shadows, by their left edge.
          values: [1, 4],
          labels: ['P x 1-6', 'Q x 4-9'],
          // Bottom lane: the same two boxes projected onto y.
          secondary: [1, 3],
          secondaryLabels: ['P y 1-6', 'Q y 3-7'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 1, label: '6 > 4', tone: 'write' },
            { at: 1, label: '6 > 3', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'overlap',
        }),
        motifIds: [...OVERLAP_MOTIFS, 'parallel-scan'],
      },
      {
        id: 'is-overlapped-one-axis-vetoes',
        title: 'One Axis Vetoes',
        trigger: 'One axis fails? Stop, answer no',
        story:
          'P spans x 1 to 3 and Q spans x 5 to 9, so min(3, 9) = 3 never clears max(1, 5) = 5, and the answer is no overlap even though their y shadows 1 to 8 and 2 to 6 share the whole of 2 to 6.',
        art: drawn({
          archetype: 'interval',
          caption: 'x alone decides',
          values: [1, 5],
          labels: ['P x 1-3', 'Q x 5-9'],
          marks: [0, 1],
          band: { from: 0, to: 1, label: 'ends at 3, next starts at 5' },
          cursors: [{ at: 1, label: '3 > 5 is false', tone: 'pivot' }],
          note: 'no overlap',
        }),
        motifIds: [...OVERLAP_MOTIFS, 'gap-test'],
      },
      {
        id: 'is-overlapped-the-plus-sign',
        title: 'The Plus Sign',
        trigger: 'No corner inside? Still overlapping',
        story:
          'The wide bar lying across row 2 and the tall bar standing down column 2 share the single cell at (2,2), yet not one of their eight corners lies inside the other rectangle, so a corner-containment test answers no overlap.',
        art: drawn({
          archetype: 'grid',
          caption: 'a cross with no corner',
          // 1 marks a cell covered by either rectangle on a 5 by 5 board.
          values: [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0],
          labels: [
            '',
            '',
            'Q',
            '',
            '',
            '',
            '',
            'Q',
            '',
            '',
            'P',
            'P',
            'PQ',
            'P',
            'P',
            '',
            '',
            'Q',
            '',
            '',
            '',
            '',
            'Q',
            '',
            '',
          ],
          columns: 5,
          // The wide rectangle is the row, the tall one is the column.
          marks: [10, 11, 12, 13, 14],
          secondaryMarks: [2, 7, 17, 22],
          focus: 12,
          band: { label: 'eight corners, none of them inside' },
          note: 'shared area at (2,2)',
        }),
        motifIds: [...OVERLAP_MOTIFS, 'corner-partners'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-is-square'),
    eyebrow: 'Six strings, two lengths',
    method: 'Tally squared distances · four and two',
    accent: 'ice',
    requiredMotifIds: SQUARE_MOTIFS,
    samples: [
      {
        id: 'is-square-six-strings',
        title: 'Six Strings',
        trigger: 'Measure all six, then tally',
        story:
          'Stringing every pair of (0,0), (0,2), (2,2) and (2,0) gives squared lengths 4, 8, 4, 4, 8 and 4, the four sides all reading 4 and the two diagonals both reading 8, with 4 never equal to 8.',
        art: drawn({
          archetype: 'graph',
          caption: 'six strings, four pins',
          // The four corner points.
          values: [0, 1, 2, 3],
          labels: ['(0,0)', '(0,2)', '(2,2)', '(2,0)'],
          // Flat edge pairs: all six pairwise strings.
          secondary: [0, 1, 0, 2, 0, 3, 1, 2, 1, 3, 2, 3],
          // Edge pairs 1 and 4 are the two diagonals.
          secondaryMarks: [1, 4],
          focus: 0,
          cursors: [{ at: 2, label: '8 away', tone: 'read' }],
          band: { label: 'four 4s and two 8s' },
          note: 'square',
        }),
        motifIds: [...SQUARE_MOTIFS, 'census-key'],
      },
      {
        id: 'is-square-four-and-two',
        title: 'Four And Two',
        trigger: 'Three distinct keys? Not a square',
        story:
          'The square’s census holds exactly two keys, 4 counted four times and 8 counted twice, while the 3 by 1 rectangle’s census holds three keys — 1, 9 and 10, each counted twice — so its side, 1, turns up only twice and the rectangle is rejected.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two keys or three',
          // Top lane: the square's tally of squared distances.
          values: [4, 2],
          labels: ['4 × four', '8 × twice'],
          // Bottom lane: the 3 by 1 rectangle's tally.
          secondary: [2, 2, 2],
          secondaryLabels: ['1 × twice', '9 × twice', '10 × twice'],
          marks: [0],
          secondaryMarks: [0],
          cursors: [
            { at: 0, label: 'count 4', tone: 'write' },
            { at: 2, label: 'a third key', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'two keys pass',
        }),
        motifIds: [...SQUARE_MOTIFS, 'prune-gate'],
      },
      {
        id: 'is-square-order-is-a-lie',
        title: 'Order Is A Lie',
        trigger: 'Neighbors are not sides',
        story:
          'Handed the points as (0,0), (2,2), (0,2), (2,0), the consecutive links measure 8, 4, 8 and 4, so a test that treats neighbors as sides finds no four equal edges and rejects a square whose six distances still read four 4s and two 8s.',
        art: drawn({
          archetype: 'rail',
          caption: 'the walk zigzags',
          // Squared length of each consecutive link, in the order handed in.
          values: [8, 4, 8, 4],
          labels: ['→(2,2) 8', '→(0,2) 4', '→(2,0) 8', '→(0,0) 4'],
          marks: [0, 2],
          band: { from: 0, to: 3, label: 'no four equal sides here' },
          cursors: [{ at: 0, label: 'that is a diagonal', tone: 'pivot' }],
          note: 'rejects a real square',
        }),
        motifIds: [...SQUARE_MOTIFS, 'census-key'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-distance-of-nearest-stores'),
    eyebrow: 'Squares, never roots',
    method: 'Per customer · minimum over every store',
    accent: 'amber',
    requiredMotifIds: NEAREST_STORE_MOTIFS,
    samples: [
      {
        id: 'nearest-stores-each-scans-alone',
        title: 'Each Scans Alone',
        trigger: 'dx*dx + dy*dy · keep the smaller',
        story:
          'Customer (1,1) measures 1 + 1 = 2 to store (0,0) and 9 + 1 = 10 to store (4,0), while customer (3,2) measures 13 and 5 to the same two stores, so the two keep different winners and the answer is [2, 5].',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two scans, two winners',
          // Top lane: customer (1,1) against both stores.
          values: [2, 10],
          labels: ['to (0,0) 2', 'to (4,0) 10'],
          // Bottom lane: customer (3,2) against the same two stores.
          secondary: [13, 5],
          secondaryLabels: ['to (0,0) 13', 'to (4,0) 5'],
          marks: [0],
          secondaryMarks: [1],
          cursors: [
            { at: 0, label: 'best 2', tone: 'write' },
            { at: 1, label: 'best 5', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'answer [2, 5]',
        }),
        motifIds: [...NEAREST_STORE_MOTIFS, 'one-pass-only'],
      },
      {
        id: 'nearest-stores-order-survives',
        title: 'Order Survives',
        trigger: 'Squares rank the same as roots',
        story:
          'Customer (3,2) sits 5 squared units from store (4,0) and 13 from store (0,0), and because the square root is increasing, √5 stays below √13 exactly as 5 stays below 13, so the winner is identical and the root is never worth taking.',
        art: drawn({
          archetype: 'scale',
          caption: 'roots change nothing',
          // The two squared distances being weighed against each other.
          values: [5, 13],
          labels: ['5 → √5', '13 → √13'],
          band: { label: 'squares rank as roots do' },
          note: 'no sqrt needed',
        }),
        motifIds: [...NEAREST_STORE_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'nearest-stores-best-not-reset',
        title: 'Best Not Reset',
        trigger: 'Reset best inside the customer loop',
        story:
          'With best declared once outside the customer loop, the 2 that customer (1,1) earns at store (0,0) survives into customer (3,2)’s scan, where 13 and 5 are both larger and neither replaces it, so the output reads [2, 2].',
        art: drawn({
          archetype: 'rail',
          caption: 'the minimum leaks across',
          // Every squared distance measured, in the order the loops produce them.
          values: [2, 10, 13, 5],
          labels: ['c1→s1 2', 'c1→s2 10', 'c2→s1 13', 'c2→s2 5'],
          marks: [0],
          hollowMarks: [1, 2, 3],
          band: { from: 0, to: 3, label: 'one best across both customers' },
          cursors: [
            { at: 0, label: 'best = 2', tone: 'pivot' },
            { at: 3, label: '5 > 2 · ignored', tone: 'pivot' },
          ],
          note: 'prints [2, 2]',
        }),
        motifIds: [...NEAREST_STORE_MOTIFS, 'greedy-single-state'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
