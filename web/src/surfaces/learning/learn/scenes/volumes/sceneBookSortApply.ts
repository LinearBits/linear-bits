import { requireSortApplyProblem } from '../problems/sceneSortApplyProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Sorting as the setup move. Nothing on these pages sorts for its own sake: the
 * order (or the tally, or the computed key) is bought so that the answer falls
 * out of one left-to-right read. The three families are the three things the
 * order buys — a monotone sum for a pair hunt, a prefix that dominates, and a
 * shelf of counts you can walk down.
 */

const THREE_SUM_MOTIFS = [
  'sort-then-scan',
  'fixed-plus-pair',
  'skip-equal-neighbours',
  'sorted-rails',
] as const satisfies readonly SceneMotifId[];

const WEAK_CHARACTERS_MOTIFS = [
  'sort-then-scan',
  'prefix-max-boundary',
  'derived-key',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const MAX_CHUNKS_MOTIFS = [
  'prefix-max-boundary',
  'monotonic-stack',
  'sort-then-scan',
] as const satisfies readonly SceneMotifId[];

const MIN_DELETIONS_MOTIFS = [
  'descending-tally',
  'frequency-ledger',
  'greedy-contribution',
] as const satisfies readonly SceneMotifId[];

const TOP_K_MOTIFS = [
  'bucket-by-count',
  'frequency-ledger',
  'count-as-index',
] as const satisfies readonly SceneMotifId[];

const EQUAL_SUM_MOTIFS = [
  'greedy-contribution',
  'largest-first',
  'descending-tally',
] as const satisfies readonly SceneMotifId[];

const POWER_VALUE_MOTIFS = [
  'derived-key',
  'memo-cache',
  'sort-then-scan',
] as const satisfies readonly SceneMotifId[];

/** Order first, read once: pin a value, dominate a prefix, or number the shelves by count. */
export const SORT_APPLY_SCENE_ENTRIES = [
  {
    problem: requireSortApplyProblem('three-sum-core'),
    eyebrow: 'Pin one, squeeze two',
    method: 'Sorted rail · one anchor, two walking ends',
    accent: 'amber',
    requiredMotifIds: THREE_SUM_MOTIFS,
    samples: [
      {
        id: 'three-sum-pin-the-anchor',
        title: 'Pin The Anchor',
        trigger: 'Fix nums[i] · hunt the pair behind it',
        story:
          'Sorting −1, 0, 1, 2, −1, −4 into −4, −1, −1, 0, 1, 2 pins the −1 at index 1 and drops l on the next −1 and r on the 2, so the hunt for a pair worth +1 never looks left of the anchor.',
        art: drawn({
          archetype: 'rail',
          caption: 'anchor, then the tail',
          values: [-4, -1, -1, 0, 1, 2],
          labels: ['-4', '-1', '-1', '0', '1', '2'],
          // The anchor is held; only the cells to its right are in play.
          marks: [1],
          cursors: [
            { at: 1, label: 'i', tone: 'pivot' },
            { at: 2, label: 'l', tone: 'left' },
            { at: 5, label: 'r', tone: 'right' },
          ],
          band: { from: 2, to: 5, label: 'the pair must make +1' },
          note: 'triplet -1,-1,2',
        }),
        motifIds: [...THREE_SUM_MOTIFS, 'pointer-penguins', 'inward-squeeze'],
      },
      {
        id: 'three-sum-guilty-side',
        title: 'Guilty Side',
        trigger: 'Sum too small? Only l is allowed to move',
        story:
          'Holding the −4 the pair owes +4, but −1 and 2 make only +1, so the small end is the guilty one and l alone steps right through −1, 0 and 1 until it meets r without any sum ever reaching four.',
        art: drawn({
          archetype: 'window',
          caption: 'squeeze the guilty side',
          values: [-4, -1, -1, 0, 1, 2],
          labels: ['-4', '-1', '-1', '0', '1', '2'],
          marks: [0],
          motion: 'inward',
          cursors: [
            { at: 1, label: 'l', tone: 'left' },
            // r is innocent while the sum stays under zero, so it does not travel here.
            { at: 5, label: 'r', tone: 'right', step: 0 },
          ],
          band: { from: 1, to: 5, label: 'owes +4, holds +1' },
          note: 'no triplet on -4',
        }),
        motifIds: [...THREE_SUM_MOTIFS, 'inward-squeeze', 'smaller-advances'],
      },
      {
        id: 'three-sum-twin-anchors',
        title: 'Twin Anchors',
        trigger: 'nums[i] equals nums[i−1]? Skip the hunt',
        story:
          'The second −1 at index 2 hunts for the same +1 pair again and finds −1, 0, 1 a second time, so three triplets are reported for a list that holds two, and the repair is one comparison against nums[i−1] rather than a set of emitted triples.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'three emitted, two distinct',
          // Top lane: what the unskipped anchor loop emits, in order.
          values: [1, 2, 3],
          labels: ['-1,-1,2', '-1,0,1', '-1,0,1'],
          // Bottom lane: the answer the problem actually wants.
          secondary: [1, 2],
          secondaryLabels: ['-1,-1,2', '-1,0,1'],
          // Both duplicate emissions gate onto one bottom slot.
          marks: [1, 2],
          secondaryMarks: [1, 1],
          cursors: [{ at: 2, label: 'i = 2 repeats i = 1', tone: 'pivot' }],
          band: { from: 1, to: 2 },
          note: 'answer is 2',
        }),
        motifIds: [...THREE_SUM_MOTIFS, 'distinct-prefix', 'pointer-penguins'],
      },
    ],
  },
  {
    problem: requireSortApplyProblem('prep-sorting-the-number-of-weak-characters-in-the-game'),
    eyebrow: 'Two keys, one sweep',
    method: 'Attack desc, defence asc · prefix max of defence',
    accent: 'ice',
    requiredMotifIds: WEAK_CHARACTERS_MOTIFS,
    samples: [
      {
        id: 'weak-chars-two-key-line-up',
        title: 'Two-Key Line-Up',
        trigger: 'Attack down · defence up on ties',
        story:
          'The roster [1,5], [10,4], [4,3] falls into attack order 10, 4, 1, so everything already passed hits at least as hard as the character being judged, and a tied attack is deliberately ordered by rising defence.',
        art: drawn({
          archetype: 'rail',
          caption: 'attack falls left to right',
          values: [10, 4, 1],
          labels: ['10|4', '4|3', '1|5'],
          marks: [0],
          cursors: [{ at: 0, label: 'strongest first', tone: 'left', step: 0 }],
          band: { from: 0, to: 2, label: 'attack 10 ≥ 4 ≥ 1' },
          note: 'attack|defence',
        }),
        motifIds: [...WEAK_CHARACTERS_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'weak-chars-running-shield',
        title: 'Running Shield',
        trigger: 'Defence under maxDef? That one is weak',
        story:
          'Sweeping the ordered defences 4, 3, 5 carries maxDef 4 into the middle character, whose defence 3 sits under it, so [4,3] is the single weak one while [1,5] survives by lifting the shield to 5.',
        art: drawn({
          archetype: 'ladder',
          caption: 'the shield only grows',
          values: [4, 3, 5],
          labels: ['4', '3', '5'],
          marks: [1],
          // The rung the running maximum arrives from.
          secondaryMarks: [0],
          focus: 1,
          cursors: [{ at: 1, label: '3 < 4', tone: 'write', step: 0 }],
          band: { label: 'maxDef = 4 arrives from the left' },
          note: '1 weak',
        }),
        motifIds: [...WEAK_CHARACTERS_MOTIFS, 'prefix-sweep', 'survivor-count'],
      },
      {
        id: 'weak-chars-tie-order-trap',
        title: 'Tie Order Trap',
        trigger: 'Equal attack must not judge itself',
        story:
          'Two characters with attack 3 and defences 3 and 1 stand in defence-descending order, so [3,3] loads maxDef 3 before [3,1] is read and [3,1] is counted weak, although nothing strictly outguns it on both axes.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'ties sorted the wrong way',
          // Top lane: defence descending on the tie — the broken order.
          values: [3, 1],
          labels: ['3|3', '3|1'],
          // Bottom lane: defence ascending on the tie — the correct order.
          secondary: [1, 3],
          secondaryLabels: ['3|1', '3|3'],
          marks: [1],
          secondaryMarks: [0],
          cursors: [
            { at: 1, label: 'called weak', tone: 'pivot' },
            { at: 0, label: 'safe', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: 'true answer 0',
        }),
        motifIds: [...WEAK_CHARACTERS_MOTIFS, 'skip-equal-neighbours', 'sorted-rails'],
      },
    ],
  },
  {
    problem: requireSortApplyProblem('prep-sorting-max-chunks-to-make-sorted-ii'),
    eyebrow: 'A pile of chunk maxima',
    method: 'Monotonic stack · a smaller value merges',
    accent: 'amber',
    requiredMotifIds: MAX_CHUNKS_MOTIFS,
    samples: [
      {
        id: 'max-chunks-swallowed-whole',
        title: 'Swallowed Whole',
        trigger: 'val < top? Merge, keep the bigger max',
        story:
          'Walking 2, 1, 3, 4, 4 the 1 is smaller than the chunk max 2, so that chunk pops and returns as a single 2 with the 1 folded inside, and the three values after it each open a chunk of their own.',
        art: drawn({
          archetype: 'stack',
          caption: 'the pile of chunk maxima',
          values: [2, 1, 3, 4, 4],
          // The plates the stack ends up holding, bottom to top.
          secondary: [2, 3, 4, 4],
          secondaryLabels: ['chunk maxes'],
          marks: [1],
          cursors: [{ at: 1, label: '1 merges back', tone: 'pivot' }],
          note: '4 chunks',
        }),
        motifIds: [...MAX_CHUNKS_MOTIFS, 'pop-closes', 'top-only-reach'],
      },
      {
        id: 'max-chunks-one-tall-lid',
        title: 'One Tall Lid',
        trigger: 'The stack height is the answer',
        story:
          'In 5, 4, 3, 2, 1 every new value is smaller than the lone chunk max 5, so each push pops straight back into it and the pile never grows past one plate — the whole array is a single chunk.',
        art: drawn({
          archetype: 'rail',
          caption: 'five values, one chunk',
          values: [5, 4, 3, 2, 1],
          labels: ['5', '4', '3', '2', '1'],
          marks: [0],
          cursors: [{ at: 0, label: 'chunk max 5', tone: 'pivot' }],
          band: { from: 0, to: 4, label: 'nothing right of 5 outranks it' },
          note: '1 chunk',
        }),
        motifIds: [...MAX_CHUNKS_MOTIFS, 'span-width', 'running-best'],
      },
      {
        id: 'max-chunks-equal-twins',
        title: 'Equal Twins',
        trigger: 'Pop on < only, never on <=',
        story:
          'The trailing 4 of 2, 1, 3, 4, 4 equals the plate already on the pile, and popping on equality merges two chunks that were already in order, so the height falls to 3 when the honest cut is 4.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'equality must not merge',
          // Top lane: the stack under `val < top`.
          values: [2, 3, 4, 4],
          labels: ['2', '3', '4', '4'],
          // Bottom lane: the stack under `val <= top`, one plate short.
          secondary: [2, 3, 4],
          secondaryLabels: ['2', '3', '4'],
          marks: [3],
          secondaryMarks: [2],
          cursors: [{ at: 3, label: 'popped by <=', tone: 'pivot' }],
          band: { from: 2, to: 3 },
          note: '3, not 4',
        }),
        motifIds: [...MAX_CHUNKS_MOTIFS, 'pop-closes', 'skip-equal-neighbours'],
      },
    ],
  },
  {
    problem: requireSortApplyProblem(
      'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
    ),
    eyebrow: 'Counts must all differ',
    method: 'Tally, sort descending · step each count down',
    accent: 'ice',
    requiredMotifIds: MIN_DELETIONS_MOTIFS,
    samples: [
      {
        id: 'min-deletions-tallest-first',
        title: 'Tallest First',
        trigger: 'Count the letters, line the tallies up',
        story:
          'The string aaabbbcc becomes the three tallies a 3, b 3 and c 2, and standing them tallest first is what guarantees the next free count always lies below the one just claimed.',
        art: drawn({
          archetype: 'tally',
          caption: 'three counts, one collision',
          values: [3, 3, 2],
          labels: ['a', 'b', 'c'],
          marks: [1],
          band: { from: 0, to: 2 },
          note: 'b collides with a',
        }),
        motifIds: [...MIN_DELETIONS_MOTIFS, 'census-key', 'spent-tally'],
      },
      {
        id: 'min-deletions-step-down',
        title: 'Step Down',
        trigger: 'Count taken? Drop one and pay one',
        story:
          'The second 3 finds its count claimed and steps down to 2 for one deletion, which then blocks c, so c steps from 2 to 1 for one more and aaabbbcc settles at 3, 2, 1 for two deletions.',
        art: drawn({
          archetype: 'ladder',
          caption: 'each step costs one letter',
          values: [3, 2, 1],
          labels: ['a 3', 'b 2', 'c 1'],
          marks: [0],
          // The claimed counts that pushed c down to 1.
          secondaryMarks: [0, 1],
          focus: 2,
          cursors: [
            { at: 1, label: '3 → 2', tone: 'write', step: -1 },
            { at: 2, label: '2 → 1', tone: 'write', step: -1 },
          ],
          band: { label: '2 deletions, both forced' },
          note: 'all counts distinct',
        }),
        motifIds: [...MIN_DELETIONS_MOTIFS, 'seen-set', 'spent-tally'],
      },
      {
        id: 'min-deletions-upward-slot',
        title: 'Upward Slot',
        trigger: 'Deleting can only lower a count',
        story:
          'Sending the blocked 3 up into the empty count 4 satisfies uniqueness on paper and charges nothing, so aaabbbcc reports 0 deletions — but no deletion has ever added a b, and the real cost is 2.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'no deletion adds a letter',
          // Top lane: the upward search, which invents a b that is not there.
          values: [3, 4, 2],
          labels: ['a 3', 'b 4', 'c 2'],
          // Bottom lane: the downward walk that actually pays.
          secondary: [3, 2, 1],
          secondaryLabels: ['a 3', 'b 2', 'c 1'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [{ at: 1, label: 'b never reaches 4', tone: 'pivot' }],
          band: { from: 1, to: 2 },
          note: 'says 0, costs 2',
        }),
        motifIds: [...MIN_DELETIONS_MOTIFS, 'seen-set', 'census-key'],
      },
    ],
  },
  {
    problem: requireSortApplyProblem('prep-sorting-top-k-frequent-elements'),
    eyebrow: 'Shelves numbered by count',
    method: 'Tally, then bucket sort · read the top shelf down',
    accent: 'amber',
    requiredMotifIds: TOP_K_MOTIFS,
    samples: [
      {
        id: 'top-k-census-first',
        title: 'Census First',
        trigger: 'One pass · every value earns a count',
        story:
          'The row 1, 1, 1, 2, 2, 3 is tallied in one pass into 1 three times, 2 twice and 3 once, and nothing has been compared yet — those counts are the only thing the rest of the method ever reads.',
        art: drawn({
          archetype: 'tally',
          caption: 'three ones, two twos, one three',
          values: [3, 2, 1],
          labels: ['1', '2', '3'],
          marks: [0],
          band: { from: 0, to: 2 },
          note: 'k = 2',
        }),
        motifIds: [...TOP_K_MOTIFS, 'seen-set', 'mode-crown'],
      },
      {
        id: 'top-k-shelf-walk',
        title: 'Shelf Walk',
        trigger: 'The count is the shelf number',
        story:
          'Seven shelves numbered 0 to 6 file the values by count — the value 1 sits on shelf 3, the value 2 on shelf 2, the value 3 on shelf 1 — and starting at shelf 6 and walking down hands back 1 then 2 before k runs out.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'shelf 3 holds the value 1',
          // One slot per possible count, 0 through n; an empty shelf draws hollow.
          values: [0, 1, 1, 1, 0, 0, 0],
          labels: ['', '3', '2', '1', '', '', ''],
          marks: [3, 2],
          focus: 3,
          secondary: [2],
          secondaryLabels: ['k left'],
          cursors: [{ at: 6, label: 'start at shelf 6', tone: 'right' }],
          band: { label: 'walk down, never compare counts' },
          note: 'answer 1, 2',
        }),
        motifIds: [...TOP_K_MOTIFS, 'index-buckets', 'largest-first'],
      },
      {
        id: 'top-k-wrong-direction',
        title: 'Wrong Direction',
        trigger: 'Upward hands back the rarest first',
        story:
          'Climbing from shelf 1 instead of walking down from the top takes the value 3 and then the value 2, so k = 2 over the row 1, 1, 1, 2, 2, 3 answers 3, 2 and the value 1 parked on shelf 3 never appears at all.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'down takes 1, up takes 3',
          // Top lane: shelves 0..3 read downward. Bottom lane: the same shelves read upward.
          values: [0, 1, 1, 1],
          labels: ['', '3', '2', '1'],
          secondary: [0, 1, 1, 1],
          secondaryLabels: ['', '3', '2', '1'],
          marks: [3, 2],
          secondaryMarks: [1, 2],
          cursors: [
            { at: 3, label: 'takes 1 first', tone: 'right' },
            { at: 1, label: 'takes 3 first', tone: 'left', lane: 'bottom' },
          ],
          band: { from: 1, to: 3 },
          note: '[3,2] is wrong',
        }),
        motifIds: [...TOP_K_MOTIFS, 'index-buckets', 'mode-crown'],
      },
    ],
  },
  {
    problem: requireSortApplyProblem(
      'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
    ),
    eyebrow: 'Close the gap cheaply',
    method: 'Feasibility gate · spend the biggest gain first',
    accent: 'ice',
    requiredMotifIds: EQUAL_SUM_MOTIFS,
    samples: [
      {
        id: 'equal-sum-impossible-gate',
        title: 'Impossible Gate',
        trigger: 'Ranges never meet? Answer −1 at once',
        story:
          'Seven ones can never sum below 7 and a lone 6 can never sum above 6, so the two reachable ranges miss each other entirely and the method answers −1 before a single gain is computed.',
        art: drawn({
          archetype: 'scale',
          caption: 'the two ranges miss',
          values: [7, 6],
          labels: ['min 7', 'max 6'],
          band: { label: 'no sum satisfies both' },
          note: 'answer -1',
        }),
        motifIds: [...EQUAL_SUM_MOTIFS, 'feasibility-test', 'running-total'],
      },
      {
        id: 'equal-sum-lever-shelf',
        title: 'Lever Shelf',
        trigger: 'Bucket each gain 1..5 · spend from 5',
        story:
          'The gap of 11 between the sums 21 and 10 meets a shelf holding three gains of +5, five of +4 and one each of +3, +2 and +1, and three pulls on the +5 bucket already carry 15 past the gap.',
        art: drawn({
          archetype: 'tally',
          caption: 'gain 5 pays the gap',
          values: [3, 5, 1, 1, 1],
          labels: ['+5', '+4', '+3', '+2', '+1'],
          marks: [0],
          band: { from: 0, to: 1 },
          note: 'gap 11, 3 ops',
        }),
        motifIds: [...EQUAL_SUM_MOTIFS, 'bucket-by-count', 'frequency-ledger'],
      },
      {
        id: 'equal-sum-in-order-waste',
        title: 'In-Order Waste',
        trigger: 'Sort the gains, do not walk the input',
        story:
          'Spending [1,2,3,4,5,6] left to right hands over the gains 0, 1, 2, 3, 4 and 5 and needs all six operations to clear 11, while the two arrays’ gains pooled and taken largest first put three fives down and finish in three.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'six pulls or three',
          // Top lane: nums1's gains in input order. Bottom lane: both arrays' gains pooled, largest first.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['+0', '+1', '+2', '+3', '+4', '+5'],
          secondary: [5, 5, 5, 4, 4, 4],
          secondaryLabels: ['+5', '+5', '+5', '+4', '+4', '+4'],
          marks: [1, 2, 3, 4, 5],
          secondaryMarks: [0, 1, 2],
          cursors: [
            { at: 5, label: '6 ops', tone: 'pivot' },
            { at: 2, label: '3 ops', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 5 },
          note: 'the +0 pull is wasted',
        }),
        motifIds: [...EQUAL_SUM_MOTIFS, 'bucket-by-count', 'running-total'],
      },
    ],
  },
  {
    problem: requireSortApplyProblem('prep-sorting-sort-integers-by-the-power-value'),
    eyebrow: 'A label you compute',
    method: 'Memoized Collatz key · sort by (power, value)',
    accent: 'amber',
    requiredMotifIds: POWER_VALUE_MOTIFS,
    samples: [
      {
        id: 'power-value-chain-to-one',
        title: 'Chain To One',
        trigger: 'Even halves, odd triples · count the steps',
        story:
          'Twelve halves to 6 and 3, climbs to 10, then runs through 5, 16, 8, 4 and 2 to reach 1 in nine steps; 13 runs 40, 20 into the same 10, so whichever of the two is labeled second stops at the cached 10 instead of walking the tail again.',
        art: drawn({
          archetype: 'rail',
          caption: 'nine steps down to one',
          values: [12, 6, 3, 10, 5, 16, 8, 4, 2, 1],
          labels: ['12', '6', '3', '10', '5', '16', '8', '4', '2', '1'],
          marks: [9],
          cursors: [
            { at: 0, label: 'power(12)', tone: 'left', step: 0 },
            { at: 9, label: 'stop at 1', tone: 'pivot' },
          ],
          band: { from: 3, to: 9, label: '13 reuses this tail' },
          note: 'power(12) = 9',
        }),
        motifIds: [...POWER_VALUE_MOTIFS, 'cycle-loop', 'running-total'],
      },
      {
        id: 'power-value-key-then-order',
        title: 'Key Then Order',
        trigger: 'Sort by (power, value) · read the k-th',
        story:
          'Powers 9, 9, 17 and 17 label 12, 13, 14 and 15, so the pair sharing power 9 leads the order with the smaller value in front, and the second element of that order is 13.',
        art: drawn({
          archetype: 'rail',
          caption: 'label first, then sort',
          values: [12, 13, 14, 15],
          labels: ['12·9', '13·9', '14·17', '15·17'],
          marks: [1],
          cursors: [{ at: 1, label: 'k = 2', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'power 9, tie by value' },
          note: 'answer 13',
        }),
        motifIds: [...POWER_VALUE_MOTIFS, 'kth-guard', 'sorted-rails'],
      },
      {
        id: 'power-value-untied-pair',
        title: 'Untied Pair',
        trigger: 'Equal power? The value breaks it',
        story:
          'A comparator reading power alone leaves 12 and 13 free to swap, and once 13 stands first the second element of lo = 12, hi = 15 comes back as 12 while the powers 9, 9, 17, 17 still look perfectly ordered.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'power alone does not order',
          // Top lane: (power, value). Bottom lane: power only, tie left to chance.
          values: [12, 13, 14, 15],
          labels: ['12 (9)', '13 (9)', '14 (17)', '15 (17)'],
          secondary: [13, 12, 15, 14],
          secondaryLabels: ['13 (9)', '12 (9)', '15 (17)', '14 (17)'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 1, label: 'k = 2 → 13', tone: 'pivot' },
            { at: 1, label: 'k = 2 → 12', tone: 'read', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: 'ties need the value',
        }),
        motifIds: [...POWER_VALUE_MOTIFS, 'kth-guard', 'skip-equal-neighbours'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
