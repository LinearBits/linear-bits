import { requireBacktrackShapeProblem } from '../problems/sceneBacktrackShapeProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const BACKTRACK_SHAPE_SCENE_ENTRIES_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
