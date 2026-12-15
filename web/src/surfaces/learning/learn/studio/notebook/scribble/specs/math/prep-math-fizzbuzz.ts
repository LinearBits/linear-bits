import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 15 → ["1","2","Fizz","4","Buzz","Fizz","7","8","Fizz","Buzz","11","Fizz","13","14","FizzBuzz"].
 * Trace from the catalog solution (which case fires for each i):
 *   1 else, 2 else, 3 %3, 4 else, 5 %5, 6 %3, 7 else, 8 else, 9 %3, 10 %5,
 *   11 else, 12 %3, 13 else, 14 else, 15 %15.
 * Totals: 4 Fizz (3, 6, 9, 12), 2 Buzz (5, 10), 1 FizzBuzz (15), 8 plain numbers.
 * Asking %3 first would give 15 → "Fizz" (wrong), which is why %15 goes first.
 * The boxes write "FzBz" for FizzBuzz: a box holds at most 4 letters.
 */

const blank = ['', '', '', '', ''];
const row1 = ['1', '2', 'Fizz', '4', 'Buzz'];
const row2 = ['Fizz', '7', '8', 'Fizz', 'Buzz'];
const row3 = ['11', 'Fizz', '13', '14', 'FzBz'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-fizzbuzz',
  title: 'How FizzBuzz works',
  kicker: 'A counting game, two clap words, and one question that must go first',
  steps: [
    {
      id: 'story',
      label: 'The counting game',
      title: 'Count to 15, but swap some numbers',
      tone: 'teal',
      body: [
        'Fifteen kids stand in a circle and count out loud: 1, 2, 3… up to 15.',
        'The rules: a multiple of 3 says [[orange|Fizz]]. A multiple of 5 says [[blue|Buzz]]. A multiple of **both** says [[purple|FizzBuzz]]. Everyone else just says their number.',
      ],
      note: 'The answer is a list of 15 words, one per kid, in counting order.',
      scene: {
        kind: 'story',
        headline: 'What does each of the 15 kids say?',
        props: [
          {
            icon: 'person',
            label: 'Count 1 to 15',
            sub: 'one kid each',
            tone: 'teal',
            badge: '15',
          },
          { icon: 'bulb', label: 'Fizz', sub: 'multiple of 3', tone: 'orange' },
          { icon: 'bulb', label: 'Buzz', sub: 'multiple of 5', tone: 'blue' },
          { icon: 'crown', label: 'FizzBuzz', sub: '3 and 5', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 0, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Otherwise the kid just says the number.',
      },
    },
    {
      id: 'order',
      label: 'Which question first?',
      title: 'The order of the questions matters',
      tone: 'red',
      body: [
        'The obvious plan asks "is it a multiple of 3?" first. For kid 15 the answer is yes, so it says [[orange|Fizz]] and stops. It never gets to say [[purple|FizzBuzz]]!',
        'The fix: ask the **strictest** question first. Check 15, then 3, then 5.',
      ],
      note: 'A switch stops at the first case that is true, so the order of the cases is the whole trick.',
      scene: {
        kind: 'cards',
        headline: 'Kid 15: what gets said?',
        cards: [
          {
            title: 'Ask %3 first',
            lines: ['15 % 3 = 0 → Fizz, stop', 'the FizzBuzz case', 'is never reached'],
            value: 'Fizz ✗',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Ask %15 first',
            lines: ['15 % 15 = 0 → FizzBuzz', 'then ask %3', 'then ask %5'],
            value: 'FizzBuzz ✓',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'both',
      label: 'Why 15?',
      title: 'A multiple of 3 and 5 is a multiple of 15',
      tone: 'purple',
      body: [
        'Lay the kids out in rows of five. Shade the multiples of 3 [[orange|orange]] and the multiples of 5 [[blue|blue]].',
        'Only one kid is in **both** lists: 15. Since 3 × 5 = 15, "divisible by 3 and by 5" is the same as "divisible by 15", one single test.',
      ],
      scene: {
        kind: 'grid',
        headline: 'Kids 1 to 15, five to a row',
        cells: [
          [1, 2, 3, 4, 5],
          [6, 7, 8, 9, 10],
          [11, 12, 13, 14, 15],
        ],
        frames: [
          {
            hint: 'Fifteen kids, five in each row.',
          },
          {
            hint: 'Multiples of 3: 3, 6, 9, 12, 15. Every third kid.',
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 4, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'n % 3 = 0', value: '3, 6, 9, 12, 15', tone: 'orange' }],
          },
          {
            hint: 'Multiples of 5: 5, 10, 15. The whole last column.',
            marks: [
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 4, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'n % 5 = 0', value: '5, 10, 15', tone: 'blue' }],
          },
          {
            hint: 'Only 15 is in both lists, and 15 % 15 = 0. One test catches it.',
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 4, tone: 'purple', style: 'fill' },
              { r: 2, c: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'both', value: '15 only', tone: 'purple' },
              { label: '3 × 5', value: '15' },
            ],
            say: { text: 'divisible by 3 and 5 = divisible by 15', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-1',
      label: 'Kids 1 to 5',
      title: 'Fill the answer slots, kid by kid',
      tone: 'blue',
      body: [
        'The answer is 15 empty slots. For each kid **i**, ask the three questions in order, 15 then 3 then 5, and write the first word that fits.',
        'No question fits? Write the number itself.',
      ],
      note: 'FzBz in a box means FizzBuzz: a box only holds four letters.',
      scene: {
        kind: 'grid',
        headline: 'out: 15 slots, five to a row',
        cells: [blank, blank, blank],
        frames: [
          {
            hint: 'Start: every slot is empty.',
            board: [{ label: 'out', value: '15 empty slots' }],
          },
          {
            hint: 'i = 1: not a multiple of 15, 3 or 5. Write "1".',
            values: [['1', '', '', '', ''], blank, blank],
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'i', value: '1', tone: 'pink' },
              { label: 'fits', value: 'none → number' },
            ],
          },
          {
            hint: 'i = 2: no question fits either. Write "2".',
            values: [['1', '2', '', '', ''], blank, blank],
            marks: [{ r: 0, c: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'i', value: '2', tone: 'pink' },
              { label: 'fits', value: 'none → number' },
            ],
          },
          {
            hint: 'i = 3: 3 % 15 is not 0, but 3 % 3 = 0. Write Fizz.',
            values: [['1', '2', 'Fizz', '', ''], blank, blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '3', tone: 'pink' },
              { label: 'fits', value: '% 3 → Fizz', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 4: nothing fits. Write "4".',
            values: [['1', '2', 'Fizz', '4', ''], blank, blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '4', tone: 'pink' },
              { label: 'fits', value: 'none → number' },
            ],
          },
          {
            hint: 'i = 5: not 15, not 3, but 5 % 5 = 0. Write Buzz.',
            values: [row1, blank, blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '5', tone: 'pink' },
              { label: 'fits', value: '% 5 → Buzz', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Kids 6 to 15',
      title: 'Keep going until kid 15',
      tone: 'green',
      body: [
        'Same three questions for every kid. Watch the [[orange|Fizz]] slots step along every third box and the [[blue|Buzz]] slots fill the last column.',
        'Kid 15 is where the order pays off: the **15** question is asked first, so it gets [[purple|FizzBuzz]].',
      ],
      note: 'out[i-1] because slots are numbered from 0 while the kids count from 1.',
      scene: {
        kind: 'grid',
        headline: 'out, carrying on from i = 6',
        cells: [row1, blank, blank],
        frames: [
          {
            hint: 'Row one is done: 1, 2, Fizz, 4, Buzz. Carry on with i = 6.',
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'next i', value: '6', tone: 'pink' }],
          },
          {
            hint: 'i = 6: 6 % 3 = 0. Fizz.',
            values: [row1, ['Fizz', '', '', '', ''], blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '6', tone: 'pink' },
              { label: 'fits', value: '% 3 → Fizz', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 7 and i = 8: nothing fits. Write "7" and "8".',
            values: [row1, ['Fizz', '7', '8', '', ''], blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, c2: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '7, 8', tone: 'pink' },
              { label: 'fits', value: 'none → number' },
            ],
          },
          {
            hint: 'i = 9: 9 % 3 = 0. Fizz.',
            values: [row1, ['Fizz', '7', '8', 'Fizz', ''], blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '9', tone: 'pink' },
              { label: 'fits', value: '% 3 → Fizz', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 10: 10 % 3 is 1, but 10 % 5 = 0. Buzz.',
            values: [row1, row2, blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '10', tone: 'pink' },
              { label: 'fits', value: '% 5 → Buzz', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 11: nothing fits. Write "11".',
            values: [row1, row2, ['11', '', '', '', '']],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '11', tone: 'pink' },
              { label: 'fits', value: 'none → number' },
            ],
          },
          {
            hint: 'i = 12: 12 % 3 = 0. Fizz.',
            values: [row1, row2, ['11', 'Fizz', '', '', '']],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '12', tone: 'pink' },
              { label: 'fits', value: '% 3 → Fizz', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 13 and i = 14: nothing fits. Write "13" and "14".',
            values: [row1, row2, ['11', 'Fizz', '13', '14', '']],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 2, c2: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '13, 14', tone: 'pink' },
              { label: 'fits', value: 'none → number' },
            ],
          },
          {
            hint: 'i = 15: the first question, 15 % 15 = 0, already fits. FizzBuzz!',
            values: [row1, row2, row3],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 4, tone: 'purple', style: 'fill' },
              { r: 2, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '15', tone: 'pink' },
              { label: 'fits', value: '% 15 → FizzBuzz', tone: 'purple' },
            ],
            say: { text: 'asked first, so 15 never falls into the Fizz case', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the 15 slots in order',
      tone: 'pink',
      body: [
        'Row by row: 1, 2, Fizz, 4, Buzz, Fizz, 7, 8, Fizz, Buzz, 11, Fizz, 13, 14, FizzBuzz.',
        'Four [[orange|Fizz]], two [[blue|Buzz]], one [[purple|FizzBuzz]] and eight plain numbers: 4 + 2 + 1 + 8 = 15 slots.',
      ],
      scene: {
        kind: 'grid',
        headline: 'The finished list',
        cells: [row1, row2, row3],
        frames: [
          {
            hint: 'Every slot is filled in one pass: each kid stops at the first question that fits.',
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'Fizz', value: '4', tone: 'orange' },
              { label: 'Buzz', value: '2', tone: 'blue' },
              { label: 'FizzBuzz', value: '1', tone: 'purple' },
              { label: 'numbers', value: '8' },
            ],
            say: { text: '15 slots, read left to right, top to bottom ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'out is the row of empty slots. The loop is the kids counting, and the switch asks the three questions in the safe order: 15, then 3, then 5.',
      ],
      note: 'strconv.Itoa turns the number 7 into the text "7".',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n)\n\nfunc fizzbuzz(n int) []string {\n\tout := make([]string, n)\n\tfor i := 1; i <= n; i++ {\n\t\tswitch {\n\t\tcase i%15 == 0:\n\t\t\tout[i-1] = "FizzBuzz"\n\t\tcase i%3 == 0:\n\t\t\tout[i-1] = "Fizz"\n\t\tcase i%5 == 0:\n\t\t\tout[i-1] = "Buzz"\n\t\tdefault:\n\t\t\tout[i-1] = strconv.Itoa(i)\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'out := make([]string, n)',
            note: 'n empty answer slots',
            tone: 'teal',
            role: 'setup',
            why: 'We know there are exactly n answers, so all 15 slots are made up front and filled by position.',
          },
          {
            match: 'for i := 1; i <= n; i++',
            note: 'each kid counts, 1 to n',
            tone: 'pink',
            role: 'loop',
            why: 'The kids count from 1, not 0, so i starts at 1 and slot i−1 holds kid i.',
          },
          {
            match: 'switch {',
            note: 'ask the questions in order',
            tone: 'purple',
            role: 'branch',
            why: 'A bare switch stops at the first case that is true, so the order of the cases is the order of the questions.',
          },
          {
            match: 'case i%15 == 0',
            note: 'strictest question first',
            tone: 'purple',
            role: 'compare',
            why: 'Divisible by 3 and 5 means divisible by 15; asking it first stops kid 15 from saying only Fizz.',
          },
          {
            match: 'out[i-1] = "FizzBuzz"',
            note: 'kid 15 says FizzBuzz',
            tone: 'purple',
            role: 'store',
            why: 'Slot i−1 belongs to kid i, so kid 15 fills the last slot.',
          },
          {
            match: 'case i%3 == 0',
            note: 'multiple of 3: Fizz',
            tone: 'orange',
            role: 'compare',
            why: 'Reached only when 15 failed, so a yes here means 3 but not 5: kids 3, 6, 9, 12.',
          },
          {
            match: 'out[i-1] = "Fizz"',
            note: 'Fizz in every third slot',
            tone: 'orange',
            role: 'store',
            why: 'Four kids land here in 1 to 15.',
          },
          {
            match: 'case i%5 == 0',
            note: 'multiple of 5: Buzz',
            tone: 'blue',
            role: 'compare',
            why: 'Reached only when 15 and 3 failed, so it catches 5 and 10.',
          },
          {
            match: 'out[i-1] = "Buzz"',
            note: 'Buzz for kids 5 and 10',
            tone: 'blue',
            role: 'store',
            why: 'The fives that are not also threes fill the last column.',
          },
          {
            match: 'strconv.Itoa(i)',
            note: 'nothing fits: write the number',
            tone: 'green',
            role: 'store',
            why: 'The answer is a list of text, so the number 7 must become the text "7".',
          },
          {
            match: 'return out',
            note: '1, 2, Fizz, … FizzBuzz',
            tone: 'green',
            role: 'result',
            why: 'Every slot is filled in one pass, so the list is ready in order.',
          },
        ],
        cost: {
          time: 'three quick tests per number → O(n)',
          space: 'the n-slot answer list → O(n)',
        },
      },
    },
  ],
};

export default spec;
