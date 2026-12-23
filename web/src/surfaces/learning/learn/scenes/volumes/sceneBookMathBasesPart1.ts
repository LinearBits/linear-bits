import { requireMathBasesProblem } from '../problems/sceneMathBasesProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const ADD_BINARY_MOTIFS = [
  'right-to-left',
  'carry-column',
  'radix-place',
] as const satisfies readonly SceneMotifId[];

const BIG_ADD_MOTIFS = [
  'carry-column',
  'right-to-left',
  'digit-peel',
] as const satisfies readonly SceneMotifId[];

const MULTIPLY_SLOT_MOTIFS = [
  'partial-product-grid',
  'radix-place',
  'carry-column',
] as const satisfies readonly SceneMotifId[];

const MULTIPLY_BUFFER_MOTIFS = [
  'partial-product-grid',
  'radix-place',
  'spare-capacity',
] as const satisfies readonly SceneMotifId[];

const BASE_N_MOTIFS = [
  'digit-peel',
  'radix-place',
  'right-to-left',
] as const satisfies readonly SceneMotifId[];

export const MATH_BASES_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireMathBasesProblem('prep-math-add-binary'),
    eyebrow: 'One pebble, never two',
    method: 'Column walk · loop while a debt remains',
    accent: 'amber',
    requiredMotifIds: ADD_BINARY_MOTIFS,
    samples: [
      {
        id: 'addbin-column-and-pebble',
        title: 'Column And Pebble',
        trigger: 'Line up the ends, not the starts',
        story:
          'Adding 1010 and 1011 the ones column pairs 0 with 1 and writes 1 with nothing owed, then the twos column pairs 1 with 1, writes 0, and hands one pebble left to the fours column.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'columns meet, pebble moves left',
          // a = 1010 on the top lane.
          values: [1, 0, 1, 0],
          labels: ['1', '0', '1', '0'],
          // b = 1011 on the bottom lane, aligned by last character, not by first.
          secondary: [1, 0, 1, 1],
          secondaryLabels: ['1', '0', '1', '1'],
          // The two columns the story walks, gated lane to lane in walk order.
          marks: [3, 2],
          secondaryMarks: [3, 2],
          cursors: [
            { at: 3, label: 'ones column', tone: 'right' },
            { at: 2, label: 'owes 1 left', tone: 'pivot', lane: 'bottom' },
          ],
          note: 'a = 1010, b = 1011',
        }),
        motifIds: [...ADD_BINARY_MOTIFS, 'parallel-scan'],
      },
      {
        id: 'addbin-fifth-slot',
        title: 'The Fifth Slot',
        trigger: 'Four columns can spill into five bits',
        story:
          'The four column sums 1, 2, 1 and 2 drop into the buffer as the bits 1, 0, 1 and 0 from the rear, and the pebble still owed after the eights column fills a fifth slot, so the buffer reads 10101.',
        art: drawn({
          archetype: 'crane',
          caption: 'five slots for four columns',
          // The finished buffer, most significant slot first.
          values: [1, 0, 1, 0, 1],
          labels: ['1', '0', '1', '0', '1'],
          // The slot the flushed carry alone fills.
          marks: [0],
          // The raw column sums before the mod, in walk order: ones column first.
          secondary: [1, 2, 1, 2],
          secondaryLabels: ['1', '2', '1', '2'],
          // The columns whose sum reached 2 and therefore owed a pebble.
          secondaryMarks: [1, 3],
          cursors: [{ at: 0, label: 'flush the pebble', tone: 'write', step: 0 }],
          note: 'reads 10101',
        }),
        motifIds: [...ADD_BINARY_MOTIFS, 'rear-write-crane', 'rebuilt-output'],
      },
      {
        id: 'addbin-pebble-in-hand',
        title: 'Pebble In Hand',
        trigger: 'Strings done? The carry may not be',
        story:
          'Adding 11 and 1 the loop writes 0 for the ones column and 0 for the twos column, then quits with a pebble still in hand, so the reversed buffer reads 00 where 100 was owed.',
        art: drawn({
          archetype: 'rail',
          caption: 'a pebble left in hand',
          // The bits in emission order; the third was never written.
          values: [0, 0, 1],
          labels: ['0', '0', '1'],
          hollowMarks: [2],
          cursors: [{ at: 2, label: 'carry still 1', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'the loop stopped one column early' },
          note: 'prints 00',
        }),
        motifIds: [...ADD_BINARY_MOTIFS, 'trailing-carry-cost', 'carry-owed'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-add-two-big-string-numbers'),
    eyebrow: 'Swap the base, keep the walk',
    method: 'Column walk · sum % 10, sum / 10',
    accent: 'ice',
    requiredMotifIds: BIG_ADD_MOTIFS,
    samples: [
      {
        id: 'bigadd-pebble-walks-the-nines',
        title: 'Pebble Walks Nines',
        trigger: 'Every column is 9? Expect a new digit',
        story:
          'Adding 1 to 999 the ones column makes 10 and writes 0, and that same pebble walks through the tens and the hundreds writing 0 each time before it flushes as the leading 1 of 1000.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the pebble walks the nines',
          // Top lane: 999 right-aligned under a thousands column it does not have.
          values: [0, 9, 9, 9],
          labels: ['—', '9', '9', '9'],
          // Bottom lane: the answer; each 9 column wrote 0 and the pebble became the new 1.
          secondary: [1, 0, 0, 0],
          secondaryLabels: ['1', '0', '0', '0'],
          // The pebble leaving the hundreds column is the new leading digit.
          marks: [1],
          secondaryMarks: [0],
          cursors: [
            { at: 3, label: '9 + 1 = 10', tone: 'read', step: -1 },
            { at: 0, label: 'flushed pebble', tone: 'write', lane: 'bottom', step: 0 },
          ],
          note: '999 + 1 = 1000',
        }),
        motifIds: [...BIG_ADD_MOTIFS, 'carry-owed', 'trailing-carry-cost'],
      },
      {
        id: 'bigadd-missing-column',
        title: 'Missing Column',
        trigger: 'Index fell off? Feed the column a 0',
        story:
          'Right-aligning 456 over 77 pairs 6 with 7 and 5 with 7, and the hundreds column finds nothing under the 4, so it reads that gap as 0 and copies 4 plus the incoming pebble into the answer 533.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the missing column reads zero',
          values: [4, 5, 6],
          labels: ['4', '5', '6'],
          // 77 under 456: the hundreds slot is not a character, it is a 0.
          secondary: [0, 7, 7],
          secondaryLabels: ['—', '7', '7'],
          // Gated in walk order, ones column first.
          marks: [2, 1, 0],
          secondaryMarks: [2, 1, 0],
          cursors: [{ at: 0, label: 'reads 0', tone: 'pivot', lane: 'bottom' }],
          note: '456 + 77 = 533',
        }),
        motifIds: [...BIG_ADD_MOTIFS, 'parallel-scan', 'padded-ends'],
      },
      {
        id: 'bigadd-bytes-not-digits',
        title: 'Bytes Not Digits',
        trigger: 'Subtract ’0’ or the column explodes',
        story:
          'Reading ’6’ and ’7’ as the raw bytes 54 and 55 makes the ones column 109, which writes 9 and carries ten pebbles instead of one, so 456 + 77 comes back 6389.',
        art: drawn({
          archetype: 'rail',
          caption: 'bytes, not digits',
          values: [54, 55, 109],
          labels: ['’6’ = 54', '’7’ = 55', 'sum 109'],
          marks: [2],
          cursors: [{ at: 2, label: 'carry 10', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'no ’0’ was ever subtracted' },
          note: 'answers 6389',
        }),
        motifIds: [...BIG_ADD_MOTIFS, 'radix-place'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-multiply-string-numbers'),
    eyebrow: 'Where a product lands',
    method: 'Lattice · low at i+j+1, carry at i+j',
    accent: 'amber',
    requiredMotifIds: MULTIPLY_SLOT_MOTIFS,
    samples: [
      {
        id: 'mulslot-i-plus-j-plus-one',
        title: 'Slot I Plus J',
        trigger: 'Two digits meet · their slot is i+j+1',
        story:
          'In 12 × 34 the four digit products 3, 4, 6 and 8 each land at slot i + j + 1, so 1×4 and 2×3 both drop into slot 2 and add to 10 there while 2×4 sits alone in slot 3.',
        art: drawn({
          archetype: 'grid',
          caption: 'i plus j names the slot',
          // Row = digit of 12, column = digit of 34; the label carries its slot.
          values: [3, 4, 6, 8],
          labels: ['s1:3', 's2:4', 's2:6', 's3:8'],
          columns: 2,
          marks: [1, 2],
          // The two products that collide, drawn as one feeding the other.
          secondaryMarks: [1],
          focus: 2,
          band: { label: 'slot = i + j + 1, always' },
          note: '12 × 34',
        }),
        motifIds: [...MULTIPLY_SLOT_MOTIFS, 'right-to-left'],
      },
      {
        id: 'mulslot-shed-the-ten',
        title: 'Shed The Ten',
        trigger: 'Sum over 9? Keep the units, push the ten left',
        story:
          'In 12 × 34 the 6 from 2×3 already sits in slot 2 when 1×4 arrives, so the sum is 10: slot 2 keeps 0 and sheds the ten into slot 1, which reaches 4 once 1×3 lands, and the leading 0 is skipped to leave 408.',
        art: drawn({
          archetype: 'rail',
          caption: 'carry the moment it appears',
          // The buffer right after 1×4 meets the 6 in slot 2.
          values: [0, 1, 0, 8],
          labels: ['0', '1', '0', '8'],
          marks: [2],
          hollowMarks: [0],
          cursors: [{ at: 2, label: '4 + 6 = 10', tone: 'write', step: -1 }],
          band: { from: 1, to: 2, label: 'keep 0, carry 1 left' },
          note: 'reads 408 after 1×3',
        }),
        motifIds: [...MULTIPLY_SLOT_MOTIFS, 'carry-owed', 'rebuilt-output'],
      },
      {
        id: 'mulslot-one-slot-left',
        title: 'One Slot Left',
        trigger: 'Trailing slot untouched? Off by one',
        story:
          'Writing each product at slot i + j instead of i + j + 1 leaves the last of the four slots untouched, so 12 × 34 ends as 4, 0, 8, 0 and reads 4080, ten times the answer, while the carry of pair (0, 0) aims at slot −1, which does not exist.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one slot to the left',
          // Top: the buffer the correct pair (i+j, i+j+1) produces.
          values: [0, 4, 0, 8],
          labels: ['0', '4', '0', '8'],
          // Bottom: what landing at i+j produces — the ones slot never written.
          secondary: [4, 0, 8, 0],
          secondaryLabels: ['4', '0', '8', '0'],
          marks: [3],
          secondaryMarks: [3],
          cursors: [{ at: 3, label: 'never written', tone: 'pivot', lane: 'bottom' }],
          note: '4080, not 408',
        }),
        motifIds: [...MULTIPLY_SLOT_MOTIFS, 'right-to-left', 'zero-tail'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-multiply-strings'),
    eyebrow: 'm + n, at most one wasted',
    method: 'One buffer · skip one zero, join once',
    accent: 'ice',
    requiredMotifIds: MULTIPLY_BUFFER_MOTIFS,
    samples: [
      {
        id: 'mulstr-every-pair-once',
        title: 'Every Pair Once',
        trigger: 'Cross the digits · no row strings',
        story:
          'Every digit of 123 meets every digit of 45 exactly once, so the six products 4, 5, 8, 10, 12 and 15 fill one lattice, and 1×5 and 2×4 both land in slot 2 without either knowing the other exists.',
        art: drawn({
          archetype: 'loom',
          caption: 'every pair meets once',
          // Row-major products of 123 (rows) against 45 (columns).
          values: [4, 5, 8, 10, 12, 15],
          columns: 2,
          // Only the first `columns` labels are drawn, as column headers.
          labels: ['4', '5', '4', '5', '4', '5'],
          secondaryLabels: ['1', '2', '3'],
          marks: [1, 2],
          secondaryMarks: [1],
          focus: 2,
          band: { label: 'both land in slot 2' },
          note: '123 × 45 = 5535',
        }),
        motifIds: [...MULTIPLY_BUFFER_MOTIFS, 'carry-column'],
      },
      {
        id: 'mulstr-skip-one-zero',
        title: 'Skip One Zero',
        trigger: 'Read from the first non-zero slot',
        story:
          'The five-slot buffer for 123 × 45 holds 0, 5, 5, 3 and 5, and only the leading slot can ever stay empty, so the read skips that single zero and hands back 5535 rather than 05535.',
        art: drawn({
          archetype: 'crane',
          caption: 'five slots, four digits',
          // The answer being written out; the leading slot stays a spare.
          values: [0, 5, 5, 3, 5],
          labels: ['', '5', '5', '3', '5'],
          hollowMarks: [0],
          marks: [1],
          // The finished buffer overhead, leading zero and all.
          secondary: [0, 5, 5, 3, 5],
          secondaryLabels: ['0', '5', '5', '3', '5'],
          secondaryMarks: [0],
          cursors: [{ at: 0, label: 'skip one zero', tone: 'write', step: 0 }],
          note: '"05535" is the bug',
        }),
        motifIds: [...MULTIPLY_BUFFER_MOTIFS, 'rear-write-crane', 'rebuilt-output', 'zero-tail'],
      },
      {
        id: 'mulstr-six-zeros-one-survivor',
        title: 'Six Zeros, None Left',
        trigger: 'Zero operand? Answer "0" before the strip',
        story:
          'Multiplying 0 by 12345 would leave all six slots holding zero, and this code’s strip, which eats every leading zero, would walk clean off the end and return the empty string, so a "0" operand is answered with "0" before the loop starts.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'six zeros, one answer',
          values: [0, 0, 0, 0, 0, 0],
          labels: ['0', '0', '0', '0', '0', '0'],
          secondary: [0],
          secondaryLabels: ['answered first'],
          band: { label: 'the strip would eat all six' },
          note: '"0", never ""',
        }),
        motifIds: [...MULTIPLY_BUFFER_MOTIFS, 'zero-tail', 'rebuilt-output'],
      },
    ],
  },
  {
    problem: requireMathBasesProblem('prep-math-convert-decimal-to-base-n'),
    eyebrow: 'Remainders fall out backwards',
    method: 'Repeated divmod · reverse at the end',
    accent: 'amber',
    requiredMotifIds: BASE_N_MOTIFS,
    samples: [
      {
        id: 'basen-peel-and-divide',
        title: 'Peel And Divide',
        trigger: 'Quotient zero? Only then stop',
        story:
          '45 sheds the remainder 13 and becomes 2, then 2 sheds the remainder 2 and becomes 0, and the walk halts on that 0 rather than on any counted number of digits.',
        art: drawn({
          archetype: 'rail',
          caption: 'peel, divide, repeat',
          // The quotient after each division, 45 in base 16.
          values: [45, 2, 0],
          labels: ['45', '2', '0'],
          marks: [0],
          cursors: [
            { at: 0, label: '45 % 16 = 13', tone: 'read', step: 0 },
            { at: 1, label: '2 % 16 = 2', tone: 'read', step: 0 },
            { at: 2, label: 'stop', tone: 'pivot' },
          ],
          band: { from: 0, to: 2, label: 'the quotient decides when to stop' },
          note: '45 base 16',
        }),
        motifIds: BASE_N_MOTIFS,
      },
      {
        id: 'basen-table-stamps-d',
        title: 'The Table Stamps D',
        trigger: 'Remainder over 9? Look up a symbol',
        story:
          'The remainders leave 45 as 13 and then 2, the symbol table stamps 13 as D, and writing them into the answer from the rear puts 2 in front so the string reads 2D.',
        art: drawn({
          archetype: 'crane',
          caption: 'the table stamps D',
          // The answer buffer, most significant first.
          values: [2, 13],
          labels: ['2', 'D'],
          marks: [0],
          // Each remainder hangs above the slot it fills: 13 fell out first but is
          // written at the rear, so the 2 is the one that drops into the front slot.
          secondary: [2, 13],
          secondaryLabels: ['2 second', '13 first'],
          secondaryMarks: [0],
          cursors: [{ at: 0, label: '2 lands in front', tone: 'write', step: 0 }],
          note: '2D = 45',
        }),
        motifIds: [...BASE_N_MOTIFS, 'rear-write-crane', 'rebuilt-output'],
      },
      {
        id: 'basen-eleven-or-thirteen',
        title: 'Eleven Or Thirteen',
        trigger: 'Forgot the reverse? It still looks fine',
        story:
          'Peeling 13 in base 2 drops 1, then 0, then 1, then 1, and printing them in that order reads 1011, which is eleven — only the reversal 1101 is thirteen.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'eleven or thirteen',
          // Top: the remainders in arrival order.
          values: [1, 0, 1, 1],
          labels: ['1', '0', '1', '1'],
          // Bottom: the same four, reversed — the actual answer.
          secondary: [1, 1, 0, 1],
          secondaryLabels: ['1', '1', '0', '1'],
          // Every gate crosses, which is what a reversal looks like.
          marks: [0, 1, 2, 3],
          secondaryMarks: [3, 2, 1, 0],
          cursors: [
            { at: 0, label: 'first out', tone: 'read', step: 0 },
            { at: 3, label: 'printed last', tone: 'write', step: 0, lane: 'bottom' },
          ],
          band: { from: 0, to: 3 },
          note: 'unreversed = 11',
        }),
        motifIds: [...BASE_N_MOTIFS, 'rebuilt-output'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
