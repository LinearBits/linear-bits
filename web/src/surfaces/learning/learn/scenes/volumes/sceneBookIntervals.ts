import { requireIntervalProblem } from '../problems/sceneIntervalProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Spans on one timeline. Every interval problem is decided by two questions —
 * which order the spans are read in, and which single endpoint is still open —
 * so each spread fixes the sort first and then names the one number carried
 * across the scan: the open right edge, the last accepted end, the earliest
 * unmatched departure, or the maximum of the active heights.
 */

const MERGE_INTERVALS_MOTIFS = [
  'sort-by-start',
  'merge-extend',
  'gap-test',
] as const satisfies readonly SceneMotifId[];

const INSERT_INTERVAL_MOTIFS = [
  'three-segments',
  'sort-by-start',
  'merge-extend',
] as const satisfies readonly SceneMotifId[];

const COUNT_RANGE_MOTIFS = [
  'sort-by-start',
  'merge-extend',
  'gap-test',
  'running-total',
] as const satisfies readonly SceneMotifId[];

const SCHEDULING_MOTIFS = [
  'sort-by-end',
  'earliest-finish-first',
  'greedy-single-state',
] as const satisfies readonly SceneMotifId[];

const MEETINGS_MOTIFS = [
  'sort-by-start',
  'gap-test',
  'sorted-rails',
] as const satisfies readonly SceneMotifId[];

const WEIGHTED_JOBS_MOTIFS = [
  'sort-by-end',
  'weighted-choice',
  'take-or-skip',
] as const satisfies readonly SceneMotifId[];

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

/** Intervals: fix the order, then carry exactly one endpoint across the scan. */
export const INTERVAL_SCENE_ENTRIES = [
  {
    problem: requireIntervalProblem('merge-intervals-core'),
    eyebrow: 'Only the last tape stretches',
    method: 'Sort by start · raise the open end',
    accent: 'amber',
    requiredMotifIds: MERGE_INTERVALS_MOTIFS,
    samples: [
      {
        id: 'merge-intervals-stretch-the-tape',
        title: 'Stretch The Tape',
        trigger: '2 <= 3? Raise the end, keep the start',
        story:
          'Sorted by start, [1,3] is the open tape when [2,6] arrives with its 2 sitting at or before the open end 3, so the left edge stays pinned at 1 and the right edge climbs to max(3, 6) = 6.',
        art: drawn({
          archetype: 'interval',
          caption: 'the open end rises',
          // Start time of each span, in sorted order.
          values: [1, 2, 8, 15],
          labels: ['1-3', '2-6', '8-10', '15-18'],
          marks: [0, 1],
          focus: 0,
          band: { from: 0, to: 1, label: 'end 3 becomes end 6' },
          cursors: [{ at: 1, label: '2 <= 3', tone: 'read' }],
          note: 'merges to [1,6]',
        }),
        motifIds: [...MERGE_INTERVALS_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'merge-intervals-daylight-closes-it',
        title: 'Daylight Closes It',
        trigger: '8 > 6? Close it and push a new one',
        story:
          'Reading [8,10] while the open tape stands at [1,6], the 8 sits past the 6, so nothing stretches: the tape is sealed, [8,10] becomes a fresh output row, and four sorted inputs leave as three finished spans.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'four rows in, three out',
          // Top lane: the sorted input spans.
          values: [1, 2, 8, 15],
          labels: ['1-3', '2-6', '8-10', '15-18'],
          // Bottom lane: the output list they land in.
          secondary: [1, 8, 15],
          secondaryLabels: ['1-6', '8-10', '15-18'],
          // Which input feeds which output row, gated lane to lane.
          marks: [0, 1, 2, 3],
          secondaryMarks: [0, 0, 1, 2],
          cursors: [{ at: 2, label: '8 > 6 · gap', tone: 'pivot' }],
          band: { from: 0, to: 1 },
          note: 'two rows fuse',
        }),
        motifIds: [...MERGE_INTERVALS_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'merge-intervals-assignment-eats-the-tail',
        title: 'Assignment Eats It',
        trigger: 'Assign, not max? 9 becomes 3',
        story:
          'Merging [1,9] with the nested [2,3] under last[1] = curr[1] drops the open end from 9 to 3, so the printed tape covers only 1 through 3 and the six units from 4 to 9 vanish from an answer that should still read [1,9].',
        art: drawn({
          archetype: 'rail',
          caption: 'six units disappear',
          // Integer ticks 1 through 9 of the span [1,9].
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 5, 6, 7, 8],
          band: { from: 0, to: 2, label: 'reported [1,3]' },
          cursors: [{ at: 1, label: 'curr [2,3]', tone: 'pivot' }],
          note: 'nested span shrinks it',
        }),
        motifIds: [...MERGE_INTERVALS_MOTIFS, 'running-best'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-insert-interval'),
    eyebrow: 'Three parts, one seam',
    method: 'One pass · before, absorb, after',
    accent: 'ice',
    requiredMotifIds: INSERT_INTERVAL_MOTIFS,
    samples: [
      {
        id: 'insert-interval-absorb-the-run',
        title: 'Absorb The Run',
        trigger: 'start <= x.end? Swallow it into x',
        story:
          'Inserting [4,8] into [1,2] [3,5] [6,7] [8,10] [12,16], the three spans whose starts 3, 6 and 8 all sit at or before 8 are swallowed one after another, and x widens to [3,10] before it is pushed even once.',
        art: drawn({
          archetype: 'interval',
          caption: 'the middle collapses',
          // Start time of each already-sorted, already-disjoint span.
          values: [1, 3, 6, 8, 12],
          labels: ['1-2', '3-5', '6-7', '8-10', '12-16'],
          marks: [1, 2, 3],
          focus: 3,
          band: { from: 1, to: 3, label: 'x = [4,8] absorbs these' },
          cursors: [
            { at: 1, label: '3 <= 8', tone: 'read' },
            { at: 3, label: '8 <= 8', tone: 'read' },
          ],
          note: 'x becomes [3,10]',
        }),
        motifIds: [...INSERT_INTERVAL_MOTIFS, 'gap-test'],
      },
      {
        id: 'insert-interval-copy-then-copy',
        title: 'Copy, Then Copy',
        trigger: 'Ends before 4? Copy it and forget it',
        story:
          '[1,2] ends at 2 before x starts, so it is copied straight down; [3,5], [6,7] and [8,10] all land on the single output row [3,10]; and [12,16] starts past 10, which ends the absorbing, so it is copied down unchanged.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'before · one · after',
          values: [1, 3, 6, 8, 12],
          labels: ['1-2', '3-5', '6-7', '8-10', '12-16'],
          secondary: [1, 3, 12],
          secondaryLabels: ['1-2', '3-10', '12-16'],
          marks: [0, 1, 2, 3, 4],
          secondaryMarks: [0, 1, 1, 1, 2],
          cursors: [
            { at: 0, label: 'copied', tone: 'left' },
            { at: 4, label: 'copied', tone: 'left' },
            { at: 1, label: '3-10', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 1, to: 3 },
          note: 'five rows leave as three',
        }),
        motifIds: [...INSERT_INTERVAL_MOTIFS, 'one-pass-only', 'span-registry'],
      },
      {
        id: 'insert-interval-pushed-too-soon',
        title: 'Pushed Too Soon',
        trigger: 'Push x before absorbing? Four overlapping rows',
        story:
          'Pushing [4,8] as soon as the next start, 6, passes its own start 4 — with nothing absorbed — strands it between [3,5], [6,7] and [8,10], three rows it overlaps and should have swallowed, so the answer prints six spans where [1,2] [3,10] [12,16] was wanted.',
        art: drawn({
          archetype: 'rail',
          caption: 'x lands mid-list',
          // Start time of every row the premature push emits.
          values: [1, 3, 4, 6, 8, 12],
          labels: ['1-2', '3-5', '4-8', '6-7', '8-10', '12-16'],
          marks: [2],
          hollowMarks: [1, 3, 4],
          band: { from: 1, to: 4, label: 'four rows that should be one' },
          cursors: [{ at: 2, label: 'x pushed early', tone: 'pivot' }],
          note: 'six rows, not three',
        }),
        motifIds: [...INSERT_INTERVAL_MOTIFS, 'sorted-rails'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-count-intervals-range'),
    eyebrow: 'Integers, counted once',
    method: 'Sort by start · sum the merged widths',
    accent: 'amber',
    requiredMotifIds: COUNT_RANGE_MOTIFS,
    samples: [
      {
        id: 'count-range-fuse-then-measure',
        title: 'Fuse, Then Measure',
        trigger: 'start <= end + 1? Same group',
        story:
          '[1,3] and [2,6] fuse because the 2 sits at or before 3 + 1, so the open group runs from 1 to 6 and contributes 6 − 1 + 1 = 6 integers rather than the 3 + 5 the two spans claim on their own.',
        art: drawn({
          archetype: 'interval',
          caption: 'two tapes, one span',
          values: [1, 2, 8, 9],
          labels: ['1-3', '2-6', '8-10', '9-11'],
          marks: [0, 1],
          focus: 1,
          band: { from: 0, to: 1, label: 'one group covering 1..6' },
          cursors: [{ at: 1, label: '2 <= 4', tone: 'read' }],
          note: 'width 6',
        }),
        motifIds: [...COUNT_RANGE_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'count-range-ten-ticks',
        title: 'Ten Ticks',
        trigger: 'Count each tick once, not per tape',
        story:
          'The census over 1 through 11 leaves 7 with no cover at all and stacks 2, 3, 9 and 10 two deep, yet each covered integer is paid for once, so the total is 10 rather than the 14 the columns add up to.',
        art: drawn({
          archetype: 'tally',
          caption: 'depth, then breadth',
          // How many of the four spans cover each integer from 1 to 11.
          values: [1, 2, 2, 1, 1, 1, 0, 1, 2, 2, 1],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'],
          marks: [1, 2, 8, 9],
          band: { from: 0, to: 10 },
          note: '10 covered, 1 bare',
        }),
        motifIds: [...COUNT_RANGE_MOTIFS, 'span-width'],
      },
      {
        id: 'count-range-double-counted',
        title: 'Double Counted',
        trigger: 'Summed widths? Overlaps paid twice',
        story:
          'Adding each span’s own width gives 3 + 5 + 3 + 3 = 14, but 2 and 3 lie under both [1,3] and [2,6] while 9 and 10 lie under both [8,10] and [9,11], so four integers are paid for twice and the true count is 10.',
        art: drawn({
          archetype: 'rail',
          caption: 'widths added blindly',
          // Each span's own integer width, before any merging.
          values: [3, 5, 3, 3],
          labels: ['1-3 · 3', '2-6 · 5', '8-10 · 3', '9-11 · 3'],
          marks: [0, 1],
          band: { from: 0, to: 3, label: '14 claimed, 10 real' },
          cursors: [{ at: 1, label: '2 and 3 twice', tone: 'pivot' }],
          note: 'four ticks double-paid',
        }),
        motifIds: [...COUNT_RANGE_MOTIFS, 'sort-then-scan'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('interval-scheduling'),
    eyebrow: 'First to leave wins',
    method: 'Sort by end · carry one lastEnd',
    accent: 'ice',
    requiredMotifIds: SCHEDULING_MOTIFS,
    samples: [
      {
        id: 'interval-scheduling-first-to-leave',
        title: 'First To Leave',
        trigger: 'start >= lastEnd? Take it, move lastEnd',
        story:
          'Ordered by finish time the six spans end at 4, 5, 6, 7, 8 and 9, and taking [1,4] first sets lastEnd to 4, which [3,5] and [0,6] both fail on their starts before [5,7] clears it and [8,9] clears 7.',
        art: drawn({
          archetype: 'interval',
          caption: 'ends in order',
          // Finish time of each span, sorted.
          values: [4, 5, 6, 7, 8, 9],
          labels: ['1-4', '3-5', '0-6', '5-7', '3-8', '8-9'],
          marks: [0, 3, 5],
          focus: 5,
          band: { from: 0, to: 5, label: 'sorted by end time' },
          cursors: [{ at: 3, label: '5 >= 4', tone: 'write' }],
          note: '3 chosen',
        }),
        motifIds: [...SCHEDULING_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'interval-scheduling-one-dial',
        title: 'One Dial',
        trigger: 'What does lastEnd read right now?',
        story:
          'The only state crossing the scan is lastEnd, which reads 4 after [1,4] is accepted, refuses [3,5] and [0,6] without changing, jumps to 7 when [5,7] is taken, and finishes at 9 — three accepts, three refusals, no backtracking.',
        art: drawn({
          archetype: 'sweep',
          caption: 'one number carried',
          // The value of lastEnd after each of the six decisions.
          values: [4, 4, 4, 7, 7, 9],
          labels: ['4', '4', '4', '7', '7', '9'],
          marks: [0, 3, 5],
          hollowMarks: [1, 2, 4],
          band: { from: 0, to: 5, label: 'lastEnd only ever rises' },
          cursors: [{ at: 2, label: '0 < 4 · skip', tone: 'pivot' }],
          note: 'three accepts',
        }),
        motifIds: [...SCHEDULING_MOTIFS, 'running-best'],
      },
      {
        id: 'interval-scheduling-start-order-loses',
        title: 'Start Order Loses',
        trigger: 'Sorted by start? The hog goes first',
        story:
          'Sorting by start puts [0,6] first, and accepting it pins lastEnd at 6, which kills [1,4], [3,5], [3,8] and [5,7] in one stroke, leaving only [8,9] and an answer of 2 where end order finds 3.',
        art: drawn({
          archetype: 'rail',
          caption: 'start order takes the hog',
          // Start time of each span, sorted the wrong way.
          values: [0, 1, 3, 3, 5, 8],
          labels: ['0-6', '1-4', '3-5', '3-8', '5-7', '8-9'],
          marks: [0, 5],
          hollowMarks: [1, 2, 3, 4],
          band: { from: 0, to: 4, label: '[0,6] blocks everything to 6' },
          cursors: [{ at: 0, label: 'taken first', tone: 'pivot' }],
          note: 'answers 2',
        }),
        motifIds: [...SCHEDULING_MOTIFS, 'sort-then-scan'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-schedule-meetings'),
    eyebrow: 'A clash is a neighbor',
    method: 'Sort by start · test start < prevEnd',
    accent: 'amber',
    requiredMotifIds: MEETINGS_MOTIFS,
    samples: [
      {
        id: 'schedule-meetings-neighbours-only',
        title: 'Neighbors Only',
        trigger: 'start < prevEnd? Answer false now',
        story:
          'Sorted by start the day reads [0,30], [5,10], [15,20], and the very first neighbor test puts the 5 against the previous end 30, so the walk returns false without ever reaching [15,20].',
        art: drawn({
          archetype: 'interval',
          caption: 'one pair decides',
          values: [0, 5, 15],
          labels: ['0-30', '5-10', '15-20'],
          marks: [0, 1],
          focus: 0,
          band: { from: 0, to: 1, label: 'the first pair already fails' },
          cursors: [{ at: 1, label: '5 < 30', tone: 'pivot' }],
          note: 'answers false',
        }),
        motifIds: [...MEETINGS_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'schedule-meetings-empty-room',
        title: 'Empty Room',
        trigger: 'Every neighbor clears? Then true',
        story:
          'Sorted, [2,4] comes before [7,10], and the ticks 5 and 6 sit under no meeting at all, so the single neighbor test reads 7 against 4, finds daylight, runs out of pairs, and answers true.',
        art: drawn({
          archetype: 'rail',
          caption: 'the room stands empty',
          // Clock ticks 2 through 10 of the working day.
          values: [2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['2', '3', '4', '5', '6', '7', '8', '9', '10'],
          marks: [0, 1, 2, 5, 6, 7, 8],
          hollowMarks: [3, 4],
          band: { from: 2, to: 5, label: 'ends at 4, next starts at 7' },
          cursors: [{ at: 5, label: '7 >= 4', tone: 'write' }],
          note: 'answers true',
        }),
        motifIds: [...MEETINGS_MOTIFS, 'one-pass-only'],
      },
      {
        id: 'schedule-meetings-unsorted-lies',
        title: 'Unsorted Lies',
        trigger: 'No sort? 2 < 10 fakes a clash',
        story:
          'Left in the order given, [7,10] then [2,4], the neighbor test reads 2 against 10 and declares a clash, while the sort crosses the two rows and the same test reads 7 against 4 and correctly answers true.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'input order crosses',
          // Top lane: the meetings exactly as handed in.
          values: [7, 2],
          labels: ['7-10', '2-4'],
          // Bottom lane: the same two after sorting by start.
          secondary: [2, 7],
          secondaryLabels: ['2-4', '7-10'],
          marks: [0, 1],
          secondaryMarks: [1, 0],
          cursors: [
            { at: 1, label: '2 < 10 · false', tone: 'pivot' },
            { at: 1, label: '7 >= 4 · true', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'the sort swaps them',
        }),
        motifIds: [...MEETINGS_MOTIFS, 'sort-then-scan'],
      },
    ],
  },
  {
    problem: requireIntervalProblem('prep-intervals-weighted-job-scheduler'),
    eyebrow: 'Paid, not just packed',
    method: 'Sort by end · DP over the compatible prefix',
    accent: 'ice',
    requiredMotifIds: WEIGHTED_JOBS_MOTIFS,
    samples: [
      {
        id: 'weighted-jobs-take-or-skip',
        title: 'Take Or Skip',
        trigger: 'take = profit + dp[p], skip = dp[i-1]',
        story:
          'Filling the cell for [6,19,100], the binary search finds [3,5,20] as the last job ending at or before 6, so the take branch pays 100 + dp[1] = 170 and beats the skip branch’s 70.',
        art: drawn({
          archetype: 'ladder',
          caption: 'each rung reads one earlier',
          // dp[i]: the best profit using the first i + 1 jobs, in end order.
          values: [50, 70, 170, 200],
          labels: ['50', '70', '170', '200'],
          marks: [0, 1],
          // dp[1] is the compatible predecessor the binary search returns.
          secondaryMarks: [1],
          focus: 2,
          cursors: [{ at: 2, label: 'take 100', tone: 'write' }],
          band: { label: 'dp[2] = max(70, 100 + dp[1])' },
          note: 'p = 1',
        }),
        motifIds: [...WEIGHTED_JOBS_MOTIFS, 'halving-window', 'parent-cells'],
      },
      {
        id: 'weighted-jobs-the-fat-job',
        title: 'The Fat Job',
        trigger: 'Nothing fits before it? Profit alone',
        story:
          'The last job [2,100,200] starts at 2, so its binary search finds nothing ending at or before 2 and its take branch is a bare 200 — which still beats the three-job chain 50 + 20 + 100 = 170 running underneath it.',
        art: drawn({
          archetype: 'interval',
          caption: 'one span pays most',
          // Finish time of each job, sorted by end.
          values: [3, 5, 19, 100],
          labels: ['1-3 · 50', '3-5 · 20', '6-19 · 100', '2-100 · 200'],
          marks: [3],
          focus: 3,
          band: { from: 0, to: 3, label: '200 beats 50 + 20 + 100' },
          cursors: [{ at: 3, label: 'no predecessor', tone: 'pivot' }],
          note: 'answer 200',
        }),
        motifIds: [...WEIGHTED_JOBS_MOTIFS, 'table-maximum'],
      },
      {
        id: 'weighted-jobs-overlap-paid-twice',
        title: 'Overlap Paid Twice',
        trigger: 'dp[i-1] may still be running',
        story:
          'Job [2,100,200] starts at 2, so nothing may precede it, but dp[i − 1] = 170 already pays for [1,3,50], [3,5,20] and [6,19,100], every one of which overlaps 2 to 100, and the take branch reports 370.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the wrong cell is read',
          // Top lane: the jobs in end order with their profits.
          values: [50, 20, 100, 200],
          labels: ['1-3 · 50', '3-5 · 20', '6-19 · 100', '2-100 · 200'],
          // Bottom lane: the dp row those profits are added to.
          secondary: [50, 70, 170, 200],
          secondaryLabels: ['dp0 50', 'dp1 70', 'dp2 170', 'dp3 200'],
          marks: [3],
          secondaryMarks: [2],
          cursors: [
            { at: 3, label: 'starts at 2', tone: 'pivot' },
            { at: 2, label: 'dp[i-1] = 170', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 3 },
          note: 'reports 370',
        }),
        motifIds: [...WEIGHTED_JOBS_MOTIFS, 'chain-hook'],
      },
    ],
  },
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
