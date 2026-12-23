import { requireMathBitsProblem } from '../problems/sceneMathBitsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const MATH_BITS_SCENE_ENTRIES_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
