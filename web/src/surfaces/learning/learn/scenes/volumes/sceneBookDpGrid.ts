import { requireDpProblem } from '../problems/sceneDpProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Grid Greenhouse: answers grow cell by cell, and a cell may only read the
 * neighbours already sealed behind it — north and west, plus the diagonal
 * corner between them once a square has to grow from three parents at once.
 *
 * Vocabulary: `seed-cells` for the stamped rim, `fill-order` for the scribe walk
 * across the table, `parent-cells` for the cells a new cell reads, plus
 * `named-state` for the question each cell answers, `neighbour-choice` for the
 * up-or-left pick, `diagonal-parent` for the corner one step up-left, and
 * `table-maximum` where the answer is the biggest cell rather than the last.
 */

const UNIQUE_PATHS_MOTIFS = [
  'seed-cells',
  'fill-order',
  'parent-cells',
  'named-state',
] as const satisfies readonly SceneMotifId[];

const MIN_PATH_SUM_MOTIFS = [
  'seed-cells',
  'fill-order',
  'parent-cells',
  'neighbour-choice',
  'sealed-cell',
] as const satisfies readonly SceneMotifId[];

const MAXIMAL_SQUARE_MOTIFS = [
  'seed-cells',
  'fill-order',
  'parent-cells',
  'diagonal-parent',
  'table-maximum',
] as const satisfies readonly SceneMotifId[];

export const DP_GRID_SCENE_ENTRIES = [
  {
    problem: requireDpProblem('unique-paths'),
    eyebrow: 'Count the routes',
    method: '2-D table · add north and west',
    accent: 'ice',
    requiredMotifIds: UNIQUE_PATHS_MOTIFS,
    samples: [
      {
        id: 'unique-paths-sown-rim',
        title: 'Sown Border Rim',
        trigger: 'Border cells have one route each',
        story:
          'Before any scribe walks the table, the rim is seeded: each north-row and west-column cell answers its own question — how many routes reach here — with one, because a border cell can only be reached one way, straight along the edge.',
        art: drawn({
          archetype: 'grid',
          caption: 'sow the rim',
          values: [1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0],
          labels: ['1', '1', '1', '1', '1', '', '', '', '1', '', '', ''],
          marks: [0, 1, 2, 3, 4, 8],
          columns: 4,
          note: 'borders are 1',
        }),
        motifIds: UNIQUE_PATHS_MOTIFS,
      },
      {
        id: 'unique-paths-north-west-roots',
        title: 'North West Roots',
        trigger: 'Add the north and west cells',
        story:
          'The first inner cell already holds two; the scribe walk steps east to the next one, where two parent cells, north (one) and west (two), hand up the route counts they already answer for, and the scribe writes three.',
        art: drawn({
          archetype: 'grid',
          caption: 'north plus west',
          values: [1, 1, 1, 1, 1, 2, 3, 0, 1, 0, 0, 0],
          labels: ['1', '1', '1', '1', '1', '2', '3', '', '1', '', '', ''],
          marks: [0, 1, 2, 3, 4, 5, 8],
          secondaryMarks: [2, 5],
          focus: 6,
          columns: 4,
          band: { label: 'every cell is a route count' },
          note: '1 + 2 = 3',
        }),
        motifIds: UNIQUE_PATHS_MOTIFS,
      },
      {
        id: 'unique-paths-corner-harvest',
        title: 'Corner Harvest',
        trigger: 'Answer waits in the far corner',
        story:
          'Every cell is sealed back to the seeded rim; the scribe walk halts in the far corner, whose two parent cells — north four and west six — make its answer ten routes.',
        art: drawn({
          archetype: 'grid',
          caption: 'read the corner',
          values: [1, 1, 1, 1, 1, 2, 3, 4, 1, 3, 6, 10],
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          secondaryMarks: [7, 10],
          focus: 11,
          columns: 4,
          note: 'answer = 10',
        }),
        motifIds: UNIQUE_PATHS_MOTIFS,
      },
    ],
  },
  {
    problem: requireDpProblem('minimum-path-sum'),
    eyebrow: 'Cheapest way down',
    method: '2-D table · toll plus cheaper parent',
    accent: 'amber',
    requiredMotifIds: MIN_PATH_SUM_MOTIFS,
    samples: [
      {
        id: 'min-path-sum-paid-rim',
        title: 'Paid Rim Tolls',
        trigger: 'Rim has only one way in',
        story:
          'The rim is seeded before the scribe walk begins: each north-row and west-column cell has a single parent cell behind it and no rival neighbor to weigh, so every border toll is sealed the moment it is written.',
        art: drawn({
          archetype: 'grid',
          caption: 'pay the rim tolls',
          values: [1, 4, 5, 2, 0, 0, 6, 0, 0],
          labels: ['1', '4', '5', '2', '', '', '6', '', ''],
          marks: [0, 1, 2, 3, 6],
          columns: 3,
          note: 'one way in',
        }),
        motifIds: MIN_PATH_SUM_MOTIFS,
      },
      {
        id: 'min-path-sum-cheaper-parent',
        title: 'Cheaper Parent Wins',
        trigger: 'Toll plus the cheaper parent',
        story:
          'The middle cell costs five and weighs its two parent cells, north four and west two; the smaller neighbor wins, so the scribe seals seven inside the seeded rim.',
        art: drawn({
          archetype: 'grid',
          caption: 'cheaper parent wins',
          values: [1, 4, 5, 2, 7, 0, 6, 0, 0],
          labels: ['1', '4', '5', '2', '7', '', '6', '', ''],
          marks: [0, 1, 2, 3, 6],
          secondaryMarks: [1, 3],
          focus: 4,
          columns: 3,
          note: '5 + min(4,2) = 7',
        }),
        motifIds: MIN_PATH_SUM_MOTIFS,
      },
      {
        id: 'min-path-sum-last-tile',
        title: 'Last Tile Read',
        trigger: 'Corner holds the cheapest total',
        story:
          'The scribe walk ends at the last cell: its own toll of one plus the cheaper neighbor of its two parent cells, six and eight, seals seven, while the seeded rim and every earlier row stay sealed behind it.',
        art: drawn({
          archetype: 'grid',
          caption: 'read the last tile',
          values: [1, 4, 5, 2, 7, 6, 6, 8, 7],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          secondaryMarks: [5, 7],
          focus: 8,
          columns: 3,
          band: { label: 'every cell holds a cheapest total' },
          note: 'answer = 7',
        }),
        motifIds: MIN_PATH_SUM_MOTIFS,
      },
    ],
  },
  {
    problem: requireDpProblem('maximal-square'),
    eyebrow: 'Largest square corner',
    method: '2-D table · 1 + min of three corners',
    accent: 'ice',
    requiredMotifIds: MAXIMAL_SQUARE_MOTIFS,
    samples: [
      {
        id: 'maximal-square-zero-rim',
        title: 'Zero Rim Guard',
        trigger: 'Pad so off-grid reads zero',
        story:
          'A row and a column of zeros are seeded outside the matrix first, so every off-grid parent cell — north, west, and the diagonal corner up-left — reads zero and the smallest one rules; the scribe walk starts inside with the biggest cell in the table still zero.',
        art: drawn({
          archetype: 'grid',
          caption: 'pad a zero rim',
          values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          labels: ['0', '0', '0', '0', '0', '', '', '', '0', '', '', '', '0', '', '', ''],
          marks: [0, 1, 2, 3, 4, 8, 12],
          columns: 4,
          note: 'off-grid reads 0',
        }),
        motifIds: MAXIMAL_SQUARE_MOTIFS,
      },
      {
        id: 'maximal-square-three-corners',
        title: 'Three Corners Agree',
        trigger: 'One more than the smallest corner',
        story:
          'Past the seeded zero rim the scribe walk meets a one whose three parent cells — north, west, and the diagonal corner up-left — all hold one, so the smallest caps the new side at two, and two becomes the biggest cell in the table.',
        art: drawn({
          archetype: 'grid',
          caption: 'three corners agree',
          values: [0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 2, 0, 0, 0, 0, 0],
          labels: ['0', '0', '0', '0', '0', '1', '1', '0', '0', '1', '2', '', '0', '', '', ''],
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12],
          secondaryMarks: [5, 6, 9],
          focus: 10,
          columns: 4,
          note: '1 + min(1,1,1) = 2',
        }),
        motifIds: MAXIMAL_SQUARE_MOTIFS,
      },
      {
        id: 'maximal-square-best-side',
        title: 'Best Side Sealed',
        trigger: 'Track the biggest side seen',
        story:
          'The scribe walk ends on the bottom-right two: the diagonal corner holds two but the north and west parent cells hold one, so the smallest caps it, and the biggest cell in the table stays two beyond the seeded zero rim.',
        art: drawn({
          archetype: 'grid',
          caption: 'largest side sealed',
          values: [0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 2, 1, 0, 0, 1, 2],
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
          secondaryMarks: [10, 11, 14],
          focus: 15,
          columns: 4,
          band: { label: 'a 2 × 2 square of ones' },
          note: 'best side 2 → area 4',
        }),
        motifIds: MAXIMAL_SQUARE_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
