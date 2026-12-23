import { requireIntervalProblem } from '../problems/sceneIntervalProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const INTERVAL_SCENE_ENTRIES_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
