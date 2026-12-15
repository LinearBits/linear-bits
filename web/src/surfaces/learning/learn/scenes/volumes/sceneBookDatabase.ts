import { requireDatabaseProblem } from '../problems/sceneDatabaseProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Grouped rows: a window function cuts the table into bins first and only then
 * counts, so the number a row wears is a fact about its own department and
 * nothing else. The cut at three is a cut across *numbers*, and because ties
 * fold onto one number before the counting starts, four rows can sit under
 * three.
 */

const DEPARTMENT_TOP_THREE_MOTIFS = [
  'group-partition',
  'within-group-rank',
  'distinct-before-rank',
  'rank-filter',
] as const satisfies readonly SceneMotifId[];

/** Databases: bin the rows, number the distinct salaries, keep the top shelf. */
export const DATABASE_SCENE_ENTRIES = [
  {
    problem: requireDatabaseProblem('department-salaries-core'),
    eyebrow: 'Three numbers, not three rows',
    method: 'Window partition · DENSE_RANK, then cut at 3',
    accent: 'amber',
    requiredMotifIds: DEPARTMENT_TOP_THREE_MOTIFS,
    samples: [
      {
        id: 'dept-top3-two-payroll-bins',
        title: 'Two Payroll Bins',
        trigger: 'Partition first · counting restarts',
        story:
          'The seven payroll rows drop into two department bins, and the counter restarts inside each one, so Henry’s 80000 wears number 1 in Sales while that same salary would sit behind Max’s 90000 and the tied 85000 pair over in IT.',
        art: drawn({
          archetype: 'layers',
          caption: 'rows fall into bins',
          // Salary of each employee, IT’s five rows first, then Sales’ two.
          values: [90000, 85000, 85000, 70000, 69000, 80000, 60000],
          labels: ['Max', 'Joe', 'Randy', 'Will', 'Janet', 'Henry', 'Sam'],
          // How many rows land in each bin: the partitions, not a frontier.
          secondary: [5, 2],
          secondaryLabels: ['IT', 'Sales'],
          // The row wearing number 1 inside its own bin.
          marks: [0, 5],
          focus: 5,
          band: { label: 'the counter restarts at 1 per bin' },
          note: '7 rows, 2 bins',
        }),
        motifIds: [...DEPARTMENT_TOP_THREE_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'dept-top3-cut-at-three',
        title: 'Cut At Three',
        trigger: 'rnk ≤ 3 · four rows can survive',
        story:
          'Inside IT the dense numbers read 1, 2, 2, 3, 4 down the salaries 90000, 85000, 85000, 70000 and 69000, so the cut at three ships four employees and leaves only Janet on 69000 outside the shelf.',
        art: drawn({
          archetype: 'rail',
          caption: 'three numbers, four rows',
          // The dense number each IT row wears, drawn beside the salary it numbers.
          values: [1, 2, 2, 3, 4],
          labels: ['90k · 1', '85k · 2', '85k · 2', '70k · 3', '69k · 4'],
          marks: [0, 1, 2, 3],
          cursors: [
            { at: 3, label: 'still 3', tone: 'write', step: 0 },
            { at: 4, label: 'Janet cut', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 3, label: 'rnk ≤ 3 keeps four rows' },
          note: 'IT ships 4 rows',
        }),
        motifIds: [...DEPARTMENT_TOP_THREE_MOTIFS, 'group-answer'],
      },
      {
        id: 'dept-top3-row-number-trap',
        title: 'Row Number Trap',
        trigger: 'Ties must share one number',
        story:
          'ROW_NUMBER spends a fresh number on each of the tied 85000 rows, 2 and 3, so Will’s 70000 lands on 4 and falls outside the cut at three, while DENSE_RANK folds that tie onto one 2, keeps Will at 3, and answers Example 1 with 6 rows instead of 5.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same rows, two numberings',
          // Top lane: ROW_NUMBER, which spends a number on every row.
          values: [1, 2, 3, 4, 5],
          labels: ['90k · 1', '85k · 2', '85k · 3', '70k · 4', '69k · 5'],
          // Bottom lane: DENSE_RANK, which folds the tie before it counts.
          secondary: [1, 2, 2, 3, 4],
          secondaryLabels: ['90k · 1', '85k · 2', '85k · 2', '70k · 3', '69k · 4'],
          // What each numbering keeps under the same rnk ≤ 3 filter.
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2, 3],
          cursors: [
            { at: 3, label: 'Will cut', tone: 'pivot', step: 0 },
            { at: 3, label: 'Will kept', tone: 'write', lane: 'bottom', step: 0 },
          ],
          // The span ROW_NUMBER keeps under rnk ≤ 3: three rows, stopping short of Will.
          band: { from: 0, to: 2 },
          note: '5 rows, not 6',
        }),
        motifIds: [...DEPARTMENT_TOP_THREE_MOTIFS, 'skip-equal-neighbours'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
