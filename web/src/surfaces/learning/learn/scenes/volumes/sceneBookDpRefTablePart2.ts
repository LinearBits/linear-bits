import { requireDpRefTableProblem } from '../problems/sceneDpRefTableProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const DP_REF_TABLE_SCENE_ENTRIES_PART_2 = [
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
