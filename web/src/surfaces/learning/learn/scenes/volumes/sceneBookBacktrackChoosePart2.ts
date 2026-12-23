import { requireBacktrackChooseProblem } from '../problems/sceneBacktrackChooseProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const CARTESIAN_MOTIFS = [
  'choice-fork',
  'partial-path',
  'record-at-leaf',
  'seen-set',
] as const satisfies readonly SceneMotifId[];

const BINARY_STRINGS_MOTIFS = [
  'choice-fork',
  'record-at-leaf',
  'partial-path',
  'undo-step',
] as const satisfies readonly SceneMotifId[];

const SUBSET_STRINGS_MOTIFS = [
  'choice-fork',
  'record-at-leaf',
  'partial-path',
  'undo-step',
] as const satisfies readonly SceneMotifId[];

const COMBINATION_SUM_MOTIFS = [
  'sorted-rails',
  'duplicate-skip',
  'prune-gate',
  'start-index',
] as const satisfies readonly SceneMotifId[];

const PARENTHESES_MOTIFS = [
  'balance-counter',
  'prune-gate',
  'partial-path',
  'record-at-leaf',
] as const satisfies readonly SceneMotifId[];

export const BACKTRACK_CHOOSE_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireBacktrackChooseProblem('imp-42-cartesian-product-of-multiple-arrays'),
    eyebrow: 'One level per list',
    method: 'Depth = list index · key set at the leaf',
    accent: 'ice',
    requiredMotifIds: CARTESIAN_MOTIFS,
    samples: [
      {
        id: 'cart-one-level-per-list',
        title: 'One Level Per List',
        trigger: 'Depth is the list index · always d + 1',
        story:
          'For [[1,2],[3,4],[5]] the corridor has exactly three landings, one per list, and standing on landing 1 the walk must take 3 or 4 and then step to landing 2 — it cannot linger and take both, because the recursion advances on d, not on the element.',
        art: drawn({
          archetype: 'chain',
          caption: 'one level per list',
          // Elements available at each level, then the recording step.
          values: [2, 2, 1, 0],
          labels: ['list 0', 'list 1', 'list 2', 'record'],
          marks: [0],
          focus: 1,
          cursors: [{ at: 1, label: 'take 3 or 4', tone: 'pivot', step: 0 }],
          band: { label: 'depth is the list index, always +1' },
          note: 'path length = d',
        }),
        motifIds: [...CARTESIAN_MOTIFS, 'undo-step'],
      },
      {
        id: 'cart-two-by-two-by-one',
        title: 'Two By Two By One',
        trigger: 'Count the product, not the sum',
        story:
          'The four tuples 135, 145, 235 and 245 fill a two-by-two table whose rows come from [1,2] and whose columns come from [3,4], and the third list contributes no cell at all because its single 5 ends every one of them.',
        art: drawn({
          archetype: 'loom',
          caption: 'two by two by one',
          // The four tuples of [[1,2],[3,4],[5]], read as digits.
          values: [135, 145, 235, 245],
          columns: 2,
          // Column headers come from list 1; only the first `columns` are drawn.
          labels: ['3', '4', '3', '4'],
          // Row headers come from list 0.
          secondaryLabels: ['1', '2'],
          marks: [0, 1, 2, 3],
          focus: 0,
          band: { label: 'list 2 holds only 5, so every cell ends in it' },
          note: '2 × 2 × 1 = 4 tuples',
        }),
        motifIds: [...CARTESIAN_MOTIFS, 'start-index'],
      },
      {
        id: 'cart-flattened-pool',
        title: 'Flattened Pool',
        trigger: 'Advancing i, not d? The lists are gone',
        story:
          'Pouring [[1,2],[3,4],[5]] into the single pool 1, 2, 3, 4, 5 and walking a start index emits [3, 4, 5], which takes two elements from list 1 and nothing from list 0, while all four legal tuples begin with a 1 or a 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'flattened into one pool',
          // Every element of every list, poured into one candidate row.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [2, 3, 4],
          cursors: [{ at: 2, label: 'start = 2', tone: 'left', step: 1 }],
          band: { from: 2, to: 4, label: '[3,4,5] takes two from one list' },
          note: 'list 0 never sampled',
        }),
        motifIds: [...CARTESIAN_MOTIFS, 'start-index'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-32-generate-binary-strings'),
    eyebrow: 'Nothing is ever rejected',
    method: 'Perfect binary tree · record at depth n',
    accent: 'amber',
    requiredMotifIds: BINARY_STRINGS_MOTIFS,
    samples: [
      {
        id: 'binstr-two-doors-no-gate',
        title: 'Two Doors, No Gate',
        trigger: 'Recurse on path + 0, then on path + 1',
        story:
          'For n = 2 every landing opens both doors with no condition attached, so the prefix 0 fans into 00 and 01 exactly as the prefix 1 fans into 10 and 11, and the tree is perfect rather than pruned.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two doors at every landing',
          // Prefix length at each node for n = 2.
          values: [0, 1, 1, 2, 2, 2, 2],
          labels: ['·', '0', '1', '00', '01', '10', '11'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [3, 4, 5, 6],
          focus: 1,
          band: { label: 'no gate: both children are always legal' },
          note: '4 leaves for n = 2',
        }),
        motifIds: [...BINARY_STRINGS_MOTIFS, 'prune-gate'],
      },
      {
        id: 'binstr-leaves-in-counting-order',
        title: 'Leaves In Counting Order',
        trigger: 'Length n? Record the path',
        story:
          'For n = 3 the eight leaves read 000, 001, 010, 011, 100, 101, 110 and 111 in that order, which is counting order only because 0 is written before 1 at every level; swapping those two lines reverses the whole rail.',
        art: drawn({
          archetype: 'rail',
          caption: 'the leaves are the whole answer',
          // The eight length-3 strings, in the order the walk emits them.
          values: [0, 1, 2, 3, 4, 5, 6, 7],
          labels: ['000', '001', '010', '011', '100', '101', '110', '111'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          band: { from: 0, to: 7, label: '2³ leaves, none filtered' },
          note: 'n = 3 answers 8',
        }),
        motifIds: [...BINARY_STRINGS_MOTIFS, 'record-every-node'],
      },
      {
        id: 'binstr-fifteen-rows',
        title: 'Fifteen Rows',
        trigger: 'A prefix is a landing, not an answer',
        story:
          'Recording at every call the way subsets does turns the seven landings "", 0, 1, 00, 01, 10 and 11 into answers too, so n = 3 comes back with 15 rows and a caller expecting length-3 strings gets "01" among them.',
        art: drawn({
          archetype: 'layers',
          caption: 'seven landings are not answers',
          // Every node of the perfect tree for n = 3, laid out by depth.
          values: [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3],
          labels: [
            '·',
            '0',
            '1',
            '00',
            '01',
            '10',
            '11',
            '000',
            '001',
            '010',
            '011',
            '100',
            '101',
            '110',
            '111',
          ],
          secondary: [1, 2, 4, 8],
          secondaryLabels: ['d=0', 'd=1', 'd=2', 'd=3'],
          marks: [7, 8, 9, 10, 11, 12, 13, 14],
          focus: 4,
          band: { label: 'recording every landing returns 15, not 8' },
          note: '15 = 2⁴ − 1',
        }),
        motifIds: [...BINARY_STRINGS_MOTIFS, 'record-every-node'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-28-combination-of-subset-strings'),
    eyebrow: 'The door never closes',
    method: 'Full charset per level · record at depth k',
    accent: 'ice',
    requiredMotifIds: SUBSET_STRINGS_MOTIFS,
    samples: [
      {
        id: 'kstr-alphabet-repeats',
        title: 'Alphabet Repeats',
        trigger: 'No start index · loop the charset again',
        story:
          'With charset "ab" and k = 2 the landing a offers a and b again, so aa is as legal as ab and the corridor spells all four words, ba among them — the one a leaked start index would refuse once b has been picked.',
        art: drawn({
          archetype: 'trie',
          caption: 'the alphabet repeats',
          // Depth of each node in the corridor for "ab", k = 2.
          values: [0, 1, 1, 2, 2, 2, 2],
          labels: ['', 'a', 'b', 'a', 'b', 'a', 'b'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          secondaryLabels: ['', 'a', 'b', 'aa', 'ab', 'ba', 'bb'],
          marks: [3, 4, 5, 6],
          focus: 5,
          band: { label: 'both letters again on every landing' },
          note: 's^k = 4',
        }),
        motifIds: [...SUBSET_STRINGS_MOTIFS, 'start-index'],
      },
      {
        id: 'kstr-nine-words',
        title: 'Nine Words',
        trigger: 'Order matters · ab and ba both count',
        story:
          'For charset "abc" and k = 2 the answer fills a full three-by-three block, first letter down the side and second letter across, so ba sits across the diagonal from ab as its own word and the count is 9 rather than 6.',
        art: drawn({
          archetype: 'grid',
          caption: 'nine words, order matters',
          // Every length-2 word over {a, b, c}, row-major by first letter.
          values: [11, 12, 13, 21, 22, 23, 31, 32, 33],
          labels: ['aa', 'ab', 'ac', 'ba', 'bb', 'bc', 'ca', 'cb', 'cc'],
          columns: 3,
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8],
          band: { label: 'first letter down the side, second across' },
          note: '"ab", k=2 gives 4',
        }),
        motifIds: [...SUBSET_STRINGS_MOTIFS, 'record-every-node'],
      },
      {
        id: 'kstr-diagonal-locks-three',
        title: 'Diagonal Locks Three',
        trigger: 'dfs(i, …)? The lower triangle sinks',
        story:
          'Passing i instead of 0 down to the next level keeps every word non-decreasing, so ba, ca and cb sink out of the block and "abc" with k = 2 answers the 6 words aa, ab, ac, bb, bc and cc.',
        art: drawn({
          archetype: 'islands',
          caption: 'the diagonal locks three doors',
          // 1 where the leaked start index still lets the word be built.
          values: [1, 1, 1, 0, 1, 1, 0, 0, 1],
          labels: ['aa', 'ab', 'ac', 'ba', 'bb', 'bc', 'ca', 'cb', 'cc'],
          columns: 3,
          marks: [0, 1, 2, 4, 5, 8],
          band: { label: 'ba, ca and cb are never built' },
          note: 'answers 6, not 9',
        }),
        motifIds: [...SUBSET_STRINGS_MOTIFS, 'start-index'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-29-combination-sum-ii'),
    eyebrow: 'Sorted once, then trusted',
    method: 'Twin skip at the level · break on overshoot',
    accent: 'amber',
    requiredMotifIds: COMBINATION_SUM_MOTIFS,
    samples: [
      {
        id: 'csum2-twin-door-one-opened',
        title: 'Twin Door, One Opened',
        trigger: 'a[i] == a[i-1] and i > start? Skip it',
        story:
          'Sorted, [10,1,2,7,6,1,5] becomes 1, 1, 2, 5, 6, 7, 10, and at the root the second 1 opens a door identical to the first, so it is skipped, while 10 overshoots the remaining 8 and closes every door behind it at once.',
        art: drawn({
          archetype: 'rail',
          caption: 'skip the twin, break on overshoot',
          // The candidates after the sort that makes both rules legal.
          values: [1, 1, 2, 5, 6, 7, 10],
          labels: ['1', '1', '2', '5', '6', '7', '10'],
          marks: [0],
          hollowMarks: [1],
          cursors: [
            { at: 1, label: 'twin: skip', tone: 'pivot', step: 0 },
            { at: 6, label: '10 > 8: break', tone: 'right', step: 0 },
          ],
          band: { from: 0, to: 6, label: 'sorted once, then never re-sorted' },
          note: 'target 8',
        }),
        motifIds: [...COMBINATION_SUM_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'csum2-four-rows-of-eight',
        title: 'Four Rows Of Eight',
        trigger: 'Remainder hits 0? Record and return',
        story:
          'The four surviving paths read 1 + 1 + 6, 1 + 2 + 5, 1 + 7 and 2 + 6, each summing to 8 with no index spent twice, and each was recorded the instant its remainder reached zero rather than after a length test.',
        art: drawn({
          archetype: 'grid',
          caption: 'the four combinations',
          // Four rows of up to three candidates; · pads the short rows.
          values: [1, 1, 6, 1, 2, 5, 1, 7, 0, 2, 6, 0],
          labels: ['1', '1', '6', '1', '2', '5', '1', '7', '·', '2', '6', '·'],
          columns: 3,
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 9, 10],
          band: { label: 'four rows, every one summing to 8' },
          note: '[2,5,2,1,2],t=5 gives 2',
        }),
        motifIds: [...COMBINATION_SUM_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'csum2-guard-that-saves-the-twin',
        title: 'The Guard That Saves',
        trigger: 'Twin skip only when i > start',
        story:
          'Dropping the i > start guard makes the twin rule fire inside the branch that already took the first 1, so the second 1 is refused at depth 1, the path 1 + 1 + 6 is never built, and target 8 answers three combinations.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'one twin closed, one twin open',
          // Root branches over the sorted candidates, plus the 1 + 1 + 6 path.
          values: [0, 1, 1, 1, 1, 1, 1, 2, 3],
          labels: ['8', '1', '1', '2', '5', '6', '7', '1', '6'],
          secondary: [0, 0, 0, 0, 0, 0, 0, 1, 7],
          marks: [1, 7, 8],
          focus: 7,
          cursors: [
            { at: 2, label: 'skipped at the level', tone: 'pivot', step: 0 },
            { at: 7, label: 'must stay open', tone: 'write', step: 0 },
          ],
          band: { label: 'i > start is what keeps this second 1 alive' },
          note: 'answers 3, not 4',
        }),
        motifIds: [...COMBINATION_SUM_MOTIFS, 'partial-path'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-34-generate-parentheses'),
    eyebrow: 'The counters are the check',
    method: 'open < n and close < open · no filter',
    accent: 'ice',
    requiredMotifIds: PARENTHESES_MOTIFS,
    samples: [
      {
        id: 'gparen-two-gates-no-filter',
        title: 'Two Gates, No Filter',
        trigger: 'open < n opens ( · close < open opens )',
        story:
          'For n = 2 the root has one child only, because close < open is false when both counters read 0, and from there the prefixes ( and (( and () each grow under the same two tests until (()) and ()() stand at depth 4.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two gates, no filter',
          // Prefix length at each node of the n = 2 tree.
          values: [0, 1, 2, 2, 3, 4, 3, 4],
          labels: ['·', '(', '((', '()', '(()', '(())', '()(', '()()'],
          secondary: [0, 0, 1, 1, 2, 4, 3, 6],
          marks: [5, 7],
          focus: 3,
          cursors: [{ at: 1, label: 'only ( is legal', tone: 'pivot', step: 0 }],
          band: { label: 'no branch is ever thrown away' },
          note: 'n = 2 answers 2',
        }),
        motifIds: [...PARENTHESES_MOTIFS, 'choice-fork'],
      },
      {
        id: 'gparen-five-leaves-depth-six',
        title: 'Five Leaves, Depth Six',
        trigger: 'Length 2n? Record the path',
        story:
          'For n = 3 the five strings ((())), (()()), (())(), ()(()) and ()()() all sit at depth 6, so the walk never backs out of a dead end and every leaf it reaches is an answer it keeps.',
        art: drawn({
          archetype: 'rail',
          caption: 'five leaves, nothing discarded',
          // The five balanced strings for n = 3, in emitted order.
          values: [0, 1, 2, 3, 4],
          labels: ['((()))', '(()())', '(())()', '()(())', '()()()'],
          marks: [0, 1, 2, 3, 4],
          band: { from: 0, to: 4, label: 'C₃ = 5, every leaf at depth 6' },
          note: 'n = 10 gives 16796',
        }),
        motifIds: [...PARENTHESES_MOTIFS, 'record-every-node'],
      },
      {
        id: 'gparen-pan-tips-wrong-way',
        title: 'Pan Tips Wrong Way',
        trigger: 'close < n is the wrong gate',
        story:
          'Guarding the close with close < n lets a second ) drop after a single (, so the pan carries close 2 against open 1, the prefix ()) is unrepairable, and n = 3 hands back all 20 arrangements of three ( and three ) instead of 5.',
        art: drawn({
          archetype: 'scale',
          caption: 'the pan tips the wrong way',
          // Left pan: openers written. Right pan: closers the bad gate allowed.
          values: [1, 2],
          labels: ['open 1', 'close 2'],
          band: { label: 'close < n let the second ) through' },
          note: '20 rows, 5 valid',
        }),
        motifIds: [...PARENTHESES_MOTIFS, 'undo-step'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
