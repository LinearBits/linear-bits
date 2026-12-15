import { requireBacktrackShapeProblem } from '../problems/sceneBacktrackShapeProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The choosing corridor, shape half: a cut in a string, a sign between two
 * digits, a step onto a tile. Every page here turns on what the *partial*
 * answer still owes — octets left to fill, the operand still held, the cells
 * still wearing chalk — because that is the only thing a branch can be pruned
 * against before it recurses.
 */

const RESTORE_IP_MOTIFS = [
  'choice-fork',
  'partial-path',
  'prune-gate',
] as const satisfies readonly SceneMotifId[];

const DECODE_NUMBERS_MOTIFS = [
  'choice-fork',
  'partial-path',
  'start-index',
] as const satisfies readonly SceneMotifId[];

const LETTER_COMBOS_MOTIFS = [
  'choice-fork',
  'partial-path',
  'row-by-row',
] as const satisfies readonly SceneMotifId[];

const STROBOGRAMMATIC_MOTIFS = [
  'choice-fork',
  'partial-path',
  'mirror-pair-read',
] as const satisfies readonly SceneMotifId[];

const ADD_OPERATORS_MOTIFS = [
  'choice-fork',
  'partial-path',
  'held-operand',
] as const satisfies readonly SceneMotifId[];

const WAYS_PARENS_MOTIFS = [
  'choice-fork',
  'split-at-last',
  'operator-node',
] as const satisfies readonly SceneMotifId[];

const NESTED_WEIGHT_MOTIFS = [
  'recursive-descent',
  'state-tuple',
  'subtree-return',
] as const satisfies readonly SceneMotifId[];

const MAX_CONCAT_MOTIFS = [
  'choice-fork',
  'letter-mask',
  'record-every-node',
] as const satisfies readonly SceneMotifId[];

const WORD_SEARCH_MOTIFS = [
  'board-scar',
  'undo-step',
  'prune-gate',
] as const satisfies readonly SceneMotifId[];

const WORD_SEARCH_TRIE_MOTIFS = [
  'trie-guided-walk',
  'board-scar',
  'prune-gate',
] as const satisfies readonly SceneMotifId[];

/** Cuts, signs and tiles: the branches that are shapes rather than orderings. */
export const BACKTRACK_SHAPE_SCENE_ENTRIES = [
  {
    problem: requireBacktrackShapeProblem('imp-40-restore-ip-addresses'),
    eyebrow: 'Three dots, four boxes',
    method: 'Segment cuts · every octet 0–255',
    accent: 'amber',
    requiredMotifIds: RESTORE_IP_MOTIFS,
    samples: [
      {
        id: 'restore-ip-cut-one-two-three',
        title: 'Cut One To Three',
        trigger: 'Cut 1, 2 or 3 · can the rest still fit?',
        story:
          'The first stop on 25525511135 forks three ways — 2, 25 and 255 — and the branch that takes only 2 leaves ten digits for the three octets still owed, one more than three octets of three digits can ever swallow, so however its later dots fall, that whole branch comes back empty.',
        art: drawn({
          archetype: 'rail',
          caption: 'three cuts at every stop',
          // The digits of 25525511135, one per cell.
          values: [2, 5, 5, 2, 5, 5, 1, 1, 1, 3, 5],
          labels: ['2', '5', '5', '2', '5', '5', '1', '1', '1', '3', '5'],
          // The three candidate first octets all start here.
          marks: [0, 1, 2],
          cursors: [
            { at: 0, label: 'start', tone: 'left', step: 1 },
            { at: 2, label: '255 fits', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'tries 2, 25, 255' },
          note: '8 digits, 3 octets left',
        }),
        motifIds: [...RESTORE_IP_MOTIFS, 'start-index'],
      },
      {
        id: 'restore-ip-one-dot-moves',
        title: 'One Dot Moves',
        trigger: 'Four boxes full and the string spent',
        story:
          'Both surviving addresses spend all eleven digits and both open with 255.255, so the whole search turns on one dot: slide it a single digit right and the pair 11 and 135 becomes 111 and 35, which is why the answer is two and not one.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'same head, different tail',
          values: [255, 255, 11, 135],
          labels: ['255', '255', '11', '135'],
          secondary: [255, 255, 111, 35],
          secondaryLabels: ['255', '255', '111', '35'],
          // The only two boxes that differ between the two answers.
          marks: [2, 3],
          secondaryMarks: [2, 3],
          cursors: [{ at: 3, label: 'digits spent', tone: 'write', step: 0 }],
          band: { from: 2, to: 3 },
          note: '2 addresses',
        }),
        motifIds: [...RESTORE_IP_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'restore-ip-zero-leads-nothing',
        title: 'Zero Leads Nothing',
        trigger: 'Leading zero, not zero',
        story:
          'The rule is not that an octet may not hold a zero but that a zero may lead only when it stands alone, so on 0000 each box takes the lone digit 0 and the string yields 0.0.0.0, while a gate that bars every segment starting with 0 answers nothing at all.',
        art: drawn({
          archetype: 'modes',
          caption: 'one segment, three verdicts',
          // 1 = a legal octet, 0 = rejected before the recursion.
          values: [1, 0, 0],
          labels: ['segment "0"', 'segment "00"', 'segment "000"'],
          marks: [0],
          focus: 0,
          secondaryLabels: ['add a digit', 'add a digit'],
          band: { label: 'length 1 is the exception: 0 is a whole octet' },
          note: '0000 → 1 address',
        }),
        motifIds: [...RESTORE_IP_MOTIFS, 'record-at-leaf'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-30-decode-numbers'),
    eyebrow: 'Keys that fit the prefix',
    method: 'Prefix DFS · one branch per matching key',
    accent: 'ice',
    requiredMotifIds: DECODE_NUMBERS_MOTIFS,
    samples: [
      {
        id: 'decode-numbers-two-keys-fit',
        title: 'Two Keys Fit',
        trigger: 'Which keys open at this position?',
        story:
          'At position 0 of 226 exactly two keys match the prefix, 2 and 22, so the corridor forks twice there and nothing longer is tried, since 226 sits past the last key the dictionary holds.',
        art: drawn({
          archetype: 'rail',
          caption: 'two keys open at 0',
          values: [2, 2, 6],
          labels: ['2', '2', '6'],
          // The cells the two matching keys cover.
          marks: [0, 1],
          cursors: [
            { at: 0, label: 'key 2', tone: 'left', step: 0 },
            { at: 1, label: 'key 22 ends', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 1, label: 'the dictionary stops at 26' },
          note: '226 opens nothing',
        }),
        motifIds: [...DECODE_NUMBERS_MOTIFS, 'prune-gate'],
      },
      {
        id: 'decode-numbers-three-readings',
        title: 'Three Readings',
        trigger: 'Write only when the string is spent',
        story:
          'Taking the key 2 first leaves 26, which forks again into 2 then 6 and into 26 whole, so bbf and bz both hang under that branch while vf hangs alone under 22 — three leaves, three decodings, and no partial path is ever written down.',
        art: drawn({
          archetype: 'tree',
          caption: 'one leaf, one decoding',
          // Each leaf is one finished decoding of 226.
          values: [1, 1, 1],
          labels: ['bbf', 'bz', 'vf'],
          secondaryLabels: ['took 2 → b, left 26', 'took 22 → v, left 6'],
          marks: [0, 1, 2],
          band: { label: '226' },
          note: '3 decodings',
        }),
        motifIds: [...DECODE_NUMBERS_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'decode-numbers-zero-has-no-key',
        title: 'Zero Has No Key',
        trigger: 'Segment starts with 0? Dead end',
        story:
          'Nothing in the dictionary spells 0, so at position 0 of 06 no key matches at all, the corridor dead-ends before a single letter is strung, and the count stays 0 — while 10 still reads as the one key j.',
        art: drawn({
          archetype: 'rail',
          caption: 'no key spells 0',
          values: [0, 6],
          labels: ['0', '6'],
          // The position that opens nothing, drawn as an empty slot.
          hollowMarks: [0],
          cursors: [{ at: 0, label: 'no key here', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: '06 decodes zero ways' },
          note: '10 still reads as j',
        }),
        motifIds: [...DECODE_NUMBERS_MOTIFS, 'absent-door', 'prune-gate'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-36-letter-combinations-of-a-phone-number'),
    eyebrow: 'One keypad level per digit',
    method: 'Level per digit · branch per letter',
    accent: 'amber',
    requiredMotifIds: LETTER_COMBOS_MOTIFS,
    samples: [
      {
        id: 'letter-combos-level-per-digit',
        title: 'Level Per Digit',
        trigger: 'Depth is the digit index',
        story:
          'The digits 23 give the corridor exactly two levels: level one hands out a, b and c from the 2 key, level two hangs d, e and f under each of them, and no path ever takes two letters from one level.',
        art: drawn({
          archetype: 'layers',
          caption: 'one level, one digit',
          // Depth of each node: the empty path, then the a/b/c level, then the nine words.
          values: [0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2],
          labels: ['ε', 'a', 'b', 'c', 'ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf'],
          // How many nodes stand on each level.
          secondary: [1, 3, 9],
          secondaryLabels: ['level 0', 'digit 2', 'digit 3'],
          marks: [4, 5, 6, 7, 8, 9, 10, 11, 12],
          band: { label: 'every path takes exactly one letter per level' },
          note: '3 × 3 = 9',
        }),
        motifIds: [...LETTER_COMBOS_MOTIFS, 'lettered-edge'],
      },
      {
        id: 'letter-combos-keypad-wall',
        title: 'Keypad Wall',
        trigger: 'The count is a product of cubbies',
        story:
          'The wall files abc under the 2 key and def under the 3 key, so the nine answers are simply one cubby crossed with the other, and each word is copied out only on arrival at depth two — the landing a is never reported.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the count is a product',
          values: [2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz'],
          // The two cubbies the input actually opens.
          marks: [0, 1],
          focus: 0,
          secondary: [9],
          secondaryLabels: ['combos'],
          band: { label: '3 letters × 3 letters, written only at depth 2' },
          note: '7 and 9 hold four',
        }),
        motifIds: [...LETTER_COMBOS_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'letter-combos-empty-dial',
        title: 'Empty Dial',
        trigger: 'No digits? Return nothing, not ""',
        story:
          'An empty dial has no level to enter, so the guard answers an empty list at once; without it the first call already sits at depth 0 = len(digits) and records the empty path as one combination. One level of 2 spells three words, one level of 7 spells four.',
        art: drawn({
          archetype: 'modes',
          caption: 'how many words each dial spells',
          values: [0, 3, 4],
          labels: ['digits ""', 'digits "2"', 'digits "7"'],
          marks: [0],
          focus: 0,
          secondaryLabels: ['one level', 'four letters'],
          band: { label: 'no digits means no word, not the empty word' },
          note: '"" → 0 combos',
        }),
        motifIds: [...LETTER_COMBOS_MOTIFS, 'prune-gate', 'record-at-leaf'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-33-strobogrammatic-number-ii'),
    eyebrow: 'Written from both rims',
    method: 'Outer pairs inward · middle only when odd',
    accent: 'ice',
    requiredMotifIds: STROBOGRAMMATIC_MOTIFS,
    samples: [
      {
        id: 'strobo-ii-both-rims-at-once',
        title: 'Both Rims At Once',
        trigger: 'One choice fills two slots',
        story:
          'For n = 3 one choice fills two slots at once — writing 6 at the left rim writes 9 at the right in the same breath — and the two heads then meet on the single middle slot, which may hold only 0, 1 or 8.',
        art: drawn({
          archetype: 'rail',
          caption: 'one pair, two slots',
          values: [6, 0, 9],
          labels: ['6', '?', '9'],
          marks: [0, 2],
          cursors: [
            { at: 0, label: 'left rim', tone: 'left', step: 1 },
            { at: 2, label: 'right rim', tone: 'right', step: -1 },
          ],
          band: { from: 1, to: 1, label: 'the middle takes 0, 1 or 8' },
          note: 'n = 3',
        }),
        motifIds: [...STROBOGRAMMATIC_MOTIFS, 'inward-squeeze', 'row-by-row'],
      },
      {
        id: 'strobo-ii-five-pair-doors',
        title: 'Five Pair Doors',
        trigger: 'Count the rim pairs, then the middles',
        story:
          'Five pair doors stand on the wall — 00, 11, 88, 69 and 96 — and the outermost level may open only four of them, so n = 3 answers 4 × 3 = 12 while n = 2 answers 4 and n = 1 answers 3.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'four rims, three middles',
          values: [0, 11, 88, 69, 96],
          labels: ['00', '11', '88', '69', '96'],
          // The four pairs the outermost level is allowed to use; the hand points at the first.
          marks: [1, 2, 3, 4],
          secondary: [4],
          secondaryLabels: ['legal at rim'],
          band: { label: '4 legal outer pairs × 3 middles' },
          note: 'n = 3 → 12',
        }),
        motifIds: [...STROBOGRAMMATIC_MOTIFS, 'record-at-leaf', 'prune-gate'],
      },
      {
        id: 'strobo-ii-zero-at-the-rim',
        title: 'Zero At The Rim',
        trigger: 'Inner 00 fine, outer 00 never',
        story:
          'The 00 door is legal at every inner level and barred at the rim, so n = 2 keeps 11, 88, 69 and 96 and answers four, while letting 00 through reports 00 as a two-digit number and answers five.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the rim drops one door',
          values: [0, 11, 88, 69, 96],
          labels: ['00', '11', '88', '69', '96'],
          secondary: [11, 88, 69, 96],
          secondaryLabels: ['11', '88', '69', '96'],
          marks: [1, 2, 3, 4],
          secondaryMarks: [0, 1, 2, 3],
          cursors: [{ at: 0, label: 'leading 0', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 0 },
          note: 'n = 2 → 4, not 5',
        }),
        motifIds: [...STROBOGRAMMATIC_MOTIFS, 'prune-gate', 'record-at-leaf'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-31-expression-add-operators'),
    eyebrow: 'Times breaks the tally',
    method: 'Split the operand · hold the last one',
    accent: 'amber',
    requiredMotifIds: ADD_OPERATORS_MOTIFS,
    samples: [
      {
        id: 'add-operators-undo-then-multiply',
        title: 'Undo Then Multiply',
        trigger: 'Times? Take the last term back',
        story:
          'Standing after 2+3 with cur at 5 and the held operand 3, the plus branch lands on 7 and the minus on 3, while the times branch first takes back the 3 it added and then adds 3 × 2, landing on exactly 8.',
        art: drawn({
          archetype: 'modes',
          caption: 'three signs, one held operand',
          // Where cur = 5 lands under each sign when the next operand is 2.
          values: [7, 3, 8],
          labels: ['+2 · prev 2', '−2 · prev −2', '×2 · prev 6'],
          marks: [2],
          focus: 2,
          band: { label: 'cur 5, prev 3 · × removes 3, then adds 3 × 2' },
          note: '2+3*2 = 8',
        }),
        motifIds: [...ADD_OPERATORS_MOTIFS, 'state-tuple'],
      },
      {
        id: 'add-operators-two-roads-to-six',
        title: 'Two Roads To Six',
        trigger: 'End of string and cur == target',
        story:
          'On 123 both roads keep their operands one digit wide, and 1+2+3 and 1×2×3 each land on 6 with the string spent — the times road only gets there by re-multiplying the term it held — so both are written down and 1+23, 12+3 and 12×3 are not.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'both roads reach 6',
          values: [1, 2, 3],
          labels: ['1', '+2', '+3'],
          secondary: [1, 2, 3],
          secondaryLabels: ['1', '×2', '×3'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 2, label: 'cur = 6', tone: 'write', step: 0 },
            { at: 2, label: 'cur = 6', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: '123, target 6 → 2',
        }),
        motifIds: [...ADD_OPERATORS_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'add-operators-zero-eats-the-rest',
        title: 'Zero Stands Alone',
        trigger: 'Operand starts with 0? Stop growing it',
        story:
          'On 105 the operand loop breaks the moment a segment starts with 0, so 05 never becomes an operand, and the two roads left to the target are 10−5 and 1×0+5, where the times branch takes back the held 1 before the 5 is added.',
        art: drawn({
          archetype: 'rail',
          caption: 'an operand may not lead with 0',
          values: [1, 0, 5],
          labels: ['1', '0', '5'],
          marks: [0],
          // The 0 is a legal operand alone but may never grow to 05.
          hollowMarks: [1],
          cursors: [{ at: 1, label: 'operand 05', tone: 'pivot', step: 0 }],
          band: { from: 1, to: 2, label: '05 is barred; a lone 0 is not' },
          note: '105, target 5 → 2',
        }),
        motifIds: [...ADD_OPERATORS_MOTIFS, 'prune-gate', 'start-index'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-39-different-ways-to-add-parentheses'),
    eyebrow: 'Every sign is a root',
    method: 'Split at each sign · cross the two sides',
    accent: 'ice',
    requiredMotifIds: WAYS_PARENS_MOTIFS,
    samples: [
      {
        id: 'ways-parens-sign-as-root',
        title: 'Sign As Root',
        trigger: 'Pick the outermost sign first',
        story:
          'Rooting at the first − cuts 2-1-1 into a bare 2 on the left and 1-1 on the right, each of which seals its own list first, [2] and [0], and the sign then combines them into the single value 2.',
        art: drawn({
          archetype: 'tree',
          caption: 'the sign splits the range',
          // What each side returns once it is sealed.
          values: [2, 0],
          labels: ['left → 2', 'right → 0'],
          secondaryLabels: ['2', '1-1'],
          marks: [0, 1],
          band: { label: '2-1-1 rooted at the first −' },
          note: '2 − 0 = 2',
        }),
        motifIds: [...WAYS_PARENS_MOTIFS, 'divide-halves'],
      },
      {
        id: 'ways-parens-five-values',
        title: 'Five Values',
        trigger: 'Cross every left with every right',
        story:
          '2*3-4*5 offers three signs to root at, and crossing every left value with every right value yields five results, two of them −10 from different trees, so the answer is a list of five values rather than a set of four.',
        art: drawn({
          archetype: 'rail',
          caption: 'every root, every pairing',
          values: [-34, -14, -10, -10, 10],
          labels: ['−34', '−14', '−10', '−10', '10'],
          // The twin results that a set would silently merge.
          marks: [2, 3],
          cursors: [{ at: 2, label: 'two trees', tone: 'read', step: 0 }],
          band: { from: 0, to: 4, label: 'five trees for 2*3-4*5, both −10s kept' },
          note: 'each sub-range solved once',
        }),
        motifIds: [...WAYS_PARENS_MOTIFS, 'duplicate-skip', 'count-not-best', 'memo-cache'],
      },
      {
        id: 'ways-parens-bare-number-base',
        title: 'Bare Number Base',
        trigger: 'No sign in the range? Return [n]',
        story:
          'The innermost frame holds the bare 1 and finds no sign to split on, so it must return [1]; returning an empty list instead makes every cross product above it empty too, and 2-1-1 answers [] where [2, 0] belongs.',
        art: drawn({
          archetype: 'layers',
          caption: 'the frame with no sign',
          // Characters left in the range each frame is asked about, one frame per layer.
          values: [5, 3, 1],
          labels: ['2-1-1', '1-1', '1'],
          secondary: [1, 1, 1],
          secondaryLabels: ['root', 'right', 'no sign'],
          marks: [0, 1],
          focus: 2,
          band: { label: 'the base case returns [1], never nothing' },
          note: '[] poisons every product above',
        }),
        motifIds: [...WAYS_PARENS_MOTIFS, 'call-stack-frames'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-38-nested-list-weight-sum'),
    eyebrow: 'Deeper costs more',
    method: 'DFS carries depth · integers pay value × depth',
    accent: 'amber',
    requiredMotifIds: NESTED_WEIGHT_MOTIFS,
    samples: [
      {
        id: 'nested-weight-depth-rides-down',
        title: 'Depth Rides Down',
        trigger: 'A list? Recurse at depth + 1',
        story:
          'In [[1,1],2,[1,1]] the bare 2 rides at depth 1 and pays 2, while each 1 sits one list deeper and pays 2 as well — one story down, a value counts twice — so the four 1s pay 8 and the total is 10.',
        art: drawn({
          archetype: 'layers',
          caption: 'the depth rides the call',
          values: [2, 1, 1, 1, 1],
          labels: ['2×1', '1×2', '1×2', '1×2', '1×2'],
          // How many integers sit on each storey.
          secondary: [1, 4],
          secondaryLabels: ['depth 1', 'depth 2'],
          marks: [1, 2, 3, 4],
          focus: 0,
          band: { label: '[[1,1],2,[1,1]] · an integer pays value × depth' },
          note: 'sum = 10',
        }),
        motifIds: [...NESTED_WEIGHT_MOTIFS, 'post-order-visit'],
      },
      {
        id: 'nested-weight-three-storey-census',
        title: 'Three Story Census',
        trigger: 'Story d? Each integer there pays × d',
        story:
          '[1,[4,[6]]] plants one column per story — 1 at depth 1, 4 at depth 2, 6 at depth 3 — so the columns stand at 1, 8 and 18, and the single deepest integer contributes more than everything above it in a sum of 27.',
        art: drawn({
          archetype: 'tally',
          caption: 'one column per story',
          // What each storey contributes: value × depth.
          values: [1, 8, 18],
          labels: ['1×1', '4×2', '6×3'],
          marks: [2],
          band: { from: 0, to: 2 },
          note: 'sum = 27',
        }),
        motifIds: [...NESTED_WEIGHT_MOTIFS, 'running-total'],
      },
      {
        id: 'nested-weight-root-starts-at-one',
        title: 'Root Starts At One',
        trigger: 'Outermost call is depth 1',
        story:
          'Calling the outermost list depth 0 instead of depth 1 silently erases every integer at the top: the 2 in [[1,1],2,[1,1]] pays nothing, the four 1s pay 1 each, and the frame hands back 4 where 10 is the answer.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'depth 0 erases the top story',
          values: [2, 1, 1, 1, 1],
          labels: ['2×1', '1×2', '1×2', '1×2', '1×2'],
          secondary: [2, 1, 1, 1, 1],
          secondaryLabels: ['2×0', '1×1', '1×1', '1×1', '1×1'],
          marks: [0],
          secondaryMarks: [0],
          cursors: [
            { at: 0, label: 'pays 2', tone: 'write', step: 0 },
            { at: 0, label: 'pays 0', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 0 },
          note: 'answers 4, not 10',
        }),
        motifIds: [...NESTED_WEIGHT_MOTIFS, 'call-stack-frames'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem(
      'imp-37-maximum-length-of-a-concatenated-string-with-uni',
    ),
    eyebrow: 'Twenty-six switches',
    method: 'Mask per word · include only when disjoint',
    accent: 'ice',
    requiredMotifIds: MAX_CONCAT_MOTIFS,
    samples: [
      {
        id: 'max-concat-take-or-skip',
        title: 'Take Or Skip',
        trigger: 'mask & used == 0? Then take it',
        story:
          'Each word is one row of switches, so taking un lights u and n and the branch that then takes ue collides on the u and dies, while un with iq and iq with ue both survive at four letters and ue alone is worth two.',
        art: drawn({
          archetype: 'tree',
          caption: 'each word: in or out',
          // Letters held by each surviving combination; 0 marks the collision.
          values: [4, 0, 4, 2],
          labels: ['un+iq = 4', 'un+ue ✗', 'iq+ue = 4', 'ue = 2'],
          secondaryLabels: ['take un', 'skip un'],
          marks: [0, 2],
          band: { label: '["un","iq","ue"]' },
          note: 'best = 4',
        }),
        motifIds: [...MAX_CONCAT_MOTIFS, 'take-or-skip', 'start-index'],
      },
      {
        id: 'max-concat-longest-clean-row',
        title: 'Score Every Node',
        trigger: 'Score at every node, not only at idx == n',
        story:
          'On ["ab","a"] the set ab can never grow — a clashes on its a — so that path stops at index 1 and never reaches the end of the list; scoring only when idx == n sees a alone and answers 1, while scoring at every node keeps ab at 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'popcount at every node',
          // The three nodes the loop visits: {}, then ab (stuck at idx 1), then a (idx 2 == n).
          values: [0, 2, 1],
          labels: ['{}', 'ab', 'a'],
          marks: [1],
          cursors: [{ at: 1, label: 'best = 2', tone: 'write', step: 0 }],
          band: { from: 2, to: 2, label: 'only a reaches idx == n' },
          note: '["ab","a"] → 2, not 1',
        }),
        motifIds: [...MAX_CONCAT_MOTIFS, 'running-best', 'bitmask-slot'],
      },
      {
        id: 'max-concat-dirty-word',
        title: 'Dirty Word',
        trigger: 'popcount < length? Drop the word',
        story:
          'Both letters of aa fold onto the same switch, so its mask has popcount 1 while the string has length 2; unless the word is dropped, aa rides along with bc and the search reports 3 by popcount or 4 by summed lengths, where the only clean answer is bc at 2.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two letters, one switch',
          values: [1, 1],
          labels: ['a', 'a'],
          secondary: [1],
          secondaryLabels: ['bit a'],
          // Both letters gate onto the single bit they share.
          marks: [0, 1],
          secondaryMarks: [0, 0],
          cursors: [
            { at: 0, label: 'length 2', tone: 'read', step: 0 },
            { at: 0, label: 'popcount 1', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: '["aa","bc"] → 2',
        }),
        motifIds: [...MAX_CONCAT_MOTIFS, 'prune-gate', 'bitmask-slot'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-44-word-search'),
    eyebrow: 'Chalk on, chalk off',
    method: 'Letter gate · mark, four ways, restore',
    accent: 'amber',
    requiredMotifIds: WORD_SEARCH_MOTIFS,
    samples: [
      {
        id: 'word-search-one-chalk-and-lift',
        title: 'Chalk And Lift',
        trigger: 'Stamp it, branch four, wipe it',
        story:
          'Four cells wear a chalk scar spelling ABCC, the walk stands on the second C and tests its four neighbors for E, and every scar lifts again as its call returns, so the board that comes back is the board that went in.',
        art: drawn({
          archetype: 'grid',
          caption: 'stamp, branch four, lift',
          // The ABCE / SFCS / ADEE board, mid-walk on ABCCED.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          labels: ['#', '#', '#', 'E', 'S', 'F', '#', 'S', 'A', 'D', 'E', 'E'],
          columns: 4,
          marks: [0, 1, 2, 6],
          // The four neighbours this frame will try for word[4].
          secondaryMarks: [2, 5, 7, 10],
          focus: 6,
          band: { label: 'ABCC is laid down; the next letter is E' },
          note: 'scars = the live path',
        }),
        motifIds: [...WORD_SEARCH_MOTIFS, 'choice-fork', 'partial-path', 'path-backtrack'],
      },
      {
        id: 'word-search-one-every-tile-starts',
        title: 'Every Tile Starts',
        trigger: 'Launch everywhere, quit on the first true',
        story:
          'Searching for ABCB, all twelve launches are tried in row-major order and ten of them die on the very first letter test, so only the A at the top left and the A at the bottom left ever recurse; ABCCED never gets that far, because the sweep stops at the first launch that returns true.',
        art: drawn({
          archetype: 'islands',
          caption: 'only an A can start',
          // 1 = a cell whose letter matches word[0]; 0 = a launch that dies at the gate.
          values: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
          labels: ['A', 'B', 'C', 'E', 'S', 'F', 'C', 'S', 'A', 'D', 'E', 'E'],
          columns: 4,
          marks: [0],
          secondaryMarks: [8],
          focus: 0,
          band: { label: '12 launches, 2 survive the first letter' },
          note: 'ABCCED stops at launch 1',
        }),
        motifIds: [...WORD_SEARCH_MOTIFS, 'choice-fork', 'grid-scan'],
      },
      {
        id: 'word-search-one-scars-left-behind',
        title: 'Scars Left Behind',
        trigger: 'Branch failed? Put the letter back',
        story:
          'The failed hunt for ABCB returned without lifting its chalk, so A, B and C along the top row and the A at the bottom left keep their scars, and the very next call, for ABCCED, finds no A left to start from and answers false for a word the board plainly spells.',
        art: drawn({
          archetype: 'grid',
          caption: 'a scar nobody lifted',
          // 0 = a cell still holding a sentinel from the branch that already failed.
          values: [0, 0, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1],
          labels: ['#', '#', '#', 'E', 'S', 'F', 'C', 'S', '#', 'D', 'E', 'E'],
          columns: 4,
          secondaryMarks: [1, 2],
          focus: 0,
          band: { label: 'ABCB failed and kept its sentinels' },
          note: 'ABCCED now answers false',
        }),
        motifIds: [...WORD_SEARCH_MOTIFS, 'board-restore', 'used-flags'],
      },
    ],
  },
  {
    problem: requireBacktrackShapeProblem('imp-45-word-search-ii'),
    eyebrow: 'The dictionary walks with you',
    method: 'Trie node per step · no child, no branch',
    accent: 'ice',
    requiredMotifIds: WORD_SEARCH_TRIE_MOTIFS,
    samples: [
      {
        id: 'word-search-two-only-real-doors',
        title: 'Only Real Doors',
        trigger: 'Neighbor is not a child? Do not step',
        story:
          'The walk carries a trie node rather than a word, so standing on the a at row 0 it holds the node oa, whose only child is t — the neighbors o and a are not doors at all, and three of the four steps are shut before they are tried.',
        art: drawn({
          archetype: 'trie',
          caption: 'the walk holds a node',
          // Depth of each node in the dictionary trie.
          values: [0, 1, 2, 3, 4, 1, 2, 3, 1],
          labels: ['', 'o', 'a', 't', 'h', 'e', 'a', 't', 'p'],
          secondary: [0, 0, 1, 2, 3, 0, 5, 6, 0],
          secondaryLabels: ['', 'o', 'oa', 'oat', 'oath', 'e', 'ea', 'eat', 'p'],
          // End-of-word rings.
          marks: [4, 7],
          focus: 2,
          band: { label: 'oath, eat and pea share one root' },
          note: 'no p on the board',
        }),
        motifIds: [...WORD_SEARCH_TRIE_MOTIFS, 'lettered-edge', 'absent-door', 'prefix-node'],
      },
      {
        id: 'word-search-two-ring-on-the-way',
        title: 'Ring On The Way',
        trigger: 'Node carries a word? Collect and walk on',
        story:
          'The path o, a, t, h across cells 0, 1, 5 and 9 lands on a node wearing the end-of-word ring, so oath is collected without the walk stopping, and eat is found on its own ride from e at 7 through a at 6 to t at 5.',
        art: drawn({
          archetype: 'grid',
          caption: 'the ring fires mid-walk',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
          labels: ['o', 'a', 'a', 'n', 'e', 't', 'a', 'e', 'i', 'h', 'k', 'r', 'i', 'f', 'l', 'v'],
          columns: 4,
          // The scarred cells spelling oath.
          marks: [0, 1, 5, 9],
          secondaryMarks: [5],
          focus: 9,
          band: { label: 'the node for oath carries the ring' },
          note: 'eat rides 7 → 6 → 5',
        }),
        motifIds: [...WORD_SEARCH_TRIE_MOTIFS, 'terminal-ring', 'record-every-node'],
      },
      {
        id: 'word-search-two-ring-cut-once',
        title: 'Ring Cut Once',
        trigger: 'Collected it? Cut the ring off the node',
        story:
          'Two different board paths, a at 1 into t at 5 and a at 6 into t at 5, land on the very same trie node, so a dictionary holding at collects it twice unless the ring is cut off the node the first time it fires.',
        art: drawn({
          archetype: 'rail',
          caption: 'one node, two paths',
          // The two board paths that spell the same word.
          values: [1, 6],
          labels: ['a(1) → t(5)', 'a(6) → t(5)'],
          marks: [0, 1],
          cursors: [
            { at: 0, label: 'rings', tone: 'write', step: 0 },
            { at: 1, label: 'rings again', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 1, label: 'the ring must fire at most once' },
          note: 'clear node.word on the first hit',
        }),
        motifIds: [...WORD_SEARCH_TRIE_MOTIFS, 'terminal-ring', 'duplicate-skip'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
