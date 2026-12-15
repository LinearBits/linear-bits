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

const ENCODED_PAIR_MOTIFS = [
  'state-tuple',
  'named-states',
  'memo-cache',
  'length-gate',
] as const satisfies readonly SceneMotifId[];

const STRING_CHAIN_MOTIFS = [
  'sorted-then-linked',
  'predecessor-scan',
  'chain-hook',
  'table-maximum',
] as const satisfies readonly SceneMotifId[];

const BOOKSHELF_MOTIFS = [
  'shelf-break',
  'predecessor-scan',
  'last-move-in-range',
  'named-state',
] as const satisfies readonly SceneMotifId[];

const BALANCED_MOTIFS = [
  'take-or-skip',
  'running-best',
  'greedy-single-state',
  'named-state',
] as const satisfies readonly SceneMotifId[];

const MAX_POINTS_MOTIFS = [
  'two-way-sweep',
  'rolling-row',
  'table-maximum',
  'running-best',
] as const satisfies readonly SceneMotifId[];

/**
 * The reference tables: ledgers that count instead of scoring, spans pulled
 * from both ends, and rails whose every rung interviews the rungs behind it.
 * Each spread argues about the one decision that makes its table correct —
 * which loop sits outside, which span seals first, which order the words are
 * visited in — because the recurrence itself is never the hard part.
 */
export const DP_REF_TABLE_SCENE_ENTRIES = [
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

  {
    problem: requireDpRefTableProblem('imp-57-check-if-an-original-string-exists-given-two-enc'),
    eyebrow: 'One dial holds the slack',
    method: 'Memoized DFS · (i, j, diff)',
    accent: 'ice',
    requiredMotifIds: ENCODED_PAIR_MOTIFS,
    samples: [
      {
        id: 'encoded-two-eats-the-ees',
        title: 'Two Eats The Ees',
        trigger: 'Run owes k? Only the other side moves',
        story:
          'The token 2 in l2t commits two unseen characters, so the dial owes 2 and only leet may move — it spends its e and its e to bring the dial back to level, and then t meets t with both sides looking at real letters.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the run swallows two',
          // Top: tokens of "l2t" and the length each commits. Bottom: "leet".
          values: [1, 2, 1],
          labels: ['l', '2', 't'],
          secondary: [1, 1, 1, 1],
          secondaryLabels: ['l', 'e', 'e', 't'],
          marks: [1],
          secondaryMarks: [1, 2],
          cursors: [
            { at: 1, label: 'owes 2', tone: 'pivot', step: 0 },
            { at: 2, label: 'dial back to 0', tone: 'write', lane: 'bottom', step: 1 },
          ],
          band: { from: 0, to: 2 },
          note: 'true',
        }),
        motifIds: [...ENCODED_PAIR_MOTIFS, 'skip-or-take-char'],
      },
      {
        id: 'encoded-three-booths',
        title: 'Three Booths',
        trigger: 'Accept only at the level booth',
        story:
          'The dial sorts the walk into three booths — s1 owing (diff below 0), level, s2 owing (diff above 0) — and only the level booth may compare letters or accept, so a run that leaves either side owing when both strings run out is a rejection.',
        art: drawn({
          archetype: 'modes',
          twoWay: true,
          caption: 'level is the only exit',
          // The signed slack the memo key carries: diff = s1's characters minus s2's.
          values: [-2, 0, 2],
          labels: ['s1 owes 2', 'diff = 0', 's2 owes 2'],
          secondaryLabels: ['s1 letter +1', 's1 run +2'],
          marks: [1],
          focus: 1,
          band: { label: 'memo key is (i, j, diff)' },
          note: 'accept here only',
        }),
        motifIds: [...ENCODED_PAIR_MOTIFS, 'named-states'],
      },
      {
        id: 'encoded-a2-is-exactly-three',
        title: 'A2 Is Exactly Three',
        trigger: 'A run is a fixed width, not a maximum',
        story:
          'The encoding a2 always decodes to three characters — an a and two more — while ab is only two, so the pans never balance and no way of lining the letters up can rescue the pair.',
        art: drawn({
          archetype: 'scale',
          caption: 'lengths cannot meet',
          // Left pan: "ab". Right pan: "a2" decoded.
          values: [2, 3],
          labels: ['ab = 2 chars', 'a2 = 3 chars'],
          band: { label: '2 is exact, not "up to 2"' },
          note: 'false',
        }),
        motifIds: [...ENCODED_PAIR_MOTIFS, 'length-gate'],
      },
    ],
  },

  {
    problem: requireDpRefTableProblem('imp-68-longest-string-chain'),
    eyebrow: 'Shorter words score first',
    method: 'Sort by length · delete one letter',
    accent: 'amber',
    requiredMotifIds: STRING_CHAIN_MOTIFS,
    samples: [
      {
        id: 'strchain-one-letter-links',
        title: 'One Letter Per Link',
        trigger: 'Drop a letter · is the parent scored?',
        story:
          'Deleting one letter from bdca gives bda, deleting one from bda gives ba, deleting one from ba gives a, and each of those parents was already final when its child asked, so the hooks chain to 4.',
        art: drawn({
          archetype: 'chain',
          caption: 'each link adds a letter',
          // The chain a → ba → bda → bdca and the dp score at each word.
          values: [1, 2, 3, 4],
          labels: ['a', 'ba', 'bda', 'bdca'],
          marks: [0],
          focus: 3,
          cursors: [{ at: 3, label: 'dp = 4', tone: 'write', step: 0 }],
          band: { label: 'a predecessor is always shorter' },
          note: 'chain = 4',
        }),
        motifIds: [...STRING_CHAIN_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'strchain-biggest-cubby-wins',
        title: 'Biggest Cubby Wins',
        trigger: 'Answer is the max value, not the last',
        story:
          'Six cubbies file a, b, ba, bda, bdca and vwxyz in length order; the last one written is vwxyz, which has no parent and holds 1, so the answer is the best score kept along the way — bdca’s 4.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the dp map, filed',
          // dp scores keyed by word, in the length order they were written.
          values: [1, 1, 2, 3, 4, 1],
          labels: ['a·1', 'b·1', 'ba·2', 'bda·3', 'bdca·4', 'vwxyz·1'],
          marks: [4],
          focus: 4,
          secondary: [4],
          secondaryLabels: ['best so far'],
          cursors: [{ at: 5, label: 'last = 1', tone: 'pivot', step: 0 }],
          band: { label: 'keep the running best; the tail holds 1' },
          note: 'answer = 4, not 1',
        }),
        motifIds: [...STRING_CHAIN_MOTIFS, 'derived-key'],
      },
      {
        id: 'strchain-input-order-stalls',
        title: 'Input Order Stalls',
        trigger: 'Unsorted? The parent is not there yet',
        story:
          'Scanning in the given order scores pcxbcf while pcxbc is still unwritten, so the top lane peaks at 3, while the sorted lane below starts at xb and hooks every word in turn up to 5.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'given order under sorted',
          // Top: dp in input order. Bottom: dp after sorting by length.
          values: [1, 1, 1, 2, 3],
          labels: ['xbc', 'pcxbcf', 'xb', 'cxbc', 'pcxbc'],
          secondary: [1, 2, 3, 4, 5],
          secondaryLabels: ['xb', 'xbc', 'cxbc', 'pcxbc', 'pcxbcf'],
          marks: [1],
          secondaryMarks: [4],
          cursors: [
            { at: 4, label: 'peaks at 3', tone: 'pivot', step: 0 },
            { at: 4, label: 'reaches 5', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 4 },
          note: 'same five words',
        }),
        motifIds: [...STRING_CHAIN_MOTIFS, 'sorted-rails'],
      },
    ],
  },

  {
    problem: requireDpRefTableProblem('imp-62-filling-bookcase-shelves'),
    eyebrow: 'Only the last shelf is open',
    method: 'Suffix shelf · pay its tallest book',
    accent: 'ice',
    requiredMotifIds: BOOKSHELF_MOTIFS,
    samples: [
      {
        id: 'shelves-last-shelf-is-a-suffix',
        title: 'The Last Shelf',
        trigger: 'Where does the final shelf begin?',
        story:
          'Rung 7 walks its shelf leftward while the width holds, and the break that wins puts books 4 through 7 together: the sealed 4 at rung 3 plus their tallest book, a height of 2, seals rung 7 at 6.',
        art: drawn({
          archetype: 'ladder',
          caption: 'break after book 3',
          // dp[0..7]: least total height with book i last on its shelf.
          values: [0, 1, 3, 4, 5, 5, 5, 6],
          marks: [0, 1, 2, 3, 4, 5, 6],
          secondaryMarks: [3],
          focus: 7,
          cursors: [{ at: 7, label: 'dp[3] + 2', tone: 'write', step: 0 }],
          band: { label: 'every earlier shelf is already sealed' },
          note: 'height 6',
        }),
        motifIds: [...BOOKSHELF_MOTIFS, 'sealed-cell'],
      },
      {
        id: 'shelves-width-four-tallest-two',
        title: 'Width Four, Tallest Two',
        trigger: 'Shelf cost = its single tallest book',
        story:
          'The winning last shelf fills all four width units with books 4, 5, 6 and 7, and the three short ones of height 1 ride free — the shelf is charged only the 2 that book 7 stands.',
        art: drawn({
          archetype: 'capacity',
          caption: 'four units, one price',
          // The four width units of the final shelf and the books filling them.
          values: [1, 2, 3, 4],
          labels: ['b4', 'b5', 'b6', 'b7'],
          secondary: [2, 1, 1],
          secondaryLabels: ['b7 height 2', 'b6 height 1', 'b5 height 1'],
          marks: [0, 1, 2],
          focus: 3,
          band: { label: 'shelfWidth 4' },
          note: 'shelf costs 2',
        }),
        motifIds: [...BOOKSHELF_MOTIFS, 'spare-capacity'],
      },
      {
        id: 'shelves-greedy-packs-tall',
        title: 'Greedy Packs Tall',
        trigger: 'Filling to the brim buys tall shelves',
        story:
          'Packing to the width limit seats the height-3 books on two different shelves and totals 3 + 3 + 2 = 8, while breaking after the very first book gathers both tall books onto one shelf and totals 1 + 3 + 2 = 6.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'greedy over chosen breaks',
          // Top: greedy shelf heights. Bottom: the heights dp actually picks.
          values: [3, 3, 2],
          labels: ['b1,b2', 'b3–b5', 'b6,b7'],
          secondary: [1, 3, 2],
          secondaryLabels: ['b1', 'b2,b3', 'b4–b7'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 2, label: 'total 8', tone: 'pivot', step: 0 },
            { at: 2, label: 'total 6', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: 'same book order',
        }),
        motifIds: [...BOOKSHELF_MOTIFS, 'shelf-break'],
      },
    ],
  },

  {
    problem: requireDpRefTableProblem('imp-75-minimum-deletions-to-make-string-balanced'),
    eyebrow: 'Two numbers, one pass',
    method: 'Single sweep · delete the a or the b’s',
    accent: 'amber',
    requiredMotifIds: BALANCED_MOTIFS,
    samples: [
      {
        id: 'balance-every-a-decides',
        title: 'Every A Decides',
        trigger: 'At an a: cut it, or cut the b’s behind',
        story:
          'Walking aababbab, the a at index 6 finds three b’s already behind it and a running cost of 1, so it pays 1 + 1 to remove itself rather than 3 to evict the b’s, and the sweep never looks back.',
        art: drawn({
          archetype: 'sweep',
          caption: 'the a at index 6',
          // The eight characters; marked cells are b's, hollow cells are cut a's.
          values: [0, 1, 2, 3, 4, 5, 6, 7],
          labels: ['a', 'a', 'b', 'a', 'b', 'b', 'a', 'b'],
          marks: [2, 4, 5, 7],
          hollowMarks: [3, 6],
          cursors: [{ at: 6, label: 'min(1+1, 3)', tone: 'write', step: 1 }],
          band: { label: 'the kept prefix stays balanced' },
          note: '2 deletions',
        }),
        motifIds: [...BALANCED_MOTIFS, 'prefix-sweep'],
      },
      {
        id: 'balance-two-dials-side-by-side',
        title: 'Two Dials',
        trigger: 'Read the cost dial when the string ends',
        story:
          'The top dial counts b’s — 0,0,1,1,2,3,3,4 — and the bottom dial holds the cost of balancing the prefix so far, and the answer is simply where that bottom dial stands after the final b: 2.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'b count over cost',
          // Top: bCount after each character. Bottom: best deletions so far.
          values: [0, 0, 1, 1, 2, 3, 3, 4],
          labels: ['a·0', 'a·0', 'b·1', 'a·1', 'b·2', 'b·3', 'a·3', 'b·4'],
          secondary: [0, 0, 0, 1, 1, 1, 2, 2],
          secondaryLabels: ['a·0', 'a·0', 'b·0', 'a·1', 'b·1', 'b·1', 'a·2', 'b·2'],
          marks: [6],
          secondaryMarks: [7],
          cursors: [
            { at: 6, label: '3 b’s seen', tone: 'read', step: 0 },
            { at: 7, label: 'answer 2', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 6, to: 7 },
          note: 'b costs nothing',
        }),
        motifIds: [...BALANCED_MOTIFS, 'rolling-cells'],
      },
      {
        id: 'balance-charging-every-a',
        title: 'Charging Only A’s',
        trigger: 'Never priced the b side? You overpay',
        story:
          'Billing one deletion for every a that follows a b, and never weighing the b side, runs the tally 0, 0, 1, 2, 3, 4, 5, 5, 5 across bbaaaaabb and ends at five, while deleting the two leading b’s balances the string for 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'one charge per late a',
          // The running deletion count when every a after a b is charged.
          values: [0, 0, 1, 2, 3, 4, 5, 5, 5],
          labels: ['b', 'b', 'a', 'a', 'a', 'a', 'a', 'b', 'b'],
          marks: [2, 3, 4, 5, 6],
          cursors: [{ at: 6, label: 'fifth charge', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 8, label: 'answers 5, not 2' },
          note: 'two b’s cost less than five a’s',
        }),
        motifIds: [...BALANCED_MOTIFS, 'take-or-skip'],
      },
    ],
  },

  {
    problem: requireDpRefTableProblem('imp-73-maximum-number-of-points-with-cost'),
    eyebrow: 'Two lanterns down a row',
    method: 'Rolling row · left and right sweeps',
    accent: 'ice',
    requiredMotifIds: MAX_POINTS_MOTIFS,
    samples: [
      {
        id: 'maxpoints-lanterns-dim-by-one',
        title: 'Lanterns Dim By One',
        trigger: 'Carry the best sideways, minus one per step',
        story:
          'The finished row reads 2, 7, 4, and a lantern carried rightwards leaves column 1 worth 7 but arrives at column 2 dimmed to 6 — one point per column crossed — while the lantern carried leftwards lights column 0 at 6 the same way.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'right-to-left',
          caption: 'best carried sideways',
          // dp after row 1 of [[1,2,3],[1,5,1],[3,1,1]].
          values: [2, 7, 4],
          labels: ['2', '7', '4'],
          marks: [1],
          cursors: [
            { at: 0, label: 'left lantern', tone: 'left', step: 1 },
            { at: 2, label: 'right lantern', tone: 'right', step: -1 },
          ],
          band: { label: 'each column crossed costs 1' },
          note: 'max(left, right)',
        }),
        motifIds: [...MAX_POINTS_MOTIFS, 'prefix-sweep'],
      },
      {
        id: 'maxpoints-path-pays-two-tolls',
        title: 'Path Pays Two Tolls',
        trigger: 'Answer is the best cell of the last row',
        story:
          'The winning path picks 3 in the top row, drops to the 5 one column left, then to the 3 one column left again, collecting 11 points and paying two single-column tolls to finish at 9 in the bottom-left cell.',
        art: drawn({
          archetype: 'grid',
          caption: 'three picks, two tolls',
          // The matrix [[1,2,3],[1,5,1],[3,1,1]] with the winning cells marked.
          values: [1, 2, 3, 1, 5, 1, 3, 1, 1],
          columns: 3,
          marks: [2, 4, 6],
          secondaryMarks: [4],
          focus: 6,
          band: { label: '3 + 5 + 3 − 2 tolls = 9' },
          note: 'answer = 9',
        }),
        motifIds: [...MAX_POINTS_MOTIFS, 'diagonal-parent'],
      },
      {
        id: 'maxpoints-free-max-overpays',
        title: 'The Free Max Lies',
        trigger: 'Took the row max? You forgot |i − j|',
        story:
          'Reading the top row 1, 2, 3 and grabbing its 3 for free promises 5 + 3 = 8 in the two-row case, but that 3 lives one column away from the 5, and the single-column toll drags the honest total down to 7.',
        art: drawn({
          archetype: 'rail',
          caption: 'the toll between columns',
          // Row 0 of [[1,2,3],[1,5,1]]; column 1 is where row 1 collects 5.
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          marks: [2],
          cursors: [
            { at: 2, label: 'take 3', tone: 'read', step: 0 },
            { at: 1, label: 'land here', tone: 'pivot', step: 0 },
          ],
          band: { from: 1, to: 2, label: 'free max says 8; the toll says 7' },
          note: 'cost |1 − 2| = 1',
        }),
        motifIds: [...MAX_POINTS_MOTIFS, 'excluded-self'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
