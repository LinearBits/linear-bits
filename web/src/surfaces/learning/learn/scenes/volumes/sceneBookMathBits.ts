import { requireMathBitsProblem } from '../problems/sceneMathBitsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * A number laid out as a row of lamps. Everything in this volume is one of three
 * moves on that row: read the right-hand lamp, snuff the lowest lit one with the
 * borrow in n − 1, or lay two rows on top of each other so matching lamps cancel
 * and only the disagreements survive. The last two pages leave the lamps behind
 * for the same habit in arithmetic — an answer that is a line of algebra rather
 * than a loop.
 */

const IS_ODD_MOTIFS = [
  'bit-lamps',
  'lowest-bit',
  'closed-form',
] as const satisfies readonly SceneMotifId[];

const IS_BINARY_MOTIFS = [
  'bit-lamps',
  'clear-lowest-set',
  'single-lamp',
] as const satisfies readonly SceneMotifId[];

const POWER_TWO_MOTIFS = [
  'bit-lamps',
  'single-lamp',
  'clear-lowest-set',
] as const satisfies readonly SceneMotifId[];

const LOG_TWO_MOTIFS = [
  'bit-lamps',
  'shift-ladder',
  'single-lamp',
] as const satisfies readonly SceneMotifId[];

const COUNT_BITS_MOTIFS = [
  'bit-lamps',
  'clear-lowest-set',
  'lowest-bit',
] as const satisfies readonly SceneMotifId[];

const HAMMING_MOTIFS = [
  'xor-cancel',
  'bit-lamps',
  'bit-splitter',
] as const satisfies readonly SceneMotifId[];

const SINGLE_NUMBER_MOTIFS = [
  'xor-cancel',
  'pair-off',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const MISSING_NUMBER_MOTIFS = [
  'xor-cancel',
  'pair-off',
  'expected-total',
] as const satisfies readonly SceneMotifId[];

const MIN_MOVES_MOTIFS = [
  'closed-form',
  'expected-total',
  'scan-for-min',
] as const satisfies readonly SceneMotifId[];

const CINEMA_MOTIFS = [
  'bitmask-slot',
  'closed-form',
  'fixed-window',
] as const satisfies readonly SceneMotifId[];

/** Lamps and bits: read one lamp, snuff the lowest, or cancel two rows against each other. */
export const MATH_BITS_SCENE_ENTRIES = [
  {
    problem: requireMathBitsProblem('prep-math-is-odd-number'),
    eyebrow: 'The right-hand lamp',
    method: 'Bit mask · only bit 0 votes',
    accent: 'amber',
    requiredMotifIds: IS_ODD_MOTIFS,
    samples: [
      {
        id: 'is-odd-mask-the-row',
        title: 'Mask The Row',
        trigger: 'Only bit 0 votes · mask it',
        story:
          'Seven stands as the lamp row 000111, and the mask throws away the five upper positions to keep only the right-hand lamp, which is lit, so 7 & 1 answers 1 and the verdict is odd.',
        art: drawn({
          archetype: 'rail',
          caption: 'only the last lamp',
          // One lamp per bit of 7, most significant on the left.
          values: [0, 0, 0, 1, 1, 1],
          labels: ['0', '0', '0', '1', '1', '1'],
          marks: [5],
          cursors: [{ at: 5, label: 'n & 1', tone: 'read', step: 0 }],
          band: { from: 5, to: 5, label: 'bit 0 decides alone' },
          note: '7 is odd',
        }),
        motifIds: IS_ODD_MOTIFS,
      },
      {
        id: 'is-odd-two-rows-read',
        title: 'Two Rows Read',
        trigger: 'Ignore every lamp but the last',
        story:
          'Seven’s row 000111 and twelve’s row 001100 disagree in three places, yet only the last column is ever read: seven’s right-hand lamp is lit and twelve’s is dark, so 7 answers odd and 12 answers even.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two rows, one column',
          values: [0, 0, 0, 1, 1, 1],
          labels: ['0', '0', '0', '1', '1', '1'],
          secondary: [0, 0, 1, 1, 0, 0],
          secondaryLabels: ['0', '0', '1', '1', '0', '0'],
          // The one column the gate line joins: bit 0 in both rows.
          marks: [5],
          secondaryMarks: [5],
          cursors: [
            { at: 5, label: 'lit → odd', tone: 'read', step: 0 },
            { at: 5, label: 'dark → even', tone: 'left', lane: 'bottom', step: 0 },
          ],
          band: { from: 5, to: 5 },
          note: '7 odd, 12 even',
        }),
        motifIds: IS_ODD_MOTIFS,
      },
      {
        id: 'is-odd-the-negative-lie',
        title: 'The Negative Lie',
        trigger: '% 2 == 1 breaks on negatives',
        story:
          'Minus seven stands as 111001, whose right-hand lamp is lit, so -7 & 1 is 1 and the verdict is odd, while -7 % 2 returns -1 and the test written == 1 quietly files the number as even.',
        art: drawn({
          archetype: 'rail',
          caption: 'the sign lamp lies',
          // -7 in six-lamp two’s complement.
          values: [1, 1, 1, 0, 0, 1],
          labels: ['1', '1', '1', '0', '0', '1'],
          marks: [5],
          cursors: [
            { at: 5, label: '& 1 → 1', tone: 'read', step: 0 },
            { at: 0, label: 'sign lamp', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 0, label: '% 2 hands back -1' },
          note: '-7 is odd',
        }),
        motifIds: [...IS_ODD_MOTIFS, 'sign-flip'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-is-binary'),
    eyebrow: 'The borrow runs the tail',
    method: 'n & (n − 1) · empty means one lamp',
    accent: 'ice',
    requiredMotifIds: IS_BINARY_MOTIFS,
    samples: [
      {
        id: 'is-binary-borrow-the-tail',
        title: 'Borrow The Tail',
        trigger: 'n − 1 flips the lowest lit lamp',
        story:
          'Eight’s row 01000 loses its only lit lamp when one is borrowed away, and seven’s row 00111 lights the three darker positions instead, so the two rows share nothing and 8 & 7 comes out empty.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the borrow flips the tail',
          values: [0, 1, 0, 0, 0],
          labels: ['0', '1', '0', '0', '0'],
          secondary: [0, 0, 1, 1, 1],
          secondaryLabels: ['0', '0', '1', '1', '1'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 1, label: 'lamp goes out', tone: 'write', step: 0 },
            { at: 4, label: 'tail lights up', tone: 'read', lane: 'bottom', step: 0 },
          ],
          band: { from: 1, to: 4 },
          note: '8 & 7 = 0',
        }),
        motifIds: IS_BINARY_MOTIFS,
      },
      {
        id: 'is-binary-one-survivor',
        title: 'One Survivor',
        trigger: 'Anything left? More than one lamp',
        story:
          'Six’s row 00110 and five’s row 00101 both keep the lamp at index 2 burning, so the AND leaves 00100 standing, and that survivor is proof a second lamp sat above the lowest one — the answer is false.',
        art: drawn({
          archetype: 'rail',
          caption: 'a lamp survives the and',
          // The result of 6 & 5.
          values: [0, 0, 1, 0, 0],
          labels: ['0', '0', '1', '0', '0'],
          marks: [2],
          hollowMarks: [3, 4],
          cursors: [{ at: 2, label: 'survivor', tone: 'pivot', step: 0 }],
          band: { from: 2, to: 2, label: '6 & 5 = 4, not 0' },
          note: 'false',
        }),
        motifIds: IS_BINARY_MOTIFS,
      },
      {
        id: 'is-binary-zero-slips-through',
        title: 'Zero Slips Through',
        trigger: 'Guard n > 0 before the AND',
        story:
          'Zero’s column carries no tick at all, yet 0 & -1 is still 0, so without the n > 0 guard an empty row passes the very test that one and eight pass with a single lit lamp each.',
        art: drawn({
          archetype: 'tally',
          caption: 'zero lights nothing',
          // Lit lamps per candidate: zero has none and still passes the raw AND.
          values: [0, 1, 2, 1],
          labels: ['0', '1', '6', '8'],
          marks: [0],
          band: { from: 0, to: 1 },
        }),
        motifIds: [...IS_BINARY_MOTIFS, 'lowest-bit'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-power-two'),
    eyebrow: 'One lamp, one exponent',
    method: 'Single lamp · its index is the power',
    accent: 'amber',
    requiredMotifIds: POWER_TWO_MOTIFS,
    samples: [
      {
        id: 'power-two-rung-per-lamp',
        title: 'Rung Per Lamp',
        trigger: 'One lamp lit? Its index is the power',
        story:
          'The rungs 1, 2, 4, 8 and 16 each burn exactly one lamp, and that lamp climbs one position per rung, so sixteen stands as 10000 with its single lamp at index 4 — the exponent read straight off the row.',
        art: drawn({
          archetype: 'ladder',
          caption: 'one rung, one lamp',
          values: [1, 2, 4, 8, 16],
          labels: ['1', '2', '4', '8', '16'],
          marks: [0, 1, 2, 3],
          secondaryMarks: [3],
          focus: 4,
          cursors: [{ at: 4, label: '16 = 10000', tone: 'read', step: 0 }],
          band: { label: 'lamp index 4 spells 16' },
        }),
        motifIds: POWER_TWO_MOTIFS,
      },
      {
        id: 'power-two-even-but-not',
        title: 'Even But Not',
        trigger: 'Even proves nothing · count the lamps',
        story:
          'Twelve’s row 01100 has a dark right-hand lamp, so an evenness test waves it through, yet two lamps are burning and clearing the lower one leaves 8 standing, while 1 — a genuine 2^0 — that same test rejects.',
        art: drawn({
          archetype: 'rail',
          caption: 'even is not enough',
          values: [0, 1, 1, 0, 0],
          labels: ['0', '1', '1', '0', '0'],
          marks: [1, 2],
          cursors: [
            { at: 4, label: 'bit 0 dark', tone: 'left', step: 0 },
            { at: 1, label: 'second lamp', tone: 'pivot', step: 0 },
          ],
          band: { from: 1, to: 2, label: 'two lamps, so not a power' },
          note: '12 & 11 = 8',
        }),
        motifIds: [...POWER_TWO_MOTIFS, 'lowest-bit'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-log-two'),
    eyebrow: 'Count the halvings',
    method: 'Shift right · stop at 1',
    accent: 'ice',
    requiredMotifIds: LOG_TWO_MOTIFS,
    samples: [
      {
        id: 'log-two-five-halvings',
        title: 'Five Halvings',
        trigger: 'Shift till 1 · the shifts are the answer',
        story:
          'Thirty-seven drops to 18, then 9, then 4, then 2 and finally 1 as the lamps slide one place right each pass, and the five shifts paid on the way down are exactly floor(log2 37) = 5.',
        art: drawn({
          archetype: 'skyline',
          caption: 'each shift halves it',
          values: [37, 18, 9, 4, 2, 1],
          labels: ['37', '18', '9', '4', '2', '1'],
          marks: [5],
          cursors: [{ at: 5, label: 'stop at 1', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 5, label: 'five shifts paid' },
          bandFit: 'enclose',
          note: 'log2 = 5',
        }),
        motifIds: LOG_TWO_MOTIFS,
      },
      {
        id: 'log-two-top-lamp-index',
        title: 'Top Lamp Index',
        trigger: 'Highest lit lamp = floor log2',
        story:
          'Thirty-seven writes 100101, and the shifting stops when its leftmost lit lamp — bit 5, worth 32 — stands alone at position 0, so the answer 5 is that lamp’s index and the trailing 00101 is the 0.209 the floor throws away.',
        art: drawn({
          archetype: 'rail',
          caption: 'the leftmost lamp wins',
          values: [1, 0, 0, 1, 0, 1],
          labels: ['1', '0', '0', '1', '0', '1'],
          marks: [0],
          hollowMarks: [1, 2],
          cursors: [{ at: 0, label: 'bit 5', tone: 'read', step: 0 }],
          band: { from: 0, to: 0, label: 'its index is 5' },
          note: '32 ≤ 37 < 64',
        }),
        motifIds: LOG_TWO_MOTIFS,
      },
      {
        id: 'log-two-one-shift-too-many',
        title: 'One Shift Too Many',
        trigger: 'Stop at 1, never at 0',
        story:
          'Sixteen’s correct walk halts at 1 after four shifts, while the loop written while n > 0 takes a fifth shift down to 0 and reports 5 — the same slip that turns thirty-seven’s answer of 5 into 6.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one shift too many',
          values: [16, 8, 4, 2, 1],
          labels: ['16', '8', '4', '2', '1'],
          secondary: [16, 8, 4, 2, 1, 0],
          secondaryLabels: ['16', '8', '4', '2', '1', '0'],
          marks: [4],
          secondaryMarks: [5],
          cursors: [
            { at: 4, label: '4 shifts', tone: 'write', step: 0 },
            { at: 5, label: '5 shifts', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 4 },
          note: 'answers 5, not 4',
        }),
        motifIds: [...LOG_TWO_MOTIFS, 'lowest-bit'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-count-set-bits-in-number'),
    eyebrow: 'Snuff one lamp a pass',
    method: 'Kernighan · n &= n − 1',
    accent: 'amber',
    requiredMotifIds: COUNT_BITS_MOTIFS,
    samples: [
      {
        id: 'count-bits-three-snuffs',
        title: 'Three Snuffs',
        trigger: 'n &= n − 1 · once per lit lamp',
        story:
          'Thirteen burns the row 1101 and the first AND with 12 snuffs the right-hand lamp into 1100, the next pass takes the lamp worth 4 and the last takes the lamp worth 8, so three passes empty the row.',
        art: drawn({
          archetype: 'rail',
          caption: 'lowest lamp goes first',
          values: [1, 1, 0, 1],
          labels: ['1', '1', '0', '1'],
          marks: [0, 1, 3],
          hollowMarks: [2],
          cursors: [{ at: 3, label: 'snuff first', tone: 'write', step: -1 }],
          band: { from: 3, to: 3, label: '13 & 12 = 12' },
          note: 'count = 3',
        }),
        motifIds: COUNT_BITS_MOTIFS,
      },
      {
        id: 'count-bits-four-plates',
        title: 'Four Plates',
        trigger: 'Passes = lit lamps, not bit width',
        story:
          'Twenty-three’s row 10111 falls to 22, then 20, then 16, then 0 as each AND snuffs the lowest lit lamp, and the four plates stacked beside it are the four lamps that were burning — the dark positions are never visited.',
        art: drawn({
          archetype: 'stack',
          caption: 'four passes, row dark',
          values: [23, 22, 20, 16, 0],
          marks: [4],
          secondary: [1, 2, 3, 4],
          secondaryLabels: ['passes'],
          cursors: [{ at: 4, label: 'row dark', tone: 'pivot', step: 0 }],
        }),
        motifIds: COUNT_BITS_MOTIFS,
      },
      {
        id: 'count-bits-the-endless-ring',
        title: 'The Endless Ring',
        trigger: 'Signed >> refills the sign lamp',
        story:
          'Shifting minus one to the right keeps refilling the sign lamp, so the row still reads -1 after every pass and the loop written n >>= 1 walks the same circle forever, where n &= n − 1 would have gone dark in sixty-four snuffs.',
        art: drawn({
          archetype: 'ring',
          caption: 'the shift never ends',
          values: [1, 1, 1, 1, 1, 1],
          labels: ['-1', '-1', '-1', '-1', '-1', '-1'],
          marks: [0],
          cursors: [{ at: 0, label: 'n >>= 1', tone: 'read' }],
          band: { from: 5, to: 0, label: 'never reaches 0' },
        }),
        motifIds: [...COUNT_BITS_MOTIFS, 'cycle-loop', 'sign-flip'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-hamming-distance'),
    eyebrow: 'Only the disagreements',
    method: 'XOR the rows · popcount one',
    accent: 'ice',
    requiredMotifIds: HAMMING_MOTIFS,
    samples: [
      {
        id: 'hamming-disagree-twice',
        title: 'Disagree Twice',
        trigger: 'XOR first · count second',
        story:
          'One stands as 001 and four as 100, agreeing only in the middle position, so the XOR darkens that column and lights the outer two into 101 — and the distance is simply the lamps it left burning.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'they disagree twice',
          values: [0, 0, 1],
          labels: ['0', '0', '1'],
          secondary: [1, 0, 0],
          secondaryLabels: ['1', '0', '0'],
          marks: [2],
          secondaryMarks: [0],
          cursors: [
            { at: 2, label: 'x has it', tone: 'read', step: 0 },
            { at: 0, label: 'y has it', tone: 'left', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: 'x = 1, y = 4',
        }),
        motifIds: HAMMING_MOTIFS,
      },
      {
        id: 'hamming-count-the-lit',
        title: 'Count The Lit',
        trigger: 'Popcount the XOR, nothing else',
        story:
          'The XOR row 101 is handed straight to the clearing loop, which snuffs the right-hand lamp into 100 and then the left one into 000, so two passes empty the row and the distance between 1 and 4 is 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'count what stays lit',
          values: [1, 0, 1],
          labels: ['1', '0', '1'],
          marks: [0, 2],
          hollowMarks: [1],
          cursors: [{ at: 2, label: 'snuff', tone: 'write', step: -1 }],
          band: { from: 0, to: 2, label: 'x ^ y = 5, two lamps' },
          note: 'distance 2',
        }),
        motifIds: [...HAMMING_MOTIFS, 'clear-lowest-set'],
      },
      {
        id: 'hamming-both-pans-lie',
        title: 'Both Pans Lie',
        trigger: 'AND and minus are not distance',
        story:
          'The left pan holds 1 & 4, empty because the two share no lit lamp, and the right pan holds the difference 3, which counts nothing at all — only the XOR row 101 with its two lamps gives the answer 2.',
        art: drawn({
          archetype: 'scale',
          caption: 'both pans lie',
          values: [0, 3],
          labels: ['1 & 4 = 0', '|1 − 4| = 3'],
          band: { label: 'the truth is 2' },
        }),
        motifIds: [...HAMMING_MOTIFS, 'lowest-bit'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-find-single-number'),
    eyebrow: 'Pairs annihilate',
    method: 'XOR fold · zero is the seed',
    accent: 'amber',
    requiredMotifIds: SINGLE_NUMBER_MOTIFS,
    samples: [
      {
        id: 'single-number-fold-from-zero',
        title: 'Fold From Zero',
        trigger: 'acc = 0 · acc ^= every value',
        story:
          'The accumulator starts at 0 and swallows 4, 1, 2, 1 and 2 in that order, and by the last element the second 1 has canceled the first and the second 2 the first, so only 4 is still being carried.',
        art: drawn({
          archetype: 'rail',
          caption: 'zero, then fold',
          values: [4, 1, 2, 1, 2],
          labels: ['4', '1', '2', '1', '2'],
          marks: [0],
          cursors: [{ at: 0, label: 'acc = 0 ^ 4', tone: 'write', step: 1 }],
          band: { from: 1, to: 4, label: 'these four cancel' },
          note: 'single = 4',
        }),
        motifIds: SINGLE_NUMBER_MOTIFS,
      },
      {
        id: 'single-number-any-order',
        title: 'Any Order',
        trigger: 'Commutative · shuffling changes nothing',
        story:
          'Read left to right the array gives 4, 1, 2, 1, 2, and shuffled into 1, 1, 2, 2, 4 the partners now stand side by side, yet both folds hand back 4 — XOR never cares which partner arrived first.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'any order, same survivor',
          values: [4, 1, 2, 1, 2],
          labels: ['4', '1', '2', '1', '2'],
          secondary: [1, 1, 2, 2, 4],
          secondaryLabels: ['1', '1', '2', '2', '4'],
          // The two 1s above, now neighbours below.
          marks: [1, 3],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 0, label: 'the 4', tone: 'read', step: 0 },
            { at: 4, label: 'still the 4', tone: 'read', lane: 'bottom', step: 0 },
          ],
          band: { from: 1, to: 4 },
          note: 'both answer 4',
        }),
        motifIds: SINGLE_NUMBER_MOTIFS,
      },
      {
        id: 'single-number-counted-twice',
        title: 'Counted Twice',
        trigger: 'Seed 0, or start the loop at 1',
        story:
          'Seeding the accumulator at nums[0] and then still folding from index 0 makes 4 arrive twice, so every column of the census now shows a pair, all five values annihilate and [4,1,2,1,2] answers 0 instead of 4.',
        art: drawn({
          archetype: 'tally',
          caption: 'four counted twice',
          values: [2, 2, 2],
          labels: ['4 twice', '1 twice', '2 twice'],
          marks: [0],
          band: { from: 0, to: 2 },
        }),
        motifIds: [...SINGLE_NUMBER_MOTIFS, 'frequency-ledger'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-find-missing-number'),
    eyebrow: 'The label with no value',
    method: 'XOR index and value · seed n',
    accent: 'ice',
    requiredMotifIds: MISSING_NUMBER_MOTIFS,
    samples: [
      {
        id: 'missing-number-unpaired-label',
        title: 'Unpaired Label',
        trigger: 'Fold i and nums[i] together',
        story:
          'The labels 0, 1, 2 and 3 face the values 3, 0 and 1, and three pairings form — 0 with 0, 1 with 1, 3 with 3 — leaving label 2 standing without a partner, which is precisely what the fold hands back.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'every label but one',
          // Top lane: the four labels 0..n. Bottom lane: the three values present.
          values: [0, 1, 2, 3],
          labels: ['0', '1', '2', '3'],
          secondary: [3, 0, 1],
          secondaryLabels: ['3', '0', '1'],
          marks: [0, 1, 3],
          secondaryMarks: [1, 2, 0],
          cursors: [{ at: 2, label: 'no value 2', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 3 },
          note: 'missing = 2',
        }),
        motifIds: MISSING_NUMBER_MOTIFS,
      },
      {
        id: 'missing-number-seed-the-extra',
        title: 'Seed The Extra',
        trigger: 'n values, n + 1 labels · seed n',
        story:
          'Three values arrive but four labels exist, so the loop over [3,0,1] can only ever emit the indices 0, 1 and 2, and the label 3 has to be dropped into the accumulator by hand before the fold begins.',
        art: drawn({
          archetype: 'rail',
          caption: 'the extra label',
          values: [0, 1, 2, 3],
          labels: ['i=0', 'i=1', 'i=2', 'n=3'],
          marks: [3],
          // The three labels the loop can emit; only the seed is filled in by hand.
          hollowMarks: [0, 1, 2],
          cursors: [{ at: 3, label: 'seed', tone: 'write', step: 0 }],
          band: { from: 3, to: 3, label: 'i never reaches 3' },
          note: 'acc starts at 3',
        }),
        motifIds: MISSING_NUMBER_MOTIFS,
      },
      {
        id: 'missing-number-missing-the-seed',
        title: 'Missing The Seed',
        trigger: 'No seed? The answer is a lie',
        story:
          'Starting the accumulator at 0 folds only the three index-value pairs of [3,0,1] and lands on 1, a number that is sitting in the array already, while seeding it at n = 3 pairs that last label off and lands on 2.',
        art: drawn({
          archetype: 'scale',
          caption: 'the seed tips it',
          values: [1, 2],
          labels: ['seed 0 → 1', 'seed 3 → 2'],
          band: { label: '[3,0,1] is missing 2' },
        }),
        motifIds: [...MISSING_NUMBER_MOTIFS, 'closed-form'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-minimum-moves-to-equal-array-elements'),
    eyebrow: 'Raise all but one',
    method: 'Closed form · sum − n × min',
    accent: 'amber',
    requiredMotifIds: MIN_MOVES_MOTIFS,
    samples: [
      {
        id: 'min-moves-two-readings',
        title: 'Two Readings',
        trigger: 'Raise n − 1 ≡ lower one',
        story:
          'One move on [1,2,3] raises the 1 and the 2 into [2,3,3], and the very same move read from below simply drops the 3 to give [1,2,2] — the two rows differ by a constant, and a constant never decides equality.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the same move, twice',
          values: [2, 3, 3],
          labels: ['2', '3', '3'],
          secondary: [1, 2, 2],
          secondaryLabels: ['1', '2', '2'],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [
            { at: 2, label: 'left alone', tone: 'pivot', step: 0 },
            { at: 2, label: 'dropped by 1', tone: 'write', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: 'one move on [1,2,3]',
        }),
        motifIds: MIN_MOVES_MOTIFS,
      },
      {
        id: 'min-moves-above-the-floor',
        title: 'Above The Floor',
        trigger: 'Sum the height over the min',
        story:
          'The bars 1, 1, 2 and 4 stand over a waterline drawn at the minimum 1, and the height above that line — one unit from the 2 and three from the 4 — is the four moves the closed form reports as 8 − 4 × 1.',
        art: drawn({
          archetype: 'skyline',
          caption: 'distance above the floor',
          values: [1, 1, 2, 4],
          labels: ['1', '1', '2', '4'],
          marks: [2, 3],
          water: { from: 0, to: 3, level: 1 },
          band: { from: 0, to: 3, label: 'sum 8 − 4 × min 1 = 4' },
          bandFit: 'enclose',
          note: '4 moves',
        }),
        motifIds: MIN_MOVES_MOTIFS,
      },
      {
        id: 'min-moves-aiming-too-high',
        title: 'Aiming Too High',
        trigger: 'Target the min, never the max',
        story:
          'Charging every element its climb to the maximum 4 stacks 3, 3, 2 and 0 ticks for a total of 8, exactly double the truth, because [1,1,2,4] only ever has to fall to its minimum 1 and never has to rise at all.',
        art: drawn({
          archetype: 'tally',
          caption: 'the max charges eight',
          values: [3, 3, 2, 0],
          labels: ['1→4', '1→4', '2→4', '4'],
          marks: [0, 1],
          band: { from: 0, to: 3 },
        }),
        motifIds: [...MIN_MOVES_MOTIFS, 'twin-extremes', 'frequency-ledger'],
      },
    ],
  },
  {
    problem: requireMathBitsProblem('prep-math-cinema-seat-allocation'),
    eyebrow: 'Three slots per row',
    method: 'Row bitmask · two by default',
    accent: 'ice',
    requiredMotifIds: CINEMA_MOTIFS,
    samples: [
      {
        id: 'cinema-seats-three-stops',
        title: 'Three Stops',
        trigger: 'Only 2–5, 4–7, 6–9 fit four',
        story:
          'Row one seats ten, but a family of four can sit only at 2–5, 4–7 or 6–9, so the window has exactly three stops to make and the end seats 1 and 10 lie outside every one of them.',
        art: drawn({
          archetype: 'window',
          caption: 'three slots, one row',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
          // The two seats no family can ever use.
          marks: [0, 9],
          cursors: [
            { at: 1, label: 'left 2–5', tone: 'left', step: 0 },
            { at: 5, label: 'right 6–9', tone: 'right', step: 0 },
          ],
          band: { from: 3, to: 6, label: 'middle slot 4–7' },
          motion: 'slide',
          note: 'ten seats, three stops',
        }),
        motifIds: CINEMA_MOTIFS,
      },
      {
        id: 'cinema-seats-correct-the-default',
        title: 'Correct The Default',
        trigger: 'Start at 2n · only reserved rows pay',
        story:
          'Three rows are worth six before anything is read, and only the reserved rows are examined: row one keeps the middle slot, row two keeps the left slot, and row three, holding only the end seats 1 and 10, keeps both — 4 families.',
        art: drawn({
          archetype: 'grid',
          caption: 'two per row, then correct',
          // Three rows of ten seats; 1 marks a reserved seat.
          values: [
            0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0,
            1,
          ],
          labels: [
            '',
            '×',
            '×',
            '',
            '',
            '',
            '',
            '×',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '×',
            '',
            '',
            '',
            '',
            '×',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '×',
          ],
          marks: [1, 2, 7, 15, 20, 29],
          // The slots each row can still seat, read as dashed cells.
          secondaryMarks: [3, 4, 5, 6, 11, 12, 13, 14, 21, 22, 23, 24, 25, 26, 27, 28],
          columns: 10,
          band: { label: '1 + 1 + 2 = 4 families' },
        }),
        motifIds: [...CINEMA_MOTIFS, 'group-answer'],
      },
      {
        id: 'cinema-seats-three-free-two-seat',
        title: 'Three Free, Two Seat',
        trigger: 'Slots overlap · cap the row at two',
        story:
          'An untouched row leaves all three slots free, so a tally of one family per free slot answers 3, yet the middle slot shares seats 4 and 5 with the left and 6 and 7 with the right, so at most two families sit.',
        art: drawn({
          archetype: 'tally',
          caption: 'three free, two seated',
          values: [1, 1, 1],
          labels: ['2–5', '4–7', '6–9'],
          marks: [1],
          band: { from: 0, to: 2 },
        }),
        motifIds: [...CINEMA_MOTIFS, 'group-answer'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
