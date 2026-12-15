import { requirePrefixSumProblem } from '../problems/scenePrefixSumProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The odometer along the row: one running total, read twice. Every scene here
 * is a subtraction of two readings — by value when the target is a sum, by
 * remainder when the target is a multiple, and in reverse when the writes come
 * first and the sweep comes last. The reading taken before the first element is
 * the one everybody forgets, so it is drawn hollow until it is filed.
 */

const SUBARRAY_SUM_K_MOTIFS = [
  'running-total',
  'range-by-difference',
  'seen-prefix-map',
  'zero-prefix-seed',
] as const satisfies readonly SceneMotifId[];

const CONTINUOUS_SUM_MOTIFS = [
  'running-total',
  'remainder-key',
  'seen-prefix-map',
  'zero-prefix-seed',
] as const satisfies readonly SceneMotifId[];

const ARRAY_MANIPULATION_MOTIFS = [
  'difference-array',
  'running-total',
  'range-by-difference',
  'prefix-sweep',
] as const satisfies readonly SceneMotifId[];

/** Prefix sums: read the odometer twice, subtract, and never forget the zero. */
export const PREFIX_SUM_SCENE_ENTRIES = [
  {
    problem: requirePrefixSumProblem('subarray-sum-k-core'),
    eyebrow: 'Two readings, one range',
    method: 'Prefix ledger · ask for prefix − k before filing prefix',
    accent: 'amber',
    requiredMotifIds: SUBARRAY_SUM_K_MOTIFS,
    samples: [
      {
        id: 'subarray-k-odometer-subtraction',
        title: 'Odometer Subtraction',
        trigger: 'Range sum? Subtract two readings',
        story:
          'The odometer riding 3, 4, 7, 2, −3, 1, 4, 2 reads 7 after two cells and 14 after three, and the single subtraction 14 − 7 hands back the lone 7 lying between those two readings without re-adding a cell.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two readings, one range',
          // Top lane: the row itself, negatives included.
          values: [3, 4, 7, 2, -3, 1, 4, 2],
          labels: ['3', '4', '7', '2', '−3', '1', '4', '2'],
          // Bottom lane: the running total after each cell.
          secondary: [3, 7, 14, 16, 13, 14, 18, 20],
          secondaryLabels: ['3', '7', '14', '16', '13', '14', '18', '20'],
          // The one cell the subtraction isolates, gated to the reading above it.
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            // Short chips: adjacent cells on an 8-cell lane are only 35.5 units apart.
            { at: 1, label: '7', tone: 'read', lane: 'bottom' },
            { at: 2, label: '14', tone: 'read', lane: 'bottom' },
          ],
          band: { from: 2, to: 2 },
          note: '14 − 7 = 7',
        }),
        motifIds: [...SUBARRAY_SUM_K_MOTIFS, 'prefix-sweep', 'one-pass-only'],
      },
      {
        id: 'subarray-k-ledger-of-readings',
        title: 'Ledger Of Readings',
        trigger: 'How many earlier readings equal p − k?',
        story:
          'The nine readings of 3, 4, 7, 2, −3, 1, 4, 2 file into eight cubbies with 14 alone holding two tickets, and every arrival that finds its reading minus 7 already filed pays out that slot’s whole count, so the four payouts come from the slots 0, 7, 7 and 13.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'slots pay out counts',
          // How many times each running total has been recorded.
          values: [1, 1, 1, 2, 1, 1, 1, 1],
          labels: ['0·1', '3·1', '7·1', '14·2', '16·1', '13·1', '18·1', '20·1'],
          // The three slots that ever answer a lookup for prefix − 7.
          marks: [0, 2, 5],
          focus: 2,
          // What the walk holds while it queries the wall.
          secondary: [14],
          secondaryLabels: ['wants 7'],
          cursors: [
            { at: 0, label: 'the seed', tone: 'left' },
            { at: 2, label: 'pays twice', tone: 'read' },
          ],
          band: { label: 'four payouts, answer 4' },
          note: 'k = 7',
        }),
        motifIds: [...SUBARRAY_SUM_K_MOTIFS, 'frequency-ledger', 'hash-brown-map'],
      },
      {
        id: 'subarray-k-empty-odometer',
        title: 'The Empty Prefix',
        trigger: 'Seed 0 before the first step',
        story:
          'On 1, 1, 1 with k = 2 the reading 2 arrives hunting an earlier 0, and while that first slot stays hollow it answers nothing, so the subarray 1, 1 that starts at index 0 disappears and the count stops at 1.',
        art: drawn({
          archetype: 'rail',
          caption: 'the slot before the walk',
          // Readings taken before index 0, then after each of the three ones.
          values: [0, 1, 2, 3],
          labels: ['0', '1', '2', '3'],
          // The empty prefix exists only if the ledger was seeded with it.
          hollowMarks: [0],
          marks: [2],
          cursors: [
            { at: 2, label: 'wants 0', tone: 'read', step: -1 },
            { at: 3, label: 'wants 1', tone: 'read', step: -1 },
          ],
          band: { from: 0, to: 2, label: 'this pair is the one lost' },
          note: 'answers 1, not 2',
        }),
        motifIds: [...SUBARRAY_SUM_K_MOTIFS, 'check-before-store', 'seen-set'],
      },
    ],
  },
  {
    problem: requirePrefixSumProblem('prep-prefix-sum-continuous-subarray-sum'),
    eyebrow: 'Same remainder, whole laps',
    method: 'Remainder map · store the first index and never refile it',
    accent: 'ice',
    requiredMotifIds: CONTINUOUS_SUM_MOTIFS,
    samples: [
      {
        id: 'continuous-k-rungs-mod-six',
        title: 'Rungs Mod Six',
        trigger: 'Keep the remainder, drop the total',
        story:
          'Climbing 23, 2, 4, 6, 7 the odometer rungs read 0, 23, 25, 29, 35 and 42, yet each rung is filed by its remainder mod 6 alone, so the rung holding 29 keys to 5 exactly like the rung holding 23 six units below it.',
        art: drawn({
          archetype: 'ladder',
          caption: 'rungs keep remainders',
          // Every running total, with the remainder that actually gets filed.
          values: [0, 23, 25, 29, 35, 42],
          labels: ['0 r0', '23 r5', '25 r1', '29 r5', '35 r5', '42 r0'],
          // The twin fives: the rung being climbed and the rung it matches.
          marks: [1, 3],
          secondaryMarks: [1],
          focus: 3,
          cursors: [{ at: 3, label: 'r5 again', tone: 'read' }],
          band: { label: 'only the remainder is filed' },
          note: 'k = 6',
        }),
        motifIds: [...CONTINUOUS_SUM_MOTIFS, 'prefix-sweep', 'range-by-difference'],
      },
      {
        id: 'continuous-k-clock-of-six',
        title: 'Clock Of Six',
        trigger: 'Same slot twice? A whole lap closed',
        story:
          'Six slots ring the clock and the odometer lands on 0, then 5, then 1, then 5 again, and that second landing on 5 proves the hand swept one entire lap of 6 in between, so the elements 2 and 4 caught between the landings sum to exactly 6.',
        art: drawn({
          archetype: 'ring',
          caption: 'remainders on a clock',
          // One slot per remainder class of k = 6.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          // The seeded slot, and the slot the walk lands on twice.
          marks: [0, 5],
          cursors: [
            { at: 0, label: 'seed at −1', tone: 'left' },
            { at: 1, label: '25 at 1', tone: 'read' },
            // One chip for both landings on 5: the ring draws same-slot cursors on one spot.
            { at: 5, label: '23 at 0 · 29 at 2', tone: 'write' },
          ],
          band: { from: 5, to: 5, label: 'one whole lap' },
          note: 'true at index 2',
        }),
        motifIds: [...CONTINUOUS_SUM_MOTIFS, 'cycle-loop', 'wrap-seam'],
      },
      {
        id: 'continuous-k-first-index-wins',
        title: 'First Index Wins',
        trigger: 'Never refile a remainder you have',
        story:
          'On 5, 0, 0 with k = 3 the remainder 2 is born at index 0 and comes back at indices 1 and 2, and only the entry still naming index 0 leaves the gap of two that the pair of zeros needs; refiling it at index 1 shrinks that gap to one and answers false.',
        art: drawn({
          archetype: 'rail',
          caption: 'the earliest index kept',
          // The remainder after each prefix, starting from the seed at index −1.
          values: [0, 2, 2, 2],
          labels: ['r0 @−1', 'r2 @0', 'r2 @1', 'r2 @2'],
          // The pair two apart that makes the answer true.
          marks: [1, 3],
          // The tempting overwrite, drawn as a slot that must stay empty.
          hollowMarks: [2],
          cursors: [{ at: 2, label: 'do not refile', tone: 'write', step: 0 }],
          band: { from: 1, to: 3, label: 'gap 2 → true' },
          note: 'k = 3',
        }),
        motifIds: [...CONTINUOUS_SUM_MOTIFS, 'check-before-store', 'first-repeat-only'],
      },
    ],
  },
  {
    problem: requirePrefixSumProblem('prep-prefix-sum-array-manipulation'),
    eyebrow: 'Two marks per order',
    method: 'Difference array · write twice now, sweep once at the end',
    accent: 'amber',
    requiredMotifIds: ARRAY_MANIPULATION_MOTIFS,
    samples: [
      {
        id: 'array-manip-two-chalk-marks',
        title: 'Two Chalk Marks',
        trigger: 'Wide range? Still only two writes',
        story:
          'The order add 100 across 2 to 5 leaves one chalk mark of +100 at index 2 and one of −100 at index 6, so three orders over five cells write six marks that no running total has read yet.',
        art: drawn({
          archetype: 'rail',
          caption: 'add at a, cancel past b',
          // The difference array at indices 1…6 after all three orders.
          values: [100, 100, 0, 0, -100, -100],
          labels: ['+100', '+100', '0', '0', '−100', '−100'],
          // The two cells the order 2…5 touched, and nothing between them.
          marks: [1, 5],
          cursors: [
            { at: 1, label: 'a = 2', tone: 'left', step: 0 },
            { at: 5, label: 'b+1 = 6', tone: 'right', step: 0 },
          ],
          band: { from: 1, to: 4, label: 'the range is never walked' },
          note: 'n = 5, three orders',
        }),
        motifIds: [...ARRAY_MANIPULATION_MOTIFS, 'delta-ledger'],
      },
      {
        id: 'array-manip-tallest-tower',
        title: 'Tallest Tower',
        trigger: 'Sweep the marks, watch the peak',
        story:
          'One eastbound sweep turns those chalk marks into the towers 100, 200, 200, 200 and 100, and the answer is the tallest of them at 200 rather than the last one at 100, so the sweep carries a best-so-far lantern and stores no row.',
        art: drawn({
          archetype: 'skyline',
          caption: 'towers after the sweep',
          // The row the running total rebuilds, one tower per index.
          values: [100, 200, 200, 200, 100],
          labels: ['1', '2', '3', '4', '5'],
          // The plateau the three overlapping orders build.
          marks: [1, 2, 3],
          cursors: [{ at: 4, label: 'last ≠ best', tone: 'read' }],
          bandFit: 'enclose',
          band: { from: 1, to: 3, label: 'peak 200' },
          note: 'max = 200',
        }),
        motifIds: [...ARRAY_MANIPULATION_MOTIFS, 'table-maximum', 'running-best'],
      },
      {
        id: 'array-manip-marks-are-not-heights',
        title: 'Marks Are Not Heights',
        trigger: 'Max of diff is not the answer',
        story:
          'Across eight cells the orders add 3 on 1 to 5, add 7 on 4 to 8 and add 1 on 6 to 8, and the biggest chalk mark is the +7 at index 4 while the swept row peaks at 10 on indices 4 and 5, so the marks lane answers 7 and the totals lane answers 10.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'marks lane versus totals',
          // Top lane: the net change stored at indices 1…8.
          values: [3, 0, 0, 7, 0, -2, 0, 0],
          labels: ['+3', '0', '0', '+7', '0', '−2', '0', '0'],
          // Bottom lane: the running total of that same lane.
          secondary: [3, 3, 3, 10, 10, 8, 8, 8],
          secondaryLabels: ['3', '3', '3', '10', '10', '8', '8', '8'],
          // The tallest mark, gated to the total it is mistaken for.
          marks: [3],
          secondaryMarks: [3],
          cursors: [
            { at: 3, label: 'max mark 7', tone: 'read' },
            { at: 4, label: 'real peak 10', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 3, to: 4 },
          note: 'answer 10, not 7',
        }),
        motifIds: [...ARRAY_MANIPULATION_MOTIFS, 'delta-ledger', 'table-maximum'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
