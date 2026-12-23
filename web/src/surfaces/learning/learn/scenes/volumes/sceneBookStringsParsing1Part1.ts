import { requireStringProblemB } from '../problems/sceneStringProblemsB';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const STRING_SCENE_ENTRIES_PARSING1_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
