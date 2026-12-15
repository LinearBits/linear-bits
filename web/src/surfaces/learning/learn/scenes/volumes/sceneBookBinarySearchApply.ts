import { requireBinarySearchApplyProblem } from '../problems/sceneBinarySearchApplyProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Applied binary search, in three wings, and only two of them halve.
 * `broken-order` is where the input refuses to read straight — a rotation seam,
 * a slope — and the probe must earn its right to throw a half away.
 * `search-the-answer` is where the array is not the search space at all and the
 * candidate lengths are what gets halved.
 *
 * `retire-a-side` is the wing that shares the volume's promise — every read must
 * permanently retire something — without sharing its method. A staircase walk, a
 * quickselect partition and a twin-ended merge each retire a row, a partition
 * side or an end, and none of them is logarithmic. Their `method` lines say so,
 * and they no longer sit on a facing page opposite a halving window.
 */

const ROTATED_MOTIFS = [
  'rotation-seam',
  'sorted-half-check',
  'midpoint-probe',
  'kept-half',
] as const satisfies readonly SceneMotifId[];

const PEAK_MOTIFS = [
  'slope-climb',
  'midpoint-probe',
  'halving-window',
  'straddling-bounds',
] as const satisfies readonly SceneMotifId[];

const LEFTMOST_ONE_MOTIFS = [
  'corner-staircase',
  'sorted-rails',
  'running-best',
  'discard-one-side',
] as const satisfies readonly SceneMotifId[];

const RIBBON_MOTIFS = [
  'answer-space',
  'feasibility-test',
  'monotone-measure',
  'halving-window',
] as const satisfies readonly SceneMotifId[];

const QUICKSELECT_MOTIFS = [
  'partition-pivot',
  'pivot-marker',
  'discard-one-side',
  'kept-half',
] as const satisfies readonly SceneMotifId[];

const SQUARES_MOTIFS = [
  'rear-write-crane',
  'largest-first',
  'inward-squeeze',
  'sorted-rails',
] as const satisfies readonly SceneMotifId[];

/** Six applications: two inputs that will not read straight, one search that leaves the array behind, three walks that retire a side without halving. */
export const BINARY_SEARCH_APPLY_SCENE_ENTRIES = [
  {
    problem: requireBinarySearchApplyProblem('imp-46-search-in-rotated-sorted-array'),
    eyebrow: 'One seam, two halves',
    method: 'Halving window · the sorted half decides',
    accent: 'amber',
    requiredMotifIds: ROTATED_MOTIFS,
    samples: [
      {
        id: 'rotated-ask-the-straight-half',
        title: 'The Straight Half',
        trigger: 'Which half reads straight? Ask it',
        story:
          'The probe at index 3 reads 7, and since nums[0] = 4 is not above it the stretch 4, 5, 6, 7 is certified sorted, so target 0 — outside the pair 4 and 7 — cannot live there and lo jumps to index 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'one half reads straight',
          values: [4, 5, 6, 7, 0, 1, 2],
          labels: ['4', '5', '6', '7', '0', '1', '2'],
          // The midpoint the first probe reads.
          marks: [3],
          cursors: [
            { at: 0, label: 'lo', tone: 'left', step: 1 },
            { at: 3, label: 'mid = 7', tone: 'pivot' },
            { at: 6, label: 'hi', tone: 'right', step: -1 },
          ],
          band: { from: 0, to: 3, label: '4 ≤ 7 · this half is sorted' },
          note: 'target 0',
        }),
        motifIds: [...ROTATED_MOTIFS, 'straddling-bounds', 'overflow-safe-mid'],
      },
      {
        id: 'rotated-seam-in-the-ring',
        title: 'Seam In The Ring',
        trigger: 'One break · the rest is plain',
        story:
          'Bent into a ring the seven values climb 4, 5, 6, 7 and break exactly once onto 0, 1, 2, so the surviving arc is an ordinary sorted run where a probe on 1 closes the bounds onto index 4.',
        art: drawn({
          archetype: 'ring',
          caption: 'the ring cut once',
          values: [4, 5, 6, 7, 0, 1, 2],
          labels: ['4', '5', '6', '7', '0', '1', '2'],
          // The two cells the seam runs between: 7 falls to 0.
          marks: [3, 4],
          cursors: [
            { at: 5, label: 'mid = 1', tone: 'pivot' },
            { at: 4, label: 'target 0', tone: 'write' },
          ],
          band: { from: 4, to: 6, label: '0,1,2 plain' },
          note: 'answer: index 4',
        }),
        motifIds: [...ROTATED_MOTIFS, 'halving-window', 'sorted-rails'],
      },
      {
        id: 'rotated-plain-search-blinded',
        title: 'The Wrong Map',
        trigger: 'target < nums[mid] alone loses hits',
        story:
          'Plain binary search reads 7 at index 3, sees 0 < 7 and seals off indices 4 through 6, because it believes the row is the sorted 0, 1, 2, 4, 5, 6, 7 where 0 really does sit left of 7 — and it answers −1.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same values, wrong map',
          values: [4, 5, 6, 7, 0, 1, 2],
          labels: ['4', '5', '6', '7', '0', '1', '2'],
          // The sorted row plain binary search silently assumes it is walking.
          secondary: [0, 1, 2, 4, 5, 6, 7],
          secondaryLabels: ['0', '1', '2', '4', '5', '6', '7'],
          // Where the target 0 actually is, gated to where the assumption puts it.
          marks: [4],
          secondaryMarks: [0],
          cursors: [{ at: 3, label: '0 < 7 · go left', tone: 'left', step: -1 }],
          band: { from: 0, to: 3 },
          note: 'answers −1',
        }),
        motifIds: [...ROTATED_MOTIFS, 'sorted-rails', 'discard-one-side'],
      },
    ],
  },
  {
    problem: requireBinarySearchApplyProblem('imp-54-find-peak-element'),
    eyebrow: 'Uphill is a direction',
    method: 'Halving window · compare mid with mid + 1',
    accent: 'ice',
    requiredMotifIds: PEAK_MOTIFS,
    samples: [
      {
        id: 'peak-slope-points-right',
        title: 'Slope Points Right',
        trigger: 'Right neighbor taller? Climb right',
        story:
          'The lantern lands on index 3 holding 3 while its right neighbor holds 5, so the slope still rises and the whole stretch 1, 2, 1, 3 is sealed away without anyone ever proving a peak sits inside it.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the slope points right',
          values: [1, 2, 1, 3, 5, 6, 4],
          labels: ['1', '2', '1', '3', '5', '6', '4'],
          // The compared pair: mid and mid + 1.
          marks: [3, 4],
          cursors: [
            { at: 0, label: 'lo', tone: 'left', step: 1 },
            { at: 3, label: 'mid = 3', tone: 'pivot' },
            { at: 6, label: 'hi', tone: 'right', step: -1 },
          ],
          band: { from: 4, to: 6, label: '3 < 5 · keep the right' },
          bandFit: 'enclose',
          note: 'lo = 4',
        }),
        motifIds: [...PEAK_MOTIFS, 'kept-half', 'discard-one-side'],
      },
      {
        id: 'peak-hi-keeps-mid',
        title: 'Hi Keeps Mid',
        trigger: 'Falling? hi = mid, keep the candidate',
        story:
          'Inside the surviving stretch 5, 6, 4 the probe reads 6 against the 4 on its right, the slope falls, and hi drops onto mid itself rather than past it, so the frame closes on the 6 at index 5.',
        art: drawn({
          archetype: 'window',
          caption: 'the candidate is never dropped',
          values: [5, 6, 4],
          labels: ['5', '6', '4'],
          marks: [1],
          motion: 'inward',
          cursors: [
            { at: 1, label: 'mid holds 6', tone: 'pivot' },
            { at: 2, label: 'hi', tone: 'right', step: -1 },
          ],
          band: { from: 0, to: 1, label: 'hi = mid, not mid − 1' },
          note: 'answer: index 5',
        }),
        motifIds: [...PEAK_MOTIFS, 'kept-half', 'first-true-boundary'],
      },
      {
        id: 'peak-climbed-past-the-summit',
        title: 'Past The Summit',
        trigger: 'Left-neighbor rule walks off the hill',
        story:
          'Comparing with the left neighbor instead, the probes on 3 and then 6 each report a rise and push lo past them, so lo walks 0, 4, 6 and stops on the 4 at index 6 — a value its neighbor 6 towers over.',
        art: drawn({
          archetype: 'sweep',
          caption: 'climbing past the summit',
          values: [1, 2, 1, 3, 5, 6, 4],
          labels: ['1', '2', '1', '3', '5', '6', '4'],
          // Where the broken rule stops.
          marks: [6],
          // The real peak, stepped straight over.
          hollowMarks: [5],
          cursors: [
            { at: 3, label: '3 > 1 · right', tone: 'pivot' },
            { at: 5, label: '6 > 5 · right', tone: 'read' },
            { at: 6, label: 'lo lands', tone: 'left' },
          ],
          band: { from: 4, to: 6, label: 'lo = mid + 1, every time' },
          note: 'returns index 6 (value 4), not a peak',
        }),
        motifIds: [...PEAK_MOTIFS, 'first-true-boundary', 'discard-one-side'],
      },
    ],
  },
  {
    problem: requireBinarySearchApplyProblem('imp-55-leftmost-column-with-at-least-a-one'),
    eyebrow: 'Enter at the top right',
    method: 'Corner staircase · 1 goes left, 0 goes down',
    accent: 'amber',
    requiredMotifIds: LEFTMOST_ONE_MOTIFS,
    samples: [
      {
        id: 'leftcol-in-at-the-corner',
        title: 'In At The Corner',
        trigger: 'Cell is 1? Record c and step left',
        story:
          'Standing on the 1 at row 0 column 3 the walk records best 3 and steps left onto another 1, then onto the 1 at column 1, lowering best each time — all three drops happen in row 0, before rows 1 and 2 are read at all.',
        art: drawn({
          archetype: 'grid',
          caption: 'in at the top right',
          // Rows 0111 / 0011 / 0001 — every row sorted, leftmost 1 in column 1.
          values: [0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1],
          labels: ['0', '1', '1', '1', '0', '0', '1', '1', '0', '0', '0', '1'],
          columns: 4,
          // The leftward slide across row 0.
          marks: [1, 2, 3],
          focus: 1,
          band: { label: 'best falls 3 → 2 → 1' },
          note: 'three reads, three 1s',
        }),
        motifIds: [...LEFTMOST_ONE_MOTIFS, 'first-true-boundary', 'sorted-prefix'],
      },
      {
        id: 'leftcol-a-zero-turns-it-down',
        title: 'A Zero Turns Down',
        trigger: 'Cell is 0? The whole row is done',
        story:
          'The 0 at row 0 column 0 sends the walk straight down through the two 0s beneath it, and since column 0 holds no 1 in any row, best never moves off the 1 recorded at column 1.',
        art: drawn({
          archetype: 'islands',
          caption: 'a 0 turns it down',
          values: [0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1],
          labels: ['0', '1', '1', '1', '0', '0', '1', '1', '0', '0', '0', '1'],
          columns: 4,
          // The 1 that holds the answer.
          marks: [1],
          // The 1s already retired to the right of it, never read again.
          secondaryMarks: [2, 3, 6, 7, 11],
          focus: 0,
          band: { label: 'no 1 ever sits left of column 1' },
          note: 'answer: column 1',
        }),
        motifIds: [...LEFTMOST_ONE_MOTIFS, 'sorted-prefix', 'first-true-boundary'],
      },
      {
        id: 'leftcol-return-best-not-c',
        title: 'Best, Not C',
        trigger: 'Return best, never the stopping c',
        story:
          'The six reads run 1, 1, 1 across row 0 at columns 3, 2 and 1 and then three 0s straight down column 0, so c finishes at 0 while best still holds 1 — and column 0 contains no 1 at all.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'c ends left of best',
          // The six cells the walk actually reads, in order.
          values: [1, 1, 1, 0, 0, 0],
          labels: ['(0,3)', '(0,2)', '(0,1)', '(0,0)', '(1,0)', '(2,0)'],
          // What best holds after each of those reads.
          secondary: [3, 2, 1, 1, 1, 1],
          secondaryLabels: ['best 3', 'best 2', 'best 1', 'best 1', 'best 1', 'best 1'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 5, label: 'c = 0 here', tone: 'read' },
            { at: 5, label: 'best = 1', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 3, to: 5 },
          note: 'returning c gives 0',
        }),
        motifIds: [...LEFTMOST_ONE_MOTIFS, 'protected-unread', 'pointer-penguins'],
      },
    ],
  },
  {
    problem: requireBinarySearchApplyProblem('imp-47-maximum-length-of-ribbon-cut'),
    eyebrow: 'Guess the length',
    method: 'Answer space · count pieces at L',
    accent: 'ice',
    requiredMotifIds: RIBBON_MOTIFS,
    samples: [
      {
        id: 'ribbon-dial-of-lengths',
        title: 'Dial Of Lengths',
        trigger: 'Search 1..max, not the ribbons',
        story:
          'Nine candidate lengths stand in a row for ribbons 5, 7 and 9 with k = 4, and the first probe cuts at 5, yields 1 + 1 + 1 = 3 pieces, and darkens everything from 5 to 9 in a single read.',
        art: drawn({
          archetype: 'rail',
          caption: 'the dial of lengths',
          // Candidate lengths 1 through max(ribbons) = 9.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
          // Lengths that still yield 4 pieces.
          marks: [0, 1, 2, 3],
          // Lengths that do not.
          hollowMarks: [4, 5, 6, 7, 8],
          cursors: [
            { at: 0, label: 'lo = 1', tone: 'left', step: 1 },
            { at: 4, label: 'mid = 5 · 3 pieces', tone: 'pivot' },
            { at: 8, label: 'hi = 9', tone: 'right', step: -1 },
          ],
          band: { from: 3, to: 4, label: 'yes flips to no here' },
          note: 'ribbons 5,7,9 · k = 4',
        }),
        motifIds: [...RIBBON_MOTIFS, 'first-true-boundary', 'straddling-bounds'],
      },
      {
        id: 'ribbon-census-at-four',
        title: 'Census At Four',
        trigger: 'Sum floor(r / L) · is it ≥ k?',
        story:
          'Cutting at length 4 the ribbons 5, 7 and 9 give up 1, 1 and 2 pieces, the census totals exactly 4, so the candidate passes, gets recorded, and lo climbs to try something longer.',
        art: drawn({
          archetype: 'tally',
          caption: 'exactly four pieces',
          // floor(5/4), floor(7/4), floor(9/4).
          values: [1, 1, 2],
          labels: ['5 ÷ 4', '7 ÷ 4', '9 ÷ 4'],
          marks: [2],
          band: { from: 0, to: 2 },
          note: 'passes · record 4',
        }),
        motifIds: [...RIBBON_MOTIFS, 'kept-half', 'straddling-bounds'],
      },
      {
        id: 'ribbon-lo-overshoots',
        title: 'Lo Overshoots',
        trigger: 'Last true? The answer is hi, not lo',
        story:
          'For ribbons 9, 7 and 5 with k = 3 the loop ends with lo parked on 6, a length that cuts only 2 pieces, while hi sits one cell left on 5 — the last length that still made three.',
        art: drawn({
          archetype: 'sweep',
          caption: 'lo overshoots by one',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
          // For ribbons 9, 7, 5 with k = 3 the feasible block runs 1 through 5.
          marks: [0, 1, 2, 3, 4],
          hollowMarks: [5, 6, 7, 8],
          cursors: [
            { at: 4, label: 'hi = 5 · 3 pieces', tone: 'right' },
            { at: 5, label: 'lo = 6 · 2 pieces', tone: 'left' },
          ],
          band: { from: 4, to: 5, label: 'lo crossed hi · take hi' },
          note: 'ribbons 9,7,5 · k = 3',
        }),
        motifIds: [...RIBBON_MOTIFS, 'first-true-boundary', 'straddling-bounds'],
      },
    ],
  },
  {
    problem: requireBinarySearchApplyProblem('imp-49-kth-largest-element-in-an-array'),
    eyebrow: 'One side, never both',
    method: 'Partition pivot · slot n − k ends it',
    accent: 'amber',
    requiredMotifIds: QUICKSELECT_MOTIFS,
    samples: [
      {
        id: 'kth-pivot-finds-its-slot',
        title: 'The Pivot Settles',
        trigger: 'Pivot lands on its sorted index p',
        story:
          'Partitioning 3, 2, 1, 5, 6, 4 around its first value 3 leaves 1, 2, 3, 5, 6, 4, and 3 now stands at index 2 exactly where a full sort would put it, so with n − k = 4 the two cells left of it are never read again.',
        art: drawn({
          archetype: 'rail',
          caption: 'the pivot finds its slot',
          // The array immediately after one partition around the first value, 3.
          values: [1, 2, 3, 5, 6, 4],
          labels: ['1', '2', '3', '5', '6', '4'],
          marks: [2],
          cursors: [
            { at: 2, label: 'p = 2', tone: 'pivot' },
            { at: 4, label: 'n − k = 4', tone: 'read' },
          ],
          band: { from: 0, to: 1, label: 'all < 3 · never read again' },
          note: 'recurse right only',
        }),
        motifIds: [...QUICKSELECT_MOTIFS, 'pivot-partition', 'divide-halves'],
      },
      {
        id: 'kth-slot-four-agrees',
        title: 'Slot Five Agrees',
        trigger: 'p == n − k? Stop and read nums[p]',
        story:
          'For 3, 2, 3, 1, 2, 4, 5, 5, 6 with k = 4 the third partition settles 4 at index 5 = n − k, and although the front of the row still reads 2, 2, 1, that one slot already holds what the fully sorted row puts there.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'slot 5 already agrees',
          // The row after three partitions around the first values 3, 3 and 4.
          values: [2, 2, 1, 3, 3, 4, 5, 5, 6],
          labels: ['2', '2', '1', '3', '3', '4', '5', '5', '6'],
          // The sorted array quickselect deliberately never builds.
          secondary: [1, 2, 2, 3, 3, 4, 5, 5, 6],
          secondaryLabels: ['1', '2', '2', '3', '3', '4', '5', '5', '6'],
          marks: [5],
          secondaryMarks: [5],
          cursors: [{ at: 5, label: 'n − k = 5 → 4', tone: 'pivot' }],
          band: { from: 0, to: 2 },
          note: 'answer: 4',
        }),
        motifIds: [...QUICKSELECT_MOTIFS, 'sorted-rails', 'divide-halves'],
      },
      {
        id: 'kth-counting-from-the-wrong-end',
        title: 'The Wrong End',
        trigger: 'kth largest is index n − k',
        story:
          'Ranked ascending the six values read 1, 2, 3, 4, 5, 6, and k = 2 picks index 1 holding 2 when counted from the left but index 4 holding 5 when counted from the right, and only n − k names the second largest.',
        art: drawn({
          archetype: 'rail',
          caption: 'counting from the wrong end',
          values: [1, 2, 3, 4, 5, 6],
          labels: ['1', '2', '3', '4', '5', '6'],
          marks: [4],
          // Where k − 1 points: the second smallest, not the second largest.
          hollowMarks: [1],
          cursors: [
            { at: 1, label: 'k − 1 → 2', tone: 'read' },
            { at: 4, label: 'n − k → 5', tone: 'write' },
          ],
          band: { from: 1, to: 4, label: 'two ranks, opposite ends' },
          note: 'k = 2 wants 5',
        }),
        motifIds: [...QUICKSELECT_MOTIFS, 'sorted-rails', 'pointer-penguins'],
      },
    ],
  },
  {
    problem: requireBinarySearchApplyProblem('imp-56-squares-of-a-sorted-array'),
    eyebrow: 'The biggest lives at an end',
    method: 'Twin ends · rear-loading crane',
    accent: 'ice',
    requiredMotifIds: SQUARES_MOTIFS,
    samples: [
      {
        id: 'squares-rear-loading-crane',
        title: 'Load From The Rear',
        trigger: 'Bigger end squared? Load it at the rear',
        story:
          'With −4 at the left end and 10 at the right, 100 beats 16, so the crane lowers 100 into the last slot of an otherwise empty output and the right end steps inward to 3, leaving four hollow slots.',
        art: drawn({
          archetype: 'crane',
          caption: 'the rear takes 100',
          // The destination buffer after one write; empty slots stay hollow.
          values: [0, 0, 0, 0, 100],
          labels: ['', '', '', '', '100'],
          secondary: [-4, -1, 0, 3, 10],
          secondaryLabels: ['−4', '−1', '0', '3', '10'],
          marks: [4],
          hollowMarks: [0, 1, 2, 3],
          // The source end that just gave up its value.
          secondaryMarks: [4],
          cursors: [{ at: 4, label: 'write at 4', tone: 'write' }],
          note: '10² beats (−4)²',
        }),
        motifIds: [...SQUARES_MOTIFS, 'pointer-penguins', 'twin-extremes'],
      },
      {
        id: 'squares-ends-map-to-the-back',
        title: 'Ends To The Back',
        trigger: 'Max is at an end · min is not',
        story:
          'The two ends −4 and 10 square to 16 and 100, the two largest outputs, and drop into the last two slots, while the 0 sitting in the middle of the input squares to the smallest value and is written last of all.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'ends land at the back',
          values: [-4, -1, 0, 3, 10],
          labels: ['−4', '−1', '0', '3', '10'],
          secondary: [0, 1, 9, 16, 100],
          secondaryLabels: ['0', '1', '9', '16', '100'],
          // The two input ends, gated to the two output slots they fill.
          marks: [0, 4],
          secondaryMarks: [3, 4],
          cursors: [
            { at: 0, label: 'left', tone: 'left', step: 1 },
            { at: 4, label: 'right', tone: 'right', step: -1 },
            { at: 0, label: 'written last', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 4 },
          note: 'output filled 4 → 0',
        }),
        motifIds: [...SQUARES_MOTIFS, 'pointer-penguins', 'parallel-scan'],
      },
      {
        id: 'squares-forward-fill-breaks',
        title: 'Forward Fill Breaks',
        trigger: 'A forward fill needs a min at an end',
        story:
          'Filling forward and taking the smaller end each time puts 16 in slot 0 because (−4)² undercuts 10², then writes 1, then 0, so the output reads 16, 1, 0, 9, 100 — the true minimum, 0, was never at an end to be taken first.',
        art: drawn({
          archetype: 'rail',
          caption: 'forward fill breaks it',
          // What the forward fill actually emits for [-4,-1,0,3,10].
          values: [16, 1, 0, 9, 100],
          labels: ['16', '1', '0', '9', '100'],
          marks: [0],
          // The true minimum, which was buried in the middle of the input.
          hollowMarks: [2],
          cursors: [
            { at: 0, label: 'wrote 16 first', tone: 'write', step: 1 },
            { at: 2, label: 'the real minimum', tone: 'read' },
          ],
          band: { from: 0, to: 2, label: '16 > 1 > 0 · not sorted' },
          note: 'from [−4,−1,0,3,10]',
        }),
        motifIds: [...SQUARES_MOTIFS, 'pointer-penguins', 'sign-flip'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
