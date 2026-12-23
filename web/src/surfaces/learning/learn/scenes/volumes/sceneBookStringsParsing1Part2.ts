import { requireStringProblemB } from '../problems/sceneStringProblemsB';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const RUN_LENGTH_MOTIFS = [
  'open-run',
  'maximal-run',
  'drain-at-end',
] as const satisfies readonly SceneMotifId[];

const VALID_NUMBER_MOTIFS = [
  'named-modes',
  'forbidden-transition',
  'spent-once-flag',
] as const satisfies readonly SceneMotifId[];

const LONGEST_COMMON_PREFIX_MOTIFS = [
  'matched-run',
  'shared-stem',
  'parallel-scan',
] as const satisfies readonly SceneMotifId[];

const PREFIX_SCORES_MOTIFS = [
  'prefix-node',
  'lettered-edge',
  'path-spelling',
] as const satisfies readonly SceneMotifId[];

const TEXT_JUSTIFICATION_MOTIFS = [
  'greedy-single-state',
  'left-heavy-remainder',
  'free-last-line',
] as const satisfies readonly SceneMotifId[];

const WORD_BREAK_MOTIFS = [
  'lit-prefix',
  'seed-cells',
  'bounded-lookback',
  'hash-brown-map',
] as const satisfies readonly SceneMotifId[];

export const STRING_SCENE_ENTRIES_PARSING1_PART_2 = [
  {
    problem: requireStringProblemB('prep-strings-run-length-encoding'),
    eyebrow: 'Runs of one character',
    method: 'Open run · flush on change or end',
    accent: 'amber',
    requiredMotifIds: RUN_LENGTH_MOTIFS,
    samples: [
      {
        id: 'run-length-encoding-run-closes',
        title: 'Run Closes',
        trigger: 'The next character disagrees',
        story:
          'One open run is carried — its letter and its length — so meeting b closes it into a block of three equal a characters and emits it, while the run b opens stays open until c disagrees with it in turn.',
        art: drawn({
          archetype: 'rail',
          // "aaabbc" at i = 3: c is 'a' with run 3, and b ends that run.
          caption: 'a run closes on disagreement',
          values: [1, 2, 3, 4, 5, 6],
          labels: ['a', 'a', 'a', 'b', 'b', 'c'],
          marks: [0, 1, 2],
          cursors: [{ at: 3, label: 'b ≠ a', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'open run: a, length 3' },
          note: 'emit a3',
        }),
        motifIds: RUN_LENGTH_MOTIFS,
      },
      {
        id: 'run-length-encoding-counter-vault',
        title: 'Three Blocks',
        trigger: 'Each run keeps one count',
        story:
          'Three blocks of equal neighbors leave the workshop, each measured by the one open run — its letter and its length; the first two are closed by the letter that changed, and the last reaches the output only through the end-of-input drain.',
        art: drawn({
          archetype: 'tally',
          // "aaabbc" encodes to a3 b2 c1.
          caption: 'one count per run',
          values: [3, 2, 1],
          labels: ['a', 'b', 'c'],
          marks: [2],
          band: { from: 0, to: 2 },
          note: 'c waits',
        }),
        motifIds: RUN_LENGTH_MOTIFS,
      },
      {
        id: 'run-length-encoding-last-flush',
        title: 'Last Flush',
        trigger: 'The last run has no successor',
        story:
          'Nothing follows c to disagree with it, so its block is never closed by a change: the open run of letter c and length one is emitted by the end-of-input drain alone, and dropping that drain would silently lose c1.',
        art: drawn({
          archetype: 'rail',
          caption: 'the last run is flushed',
          values: [1, 2, 3, 4, 5, 6],
          labels: ['a', '3', 'b', '2', 'c', '1'],
          marks: [4, 5],
          band: { from: 4, to: 5, label: 'emitted after the loop' },
          note: 'output a3b2c1',
        }),
        motifIds: RUN_LENGTH_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-valid-number'),
    eyebrow: 'One dot, one exponent',
    method: 'Flag desk · e wipes the digit flag',
    accent: 'ice',
    requiredMotifIds: VALID_NUMBER_MOTIFS,
    samples: [
      {
        id: 'valid-number-two-segments',
        title: 'Two Segments',
        trigger: 'Each segment supplies its own digit',
        story:
          'Two named segments each keep their own digit, the spent exponent flag bars a second e from ever opening, and 2e-3 passes because the exponent room supplies a digit of its own.',
        art: drawn({
          archetype: 'modes',
          // "2e-3": mantissa digit 2, then the exponent's own digit 3.
          caption: 'two segments, one digit each',
          values: [1, 1],
          labels: ['mantissa', 'exponent'],
          secondaryLabels: ['e wipes seenDigit'],
          marks: [0, 1],
          focus: 1,
          band: { label: '2e-3: both segments produce a digit' },
          note: 'valid',
        }),
        motifIds: VALID_NUMBER_MOTIFS,
      },
      {
        id: 'valid-number-barred-dot',
        title: 'Barred Dot',
        trigger: 'A dot cannot follow an exponent',
        story:
          'The spent exponent flag is already set when the dot arrives, so that door is barred: the exponent segment holds integers only, and 1e2.5 is rejected on the spot.',
        art: drawn({
          archetype: 'interval',
          // "1e2.5": seenExp is true, so the "." branch rejects.
          caption: 'exponents are integers',
          values: [1, 2, 3, 4, 5],
          labels: ['1', 'e', '2', '.', '5'],
          marks: [3],
          cursors: [{ at: 3, label: 'dot barred', tone: 'pivot' }],
          band: { from: 2, to: 4, label: 'exponent segment' },
          note: 'rejected',
        }),
        motifIds: VALID_NUMBER_MOTIFS,
      },
      {
        id: 'valid-number-flag-wiped',
        title: 'Flag Wiped',
        trigger: 'The exponent supplies no digit',
        story:
          'Accepting e spends the exponent flag and wipes the digit flag clean, so the exponent segment never produces a digit of its own and the closing test bars 1e.',
        art: drawn({
          archetype: 'rail',
          caption: 'e wipes the digit flag',
          values: [1, 2],
          labels: ['1', 'e'],
          marks: [0],
          cursors: [{ at: 1, label: 'seenDigit reset', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'the final test reads false' },
          note: '1e rejects',
        }),
        motifIds: VALID_NUMBER_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-longest-common-prefix'),
    eyebrow: 'Scan down the columns',
    method: 'Column scan · first disagreement ends it',
    accent: 'amber',
    requiredMotifIds: LONGEST_COMMON_PREFIX_MOTIFS,
    samples: [
      {
        id: 'longest-common-prefix-column-by-column',
        title: 'Column Walk',
        trigger: 'Compare column i across all words',
        story:
          'Twin lanes compare one column at a time, so the matched run grows to two before o meets i, and that shared stem is exactly where every word in the list still agrees.',
        art: drawn({
          archetype: 'twin-lanes',
          // ["flower", "flow", "flight"]: the yardstick against "flight".
          caption: 'compare columns, not words',
          values: [1, 2, 3, 4, 5, 6],
          labels: ['f', 'l', 'o', 'w', 'e', 'r'],
          secondary: [1, 2, 3, 4, 5, 6],
          secondaryLabels: ['f', 'l', 'i', 'g', 'h', 't'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [{ at: 2, label: 'o vs i', tone: 'pivot' }],
          band: { from: 0, to: 1 },
          note: 'stops at column 2',
        }),
        motifIds: LONGEST_COMMON_PREFIX_MOTIFS,
      },
      {
        id: 'longest-common-prefix-length-guard',
        title: 'Length Guard',
        trigger: 'The shortest word caps the answer',
        story:
          'With only flower and flow on the list, flower is the yardstick and flow the shortest word: the length guard stops the scan at column four before flow[4] is read, so the answer is flow instead of an out-of-range read.',
        art: drawn({
          archetype: 'rail',
          // ["flower", "flow"] alone, so the guard is genuinely what stops the scan:
          // with "flight" in the list the o/i disagreement ends it at column 2 first
          // and column 4 is never reached at all.
          caption: 'the length guard comes first',
          values: [1, 2, 3, 4, 5, 6],
          labels: ['f', 'l', 'o', 'w', 'e', 'r'],
          marks: [0, 1, 2, 3],
          hollowMarks: [4, 5],
          cursors: [{ at: 4, label: 'flow has ended', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'matched run of four' },
          note: 'flower, flow → flow',
        }),
        motifIds: LONGEST_COMMON_PREFIX_MOTIFS,
      },
      {
        id: 'longest-common-prefix-shared-stem',
        title: 'One Stem',
        trigger: 'The prefix ends where words fork',
        story:
          'All three words climb the same stem and the matched run ends exactly where it forks, so the twin-lane column scan reports the two letters that shared path already spells.',
        art: drawn({
          archetype: 'trie',
          // flower / flow / flight collapse onto "fl", then fork into o and i.
          caption: 'three words share one stem',
          values: [1, 1, 1, 1, 1],
          labels: ['', 'f', 'l', 'o', 'i'],
          secondary: [0, 0, 1, 2, 2],
          secondaryLabels: ['·', 'f', 'fl', 'flo', 'fli'],
          marks: [1, 2],
          focus: 2,
          band: { label: 'the stem forks after fl' },
          note: 'answer fl',
        }),
        motifIds: LONGEST_COMMON_PREFIX_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-sum-of-prefix-scores-of-strings'),
    eyebrow: 'Toll on every node',
    method: 'Counted trie · sum the tolls on a path',
    accent: 'ice',
    requiredMotifIds: PREFIX_SCORES_MOTIFS,
    samples: [
      {
        id: 'prefix-scores-traffic-counted',
        title: 'Traffic Counted',
        trigger: 'Increment on every node entered',
        story:
          'Every lettered door leads to a landing that is exactly the prefix consumed so far, so the path from the root spells what each landing counts: abc and ab share a stem, and it stands at two for a and two for ab.',
        art: drawn({
          archetype: 'trie',
          // ["abc","ab","bc","b"]: counts a:2, ab:2, abc:1, b:2, bc:1.
          caption: 'count the traffic per node',
          values: [0, 2, 2, 1, 2, 1],
          labels: ['', 'a', 'b', 'c', 'b', 'c'],
          secondary: [0, 0, 1, 2, 0, 4],
          secondaryLabels: ['·', '2', '2', '1', '2', '1'],
          marks: [1, 2, 3],
          focus: 1,
          band: { label: 'each node counts the words passing through' },
          note: 'the root never counts',
        }),
        motifIds: [...PREFIX_SCORES_MOTIFS, 'shared-stem'],
      },
      {
        id: 'prefix-scores-toll-path',
        title: 'Toll Path',
        trigger: 'A word walks its own path again',
        story:
          'Walking abc a second time spells the word one lettered door at a time and adds the count standing at each landing — two, two and one — so the prefix landings on its own path pay its score of five.',
        art: drawn({
          archetype: 'rail',
          caption: 'the path pays its tolls',
          values: [2, 2, 1],
          labels: ['a', 'ab', 'abc'],
          marks: [0, 1, 2],
          band: { from: 0, to: 2, label: '2 + 2 + 1' },
          note: 'score 5',
        }),
        motifIds: PREFIX_SCORES_MOTIFS,
      },
      {
        id: 'prefix-scores-four-scores',
        title: 'Four Scores',
        trigger: 'Every word is scored in input order',
        story:
          'Each word’s score is the count standing at every prefix landing its own path spells, one lettered door at a time, so abc scores five, ab four, bc three and b two.',
        art: drawn({
          archetype: 'tally',
          caption: 'four words, four scores',
          values: [5, 4, 3, 2],
          labels: ['abc', 'ab', 'bc', 'b'],
          marks: [0],
          band: { from: 0, to: 3 },
          note: 'answer [5, 4, 3, 2]',
        }),
        motifIds: PREFIX_SCORES_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-text-justification'),
    eyebrow: 'Pack, then pour spaces',
    method: 'Greedy line · leftmost gaps take the rest',
    accent: 'amber',
    requiredMotifIds: TEXT_JUSTIFICATION_MOTIFS,
    samples: [
      {
        id: 'text-justification-joining-space',
        title: 'Joining Space',
        trigger: 'The fit test includes the space',
        story:
          'One running length is the only state carried as words are added, and example would need ten plus a joining space plus seven, past sixteen, so the line closes here and its leftover units are still to be poured.',
        art: drawn({
          archetype: 'rail',
          // maxWidth 16: "This is an" packs to 10; example would need 8 + 1 + 7 = 16 + 2.
          caption: 'the joining space counts',
          values: [4, 2, 2, 7],
          labels: ['This', 'is', 'an', 'example'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 3, label: '10 + 1 + 7 > 16', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'greedy maximal line' },
          note: 'width 16',
        }),
        motifIds: TEXT_JUSTIFICATION_MOTIFS,
      },
      {
        id: 'text-justification-leftmost-gaps',
        title: 'Leftmost Gaps',
        trigger: 'The remainder goes to the left',
        story:
          'The line’s words are already chosen by the one running length carried through the pack, and its three leftover spaces do not split evenly: the leftover unit goes to the leftmost slot, so the wider gap sits on the left.',
        art: drawn({
          archetype: 'skyline',
          // "example  of text": 7 + 2 + 2 + 1 + 4 = 16, perGap 1 with remainder 1.
          caption: 'leftmost gaps take the remainder',
          values: [7, 2, 2, 1, 4],
          labels: ['example', 'gap 2', 'of', 'gap 1', 'text'],
          marks: [1, 3],
          bandFit: 'enclose',
          band: { from: 1, to: 3, label: 'the wider gap goes left' },
          note: 'sums to 16',
        }),
        motifIds: TEXT_JUSTIFICATION_MOTIFS,
      },
      {
        id: 'text-justification-last-line-tail',
        title: 'Padded Tail',
        trigger: 'The last line is left-justified',
        story:
          'Every line spans exactly sixteen: the packed lines pour their leftover units into their leftmost gaps, while the last line’s slack costs nothing and simply trails behind the words the running length admitted.',
        art: drawn({
          archetype: 'rail',
          // Dots stand in for spaces so each line reads as its full sixteen columns.
          caption: 'three lines, one width',
          values: [16, 16, 16],
          labels: ['This····is····an', 'example··of·text', 'justification.··'],
          marks: [2],
          band: { from: 2, to: 2, label: 'padding all at the end' },
          note: 'each line is 16',
        }),
        motifIds: TEXT_JUSTIFICATION_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-word-break'),
    eyebrow: 'Reachable prefixes light up',
    method: 'Prefix table · lit cut plus one whole word',
    accent: 'ice',
    requiredMotifIds: WORD_BREAK_MOTIFS,
    samples: [
      {
        id: 'word-break-seeded-empty',
        title: 'Seeded Empty',
        trigger: 'dp[0] is true by contract',
        story:
          'Seeded lit by contract, the empty prefix gives the first cut a solved left side, and every candidate word after a lit prefix is settled by one hash-set lookup.',
        art: drawn({
          archetype: 'rail',
          // s = "cars" with {"car","ca","rs"}: only dp[0] is lit before the loop runs.
          caption: 'the empty prefix starts lit',
          values: [1, 2, 3, 4, 5],
          labels: ['ε', 'c', 'ca', 'car', 'cars'],
          marks: [0],
          hollowMarks: [1, 2, 3, 4],
          cursors: [{ at: 0, label: 'seed', tone: 'write' }],
          band: { from: 0, to: 0, label: 'dp[0] is true by contract' },
          note: 'not an accident',
        }),
        motifIds: WORD_BREAK_MOTIFS,
      },
      {
        id: 'word-break-every-cut-tried',
        title: 'Every Cut',
        trigger: 'Greedy longest word strands the tail',
        story:
          'Cars needs every cut, not the longest: grabbing car first leaves s, which is no word, but the table also tries the lit ca, and ca followed by the word rs lights dp[4].',
        art: drawn({
          archetype: 'ladder',
          // dp[4] reads dp[2] + "rs"; the greedy "car" would strand "s".
          caption: 'every cut, not the longest',
          values: [0, 1, 2, 3, 4],
          labels: ['ε', 'c', 'ca', 'car', 'cars'],
          marks: [0, 2, 3],
          secondaryMarks: [2],
          focus: 4,
          cursors: [{ at: 4, label: 'dp[4]', tone: 'write' }],
          band: { label: 'a cut needs a lit left side' },
          note: 'ca + rs lights dp[4]',
        }),
        motifIds: WORD_BREAK_MOTIFS,
      },
      {
        id: 'word-break-bounded-reach',
        title: 'Bounded Reach',
        trigger: 'Look back only as far as the longest word',
        story:
          'No cut reaches further back than the longest dictionary word, so dp four asks only three hash-set questions and takes rs above the lit ca that the seeded empty prefix started.',
        art: drawn({
          archetype: 'window',
          // dp[4] takes the cut j = 2: dp[2] is lit and "rs" is a dictionary word.
          caption: 'bounded by the longest word',
          values: [1, 1, 1, 1],
          labels: ['c', 'a', 'r', 's'],
          motion: 'static',
          marks: [2, 3],
          cursors: [{ at: 2, label: 'cut at 2', tone: 'pivot' }],
          band: { from: 1, to: 3, label: 'no cut reaches back further' },
          note: 'dp[4] is lit',
        }),
        motifIds: WORD_BREAK_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
