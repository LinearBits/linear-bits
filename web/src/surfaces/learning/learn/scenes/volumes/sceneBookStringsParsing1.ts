import { requireStringProblemB } from '../problems/sceneStringProblemsB';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The typesetter's workshop: letters standing in a line, mirror pairs read
 * from both ends, a parser desk of flags each spendable once, runs opened and
 * closed as the letter changes, and a transform bench where the answer is
 * appended to a fresh buffer rather than edited in place. Every scene here is
 * a state the algorithm genuinely reaches on one small worked example —
 * "noon" punctuated, "cbbd", "abcb", "())((", "a)b(c", "1101", "aaabbc",
 * "2e-3", the flower/flow/flight column scan, the four-word prefix archive, a
 * sixteen-column measure, and "cars".
 *
 * Tokens are borrowed from other volumes only where the picture is honestly
 * the same one: an interval table really is filled width-first, unclosed
 * openers really do stack innermost on top, a carry really is a debt owed to
 * the next position, and a trie node really is the prefix consumed so far.
 */

const VALID_PALINDROME_MOTIFS = [
  'mirror-pair-read',
  'skipped-noise',
  'inward-squeeze',
] as const satisfies readonly SceneMotifId[];

const LONGEST_PALINDROMIC_SUBSTRING_MOTIFS = [
  'twin-centres',
  'mirror-pair-read',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const MIN_INSERTIONS_MOTIFS = [
  'width-first-fill',
  'matching-guards',
  'neighbour-choice',
] as const satisfies readonly SceneMotifId[];

const MIN_ADD_PARENTHESES_MOTIFS = [
  'pending-openers',
  'empty-stack-guard',
  'unrepairable-defect',
] as const satisfies readonly SceneMotifId[];

const MIN_REMOVE_PARENTHESES_MOTIFS = [
  'pending-openers',
  'drain-at-end',
  'original-index-frame',
  'rebuilt-output',
] as const satisfies readonly SceneMotifId[];

const BINARY_STEPS_MOTIFS = [
  'reverse-scan',
  'carry-owed',
  'trailing-carry-cost',
] as const satisfies readonly SceneMotifId[];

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

/** Strings: the mirror hall, the parser desk, and the prefix archive. */
export const STRING_SCENE_ENTRIES_PARSING1 = [
  {
    problem: requireStringProblemB('valid-palindrome-core'),
    eyebrow: 'Mirror from both ends',
    method: 'Two pointers · skip junk, fold case',
    accent: 'amber',
    requiredMotifIds: VALID_PALINDROME_MOTIFS,
    samples: [
      {
        id: 'valid-palindrome-core-junk-skipped',
        title: 'Junk Skipped',
        trigger: 'Non-alphanumerics are stepped over',
        story:
          'The inward arrows close from both ends, and the left one steps over the comma without ever comparing it, because only mirror pairs of letters and digits are read against each other for the verdict.',
        art: drawn({
          archetype: 'rail',
          // "N,o oN" after the first match: l = 1 sits on the comma, r = 4 on the o.
          caption: 'punctuation is not content',
          values: [1, 2, 3, 4, 5, 6],
          labels: ['N', ',', 'o', ' ', 'o', 'N'],
          marks: [0, 5],
          hollowMarks: [1, 3],
          cursors: [
            { at: 1, label: 'l skips ,', tone: 'left' },
            { at: 4, label: 'r', tone: 'right' },
          ],
          band: { from: 1, to: 4, label: 'still undecided' },
          note: 'N and N matched',
        }),
        motifIds: VALID_PALINDROME_MOTIFS,
      },
      {
        id: 'valid-palindrome-core-folded-pair',
        title: 'Folded Pair',
        trigger: 'Compare folded, never rewrite',
        story:
          'Symmetric positions are read, never swapped: the inward arrows fold a against A at comparison time, the comma left in the middle is never compared, and both mirror pairs match with the input left exactly as it was.',
        art: drawn({
          archetype: 'twin-lanes',
          // "aB,bA": both mirror pairs (0,4) and (1,3) are genuinely compared.
          caption: 'case folds at compare time',
          values: [1, 2, 3, 4, 5],
          labels: ['a', 'B', ',', 'b', 'A'],
          secondary: [1, 2, 3, 4, 5],
          secondaryLabels: ['a', 'b', '·', 'b', 'a'],
          marks: [0, 1],
          secondaryMarks: [4, 3],
          cursors: [
            { at: 0, label: 'l', tone: 'left' },
            { at: 4, label: 'r', tone: 'right' },
          ],
          band: { from: 0, to: 4 },
          note: 'a equals A',
        }),
        motifIds: VALID_PALINDROME_MOTIFS,
      },
      {
        id: 'valid-palindrome-core-digits-count',
        title: 'Digits Count',
        trigger: 'Digits are content, not punctuation',
        story:
          'The inward arrows have closed onto one mirror pair with no junk left to step over: zero and P are content, so they are read against each other, they disagree, and the verdict is false.',
        art: drawn({
          archetype: 'rail',
          caption: 'a digit never folds away',
          values: [1, 2],
          labels: ['0', 'P'],
          marks: [0, 1],
          cursors: [
            { at: 0, label: 'l', tone: 'left' },
            { at: 1, label: 'r', tone: 'right' },
          ],
          band: { from: 0, to: 1, label: '0 is not p' },
          note: 'answer false',
        }),
        motifIds: VALID_PALINDROME_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-longest-palindromic-substring'),
    eyebrow: 'Grow from every center',
    method: 'Center expansion · 2n − 1 centers',
    accent: 'ice',
    requiredMotifIds: LONGEST_PALINDROMIC_SUBSTRING_MOTIFS,
    samples: [
      {
        id: 'longest-palindromic-substring-odd-centre',
        title: 'Odd Center',
        trigger: 'One character is the center',
        story:
          'Both center kinds must be tried, so the odd center at index one widens only while the symmetric pair around it reads equal; c and b disagree at once, and the best span so far stays one.',
        art: drawn({
          archetype: 'rail',
          // "cbbd", expand(1, 1): s[0] = c against s[2] = b fails at once, and the
          // seam centre that finds "bb" is only reached on the next expansion.
          caption: 'the character center',
          values: [1, 2, 3, 4],
          labels: ['c', 'b', 'b', 'd'],
          marks: [1],
          cursors: [{ at: 1, label: 'center i = 1', tone: 'pivot' }],
          band: { from: 1, to: 1, label: 'odd center spans 1' },
          note: 'best still 1',
        }),
        motifIds: LONGEST_PALINDROMIC_SUBSTRING_MOTIFS,
      },
      {
        id: 'longest-palindromic-substring-seam-centre',
        title: 'Seam Center',
        trigger: 'The answer straddles a seam',
        story:
          'The seam between the two b characters is an even center no odd center can reach: the first symmetric pair reads equal, then c and d disagree, and the best span so far becomes two.',
        art: drawn({
          archetype: 'window',
          // expand(1, 2): the loop exits with l = 0 and r = 3, so the span is r − l − 1 = 2.
          caption: 'the even center wins here',
          values: [1, 1, 1, 1],
          labels: ['c', 'b', 'b', 'd'],
          motion: 'static',
          marks: [1, 2],
          cursors: [
            { at: 0, label: 'l = 0', tone: 'left', step: -1 },
            { at: 3, label: 'r = 3', tone: 'right', step: 1 },
          ],
          band: { from: 1, to: 2, label: 'kept: r − l − 1 = 2' },
          note: 'start = l + 1',
        }),
        motifIds: LONGEST_PALINDROMIC_SUBSTRING_MOTIFS,
      },
      {
        id: 'longest-palindromic-substring-seven-centres',
        title: 'Seven Centers',
        trigger: '2n − 1 centers, one winner',
        story:
          'All seven centers — every character and every seam between two — widen while the symmetric pair they read stays equal, so the two mismatched seams stall at zero and the best-so-far span keeps the winner reaching two.',
        art: drawn({
          archetype: 'skyline',
          // Span found at each of the 2n − 1 centres of "cbbd".
          caption: 'every character, every seam',
          values: [1, 0, 1, 2, 1, 0, 1],
          labels: ['c', 'c|b', 'b', 'b|b', 'b', 'b|d', 'd'],
          marks: [3],
          bandFit: 'enclose',
          band: { from: 3, to: 3, label: 'best so far 2' },
          note: '2n − 1 = 7',
        }),
        motifIds: LONGEST_PALINDROMIC_SUBSTRING_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-min-insertions-to-form-palin'),
    eyebrow: 'Longest palindromic subsequence',
    method: 'Interval table · answer is n − dp[0][n−1]',
    accent: 'amber',
    requiredMotifIds: MIN_INSERTIONS_MOTIFS,
    samples: [
      {
        id: 'min-insertions-palin-diagonal-seeds',
        title: 'Diagonal Seeds',
        trigger: 'Every single character seeds a 1',
        story:
          'Single characters are sealed as ones before any wider range is filled, so when a and b disagree the cell takes its stronger neighbor, and only agreeing ends ever add two.',
        art: drawn({
          archetype: 'loom',
          // "abcb": dp[l][r] with only the l = r diagonal written so far.
          caption: 'seed the diagonal first',
          values: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
          columns: 4,
          labels: ['a', 'b', 'c', 'b', 'a', 'b', 'c', 'b', 'a', 'b', 'c', 'b', 'a', 'b', 'c', 'b'],
          secondaryLabels: ['a', 'b', 'c', 'b'],
          marks: [0, 5, 10, 15],
          band: { label: 'dp[i][i] = 1 before any wider range' },
          note: 'width grows outward',
        }),
        motifIds: [...MIN_INSERTIONS_MOTIFS, 'seed-cells'],
      },
      {
        id: 'min-insertions-palin-ends-agree',
        title: 'Ends Agree',
        trigger: 'Equal ends add two to the interior',
        story:
          'Shorter ranges are already sealed when b meets b at both ends, so the interior alone decides and dp reaches three, not the stronger neighbor a mismatch would have taken.',
        art: drawn({
          archetype: 'interval',
          // dp[1][3] over "bcb": s[1] == s[3], so it is dp[2][2] + 2 = 3.
          caption: 'both ends agree here',
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'b'],
          marks: [1, 3],
          cursors: [
            { at: 1, label: 'l = 1', tone: 'left' },
            { at: 3, label: 'r = 3', tone: 'right' },
          ],
          band: { from: 1, to: 3, label: 'dp[2][2] + 2 = 3' },
          note: 'interior decides',
        }),
        motifIds: MIN_INSERTIONS_MOTIFS,
      },
      {
        id: 'min-insertions-palin-one-mirror-each',
        title: 'One Mirror',
        trigger: 'Every leftover character needs a twin',
        story:
          'The widest range is filled last, and because a and b disagree it can only inherit its stronger neighbor, the three of bcb, so the single leftover a needs one mirror.',
        art: drawn({
          archetype: 'rail',
          // dp[0][3]: s[0] = a ≠ s[3] = b, so it takes max(dp[1][3], dp[0][2]) =
          // max(3, 1) = 3, and the answer is 4 − 3 = 1 insertion.
          caption: 'one mirror per leftover',
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'b'],
          marks: [1, 2, 3],
          hollowMarks: [0],
          band: { from: 1, to: 3, label: 'longest palindromic subsequence' },
          note: 'answer 4 − 3',
        }),
        motifIds: MIN_INSERTIONS_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-minimum-add-to-make-parentheses-valid'),
    eyebrow: 'Two independent defects',
    method: 'Two counters · stray closers never cancel',
    accent: 'ice',
    requiredMotifIds: MIN_ADD_PARENTHESES_MOTIFS,
    samples: [
      {
        id: 'min-add-parentheses-guarded-decrement',
        title: 'Guarded Decrement',
        trigger: 'A closer with nothing to close',
        story:
          'The guard looks before it decrements and finds no unclosed opener waiting, so this closer is a defect nothing later in the scan can undo, and it is charged to the closer counter at once.',
        art: drawn({
          archetype: 'rail',
          // "())((" at i = 2: the pair at 0 and 1 has resolved, so open is 0.
          caption: 'no opener to spend',
          values: [1, 2, 3, 4, 5],
          labels: ['(', ')', ')', '(', '('],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'open is 0', tone: 'pivot' }],
          band: { from: 2, to: 2, label: 'close counter takes it' },
          note: 'unfixable now',
        }),
        motifIds: MIN_ADD_PARENTHESES_MOTIFS,
      },
      {
        id: 'min-add-parentheses-two-tallies',
        title: 'Two Tallies',
        trigger: 'Add the counters, never subtract',
        story:
          'Two counts stand when the scan ends: two openers still unclosed, and the one orphan closer the guard refused to pair and nothing afterwards could undo, so the answer is their sum rather than their difference.',
        art: drawn({
          archetype: 'tally',
          // Final counters for "())((": open = 2, close = 1, answer 3.
          caption: 'two counters, one sum',
          values: [2, 1],
          labels: ['open', 'close'],
          marks: [0, 1],
          band: { from: 0, to: 1 },
          note: 'answer 3',
        }),
        motifIds: MIN_ADD_PARENTHESES_MOTIFS,
      },
      {
        id: 'min-add-parentheses-openers-standing',
        title: 'Openers Standing',
        trigger: 'Scan ends with openers unmatched',
        story:
          'The scan ends with two openers still unclosed, innermost on top and each still needing a closer, while the one closer the empty-stack guard refused stays a defect no later character could undo.',
        art: drawn({
          archetype: 'rail',
          // The two trailing "(" of "())((" are never matched.
          caption: 'two openers still standing',
          values: [1, 2],
          labels: ['(', '('],
          marks: [1],
          cursors: [{ at: 1, label: 'scan ends', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'unclosed' },
          note: 'open 2, close 1',
        }),
        motifIds: MIN_ADD_PARENTHESES_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-minimum-remove-to-make-valid-parentheses'),
    eyebrow: 'Mark, then rebuild',
    method: 'Index stack · sentinel, then one rebuild',
    accent: 'amber',
    requiredMotifIds: MIN_REMOVE_PARENTHESES_MOTIFS,
    samples: [
      {
        id: 'min-remove-parentheses-orphan-closer',
        title: 'Orphan Closer',
        trigger: 'Empty stack means delete this one',
        story:
          'Nothing is stacked yet, so this closer joins no unclosed opener: its position in the untouched input is recorded rather than cut, and any openers still unclosed wait for the end-of-input drain instead.',
        art: drawn({
          archetype: 'rail',
          // "a)b(c" at i = 1: the stack is empty, so index 1 is sentineled.
          caption: 'a closer with no opener',
          values: [1, 2, 3, 4, 5],
          labels: ['a', ')', 'b', '(', 'c'],
          hollowMarks: [1],
          cursors: [{ at: 1, label: 'stack empty', tone: 'pivot' }],
          band: { from: 1, to: 1, label: 'sentinel, not a deletion' },
          note: 'marked at once',
        }),
        motifIds: [...MIN_REMOVE_PARENTHESES_MOTIFS, 'empty-stack-guard'],
      },
      {
        id: 'min-remove-parentheses-index-tickets',
        title: 'Recorded Positions',
        trigger: 'The stack files positions',
        story:
          'The stack files position three rather than the character standing there, so that still-unclosed opener can be named in the untouched input when the end-of-input drain hands back what is left, and the fresh output simply never appends it.',
        art: drawn({
          archetype: 'cubbies',
          // After the scan of "a)b(c": the stack holds index 3 alone.
          caption: 'the stack files index three',
          values: [1, 2, 3, 4, 5],
          labels: ['a', ')', 'b', '(', 'c'],
          secondary: [3],
          secondaryLabels: ['index stacked'],
          marks: [3],
          focus: 3,
          band: { label: 'positions, not characters' },
          note: 'one opener left',
        }),
        motifIds: MIN_REMOVE_PARENTHESES_MOTIFS,
      },
      {
        id: 'min-remove-parentheses-rebuilt-fresh',
        title: 'Rebuilt Fresh',
        trigger: 'One final pass skips the sentinels',
        story:
          'Both defects were named by their positions in the untouched input — the orphan closer, and the opener still unclosed when the end-of-input drain ran — so a, b and c are appended to a fresh buffer and nothing is ever cut out in place.',
        art: drawn({
          archetype: 'rail',
          caption: 'the output is rebuilt',
          values: [1, 2, 3],
          labels: ['a', 'b', 'c'],
          marks: [0, 1, 2],
          band: { from: 0, to: 2, label: 'built fresh, sentinels skipped' },
          note: 'answer abc',
        }),
        motifIds: MIN_REMOVE_PARENTHESES_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB(
      'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
    ),
    eyebrow: 'Odd costs two',
    method: 'Right-to-left walk · carry rides along',
    accent: 'ice',
    requiredMotifIds: BINARY_STEPS_MOTIFS,
    samples: [
      {
        id: 'binary-steps-carry-makes-it-odd',
        title: 'Carry Decides',
        trigger: 'A zero with a carry is odd',
        story:
          'The right-to-left walk reaches a zero, but the carry still owed by the previous addition rides into it and makes it odd, so this bit is charged two steps and the debt travels on towards the front.',
        art: drawn({
          archetype: 'rail',
          // "1101" at i = 2: digit 0 + carry 1 = 1, so this bit costs two steps.
          caption: 'a zero can be odd',
          values: [1, 2, 3, 4],
          labels: ['1', '1', '0', '1'],
          marks: [2],
          hollowMarks: [0],
          cursors: [{ at: 2, label: '0 + carry', tone: 'right' }],
          band: { from: 1, to: 3, label: 'walked right to left' },
          note: 'odd: two steps',
        }),
        motifIds: BINARY_STEPS_MOTIFS,
      },
      {
        id: 'binary-steps-two-or-one',
        title: 'Two Or One',
        trigger: 'Odd pays two, even pays one',
        story:
          'Each bit the right-to-left walk retires costs two steps when odd and one when even, while the carry still owed rides on to the next position, where it will finally buy one last step at the front.',
        art: drawn({
          archetype: 'tally',
          // "1101": i = 3 odd (2), i = 2 odd with carry (2), i = 1 even (1).
          caption: 'odd pays two, even one',
          values: [2, 2, 1],
          labels: ['i3 odd', 'i2 odd', 'i1 even'],
          marks: [0, 1],
          band: { from: 0, to: 2 },
          note: 'five so far',
        }),
        motifIds: BINARY_STEPS_MOTIFS,
      },
      {
        id: 'binary-steps-leading-one-pays',
        title: 'Leading One',
        trigger: 'A carry reaching index 0 costs 1',
        story:
          'The right-to-left walk stops before the leading one, so the carry still owed to that bit turns it into ten, and that debt standing at the end buys exactly one last step: six.',
        art: drawn({
          archetype: 'rail',
          caption: 'the carry reaches the front',
          values: [1, 2],
          labels: ['1', '0'],
          marks: [0],
          cursors: [{ at: 0, label: 'carry lands', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'the leading 1 becomes 10' },
          note: 'total 6',
        }),
        motifIds: BINARY_STEPS_MOTIFS,
      },
    ],
  },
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
