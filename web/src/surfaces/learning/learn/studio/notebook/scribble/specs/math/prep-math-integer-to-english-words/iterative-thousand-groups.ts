import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-math-integer-to-english-words/iterative-thousand-groupsPart2';
import { digits } from '../_parts/prep-math-integer-to-english-words/iterative-thousand-groupsShared';

/*
 * Example: num = 12000345 → "Twelve Million Three Hundred Forty Five".
 * Trace of the iterative-thousand-groups variant (run instrumented):
 *   group 0: num 12000345, chunk 345 → thousandGroupWords(345):
 *       ≥ 100: [Three Hundred], value 45; ≥ 20: [+ Forty], value 5; > 0: [+ Five]
 *       → "Three Hundred Forty Five", scales[0] = "" → parts [Three Hundred Forty Five]
 *       num → 12000
 *   group 1: chunk 0 → skipped; num → 12
 *   group 2: chunk 12 → thousandGroupWords(12): only the ones check fires → "Twelve"
 *       + " Million" → parts [Three Hundred Forty Five, Twelve Million]; num → 0
 *   flip: left 0, right 1 → swap → [Twelve Million, Three Hundred Forty Five]; then 1 < 0 fails
 *   join with spaces.
 * Boxes hold 4 characters, so the parts boxes read "345" and "12 M".
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-integer-to-english-words',
  solution: {
    approachId: 'iterative-thousand-groups',
    label: 'Iterative thousand groups',
    file: 'variants/iterative-thousand-groups.go',
  },
  title: 'Integer to English, group by group',
  kicker: 'Peel three-digit groups off the right, spell each, then flip the list',
  steps: [
    {
      id: 'story',
      label: 'The prize cheque',
      title: 'Write the prize in words',
      tone: 'teal',
      body: [
        'You won a quiz! The prize cheque says [[teal|12,000,345]] coins in numbers, but a cheque must also show the amount in **words**, so nobody can sneak in an extra 0.',
        'Write it out, each word with a capital letter: what does the cheque say?',
      ],
      note: 'The number can be anything from 0 up to 2,147,483,647. 0 is the one special case: it is just "Zero".',
      scene: {
        kind: 'story',
        headline: '12,000,345 coins, in words?',
        props: [
          { icon: 'trophy', label: 'Quiz prize', sub: 'you won!', tone: 'yellow' },
          { icon: 'scroll', label: 'Cheque', sub: '12,000,345', tone: 'teal' },
          { icon: 'letters', label: 'In words', sub: 'capital letters', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'spell it', tone: 'faint', dashed: true },
        ],
        footer: 'This time: collect the groups right to left, then flip.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Front-first, or collect and flip?',
      tone: 'pink',
      body: [
        'The main way also cuts the number into three-digit chunks, but puts each new piece at the **front** of the answer, and spells a chunk with a helper that calls itself.',
        'This way adds each piece to the [[green|end]] of a list, then flips the list once at the very end. It spells a group in one straight run: hundreds, then tens, then ones.',
      ],
      note: 'g = groups (at most 4), L = letters in the answer. O(digits) and O(g + L) are the same tiny job here: neither way is faster.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to build the words',
        cards: [
          {
            title: 'Chunk + lookup',
            lines: ['peel chunks off the right', 'put each piece in front', 'the main way'],
            value: 'O(digits)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Thousand groups',
            lines: ['peel groups off the right', 'add each to the end', 'flip the list at the end'],
            value: 'O(g + L)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow collect-and-flip.',
      },
    },
    {
      id: 'groups',
      label: 'Groups of three',
      title: 'Cut the number into groups of three',
      tone: 'purple',
      body: [
        'Starting from the right, cut the digits into groups of three, the same groups the commas make: [[blue|12]] , [[orange|000]] , [[green|345]].',
        'Each group is a number below 1000, and each has a **scale word**: none for group 0, then Thousand, Million, Billion.',
      ],
      note: 'So we only ever have to spell numbers from 1 to 999.',
      scene: {
        kind: 'array',
        headline: '12000345 cut from the right',
        showIndex: false,
        rows: [{ label: 'num', values: digits }],
        frames: [
          {
            hint: 'The number 12000345. Cut it from the right, three digits at a time.',
          },
          {
            hint: 'Group 0, the last three digits: 345. It has no scale word.',
            marks: [{ from: 5, to: 7, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'group 0', value: '345', tone: 'green' },
              { label: 'scale', value: '(none)' },
            ],
          },
          {
            hint: 'Group 1: 000. Its scale word would be Thousand, but the group is zero.',
            marks: [
              { from: 5, to: 7, tone: 'green', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'group 1', value: '000', tone: 'orange' },
              { label: 'scale', value: 'Thousand' },
            ],
          },
          {
            hint: 'Group 2, what is left: 12. Its scale word is Million.',
            marks: [
              { from: 5, to: 7, tone: 'green', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'group 2', value: '12', tone: 'blue' },
              { label: 'scale', value: 'Million' },
            ],
            say: { text: '12 Million, 000 Thousand, 345', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'spell-345',
      label: 'Spell 345',
      title: 'Spell a group in one straight run',
      tone: 'green',
      body: [
        'thousandGroupWords spells one group with three checks, top to bottom, each adding words to a list: hundreds first, then tens, then what is left.',
        'For 345: [[green|Three Hundred]], then [[orange|Forty]], then [[blue|Five]]. No calling itself, just one run.',
      ],
      note: 'From 10 to 19 the tens check is skipped (it is below 20), and the number gets its own word, like Twelve.',
      scene: {
        kind: 'array',
        headline: 'thousandGroupWords(345)',
        showIndex: false,
        rows: [{ label: 'group', values: [3, 4, 5] }],
        frames: [
          {
            hint: 'value = 345. The word list starts empty.',
            board: [
              { label: 'value', value: '345' },
              { label: 'words', value: '(empty)' },
            ],
          },
          {
            hint: '345 ≥ 100: add belowTwenty[3] and "Hundred". value %= 100 → 45.',
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'value', value: '45' },
              { label: 'words', value: 'Three Hundred', tone: 'green' },
            ],
          },
          {
            hint: '45 ≥ 20: add tens[4] = "Forty". value %= 10 → 5.',
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '5' },
              { label: 'words', value: '+ Forty', tone: 'orange' },
            ],
          },
          {
            hint: '5 > 0: add belowTwenty[5] = "Five". Join the list with spaces.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '5' },
              { label: 'words', value: '+ Five', tone: 'blue' },
            ],
            say: { text: 'Three Hundred Forty Five', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Group by group',
      title: 'Peel groups off the right end',
      tone: 'blue',
      body: [
        'chunk = num % 1000 is the last group. If it is not 0, spell it, add its scale word, and add the piece to the **end** of parts.',
        'Then num /= 1000 throws that group away and the group number goes up. A [[orange|zero group]] is skipped, so no "Thousand" appears.',
      ],
      note: 'In the parts list, 345 stands for "Three Hundred Forty Five" and 12 M for "Twelve Million".',
      scene: {
        kind: 'array',
        headline: 'chunk = num % 1000, then num /= 1000',
        showIndex: false,
        rows: [{ label: 'num', values: digits }],
        frames: [
          {
            hint: 'Start: num = 12000345, group = 0, parts is empty.',
            strip: { label: 'parts', items: [] },
            board: [
              { label: 'num', value: '12000345' },
              { label: 'group', value: '0' },
            ],
          },
          {
            hint: 'chunk = 345 → "Three Hundred Forty Five". scales[0] is empty: no scale word.',
            marks: [{ from: 5, to: 7, tone: 'green', style: 'bracket' }],
            strip: { label: 'parts', items: ['345'] },
            board: [
              { label: 'num', value: '12000345' },
              { label: 'group', value: '0 (no scale)' },
              { label: 'chunk', value: '345', tone: 'green' },
            ],
          },
          {
            hint: 'num /= 1000 → 12000, group 1. chunk = 0: skipped, so no Thousand.',
            marks: [
              { from: 5, to: 7, tone: 'faint', style: 'cross' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'parts', items: ['345'] },
            board: [
              { label: 'num', value: '12000' },
              { label: 'group', value: '1 (Thousand)' },
              { label: 'chunk', value: '0 → skip', tone: 'orange' },
            ],
          },
          {
            hint: 'num /= 1000 → 12, group 2. chunk 12 → "Twelve" + " Million", added at the end.',
            marks: [
              { from: 2, to: 7, tone: 'faint', style: 'cross' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'parts', items: ['345', '12 M'] },
            board: [
              { label: 'num', value: '12' },
              { label: 'group', value: '2 (Million)' },
              { label: 'chunk', value: '12', tone: 'blue' },
            ],
          },
          {
            hint: 'num /= 1000 → 0, so the loop stops. The pieces are in backwards order.',
            marks: [{ from: 0, to: 7, tone: 'faint', style: 'cross' }],
            strip: { label: 'parts', items: ['345', '12 M'] },
            board: [
              { label: 'num', value: '0' },
              { label: 'group', value: '3' },
            ],
            say: { text: 'smallest group first: backwards for reading', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Flip the list',
      title: 'Swap the ends until they meet',
      tone: 'orange',
      body: [
        'Groups were found right to left, but we read numbers left to right. So two pointers, [[pink|left]] and [[blue|right]], swap the end pieces and step inwards.',
        'When left is no longer before right, the list is flipped.',
      ],
      note: 'Two pieces need one swap. Four pieces (a number in the billions) would need two.',
      scene: {
        kind: 'array',
        headline: 'parts, flipped in place',
        rows: [{ label: 'parts', values: ['345', '12 M'] }],
        frames: [
          {
            hint: 'parts holds the pieces right to left: 345 first, then 12 Million.',
            pointers: [
              { at: 0, label: 'left', tone: 'pink' },
              { at: 1, label: 'right', tone: 'blue' },
            ],
            board: [
              { label: 'left', value: '0', tone: 'pink' },
              { label: 'right', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'left 0 < right 1: swap the two pieces.',
            fresh: true,
            values: [['12 M', '345']],
            pointers: [
              { at: 0, label: 'left', tone: 'pink' },
              { at: 1, label: 'right', tone: 'blue' },
            ],
            hops: [{ from: 0, to: 1, tone: 'orange', both: true }],
            board: [
              { label: 'left', value: '0', tone: 'pink' },
              { label: 'right', value: '1', tone: 'blue' },
              { label: 'swap', value: 'parts[0] ↔ parts[1]', tone: 'orange' },
            ],
          },
          {
            hint: 'Step inwards: left = 1, right = 0. Not left < right any more, so stop.',
            pointers: [
              { at: 1, label: 'left', tone: 'pink' },
              { at: 0, label: 'right', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'left', value: '1', tone: 'pink' },
              { label: 'right', value: '0', tone: 'blue' },
            ],
            say: { text: 'biggest group first, the way we read it', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
