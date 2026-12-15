import { requireDpProblem } from '../problems/sceneDpProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Choice Cabinet — take or skip, spend or save.
 *
 * Every scene here is the same workshop: a ledger of cells, scribes walking a
 * fill order, and two parent cells arguing over one unwritten answer.
 */

/** take/skip fork, two parent cells, the backward capacity walk, one rolling row. */
const KNAPSACK_MOTIFS = [
  'take-or-skip',
  'parent-cells',
  'backward-capacity-walk',
  'rolling-row',
] as const satisfies readonly SceneMotifId[];

/** each denomination is a door back to a cheaper parent; unreachable stays infinite. */
const COIN_CHANGE_MOTIFS = [
  'coin-door',
  'parent-cells',
  'seed-cells',
  'unreachable-sentinel',
] as const satisfies readonly SceneMotifId[];

/** skip this house or pair it past the locked neighbour; two rolling cells. */
const HOUSE_ROBBER_MOTIFS = [
  'take-or-skip',
  'adjacency-lock',
  'parent-cells',
  'rolling-cells',
] as const satisfies readonly SceneMotifId[];

/** the lit ledger of reachable sums, taken or skipped, walked downward. */
const PARTITION_MOTIFS = [
  'reachable-sums',
  'take-or-skip',
  'backward-capacity-walk',
  'seed-cells',
] as const satisfies readonly SceneMotifId[];

export const DP_CHOICE_SCENE_ENTRIES = [
  {
    problem: requireDpProblem('zero-one-knapsack'),
    eyebrow: 'Each item used once',
    method: '1-D capacity row · walk down',
    accent: 'amber',
    requiredMotifIds: KNAPSACK_MOTIFS,
    samples: [
      {
        id: 'knapsack-backward-shelf-walk',
        title: 'Backward Shelf Walk',
        trigger: 'One item, one backward walk',
        story:
          'A lone scribe walks one rolling row downward from the top capacity, holding a single item card, weighs the two parents of each cell — the sealed value that skips the item against the lighter cell plus its value — and seals the winner; walking down, never up, is what keeps one card from being spent twice.',
        art: drawn({
          archetype: 'capacity',
          caption: 'walk capacity down',
          // Row after the weight-2 item: best[c] = 0,0,3,3,3,3,3.
          values: [0, 0, 3, 3, 3, 3, 3],
          labels: ['0', '0', '3', '3', '3', '3', '?'],
          marks: [3],
          focus: 6,
          secondary: [4, 3, 6],
          secondaryLabels: ['weight 3 · now', 'weight 2 · sealed', 'weight 4 · next'],
          band: { label: 'capacity ledger, item two arrives' },
          note: 'cap 6 reads cap 3',
        }),
        motifIds: [...KNAPSACK_MOTIFS, 'sealed-cell'],
      },
      {
        id: 'knapsack-skip-or-take-cells',
        title: 'Skip Or Take',
        trigger: 'Skip it or take it: two parents',
        story:
          'Three rows stack, one per item, and the unwritten cell for capacity six asks one question only: the best value within six using these three items. Two parents answer it — the skip parent directly above, the take parent at capacity two in that same row above — and the richer is sealed.',
        art: drawn({
          archetype: 'grid',
          caption: 'take or skip',
          // Three capacity rows of seven: after item w2v3, after item w3v4, then the
          // w4v6 row settled up to capacity 5 with capacity 6 still open.
          values: [0, 0, 3, 3, 3, 3, 3, 0, 0, 3, 4, 4, 7, 7, 0, 0, 3, 4, 6, 7, 0],
          labels: [
            '0',
            '0',
            '3',
            '3',
            '3',
            '3',
            '3',
            '0',
            '0',
            '3',
            '4',
            '4',
            '7',
            '7',
            '0',
            '0',
            '3',
            '4',
            '6',
            '7',
            '?',
          ],
          columns: 7,
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
          // 13 = skip (same capacity, row above) · 9 = take (capacity 6 − weight 4).
          secondaryMarks: [13, 9],
          focus: 20,
          band: { label: 'skip: row above at 6 · take: 6 + above at 2' },
          note: 'max(7, 6+3) = 9',
        }),
        motifIds: [...KNAPSACK_MOTIFS, 'named-state'],
      },
      {
        id: 'knapsack-sealed-top-step',
        title: 'Sealed Top Step',
        trigger: 'Top step is the answer',
        story:
          'The rolling row rests with every cell sealed; the top one holds nine, and each cell below it already chose the richer of its two parents — skip the item, or take it from a lighter cell — before the downward walk moved on.',
        art: drawn({
          archetype: 'ladder',
          caption: 'read the top step',
          values: [0, 0, 3, 4, 6, 7, 9],
          marks: [0, 1, 2, 3, 4, 5],
          focus: 6,
          cursors: [{ at: 6, label: 'cap 6', tone: 'write', step: 0 }],
          band: { label: 'every capacity sealed, item cards spent' },
          note: 'answer 9',
        }),
        motifIds: [...KNAPSACK_MOTIFS, 'sealed-cell'],
      },
    ],
  },

  {
    problem: requireDpProblem('coin-change'),
    eyebrow: 'Fewest coins to amount',
    method: '1-D amount table · ask every coin',
    accent: 'ice',
    requiredMotifIds: COIN_CHANGE_MOTIFS,
    samples: [
      {
        id: 'coin-change-door-fan',
        title: 'Coin Door Fan',
        trigger: 'Ask every coin, keep the smallest',
        story:
          'Three denomination doors open out of amount six, each landing on a cheaper sealed parent cell; the scribe adds one coin to the smallest parent she can reach, and any amount no door lands on keeps its infinity sentinel.',
        art: drawn({
          archetype: 'capacity',
          caption: 'ask every coin',
          // minCoins for amounts 0..6 with coins 1, 3, 4.
          values: [0, 1, 2, 1, 1, 2, 2],
          labels: ['0', '1', '2', '1', '1', '2', '?'],
          marks: [2, 3, 5],
          focus: 6,
          secondary: [1, 3, 4],
          secondaryLabels: ['reads amount 5', 'reads amount 3', 'reads amount 2'],
          band: { label: 'fewest coins per amount' },
          note: '1 + best[3] = 2',
        }),
        motifIds: [...COIN_CHANGE_MOTIFS, 'sealed-cell'],
      },
      {
        id: 'coin-change-two-cheaper-parents',
        title: 'The Seed Cell Parent',
        trigger: 'Which parent costs fewer coins?',
        story:
          'Three denomination doors are drawn into the empty cell for four: the one-coin door lands on the sealed parent for three, the three-coin door on the parent for one, and the four-coin door on the seed cell stamped zero before any filling began, so the scribe writes one plus that zero.',
        art: drawn({
          archetype: 'grid',
          caption: 'three doors, one cell',
          // Coins {1, 3, 4}: amounts grow upward, so 0…3 are sealed and 4 is the open cell.
          values: [0, 1, 2, 1, 0, 0, 0],
          labels: ['0', '1', '2', '1', '?', '', ''],
          columns: 7,
          marks: [0, 1, 2, 3],
          // 3 = spend a 1 · 1 = spend a 3 · 0 = spend a 4 and land on the seed cell.
          secondaryMarks: [3, 1, 0],
          focus: 4,
          band: { label: 'coins 1, 3, 4 land on 3, 1, 0' },
          note: '1 + min(1, 1, 0) = 1',
        }),
        motifIds: COIN_CHANGE_MOTIFS,
      },
      {
        id: 'coin-change-greedy-ladder-trap',
        title: 'Greedy Ladder Trap',
        trigger: 'Greedy takes four and loses',
        story:
          'Greedy carries one dial forward, grabs the four-coin door first and spends three coins; the ladder of sealed cells reads two, because the cheaper parent of six is amount three, not amount two.',
        art: drawn({
          archetype: 'ladder',
          caption: 'greedy loses here',
          values: [0, 1, 2, 1, 1, 2, 2],
          marks: [0, 1, 2, 3, 4, 5],
          secondaryMarks: [3],
          focus: 6,
          cursors: [{ at: 2, label: 'greedy lands on 2', tone: 'pivot' }],
          band: { label: 'greedy: 4 + 1 + 1 = three coins' },
          note: 'table says two',
        }),
        motifIds: [...COIN_CHANGE_MOTIFS, 'greedy-single-state'],
      },
    ],
  },

  {
    problem: requireDpProblem('house-robber'),
    eyebrow: 'No two adjacent',
    method: 'Two rolling totals · skip or pair',
    accent: 'amber',
    requiredMotifIds: HOUSE_ROBBER_MOTIFS,
    samples: [
      {
        id: 'house-robber-third-step-fork',
        title: 'Third Step Fork',
        trigger: 'Skip this house or pair the one before',
        story:
          'Two parents climb into the third cell: the neighbor cell, which skips this house, and the cell two back plus nine, reached that way only because the locked neighbor forbids taking both — and the larger total is sealed.',
        art: drawn({
          archetype: 'ladder',
          caption: 'skip or pair',
          // best[i] over houses 2, 7, 9, 3, 1; the cell for i = 3 is unwritten.
          values: [0, 2, 7, 11, 11, 12],
          labels: ['0', '2', '7', '?', '', ''],
          marks: [0, 1, 2],
          secondaryMarks: [2, 1],
          focus: 3,
          cursors: [{ at: 3, label: 'house 3 = 9', tone: 'write', step: 1 }],
          band: { label: 'houses 2 · 7 · 9 · 3 · 1' },
          note: 'max(7, 2+9) = 11',
        }),
        motifIds: HOUSE_ROBBER_MOTIFS,
      },
      {
        id: 'house-robber-two-rolling-cells',
        title: 'Two Surviving Cells',
        trigger: 'Two totals are all you keep',
        story:
          'Only two rolling cells survive the walk: the scribe keeps the neighbor and the cell before it, forgets everything older, and still holds both parents she needs — skip this house, or take it and reach past the locked neighbor.',
        art: drawn({
          archetype: 'capacity',
          caption: 'keep only two',
          values: [0, 2, 7, 11, 11, 12],
          labels: ['·', '·', '·', '11', '11', '?'],
          marks: [3, 4],
          focus: 5,
          // The current house leads, so the capacity shelf accents it.
          secondary: [1, 3, 9],
          secondaryLabels: ['house 5 · now', 'house 4 · spent', 'house 3 · spent'],
          band: { label: 'only two rolling cells survive' },
          note: 'max(11, 11+1) = 12',
        }),
        motifIds: HOUSE_ROBBER_MOTIFS,
      },
      {
        id: 'house-robber-sealed-ledger',
        title: 'Sealed Money Ledger',
        trigger: 'Last cell holds the answer',
        story:
          'Six sealed cells run left to right, the last holding twelve, because every cell took the larger of its two parents — skip this house, or take it and pair it with a sealed cell far enough back to clear the locked neighbor.',
        art: drawn({
          archetype: 'grid',
          caption: 'the sealed ledger',
          values: [0, 2, 7, 11, 11, 12],
          labels: ['0', '2', '7', '11', '11', '12'],
          columns: 6,
          marks: [0, 1, 2, 3, 4, 5],
          focus: 5,
          band: { label: 'best of the first i houses, i = 0 … 5' },
          note: 'answer 12',
        }),
        motifIds: [...HOUSE_ROBBER_MOTIFS, 'sealed-cell'],
      },
    ],
  },

  {
    problem: requireDpProblem('partition-equal-subset-sum'),
    eyebrow: 'Split the pile evenly',
    method: 'Boolean sum row · walk sums down',
    accent: 'ice',
    requiredMotifIds: PARTITION_MOTIFS,
    samples: [
      {
        id: 'partition-half-weight-hunt',
        title: 'Half Weight Hunt',
        trigger: 'Even total? Hunt exactly half',
        story:
          'Half of fourteen is seven, so the scribe walks the sum ledger downward holding the number five and lights sum seven from the already-lit sum two; sum zero was lit as the seed before any number arrived, and walking down keeps five taken at most once.',
        art: drawn({
          archetype: 'capacity',
          caption: 'reach exactly half',
          // Numbers 2, 3, 5, 4 → total 14, target 7; sums 0..7 after 2 and 3.
          values: [1, 0, 1, 1, 0, 1, 0, 0],
          labels: ['✓', '', '✓', '✓', '', '✓', '', '?'],
          marks: [2],
          focus: 7,
          secondary: [5, 3, 2],
          secondaryLabels: ['now · walk down', 'used once', 'used once'],
          band: { label: 'sums a subset can already make' },
          note: 'total 14 · half 7',
        }),
        motifIds: PARTITION_MOTIFS,
      },
      {
        id: 'partition-lit-and-dark-parents',
        title: 'Lit And Dark',
        trigger: 'Take five or skip five',
        story:
          'This cell reads two parents: the lit sum two, reached by taking five, and the cell directly above, which skips five and is dark — a dead cell no earlier subset reaches — so taking wins and the sum ledger gains one more light.',
        art: drawn({
          archetype: 'grid',
          caption: 'take it or skip',
          // Two sum rows of eight (sums 0..7): after 2 and 3, then the row for 5.
          values: [1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0],
          labels: [
            '✓',
            '',
            '✓',
            '✓',
            '',
            '✓',
            '',
            '', //
            '✓',
            '',
            '✓',
            '✓',
            '',
            '✓',
            '',
            '?',
          ],
          columns: 8,
          marks: [0, 2, 3, 5, 8, 10, 11, 13],
          // 7 = skip (same sum, row above) · 2 = take (sum 7 − value 5).
          secondaryMarks: [7, 2],
          focus: 15,
          band: { label: 'take 5 from sum 2 · skip keeps the row above' },
          note: 'skip no · take yes',
        }),
        motifIds: [...PARTITION_MOTIFS, 'dead-cell'],
      },
      {
        id: 'partition-rising-stamp-line',
        title: 'Rising Lit Line',
        trigger: 'The ledger lights exactly half',
        story:
          'Every lit sum stands in a rising line — zero from the seed, then two, three, four, five, six, seven — with one left dark as a dead cell, and the ledger still lights exactly half, so the pile splits.',
        art: drawn({
          archetype: 'ladder',
          caption: 'the half step lights',
          values: [0, 2, 3, 4, 5, 6, 7],
          marks: [0, 1, 2, 3, 4, 5],
          focus: 6,
          cursors: [{ at: 6, label: 'half = 7', tone: 'pivot' }],
          band: { label: 'every reachable sum, low to high' },
          note: '7 = 3 + 4',
        }),
        motifIds: [...PARTITION_MOTIFS, 'dead-cell'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
