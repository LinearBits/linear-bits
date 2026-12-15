import { requireDpProblem } from '../problems/sceneDpProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The growth vocabulary: every cell is sealed once, and it is sealed by sweeping
 * backward over its legal predecessors and hooking onto the best of them. The
 * answer is the biggest cell in the ledger, not the last one written.
 */
const LIS_MOTIFS = [
  'sealed-cell',
  'predecessor-scan',
  'chain-hook',
  'table-maximum',
] as const satisfies readonly SceneMotifId[];

/**
 * The growth garden: a chain may only be extended by a cell that is allowed to
 * stand immediately before it, so every new cell first weighs all of them.
 * Worked on nums = 3 1 4 2 5 6 3, whose len ledger is 1 1 2 2 3 4 3.
 */
export const DP_GROWTH_SCENE_ENTRIES = [
  {
    problem: requireDpProblem('longest-increasing-subsequence'),
    eyebrow: 'Longest rising chain',
    method: '1-D table · extend the best smaller end',
    accent: 'amber',
    requiredMotifIds: LIS_MOTIFS,
    samples: [
      {
        id: 'lis-backward-scan',
        title: 'Backward Scribe Walk',
        trigger: 'Weigh every smaller chain behind it',
        story:
          'A scribe halts on the newest cell, looks back over every sealed cell before it, keeps only those predecessors holding a smaller value, and writes one more than the tallest chain among them.',
        art: drawn({
          archetype: 'ladder',
          caption: 'sweep every smaller predecessor',
          values: [1, 1, 2, 2, 3, 4, 3],
          labels: ['1', '1', '2', '2', '3', '4', '?'],
          marks: [0, 1, 2, 3, 4, 5],
          secondaryMarks: [1, 3],
          focus: 6,
          cursors: [{ at: 6, label: 'i = 6', tone: 'write', step: 0 }],
          band: { label: 'nums 3 1 4 2 5 6 3' },
          note: '1 + max(1, 2) = 3',
        }),
        motifIds: LIS_MOTIFS,
      },
      {
        id: 'lis-tallest-cell',
        title: 'The Tallest Cell',
        trigger: 'Answer is the biggest cell, not the last',
        story:
          'The scribes seal the lower row left to right, each cell holding the longest chain that ends on it, and the answer is the row’s largest number — here the 4 under six — which need not sit in its last cell.',
        art: drawn({
          archetype: 'grid',
          caption: 'read the biggest cell',
          values: [3, 1, 4, 2, 5, 6, 3, 1, 1, 2, 2, 3, 4, 3],
          labels: ['3', '1', '4', '2', '5', '6', '3', '1', '1', '2', '2', '3', '4', '3'],
          columns: 7,
          marks: [7, 8, 9, 10, 11, 12, 13],
          focus: 12,
          band: { label: 'top row: values · lower row: len' },
          note: 'not len[n-1]',
        }),
        motifIds: [...LIS_MOTIFS, 'fill-order', 'named-state'],
      },
      {
        id: 'lis-legal-hook',
        title: 'The Legal Hook',
        trigger: 'Which chain may legally end just before?',
        story:
          'Six hooks onto five because no sealed cell before it ends a longer chain below six, and that hook seals four, the longest chain the ledger holds.',
        art: drawn({
          archetype: 'interval',
          caption: 'extend the best chain',
          values: [3, 1, 4, 2, 5, 6, 3],
          marks: [0, 2, 4, 5],
          focus: 5,
          cursors: [
            { at: 4, label: 'prev', tone: 'left', step: 1 },
            { at: 6, label: 'too late', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 4, label: 'sealed cells before six' },
          note: '3 + 1 = 4',
        }),
        motifIds: LIS_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
