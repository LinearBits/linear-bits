import { requireDpProblem } from '../problems/sceneDpProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const LCS_MOTIFS = [
  'prefix-pair',
  'diagonal-match',
  'neighbour-choice',
  'seed-cells',
  'sealed-cell',
] as const satisfies readonly SceneMotifId[];

const EDIT_DISTANCE_MOTIFS = [
  'prefix-pair',
  'diagonal-match',
  'edit-triple',
  'empty-margin-price',
  'sealed-cell',
] as const satisfies readonly SceneMotifId[];

/**
 * The string loom: one prefix runs across the top, the other down the side, and
 * every cell is woven from the parents already sealed above and to its left.
 * A match steps diagonally; a mismatch follows a neighbour.
 */
export const DP_LOOM_SCENE_ENTRIES = [
  {
    problem: requireDpProblem('longest-common-subsequence'),
    eyebrow: 'Skip letters, keep order',
    method: '2-D prefix table · match steps diagonally',
    accent: 'amber',
    requiredMotifIds: LCS_MOTIFS,
    samples: [
      {
        id: 'lcs-empty-warp-row',
        title: 'Empty Warp Row',
        trigger: 'Empty prefix, nothing shared yet',
        story:
          'Two prefixes cross on a bare ledger — CAB down the side, AB across the top — and every seed cell along the empty margins is stamped zero and sealed before filling starts: a diagonal thread will later add one, a mismatch will only copy the stronger neighbor.',
        art: drawn({
          archetype: 'loom',
          caption: 'seed the margins',
          values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          columns: 3,
          labels: ['ε', 'A', 'B', 'ε', 'A', 'B', 'ε', 'A', 'B', 'ε', 'A', 'B'],
          secondaryLabels: ['ε', 'C', 'A', 'B'],
          marks: [0, 1, 2, 3, 6, 9],
          band: { label: 'an empty prefix shares nothing' },
          note: 'empty prefix = 0',
        }),
        motifIds: LCS_MOTIFS,
      },
      {
        id: 'lcs-two-threads-argue',
        title: 'Two Threads Argue',
        trigger: 'Differ? Follow the stronger thread',
        story:
          'At row A, column B the two crossing prefixes end in different letters, so no diagonal thread runs: the scribe reads its two sealed parent cells, up and left, and copies the stronger neighbor, dropping one letter and leaving the other prefix whole.',
        art: drawn({
          archetype: 'loom',
          caption: 'mismatch reads two',
          values: [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0],
          columns: 3,
          labels: ['ε', 'A', 'B', 'ε', 'A', 'B', 'ε', 'A', 'B', 'ε', 'A', 'B'],
          secondaryLabels: ['ε', 'C', 'A', 'B'],
          marks: [0, 1, 2, 3, 4, 6, 9],
          secondaryMarks: [5, 7],
          focus: 8,
          band: { label: 'A ≠ B, so keep the longer thread' },
          note: 'left thread wins',
        }),
        motifIds: [...LCS_MOTIFS, 'parent-cells'],
      },
      {
        id: 'lcs-diagonal-shuttle',
        title: 'Diagonal Shuttle',
        trigger: 'Same letter? Step diagonally, add one',
        story:
          'Both crossing prefixes end in B, so the diagonal thread runs: the scribe reads only the diagonal corner behind it — a sealed 1 — and writes 2, consulting no neighbor before the cell seals for good.',
        art: drawn({
          archetype: 'loom',
          caption: 'the diagonal step',
          values: [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 2],
          columns: 3,
          labels: ['ε', 'A', 'B', 'ε', 'A', 'B', 'ε', 'A', 'B', 'ε', 'A', 'B'],
          secondaryLabels: ['ε', 'C', 'A', 'B'],
          marks: [0, 1, 2, 3, 4, 5, 6, 8, 9, 10],
          secondaryMarks: [7],
          focus: 11,
          band: { label: 'B matches B: diagonal 1 becomes 2' },
          note: 'answer = 2',
        }),
        motifIds: [...LCS_MOTIFS, 'diagonal-parent'],
      },
    ],
  },

  {
    problem: requireDpProblem('edit-distance'),
    eyebrow: 'Rewrite A into B',
    method: 'Prefix grid · one edit per cheapest parent',
    accent: 'ice',
    requiredMotifIds: EDIT_DISTANCE_MOTIFS,
    samples: [
      {
        id: 'edit-margin-price',
        title: 'The Margin Price',
        trigger: 'Empty side costs one edit per letter',
        story:
          'CAT across, CUT down: the two prefixes cross on a grid whose margin seed cells pay the toll 1, 2, 3 — one delete per letter of CUT down the side, one insert per letter of CAT across the top — and every one of them seals before a diagonal thread or an edit door is ever weighed.',
        art: drawn({
          archetype: 'loom',
          caption: 'the empty margins',
          values: [0, 1, 2, 3, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0],
          columns: 4,
          labels: ['ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T'],
          secondaryLabels: ['ε', 'C', 'U', 'T'],
          marks: [0, 1, 2, 3, 4, 8, 12],
          band: { label: 'row i = i deletes, column j = j inserts' },
          note: 'i deletes, j inserts',
        }),
        motifIds: [...EDIT_DISTANCE_MOTIFS, 'seed-cells'],
      },
      {
        id: 'edit-three-doors-bid',
        title: 'Three Doors Bid',
        trigger: 'Differ? One plus the cheapest parent',
        story:
          'Row U meets column A and the crossing prefixes disagree, so no diagonal thread runs: the scribe opens all three edit doors — delete, insert, replace — and pays one on top of the cheapest of the three sealed parent cells.',
        art: drawn({
          archetype: 'loom',
          caption: 'three parents bid',
          values: [0, 1, 2, 3, 1, 0, 1, 2, 2, 1, 1, 0, 3, 0, 0, 0],
          columns: 4,
          labels: ['ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T'],
          secondaryLabels: ['ε', 'C', 'U', 'T'],
          marks: [0, 1, 2, 3, 4, 7, 8, 12],
          secondaryMarks: [5, 6, 9],
          focus: 10,
          band: { label: 'A ≠ U: 1 + min(diagonal, up, left)' },
          note: '1 + cheapest',
        }),
        motifIds: [...EDIT_DISTANCE_MOTIFS, 'parent-cells'],
      },
      {
        id: 'edit-free-diagonal',
        title: 'Free Diagonal Copy',
        trigger: 'Same letter? Copy the diagonal, free',
        story:
          'Both crossing prefixes end in T, so the diagonal thread runs free: the scribe copies the diagonal corner unchanged, no edit door is charged, and the cell seals at 1 — CUT becomes CAT for a single replace.',
        art: drawn({
          archetype: 'loom',
          caption: 'a free diagonal',
          values: [0, 1, 2, 3, 1, 0, 1, 2, 2, 1, 1, 2, 3, 2, 2, 1],
          columns: 4,
          labels: ['ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T', 'ε', 'C', 'A', 'T'],
          secondaryLabels: ['ε', 'C', 'U', 'T'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14],
          secondaryMarks: [10],
          focus: 15,
          band: { label: 'T = T: copy the diagonal, no charge' },
          note: 'answer = 1',
        }),
        motifIds: [...EDIT_DISTANCE_MOTIFS, 'diagonal-parent'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
