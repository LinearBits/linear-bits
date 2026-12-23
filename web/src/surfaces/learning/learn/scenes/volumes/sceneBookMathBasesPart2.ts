import { ROMAN_NUMERAL_SUBTRACTIVE_STORY } from '@/content/romanNumeralPitfall';
import { requireMathBasesProblem } from '../problems/sceneMathBasesProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const BASE_26_MOTIFS = [
  'bijective-base',
  'digit-peel',
  'radix-place',
] as const satisfies readonly SceneMotifId[];

const ATOI_MOTIFS = [
  'overflow-guard',
  'digit-grow',
  'named-modes',
] as const satisfies readonly SceneMotifId[];

const CALCULATOR_MOTIFS = [
  'top-only-reach',
  'carried-sign',
  'drain-at-end',
] as const satisfies readonly SceneMotifId[];

const ROMAN_MOTIFS = [
  'greedy-symbol-table',
  'largest-first',
  'rebuilt-output',
] as const satisfies readonly SceneMotifId[];

const ENGLISH_WORDS_MOTIFS = [
  'chunk-by-thousand',
  'radix-place',
  'rebuilt-output',
] as const satisfies readonly SceneMotifId[];

export const MATH_BASES_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireMathBasesProblem('prep-math-base-26-encoding'),
    eyebrow: 'An alphabet with no zero',
    method: 'Bijective base · decrement before every mod',
    accent: 'ice',
    requiredMotifIds: BASE_26_MOTIFS,
    samples: [
      {
        id: 'base26-shelf-with-no-zero',
        title: 'Shelf With No Zero',
        trigger: 'Digits are 1..26, so shift down first',
        story:
          'The column shelf runs A = 1 through Z = 26 with no slot standing for zero, so column 26 must land on Z, and only the decrement before the mod turns 26 into the index 25 that Z sits at.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'a shelf with no zero',
          values: [1, 2, 3, 24, 25, 26],
          labels: ['A 1', 'B 2', 'C 3', 'X 24', 'Y 25', 'Z 26'],
          marks: [5],
          focus: 5,
          secondary: [26],
          secondaryLabels: ['n = 26'],
          band: { label: 'digits run 1 to 26, never 0' },
          note: '26 → Z',
        }),
        motifIds: [...BASE_26_MOTIFS, 'letter-shelf'],
      },
      {
        id: 'base26-letters-are-digits',
        title: 'Letters Are Digits',
        trigger: 'Read it back · Z is worth 26',
        story:
          'Read back, ZY is a Z worth 26 in the twenty-sixes column plus a Y worth 25 in the ones column, which is 676 + 25 = 701, so the letters really are digits whose values start at one.',
        art: drawn({
          archetype: 'rail',
          caption: 'letters are digits',
          values: [26, 25],
          labels: ['Z = 26', 'Y = 25'],
          marks: [0, 1],
          cursors: [
            { at: 0, label: '× 26', tone: 'pivot' },
            { at: 1, label: '× 1', tone: 'pivot' },
          ],
          band: { from: 0, to: 1, label: '26 × 26 + 25 = 701' },
          note: 'ZY = 701',
        }),
        motifIds: [...BASE_26_MOTIFS, 'right-to-left'],
      },
      {
        id: 'base26-three-letters-or-two',
        title: 'Three Letters Or Two',
        trigger: 'No n--? A phantom column appears',
        story:
          'Without the n-- the peel of 701 drops 25, 0 and 1 and spells BAZ across three columns, while the decremented peel drops 24 and 25, stops after two, and spells ZY.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'three letters, or two',
          // Top: plain base-26 peel of 701 in arrival order, so the reverse spells BAZ.
          values: [25, 0, 1],
          labels: ['Z', 'A', 'B'],
          // Bottom: the bijective peel, which runs out one column earlier.
          secondary: [24, 25],
          secondaryLabels: ['Y', 'Z'],
          marks: [0],
          secondaryMarks: [1],
          cursors: [{ at: 1, label: 'stops here', tone: 'pivot', lane: 'bottom' }],
          band: { from: 0, to: 2 },
          note: 'BAZ vs ZY',
        }),
        motifIds: [...BASE_26_MOTIFS, 'rebuilt-output', 'right-to-left'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-convert-string-to-integer'),
    eyebrow: 'Clamp before the wrap',
    method: 'Three phases · guard in front of the multiply',
    accent: 'amber',
    requiredMotifIds: ATOI_MOTIFS,
    samples: [
      {
        id: 'atoi-three-phases',
        title: 'Three Phases',
        trigger: 'Spaces, then one sign, then digits',
        story:
          'Parsing the string "   -042" the walk eats three spaces, then exactly one minus, then the three digits 0, 4 and 2, and the accumulator climbs 0, 4, 42 before the stored sign flips it to −42.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'three phases, one pass',
          // Top lane: the characters of "   -042", spaces drawn as ␣.
          values: [0, 0, 0, 0, 0, 4, 2],
          labels: ['␣', '␣', '␣', '−', '0', '4', '2'],
          // Bottom lane: the phase each character falls in, then the accumulator.
          secondary: [0, 0, 0, 0, 0, 4, 42],
          secondaryLabels: ['skip', 'skip', 'skip', 'sign', '0', '4', '42'],
          // The one sign read, and the last digit, where the stored sign is applied.
          marks: [3, 6],
          secondaryMarks: [3, 6],
          cursors: [{ at: 6, label: '× −1 → −42', tone: 'write', lane: 'bottom', step: 0 }],
          // One left-to-right pass; no phase is ever revisited.
          band: { from: 0, to: 6 },
          note: 'no phase repeats',
        }),
        motifIds: [...ATOI_MOTIFS, 'carried-sign', 'skipped-noise'],
      },
      {
        id: 'atoi-weigh-before-multiply',
        title: 'Weigh Before Multiply',
        trigger: 'Would × 10 overflow? Then clamp now',
        story:
          'Consuming 91283472332 the accumulator reaches 912834723 with the digit 3 still to come, and that already outweighs (2147483647 − 3) / 10 = 214748364, so the walk clamps to 2147483647 and never performs the multiply.',
        art: drawn({
          archetype: 'scale',
          caption: 'weigh it before you multiply',
          values: [9, 2],
          labels: ['912834723', '214748364'],
          band: { label: 'result > (MAX − 3) / 10' },
          note: 'clamps to 2147483647',
        }),
        motifIds: [...ATOI_MOTIFS, 'radix-place'],
      },
      {
        id: 'atoi-first-non-digit-ends-it',
        title: 'First Non-Digit',
        trigger: 'Not a digit? The number is finished',
        story:
          'Scanning "4193 with words" the accumulator climbs 4, 41, 419 and 4193, then meets a space, which is not a digit, so the number ends there and the trailing letters are neither consumed nor an error.',
        art: drawn({
          archetype: 'rail',
          caption: 'the first non-digit ends it',
          // Digit value per consumed character; the tail contributes nothing.
          values: [4, 1, 9, 3, 0, 0, 0, 0],
          labels: ['4', '1', '9', '3', '␣', 'w', 'i', 't'],
          marks: [0, 1, 2, 3],
          hollowMarks: [4, 5, 6, 7],
          cursors: [{ at: 4, label: 'not a digit', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'digits only' },
          note: 'answers 4193',
        }),
        motifIds: [...ATOI_MOTIFS, 'skipped-noise', 'one-pass-only'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-basic-calculator-ii'),
    eyebrow: 'Precedence is not a second pass',
    method: 'Pending operator · fold × and ÷, defer + and −',
    accent: 'ice',
    requiredMotifIds: CALCULATOR_MOTIFS,
    samples: [
      {
        id: 'calc2-plus-waits-times-folds',
        title: 'Plus Waits, Times Folds',
        trigger: 'Star? Pop the top and fold it now',
        story:
          'In 3+2*2 the 3 is pushed and left alone, the 2 is pushed next, and the star immediately pops that 2 back off and returns 4, so the pile holds 3 and 4 and sums to 7.',
        art: drawn({
          archetype: 'rail',
          caption: 'plus waits, times folds',
          // The two resolved terms standing on the pile.
          values: [3, 4],
          labels: ['3', '4'],
          marks: [1],
          cursors: [{ at: 1, label: '2*2 folded', tone: 'write', step: 0 }],
          band: { from: 0, to: 1, label: 'terms' },
          note: '3 + 4 = 7',
        }),
        motifIds: [...CALCULATOR_MOTIFS, 'pop-order', 'digit-grow'],
      },
      {
        id: 'calc2-sign-not-operation',
        title: 'A Sign, Not A Verb',
        trigger: 'Minus? Push the negative, do not subtract',
        story:
          '1-1+1 never subtracts anything: it pushes 1, then −1, then 1, so the pile can be drained in any order at the end and still answers 1.',
        art: drawn({
          archetype: 'rail',
          caption: 'a sign, not an operation',
          values: [1, -1, 1],
          labels: ['+1', '−1', '+1'],
          marks: [1],
          cursors: [{ at: 1, label: 'minus pushes −1', tone: 'write', step: 0 }],
          band: { from: 0, to: 2, label: 'the drain is a plain sum' },
          note: '1-1+1 = 1',
        }),
        motifIds: [...CALCULATOR_MOTIFS, 'digit-grow'],
      },
      {
        id: 'calc2-fold-came-too-early',
        title: 'Fold Came Too Early',
        trigger: 'Left to right? 3+2*2 becomes ten',
        story:
          'Folding 3+2*2 strictly left to right makes 3 plus 2 into 5 and then 5 times 2 into 10, while the stack leaves 3 sitting untouched and lets the star reach only the 2, landing on 7.',
        art: drawn({
          archetype: 'ladder',
          caption: 'the fold that came too early',
          values: [3, 5, 10],
          labels: ['3', '+2 → 5', '×2 → 10'],
          marks: [0, 1],
          secondaryMarks: [1],
          focus: 2,
          cursors: [{ at: 2, label: 'answers 10', tone: 'pivot' }],
          band: { label: 'left to right ignores precedence' },
          note: '7 was wanted',
        }),
        motifIds: [...CALCULATOR_MOTIFS, 'pop-order'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-convert-integer-to-roman-numeral'),
    eyebrow: 'Thirteen coins, biggest first',
    method: 'Greedy table · subtractive pairs are entries',
    accent: 'amber',
    requiredMotifIds: ROMAN_MOTIFS,
    samples: [
      {
        id: 'roman-thirteen-coins',
        title: 'Thirteen Coins',
        trigger: 'Put CM and IV in the purse, not in a patch',
        story:
          'The purse holds thirteen coins from M down to I with CM, CD, XC, XL, IX and IV sitting between the plain symbols, and 1994 pays with exactly four of them: M, CM, XC and IV.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'thirteen coins, descending',
          values: [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1],
          labels: ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'],
          // The four coins 1994 actually spends.
          marks: [0, 1, 5, 11],
          focus: 1,
          secondary: [1994],
          secondaryLabels: ['num'],
          band: { label: 'the subtractive pairs live in the table' },
          note: '1994 pays four',
        }),
        motifIds: [...ROMAN_MOTIFS, 'letter-shelf'],
      },
      {
        id: 'roman-subtract-never-revisit',
        title: 'Subtract, Never Revisit',
        trigger: 'Coin fits? Spend it and stay put',
        story:
          '1994 sheds M and becomes 994, sheds CM and becomes 94, sheds XC and becomes 4, sheds IV and becomes 0, and the walk never climbs back up to a larger coin.',
        art: drawn({
          archetype: 'rail',
          caption: 'subtract, never revisit',
          values: [1994, 994, 94, 4, 0],
          labels: ['1994', '994', '94', '4', '0'],
          marks: [4],
          cursors: [
            { at: 0, label: 'M', tone: 'write', step: 0 },
            { at: 1, label: 'CM', tone: 'write', step: 0 },
            { at: 2, label: 'XC', tone: 'write', step: 0 },
            { at: 3, label: 'IV', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 4, label: 'the table pointer only moves down' },
          note: 'MCMXCIV',
        }),
        motifIds: [...ROMAN_MOTIFS, 'radix-place'],
      },
      {
        id: 'roman-four-cs-four-xs',
        title: 'Four Cs, Four Xs',
        trigger: 'No pairs in the table? Count the repeats',
        story: ROMAN_NUMERAL_SUBTRACTIVE_STORY,
        art: drawn({
          archetype: 'tally',
          caption: 'four Cs and four Xs',
          // How many times each plain symbol is emitted for 1994.
          values: [1, 1, 4, 1, 4, 4],
          labels: ['M', 'D', 'C', 'L', 'X', 'I'],
          marks: [2, 4, 5],
          band: { from: 2, to: 5 },
          note: 'fifteen symbols',
        }),
        motifIds: [...ROMAN_MOTIFS, 'frequency-ledger'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-integer-to-english-words'),
    eyebrow: 'Three digits, then a scale word',
    method: 'Chunk by 1000 · an empty block says nothing',
    accent: 'ice',
    requiredMotifIds: ENGLISH_WORDS_MOTIFS,
    samples: [
      {
        id: 'words-three-at-a-time',
        title: 'Three At A Time',
        trigger: 'Peel 1000 at a time · name each block alone',
        story:
          '1234567 peels 567 first, then 234, then 1, and each block is named without looking at its neighbors before Thousand and Million are stapled on behind them.',
        art: drawn({
          archetype: 'rail',
          caption: 'three digits at a time',
          values: [1, 234, 567],
          labels: ['1 Million', '234 Thousand', '567'],
          marks: [0, 1, 2],
          cursors: [{ at: 2, label: 'peeled first', tone: 'read', step: -1 }],
          band: { from: 0, to: 2, label: 'each block is named on its own' },
          note: '1234567',
        }),
        motifIds: [...ENGLISH_WORDS_MOTIFS, 'digit-peel'],
      },
      {
        id: 'words-teens-own-shelf',
        title: 'Teens Own Shelf',
        trigger: 'Between 10 and 19? Second lookup row',
        story:
          'Naming the block 15 the walk cannot say Ten Five, so it turns the tens table off entirely and reads Fifteen straight off the teens shelf, which is why 10 through 19 need a second lookup row.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the teens have their own shelf',
          values: [10, 11, 12, 13, 14, 15],
          labels: ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'],
          marks: [5],
          focus: 5,
          secondary: [15],
          secondaryLabels: ['block 15'],
          band: { label: '10 to 19 is its own row' },
          note: 'not "Ten Five"',
        }),
        motifIds: [...ENGLISH_WORDS_MOTIFS, 'letter-shelf'],
      },
      {
        id: 'words-stray-thousand',
        title: 'Stray Thousand',
        trigger: 'Block is 000? Drop its scale word too',
        story:
          '1000010 splits into the blocks 1, 000 and 010, and the empty middle block has to swallow its own scale word, or the sentence comes out One Million Thousand Ten instead of One Million Ten.',
        art: drawn({
          archetype: 'modes',
          caption: 'the block that says nothing',
          values: [1, 0, 10],
          labels: ['1 → Million', '000 → —', '010 → Ten'],
          secondaryLabels: ['scale kept', 'scale dropped'],
          marks: [0, 2],
          focus: 1,
          band: { label: 'an empty block emits neither words nor scale' },
          note: '"Million Thousand Ten"',
        }),
        motifIds: [...ENGLISH_WORDS_MOTIFS, 'blank-token-filter'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
