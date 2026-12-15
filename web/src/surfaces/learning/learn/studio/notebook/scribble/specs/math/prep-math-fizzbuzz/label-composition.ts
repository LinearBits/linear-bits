import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 15 → ["1","2","Fizz","4","Buzz","Fizz","7","8","Fizz","Buzz","11","Fizz","13","14","FizzBuzz"].
 * Trace of the label-composition variant (run instrumented; what was glued per value):
 *   1 itoa, 2 itoa, 3 +Fizz, 4 itoa, 5 +Buzz, 6 +Fizz, 7 itoa, 8 itoa, 9 +Fizz,
 *   10 +Buzz, 11 itoa, 12 +Fizz, 13 itoa, 14 itoa, 15 +Fizz +Buzz → "FizzBuzz".
 * out is appended to: len(out) = value after each turn, 15 at the end.
 * Totals: 4 Fizz, 2 Buzz, 1 FizzBuzz, 8 plain numbers — same list as the main way.
 * The boxes write "FzBz" for FizzBuzz: a box holds at most 4 letters.
 */

const blank = ['', '', '', '', ''];
const row1 = ['1', '2', 'Fizz', '4', 'Buzz'];
const row2 = ['Fizz', '7', '8', 'Fizz', 'Buzz'];
const row3 = ['11', 'Fizz', '13', '14', 'FzBz'];

const spec: ScribbleSpec = {
  itemId: 'prep-math-fizzbuzz',
  solution: {
    approachId: 'label-composition',
    label: 'Label composition',
    file: 'variants/label-composition.go',
  },
  title: 'FizzBuzz by gluing labels',
  kicker: 'Two stickers, Fizz and Buzz: stick on every one that fits, and 15 gets both',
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
        footer: 'This time: FizzBuzz is just Fizz and Buzz glued together.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ask in order, or glue stickers?',
      tone: 'pink',
      body: [
        'The main way asks one question at a time and stops at the first that fits, so the %15 question has to come first.',
        'This way asks **both** small questions every time and never stops early. A multiple of 3 gets a [[orange|Fizz]] sticker, a multiple of 5 gets a [[blue|Buzz]] sticker, and kid 15 gets both: FizzBuzz, with no 15 test at all.',
      ],
      note: 'B = all the letters written. Both ways write the same 15 words, so they cost the same; O(n + B) just counts the letters too.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick each word',
        cards: [
          {
            title: 'Ask %15 first',
            lines: ['one switch, four cases', '%15, then %3, then %5', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'crown',
          },
          {
            title: 'Glue labels',
            lines: ['start with a blank label', '%3 → glue on Fizz', '%5 → glue on Buzz'],
            value: 'O(n + B)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow the stickers.',
      },
    },
    {
      id: 'stickers',
      label: 'Two stickers',
      title: 'Ask both questions, glue what fits',
      tone: 'purple',
      body: [
        'Each kid starts with a **blank label**. Multiple of 3? Glue on [[orange|Fizz]]. Multiple of 5? Glue on [[blue|Buzz]]. Both questions are always asked.',
        'Still blank at the end? Then the kid says the number itself.',
      ],
      note: 'The Fizz question comes first in the code, so 15 says FizzBuzz, not BuzzFizz.',
      scene: {
        kind: 'grid',
        headline: 'Four kids, both questions each',
        rowLabels: ['3', '5', '7', '15'],
        colLabels: ['%3', '%5', 'says'],
        cells: [
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
        ],
        frames: [
          {
            hint: 'Four kids. Each asks %3, then %5, and glues on what fits.',
          },
          {
            hint: '3: 3 % 3 = 0 → glue on Fizz. 3 % 5 = 3 → nothing. Label: Fizz.',
            values: [
              ['Fizz', '–', 'Fizz'],
              ['', '', ''],
              ['', '', ''],
              ['', '', ''],
            ],
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: '5: 5 % 3 = 2 → nothing. 5 % 5 = 0 → glue on Buzz. Label: Buzz.',
            values: [
              ['Fizz', '–', 'Fizz'],
              ['–', 'Buzz', 'Buzz'],
              ['', '', ''],
              ['', '', ''],
            ],
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: '7: neither sticker fits. The label is still blank, so it says "7".',
            values: [
              ['Fizz', '–', 'Fizz'],
              ['–', 'Buzz', 'Buzz'],
              ['–', '–', '7'],
              ['', '', ''],
            ],
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: '15: both fit. Fizz goes on first, Buzz is glued after it: FizzBuzz.',
            values: [
              ['Fizz', '–', 'Fizz'],
              ['–', 'Buzz', 'Buzz'],
              ['–', '–', '7'],
              ['Fizz', 'Buzz', 'FzBz'],
            ],
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'blue', style: 'fill' },
              { r: 3, c: 0, tone: 'orange', style: 'fill' },
              { r: 3, c: 1, tone: 'blue', style: 'fill' },
              { r: 3, c: 2, tone: 'purple', style: 'fill' },
              { r: 3, c: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: '15', value: 'Fizz + Buzz', tone: 'purple' }],
            say: { text: 'no %15 question needed: the stickers add up', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-1',
      label: 'Kids 1 to 5',
      title: 'Build each label, kid by kid',
      tone: 'blue',
      body: [
        'out starts as an **empty list** with room for 15 labels. For each kid, build the label with the two stickers, then add it to the end of out.',
      ],
      note: 'FzBz in a box means FizzBuzz: a box only holds four letters.',
      scene: {
        kind: 'grid',
        headline: 'out, five labels to a row',
        cells: [blank, blank, blank],
        frames: [
          {
            hint: 'Start: out is empty, with room for 15 labels.',
            board: [{ label: 'len(out)', value: '0' }],
          },
          {
            hint: 'value = 1: no sticker fits, so the label becomes "1".',
            values: [['1', '', '', '', ''], blank, blank],
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'value', value: '1', tone: 'pink' },
              { label: 'label', value: 'blank → "1"' },
              { label: 'len(out)', value: '1' },
            ],
          },
          {
            hint: 'value = 2: no sticker fits either. The label is "2".',
            values: [['1', '2', '', '', ''], blank, blank],
            marks: [{ r: 0, c: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'value', value: '2', tone: 'pink' },
              { label: 'label', value: 'blank → "2"' },
              { label: 'len(out)', value: '2' },
            ],
          },
          {
            hint: 'value = 3: 3 % 3 = 0 → glue on Fizz. 3 % 5 is not 0. Label: Fizz.',
            values: [['1', '2', 'Fizz', '', ''], blank, blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '3', tone: 'pink' },
              { label: 'label', value: '+ Fizz → Fizz', tone: 'orange' },
              { label: 'len(out)', value: '3' },
            ],
          },
          {
            hint: 'value = 4: no sticker. The label is "4".',
            values: [['1', '2', 'Fizz', '4', ''], blank, blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '4', tone: 'pink' },
              { label: 'label', value: 'blank → "4"' },
              { label: 'len(out)', value: '4' },
            ],
          },
          {
            hint: 'value = 5: 5 % 3 is not 0, but 5 % 5 = 0 → glue on Buzz. Label: Buzz.',
            values: [row1, blank, blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '5', tone: 'pink' },
              { label: 'label', value: '+ Buzz → Buzz', tone: 'blue' },
              { label: 'len(out)', value: '5' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Kids 6 to 15',
      title: 'Keep gluing until kid 15',
      tone: 'green',
      body: [
        'Same two stickers for every kid. The [[orange|Fizz]] labels step along every third box and the [[blue|Buzz]] labels fill the last column.',
        'Kid 15 is the only one where **both** stickers fit, so its label is glued from two: [[purple|FizzBuzz]].',
      ],
      scene: {
        kind: 'grid',
        headline: 'out, carrying on from value = 6',
        cells: [row1, blank, blank],
        frames: [
          {
            hint: 'Row one is done: 1, 2, Fizz, 4, Buzz. Carry on with value = 6.',
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'len(out)', value: '5' }],
          },
          {
            hint: 'value = 6: 6 % 3 = 0 → Fizz. 6 % 5 is not 0.',
            values: [row1, ['Fizz', '', '', '', ''], blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '6', tone: 'pink' },
              { label: 'label', value: '+ Fizz → Fizz', tone: 'orange' },
            ],
          },
          {
            hint: 'value = 7 and 8: no sticker fits. The labels are "7" and "8".',
            values: [row1, ['Fizz', '7', '8', '', ''], blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, c2: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '7, 8', tone: 'pink' },
              { label: 'label', value: 'blank → number' },
            ],
          },
          {
            hint: 'value = 9: 9 % 3 = 0 → Fizz.',
            values: [row1, ['Fizz', '7', '8', 'Fizz', ''], blank],
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'value', value: '9', tone: 'pink' },
              { label: 'label', value: '+ Fizz → Fizz', tone: 'orange' },
            ],
          },
          {
            hint: 'value = 10: 10 % 3 is 1, nothing. 10 % 5 = 0 → Buzz.',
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
              { label: 'value', value: '10', tone: 'pink' },
              { label: 'label', value: '+ Buzz → Buzz', tone: 'blue' },
            ],
          },
          {
            hint: 'value = 11: no sticker. The label is "11".',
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
              { label: 'value', value: '11', tone: 'pink' },
              { label: 'label', value: 'blank → "11"' },
            ],
          },
          {
            hint: 'value = 12: 12 % 3 = 0 → Fizz.',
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
              { label: 'value', value: '12', tone: 'pink' },
              { label: 'label', value: '+ Fizz → Fizz', tone: 'orange' },
            ],
          },
          {
            hint: 'value = 13 and 14: no sticker fits. The labels are "13" and "14".',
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
              { label: 'value', value: '13, 14', tone: 'pink' },
              { label: 'label', value: 'blank → number' },
            ],
          },
          {
            hint: 'value = 15: %3 fits → Fizz, then %5 fits too → glue on Buzz. FizzBuzz!',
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
              { label: 'value', value: '15', tone: 'pink' },
              { label: 'label', value: 'Fizz + Buzz', tone: 'purple' },
              { label: 'len(out)', value: '15' },
            ],
            say: { text: 'both stickers fit, so both are glued on', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the 15 labels in order',
      tone: 'pink',
      body: [
        'Row by row: 1, 2, Fizz, 4, Buzz, Fizz, 7, 8, Fizz, Buzz, 11, Fizz, 13, 14, FizzBuzz. Exactly the main way’s list.',
        'Four [[orange|Fizz]], two [[blue|Buzz]], one [[purple|FizzBuzz]] and eight plain numbers: 4 + 2 + 1 + 8 = 15 labels.',
      ],
      scene: {
        kind: 'grid',
        headline: 'The finished list',
        cells: [row1, row2, row3],
        frames: [
          {
            hint: 'Every label was glued from stickers, or was the number when no sticker fit.',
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
            say: { text: '15 labels, read left to right, top to bottom ✓', tone: 'green' },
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
        'label is the blank sticker sheet. Two separate ifs glue on Fizz and Buzz; a third turns a still-blank label into the number. append adds it to out.',
      ],
      note: 'strconv.Itoa turns the number 7 into the text "7".',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc fizzbuzz(n int) []string {\n\tout := make([]string, 0, n)\n\tfor value := 1; value <= n; value++ {\n\t\tlabel := ""\n\t\tif value%3 == 0 {\n\t\t\tlabel += "Fizz"\n\t\t}\n\t\tif value%5 == 0 {\n\t\t\tlabel += "Buzz"\n\t\t}\n\t\tif label == "" {\n\t\t\tlabel = strconv.Itoa(value)\n\t\t}\n\t\tout = append(out, label)\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'out := make([]string, 0, n)',
            note: 'empty list, room for n labels',
            tone: 'teal',
            role: 'setup',
            why: 'Exactly n labels will be added, so reserving room up front saves regrowing the list.',
          },
          {
            match: 'for value := 1; value <= n; value++',
            note: 'each kid counts, 1 to n',
            tone: 'pink',
            role: 'loop',
            why: 'Kids count from 1, not 0, and the 15th kid is included.',
          },
          {
            match: 'label := ""',
            note: 'start with a blank label',
            tone: 'yellow',
            role: 'setup',
            why: 'Each kid’s label is built up from nothing by gluing stickers on.',
          },
          {
            match: 'if value%3 == 0',
            note: 'multiple of 3?',
            tone: 'orange',
            role: 'branch',
            why: 'Asked first so that 15 reads FizzBuzz, not BuzzFizz.',
          },
          {
            match: 'label += "Fizz"',
            note: 'glue on Fizz',
            tone: 'orange',
            role: 'update',
            why: 'Gluing instead of choosing means no separate % 15 question is needed.',
          },
          {
            match: 'if value%5 == 0',
            note: 'multiple of 5? (asked every time)',
            tone: 'blue',
            role: 'branch',
            why: 'Not an else: 15 must get both stickers, so both questions are always asked.',
          },
          {
            match: 'label += "Buzz"',
            note: 'glue Buzz on after it',
            tone: 'blue',
            role: 'update',
            why: 'For 15 this turns "Fizz" into "FizzBuzz"; for 5 it turns "" into "Buzz".',
          },
          {
            match: 'if label == ""',
            note: 'no sticker fit?',
            tone: 'green',
            role: 'compare',
            why: 'A label still blank means neither 3 nor 5 divides the number.',
          },
          {
            match: 'label = strconv.Itoa(value)',
            note: 'then say the number',
            tone: 'green',
            role: 'update',
            why: 'Itoa turns the number 7 into the text "7" for the list.',
          },
          {
            match: 'out = append(out, label)',
            note: 'add the label at the end',
            tone: 'purple',
            role: 'push',
            why: 'Labels go in counting order, so after kid 15 the list holds all 15 words.',
          },
          {
            match: 'return out',
            note: 'all 15 labels, in order',
            tone: 'purple',
            role: 'result',
            why: 'n = 15 hands back 1, 2, Fizz … 14, FizzBuzz: 4 Fizz, 2 Buzz, 1 FizzBuzz and 8 plain numbers.',
          },
        ],
        cost: {
          time: 'two tests and one label per number → O(n + B)',
          space: 'the n labels, B letters in all → O(n + B)',
        },
      },
    },
  ],
};

export default spec;
