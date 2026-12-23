import { requireDpRefTableProblem } from '../problems/sceneDpRefTableProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const COIN_WAYS_MOTIFS = [
  'count-not-best',
  'order-locked-loop',
  'seed-cells',
  'coin-door',
] as const satisfies readonly SceneMotifId[];

const PERFECT_SQUARES_MOTIFS = [
  'coin-door',
  'parent-cells',
  'seed-cells',
  'unreachable-sentinel',
] as const satisfies readonly SceneMotifId[];

const DISTINCT_SUBSEQUENCES_MOTIFS = [
  'count-not-best',
  'skip-or-take-char',
  'prefix-pair',
  'seed-cells',
] as const satisfies readonly SceneMotifId[];

const LPS_MOTIFS = [
  'two-ended-span',
  'span-length-order',
  'matching-guards',
  'sealed-cell',
] as const satisfies readonly SceneMotifId[];

const K_PALINDROME_MOTIFS = [
  'two-ended-span',
  'rolling-cells',
  'mirror-pair-read',
  'monotone-measure',
] as const satisfies readonly SceneMotifId[];

export const DP_REF_TABLE_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireDpRefTableProblem('imp-60-coin-change-ii'),
    eyebrow: 'A ledger, not a score',
    method: 'Unbounded knapsack · coins on the outside',
    accent: 'amber',
    requiredMotifIds: COIN_WAYS_MOTIFS,
    samples: [
      {
        id: 'coin2-fold-in-the-two',
        title: 'Fold In The Two',
        trigger: 'One coin, one full forward pass',
        story:
          'The ledger already reads 1,1,1,1,1,1 from the pennies alone, and folding the 2 in walks amounts upward so cell 4 adds the cell two doors behind it — a 2 that already reads 2 — and seals at 3.',
        art: drawn({
          archetype: 'ladder',
          caption: 'coin 2 walks forward',
          // dp[0..5] after the coin-1 pass and the coin-2 pass.
          values: [1, 1, 2, 2, 3, 3],
          marks: [0, 1, 2, 3],
          secondaryMarks: [2],
          focus: 4,
          cursors: [{ at: 4, label: 'dp[4] += dp[2]', tone: 'write', step: 1 }],
          band: { label: 'forward, so a 2 may be reused' },
          note: 'coins 1 then 2',
        }),
        motifIds: [...COIN_WAYS_MOTIFS, 'fill-order'],
      },
      {
        id: 'coin2-census-of-ways',
        title: 'Census Of Ways',
        trigger: 'Add the ways, never keep the best',
        story:
          'After the 5 is folded in, the census stands at 1,1,2,2,3,4 and amount 5 carries four tallies — 5, 2+2+1, 2+1+1+1 and five pennies — with the lone tally over amount 0 the seed every one of them descends from.',
        art: drawn({
          archetype: 'tally',
          caption: 'four tallies over 5',
          // dp[0..5] once coins 1, 2 and 5 are all folded in.
          values: [1, 1, 2, 2, 3, 4],
          labels: ['0', '1', '2', '3', '4', '5'],
          marks: [5],
          band: { from: 0, to: 5 },
          note: 'answer = 4',
        }),
        motifIds: [...COIN_WAYS_MOTIFS, 'count-not-best'],
      },
      {
        id: 'coin2-loops-swapped',
        title: 'Loops Swapped',
        trigger: 'Amount outside? You counted orders',
        story:
          'Putting the amount loop outside lets every cell hear all three coins at once, so 1+2 and 2+1 land as separate tallies and the bottom ledger climbs 1,1,2,3,5,9 while the combination ledger above it stops at 4.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'combinations under orders',
          // Top: coins outside (multisets). Bottom: amounts outside (sequences).
          // Both lanes are indexed by amount 0…5; the cells show the counts, since
          // drawing the shared index twice would make the two ledgers identical.
          values: [1, 1, 2, 2, 3, 4],
          secondary: [1, 1, 2, 3, 5, 9],
          marks: [5],
          secondaryMarks: [5],
          cursors: [
            { at: 5, label: '4 ways', tone: 'write', step: 0 },
            { at: 5, label: '9 orders', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 4, to: 5 },
          note: 'same recurrence',
        }),
        motifIds: [...COIN_WAYS_MOTIFS, 'order-locked-loop'],
      },
    ],
  },
  {
    problem: requireDpRefTableProblem('imp-64-perfect-squares'),
    eyebrow: 'Peel off the last term',
    method: 'Least-terms rail · one square per hop',
    accent: 'ice',
    requiredMotifIds: PERFECT_SQUARES_MOTIFS,
    samples: [
      {
        id: 'squares-three-doors-off-twelve',
        title: 'Three Doors Off Twelve',
        trigger: 'Which square is the LAST term?',
        story:
          'Rung 12 opens the three square doors under it — 9 lands on rung 3, 4 lands on rung 8, 1 lands on rung 11 — reads the sealed 3, 2 and 3 waiting there, and writes 1 + 2 = 3.',
        art: drawn({
          archetype: 'ladder',
          caption: 'peel 9, 4 or 1',
          // dp[0..12]: the fewest squares summing to each amount.
          values: [0, 1, 2, 3, 1, 2, 3, 4, 2, 1, 2, 3, 3],
          marks: [0, 1, 4, 9],
          secondaryMarks: [3, 8, 11],
          focus: 12,
          cursors: [{ at: 12, label: '1 + min(3,2,3)', tone: 'write', step: 0 }],
          band: { label: 'the marked rungs are squares themselves' },
          note: 'dp[12] = 3',
        }),
        motifIds: [...PERFECT_SQUARES_MOTIFS, 'fill-order'],
      },
      {
        id: 'squares-three-fours-home',
        title: 'Three Fours Home',
        trigger: 'Follow the winning hop backwards',
        story:
          'Reading the answer walks the hops the table chose — 0 to 4 to 8 to 12, each one a single square of 4 — so the count of hops is the answer and the seeded 0 at the far end is where the counting stops.',
        art: drawn({
          archetype: 'chain',
          caption: 'each hop is one 4',
          // The amounts the winning route passes through, seed first.
          values: [0, 4, 8, 12],
          labels: ['dp0 = 0', 'dp4 = 1', 'dp8 = 2', 'dp12 = 3'],
          marks: [0],
          focus: 3,
          cursors: [{ at: 0, label: 'seed', tone: 'write', step: 1 }],
          band: { label: 'three hops, not four' },
          note: '4 + 4 + 4',
        }),
        motifIds: [...PERFECT_SQUARES_MOTIFS, 'sealed-cell'],
      },
      {
        id: 'squares-greedy-grabs-nine',
        title: 'Greedy Grabs Nine',
        trigger: 'Biggest square first is not fewest',
        story:
          'Grabbing the largest square under 12 takes 9 and strands a remainder of 3 that only pennies can pay, giving 9+1+1+1 across four terms, while the table below spends three equal 4s and wins.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'greedy over optimal',
          // Top: the greedy decomposition. Bottom: the table's answer.
          values: [9, 1, 1, 1],
          labels: ['9', '1', '1', '1'],
          secondary: [4, 4, 4],
          secondaryLabels: ['4', '4', '4'],
          marks: [0],
          secondaryMarks: [0],
          cursors: [
            { at: 3, label: '4 terms', tone: 'pivot', step: 0 },
            { at: 2, label: '3 terms', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 3 },
          note: 'both total 12',
        }),
        motifIds: [...PERFECT_SQUARES_MOTIFS, 'table-maximum'],
      },
    ],
  },
  {
    problem: requireDpRefTableProblem('imp-76-distinct-subsequences'),
    eyebrow: 'Two doors per letter',
    method: 'Prefix loom · skip always, match adds',
    accent: 'amber',
    requiredMotifIds: DISTINCT_SUBSEQUENCES_MOTIFS,
    samples: [
      {
        id: 'distsub-third-b-adds-up',
        title: 'The Third B Adds',
        trigger: 'Match? Skip route PLUS diagonal',
        story:
          'The three b’s of rabbbit cross the two b’s of rabbit, and the last cell adds its skip route of 1 to the diagonal 2 behind it, sealing at 3 — one ledger entry per distinct pair of b positions.',
        art: drawn({
          archetype: 'loom',
          caption: 'skip 1 plus diagonal 2',
          // Rows: the b-block of rabbbit. Columns: the b-block of rabbit.
          values: [1, 0, 0, 1, 1, 0, 1, 2, 1, 1, 3, 3],
          columns: 3,
          labels: ['ε', 'b', 'b', 'ε', 'b', 'b', 'ε', 'b', 'b', 'ε', 'b', 'b'],
          secondaryLabels: ['ε', 'b', 'b', 'b'],
          marks: [0, 3, 6, 9],
          secondaryMarks: [7, 8],
          focus: 11,
          band: { label: 'up 1 + diagonal 2 = 3' },
          note: '3 ways',
        }),
        motifIds: [...DISTINCT_SUBSEQUENCES_MOTIFS, 'diagonal-parent'],
      },
      {
        id: 'distsub-column-of-ones',
        title: 'Column Of Ones',
        trigger: 'Empty target: deleting all is one way',
        story:
          'Against an empty target every source prefix — ε, b, bb, bbb — holds exactly 1, because throwing the whole prefix away is one distinct subsequence, and every larger count in the ledger is built by adding those ones together.',
        art: drawn({
          archetype: 'rail',
          caption: 'the seeded column',
          // dp[i][0] for each source prefix.
          values: [1, 1, 1, 1],
          labels: ['ε', 'b', 'bb', 'bbb'],
          marks: [0, 1, 2, 3],
          cursors: [{ at: 0, label: 'seed 1', tone: 'write', step: 1 }],
          band: { from: 0, to: 3, label: 'delete everything: one way' },
          note: 'never 0 here',
        }),
        motifIds: [...DISTINCT_SUBSEQUENCES_MOTIFS, 'named-state'],
      },
      {
        id: 'distsub-overwrite-loses-two',
        title: 'Overwrite Loses Two',
        trigger: 'Assign on a match and the skips die',
        story:
          'Setting the cell to the diagonal instead of adding it throws away the route that ignores a b, so the bottom lane freezes at 1 while the correct lane climbs 0, 0, 1, 3 as each extra b brings its own way.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'add versus assign',
          // Top: dp[i][2] with += . Bottom: the same column written with = .
          values: [0, 0, 1, 3],
          labels: ['ε·0', 'b·0', 'bb·1', 'bbb·3'],
          secondary: [0, 0, 1, 1],
          secondaryLabels: ['ε·0', 'b·0', 'bb·1', 'bbb·1'],
          marks: [3],
          secondaryMarks: [3],
          cursors: [
            { at: 3, label: '3 ways', tone: 'write', step: 0 },
            { at: 3, label: 'stuck at 1', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 2, to: 3 },
          note: 'rabbbit → 1',
        }),
        motifIds: [...DISTINCT_SUBSEQUENCES_MOTIFS, 'skip-or-take-char'],
      },
    ],
  },
  {
    problem: requireDpRefTableProblem('imp-67-longest-palindromic-subsequence'),
    eyebrow: 'Pull the rope from both ends',
    method: 'Interval DP · short spans seal first',
    accent: 'ice',
    requiredMotifIds: LPS_MOTIFS,
    samples: [
      {
        id: 'lps-ends-agree-pay-two',
        title: 'Ends Agree, Pay Two',
        trigger: 'Same letter at both ends? Add 2 inside',
        story:
          'The span bbbab is gripped at both ends by a b, so the two guards are banked as a pair and the question shrinks to the inner span bba, whose sealed answer of 2 is lifted to 4.',
        art: drawn({
          archetype: 'interval',
          caption: 'grip both ends',
          // The five positions of "bbbab" as one span.
          values: [0, 1, 2, 3, 4],
          labels: ['b', 'b', 'b', 'a', 'b'],
          marks: [0, 4],
          cursors: [
            { at: 1, label: 'i+1', tone: 'left', step: 1 },
            { at: 3, label: 'j−1', tone: 'right', step: -1 },
          ],
          band: { from: 0, to: 4, label: 'ends match: 2 + inside' },
          note: '2 + 2 = 4',
        }),
        motifIds: [...LPS_MOTIFS, 'mirror-pair-read'],
      },
      {
        id: 'lps-corner-holds-answer',
        title: 'The Corner Holds It',
        trigger: 'Answer sits at span [0, n−1]',
        story:
          'Sealed by growing span length, the table shows 1s down its diagonal, the inner span bba holding 2 one row below, and the top-right corner reading 4 — the only cell that ever answers the whole string.',
        art: drawn({
          archetype: 'grid',
          caption: 'diagonal out to corner',
          // dp[i][j] for "bbbab"; the lower triangle is an unused span.
          values: [1, 2, 3, 3, 4, 0, 1, 2, 2, 3, 0, 0, 1, 1, 3, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1],
          columns: 5,
          marks: [0, 6, 12, 18, 24],
          secondaryMarks: [8],
          focus: 4,
          band: { label: 'dp[0][4] = dp[1][3] + 2 = 4' },
          note: 'answer = 4',
        }),
        motifIds: [...LPS_MOTIFS, 'width-first-fill'],
      },
      {
        id: 'lps-row-major-reads-a-hole',
        title: 'Row-Major Reads A Hole',
        trigger: 'Inner span not sealed yet? Wrong order',
        story:
          'Sweeping i from 0 fills the whole top row before any row beneath it exists, so when the corner asks for the inner span bba it reads a blank 0, banks its two b guards on nothing, and reports 2.',
        art: drawn({
          archetype: 'grid',
          caption: 'the parent is blank',
          // The same table mid-fill under a row-major sweep: row 0 only.
          values: [1, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          columns: 5,
          marks: [0],
          secondaryMarks: [8],
          focus: 4,
          band: { label: 'dp[1][3] is still empty' },
          note: 'answers 2',
        }),
        motifIds: [...LPS_MOTIFS, 'fill-order'],
      },
    ],
  },
  {
    problem: requireDpRefTableProblem('imp-85-valid-palindrome-iii'),
    eyebrow: 'Deletions are what is left over',
    method: 'LPS then compare · rolling row',
    accent: 'amber',
    requiredMotifIds: K_PALINDROME_MOTIFS,
    samples: [
      {
        id: 'kpal-two-cut-from-seven',
        title: 'Two Cut From Seven',
        trigger: 'Count what stays, subtract from n',
        story:
          'In abcdeca the mirrored run acdca survives at five characters, which leaves exactly the b and the e to cut, so the deletion count is 7 − 5 = 2 and no other choice of cuts can do better.',
        art: drawn({
          archetype: 'interval',
          caption: 'keep five, cut two',
          // The seven positions of "abcdeca"; the marked cells are the kept LPS.
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['a', 'b', 'c', 'd', 'e', 'c', 'a'],
          marks: [0, 2, 3, 5, 6],
          cursors: [
            { at: 1, label: 'cut b', tone: 'pivot', step: 0 },
            { at: 4, label: 'cut e', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 6, label: 'n − LPS = 7 − 5' },
          note: '2 deletions',
        }),
        motifIds: [...K_PALINDROME_MOTIFS, 'span-length-order'],
      },
      {
        id: 'kpal-stash-the-diagonal',
        title: 'Stash The Diagonal',
        trigger: 'Save dp[j−1] before you overwrite it',
        story:
          'One rolling row is all the code keeps: before column 5 is overwritten, its old 3 from the row below is stashed in the saved cell, and at column 6 the matching outer a’s read that stash, add 2, and land on 5.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one row, one saved cell',
          // Top: the previous row of the span DP. Bottom: the row being written.
          // Both lanes are indexed by column 0…6; the cells show the span lengths.
          values: [1, 1, 1, 1, 1, 3, 3],
          secondary: [1, 1, 1, 1, 1, 3, 5],
          marks: [5],
          secondaryMarks: [6],
          cursors: [
            { at: 5, label: 'saved 3', tone: 'read', step: 0 },
            { at: 6, label: '3 + 2 = 5', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 5, to: 6 },
          note: 'LPS = 5',
        }),
        motifIds: [...K_PALINDROME_MOTIFS, 'sealed-cell'],
      },
      {
        id: 'kpal-budget-spent-exactly',
        title: 'Budget Spent Exactly',
        trigger: 'Equal is allowed — test ≤, not <',
        story:
          'The pans hold two deletions against a budget of two and hang level, and a strict less-than reads that level beam as a failure, rejecting abcdeca with k = 2 even though every cut it needs is paid for.',
        art: drawn({
          archetype: 'scale',
          caption: 'level still passes',
          // Left pan: deletions required. Right pan: the budget k.
          values: [2, 2],
          labels: ['n − LPS = 2', 'budget k = 2'],
          band: { label: 'a level beam is a yes' },
          note: 'true, not false',
        }),
        motifIds: [...K_PALINDROME_MOTIFS, 'greedy-single-state'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
