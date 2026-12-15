import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): push(5) push(3) push(7) min() push(2) min() pop() min()
 * pop() pop() min() → 3, 2, 2, 3, 7, 3, 5.
 * Instrumented trace of variants/parallel-minimum-stack.go (bottom → top):
 *   push(5)  values [5]        minimums [5]
 *   push(3)  values [5 3]      minimums [5 3]
 *   push(7)  values [5 3 7]    minimums [5 3 3]
 *   min() → 3
 *   push(2)  values [5 3 7 2]  minimums [5 3 3 2]
 *   min() → 2
 *   pop() → 2   values [5 3 7]  minimums [5 3 3]
 *   min() → 3
 *   pop() → 7   values [5 3]    minimums [5 3]
 *   pop() → 3   values [5]      minimums [5]
 *   min() → 5
 * The rows draw both towers lying down: plate on the left, top on the right.
 */

const _ = '';

const towers: ArrayScene['rows'] = [
  { label: 'values', values: [_, _, _, _] },
  { label: 'minimums', values: [_, _, _, _] },
];

const top = (at: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { row: 1, at, label: 'top', tone: 'purple' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-implement-stack-with-min',
  solution: {
    approachId: 'parallel-minimum-stack',
    label: 'Parallel minimum stack',
    file: 'variants/parallel-minimum-stack.go',
  },
  title: 'Stack with Min using twin towers',
  kicker: 'Beside the pancake tower, a twin tower of notes that rises and falls with it',
  steps: [
    {
      id: 'story',
      label: 'The pancake tower',
      title: 'What is the smallest pancake?',
      tone: 'teal',
      body: [
        'A chef stacks pancakes on a plate, each with its size written on it. New pancakes go on **top**, and you can only take from the top.',
        'Every now and then someone asks: [[pink|what is the smallest pancake in the tower?]] The answer must be instant, even for a tall tower.',
      ],
      note: 'Three buttons: push(size), pop() and min(). An empty plate answers 0.',
      scene: {
        kind: 'story',
        headline: 'Push, pop, and ask for the smallest',
        props: [
          { icon: 'person', label: 'Chef', sub: 'push and pop', tone: 'orange' },
          { icon: 'plates', label: 'Pancake tower', sub: 'top only', tone: 'blue' },
          { icon: 'magnifier', label: 'min()', sub: 'smallest in tower', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'stack', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: a second tower of notes beside the first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Notes on nodes, or a twin tower?',
      tone: 'pink',
      body: [
        'The main way makes every pancake a little **node** that carries its size, its [[blue|note]] (the smallest size from it down to the plate) and a link to the node below.',
        'This way keeps [[green|two plain towers]] side by side: one of sizes, one of notes. They always have the same height, so push and pop touch both tops together.',
      ],
      note: 'Same notes, same answers, same speed — just kept in two lists instead of linked nodes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the notes',
        cards: [
          {
            title: 'Note on a node',
            lines: ['node: size + note', 'and a link below', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Twin towers',
            lines: ['sizes in one tower', 'notes in a twin tower', 'same height, always'],
            value: 'O(1)',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
        footer: 'Here we follow the twin towers.',
      },
    },
    {
      id: 'twins',
      label: 'The twin towers',
      title: 'The two towers move together',
      tone: 'blue',
      body: [
        'Every push puts the size on the [[orange|values]] tower **and** a note on the [[blue|minimums]] tower: the smaller of the new size and the note below it.',
        'Every pop cuts both towers back to the same height. So the top note always belongs to the top pancake.',
      ],
      note: 'The towers are drawn lying on their side: plate on the left, top on the right.',
      scene: {
        kind: 'array',
        headline: 'note = min(new size, note below)',
        showIndex: false,
        rows: [
          { label: 'values', values: [5, 3, 7, _] },
          { label: 'minimums', values: [5, 3, 3, _] },
        ],
        frames: [
          {
            hint: 'Sizes 5, 3, 7 and notes 5, 3, 3: both towers are 3 high.',
            pointers: top(2),
            board: [{ label: 'height', value: '3 and 3', tone: 'purple' }],
          },
          {
            hint: 'push(2): 2 goes on the values tower, min(2, 3) = 2 on the minimums tower.',
            values: [
              [5, 3, 7, 2],
              [5, 3, 3, 2],
            ],
            pointers: top(3),
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'blue', style: 'ring' },
            ],
            hops: [{ row: 1, from: 2, to: 3, tone: 'blue', label: 'min(2, 3)' }],
            board: [{ label: 'height', value: '4 and 4', tone: 'purple' }],
          },
          {
            hint: 'pop(): both towers lose their top. The note on top is 3 again.',
            values: [
              [5, 3, 7, _],
              [5, 3, 3, _],
            ],
            pointers: top(2),
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'height', value: '3 and 3', tone: 'purple' },
              { label: 'min()', value: '3', tone: 'pink' },
            ],
            say: { text: 'cut both to the same height: they never drift', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'pushing',
      label: 'Pushing',
      title: 'Push, push, push, ask',
      tone: 'green',
      body: [
        'Top row: the [[orange|values]] tower of sizes. Bottom row: the [[blue|minimums]] tower of notes. The purple arrow marks the top of both.',
        'min() never looks down the tower. It reads one number: the top of the minimums tower.',
      ],
      note: 'Each push adds one number to each tower.',
      scene: {
        kind: 'array',
        headline: 'Plate on the left, top on the right',
        showIndex: false,
        rows: towers,
        frames: [
          {
            hint: 'push(5): the first pancake. Nothing below it, so its note is 5.',
            values: [
              [5, _, _, _],
              [5, _, _, _],
            ],
            pointers: top(0),
            board: [
              { label: 'call', value: 'push(5)', tone: 'green' },
              { label: 'note', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'push(3): 3 is smaller than the note below (5), so its note is 3.',
            values: [
              [5, 3, _, _],
              [5, 3, _, _],
            ],
            pointers: top(1),
            board: [
              { label: 'call', value: 'push(3)', tone: 'green' },
              { label: 'note', value: 'min(3, 5) = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'push(7): the note below (3) is smaller, so the twin tower gets 3 again.',
            values: [
              [5, 3, 7, _],
              [5, 3, 3, _],
            ],
            pointers: top(2),
            board: [
              { label: 'call', value: 'push(7)', tone: 'green' },
              { label: 'note', value: 'min(7, 3) = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'min(): read the top of the minimums tower. 3.',
            pointers: top(2),
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'push(2): a new smallest! min(2, 3) = 2.',
            values: [
              [5, 3, 7, 2],
              [5, 3, 3, 2],
            ],
            pointers: top(3),
            board: [
              { label: 'call', value: 'push(2)', tone: 'green' },
              { label: 'note', value: 'min(2, 3) = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'min(): the top note is 2.',
            pointers: top(3),
            marks: [{ row: 1, from: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '2', tone: 'pink' },
            ],
            say: { text: 'both towers are 4 high', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'popping',
      label: 'Popping',
      title: 'Pop, ask, pop, pop, ask',
      tone: 'orange',
      body: [
        'Each pop hands back the top size and cuts [[orange|both towers]] down by one. The note that shows up on top was written when that pancake went on — and it is still true.',
        'A crossed-out number was just cut off its tower.',
      ],
      note: 'A note only depends on what is below it, and popping never changes what is below.',
      scene: {
        kind: 'array',
        headline: 'Both towers shrink together',
        showIndex: false,
        rows: [
          { label: 'values', values: [5, 3, 7, 2] },
          { label: 'minimums', values: [5, 3, 3, 2] },
        ],
        frames: [
          {
            hint: 'Four pancakes: sizes 5, 3, 7, 2 and notes 5, 3, 3, 2.',
            pointers: top(3),
            board: [{ label: 'height', value: '4 and 4', tone: 'purple' }],
          },
          {
            hint: 'pop(): hand back the 2 and cut both towers to 3. Answer 2.',
            values: [
              [5, 3, 7, _],
              [5, 3, 3, _],
            ],
            pointers: top(2),
            board: [
              { label: 'call', value: 'pop()', tone: 'blue' },
              { label: 'gives', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'min(): the top note is 3 again — it was waiting under the 2 all along.',
            pointers: top(2),
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'pop(): hand back the 7. Answer 7.',
            values: [
              [5, 3, _, _],
              [5, 3, _, _],
            ],
            pointers: top(1),
            board: [
              { label: 'call', value: 'pop()', tone: 'blue' },
              { label: 'gives', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'pop(): hand back the 3. Answer 3. Only the 5 is left in each tower.',
            values: [
              [5, _, _, _],
              [5, _, _, _],
            ],
            pointers: top(0),
            board: [
              { label: 'call', value: 'pop()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'min(): the top note is 5. The 3 is gone, and its note went with it.',
            pointers: top(0),
            marks: [{ row: 1, from: 0, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'min()', tone: 'blue' },
              { label: 'gives', value: '5', tone: 'pink' },
            ],
            say: { text: 'answers: 3, 2, 2, 3, 7, 3, 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the buttons said',
      tone: 'pink',
      body: [
        'Seven calls gave answers: min 3, min 2, pop 2, min 3, pop 7, pop 3, min 5 — the same as the main way.',
        'Every min() was one look at the top of the minimums tower — never a walk down the pancakes.',
      ],
      note: 'Answers: 3, 2, 2, 3, 7, 3, 5.',
      scene: {
        kind: 'array',
        headline: 'Each call that answers',
        showIndex: false,
        rows: [
          { label: 'call', values: ['min', 'min', 'pop', 'min', 'pop', 'pop', 'min'] },
          { label: 'gives', values: [3, 2, 2, 3, 7, 3, 5] },
        ],
        frames: [
          {
            hint: 'Pink: min() answers, read off the minimums tower. Blue: pancakes popped.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, to: 5, tone: 'blue', style: 'fill' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'min()', value: '4 calls', tone: 'pink' },
              { label: 'pop()', value: '3 calls', tone: 'blue' },
            ],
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
        'values is the tower of sizes and minimums is its twin tower of notes. Push appends to both; Pop cuts both to the same length, last; Min reads the twin’s top.',
      ],
      note: 'minimum starts as the new value and drops to the note below if that is smaller.',
      scene: {
        kind: 'code',
        code: 'type MinStack struct {\n\tvalues   []int\n\tminimums []int\n}\n\nfunc (s *MinStack) Push(val int) {\n\ts.values = append(s.values, val)\n\tminimum := val\n\tif len(s.minimums) > 0 && s.minimums[len(s.minimums)-1] < minimum {\n\t\tminimum = s.minimums[len(s.minimums)-1]\n\t}\n\ts.minimums = append(s.minimums, minimum)\n}\n\nfunc (s *MinStack) Pop() int {\n\tif len(s.values) == 0 {\n\t\treturn 0\n\t}\n\tlast := len(s.values) - 1\n\tvalue := s.values[last]\n\ts.values = s.values[:last]\n\ts.minimums = s.minimums[:last]\n\treturn value\n}\n\nfunc (s *MinStack) Min() int {\n\tif len(s.minimums) == 0 {\n\t\treturn 0\n\t}\n\treturn s.minimums[len(s.minimums)-1]\n}\n\nfunc implementStackWithMin() *MinStack {\n\treturn &MinStack{}\n}\n',
        notes: [
          {
            match: 'values   []int',
            note: 'the tower of sizes',
            tone: 'orange',
            role: 'setup',
            why: 'The real stack of pancakes, bottom first.',
          },
          {
            match: 'minimums []int',
            note: 'the twin tower of notes',
            tone: 'blue',
            role: 'setup',
            why: 'One note per pancake records the smallest size at or below it, so min never has to search.',
          },
          {
            match: 's.values = append(s.values, val)',
            note: 'the size goes on its tower',
            tone: 'green',
            role: 'push',
            why: 'Push stacks the pancake as usual.',
          },
          {
            match: 'minimum := val',
            note: 'start with my own size',
            tone: 'blue',
            role: 'setup',
            why: 'If the tower is empty, or this pancake is smallest, its own size is the note.',
          },
          {
            match: 'if len(s.minimums) > 0 &&',
            note: 'note below smaller? copy it',
            tone: 'blue',
            role: 'compare',
            why: 'Pushing 7 onto a tower whose note says 3 keeps 3 as the smallest.',
          },
          {
            match: 'minimum = s.minimums[len(s.minimums)-1]',
            note: 'keep the smaller note',
            tone: 'blue',
            role: 'update',
            why: 'The note always holds the minimum of the whole tower up to here.',
          },
          {
            match: 's.minimums = append(s.minimums, minimum)',
            note: 'the note goes on the twin tower',
            tone: 'green',
            role: 'push',
            why: 'A note for every pancake keeps both towers the same height. Cost: n extra ints, even for repeats.',
          },
          {
            match: 'if len(s.values) == 0',
            note: 'no pancakes?',
            tone: 'red',
            role: 'guard',
            why: 'Cutting an empty slice at −1 would crash, so stop first.',
          },
          {
            match: 'return 0',
            note: 'empty plate answers 0',
            tone: 'red',
            role: 'result',
            why: 'The problem’s answer for popping an empty stack.',
          },
          {
            match: 'last := len(s.values) - 1',
            note: 'the top slot',
            tone: 'orange',
            role: 'setup',
            why: 'Both towers share the same top index.',
          },
          {
            match: 'value := s.values[last]',
            note: 'the top pancake',
            tone: 'orange',
            role: 'lookup',
            why: 'Read it before cutting it off: 2, then 7, then 3.',
          },
          {
            match: 's.values = s.values[:last]',
            note: 'pop: cut the size tower…',
            tone: 'orange',
            role: 'pop',
            why: 'The top pancake leaves the stack.',
          },
          {
            match: 's.minimums = s.minimums[:last]',
            note: '…and its twin to the same height',
            tone: 'orange',
            role: 'pop',
            why: 'Its note leaves too, so the note below, the old minimum, is back on top.',
          },
          {
            match: 'return value',
            note: 'hand the pancake back',
            tone: 'orange',
            role: 'result',
            why: 'Pop returns the size it removed.',
          },
          {
            match: 'if len(s.minimums) == 0',
            note: 'no notes?',
            tone: 'red',
            role: 'guard',
            why: 'An empty tower has no minimum to read.',
          },
          {
            match: 'return 0',
            note: 'empty plate answers 0',
            tone: 'red',
            role: 'result',
            why: 'Same convention as Pop.',
          },
          {
            match: 'return s.minimums[len(s.minimums)-1]',
            note: 'min = the top of the twin tower',
            tone: 'pink',
            role: 'result',
            why: 'The top note already holds the answer, so min is O(1): 3, 2, 3, 5 on our run.',
          },
          {
            match: 'return &MinStack{}',
            note: 'two empty towers',
            tone: 'green',
            role: 'result',
            why: 'The zero value is ready to use: both slices start empty.',
          },
        ],
        cost: {
          time: 'push, pop and min each do a few steps → O(1)',
          space: 'one extra note per pancake → O(n)',
        },
      },
    },
  ],
};

export default spec;
