import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: Constructor([3, 8, 0, 9, 2, 5]) then next(2) next(1) next(1) next(2)
 * → 8, 8, 5, -1 (same as the main explainer). From the instrumented Go:
 *   unroll: pack at 0 → [8 8 8] · pack at 2 (zero 9s) → [8 8 8] · pack at 4 → [8 8 8 5 5]
 *   next(2): 5 left → index 0 → 2, values[1] = 8
 *   next(1): 3 left → index 2 → 3, values[2] = 8
 *   next(1): 2 left → index 3 → 4, values[3] = 5
 *   next(2): 1 left, 2 > 1 → index = 5 (the end), −1
 */

const roll = [8, 8, 8, 5, 5];
const label = [3, 8, 0, 9, 2, 5];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-design-rle-iterator',
  solution: {
    approachId: 'expanded-value-buffer',
    label: 'Expanded value buffer',
    file: 'variants/expanded-value-buffer.go',
  },
  title: 'RLE Iterator by unrolling the roll',
  kicker: 'Write out every sticker once, then a finger just counts along the row',
  steps: [
    {
      id: 'story',
      label: 'The sticker roll',
      title: 'A roll written in short-hand',
      tone: 'teal',
      body: [
        'A roll of number stickers comes with a short label: [[orange|3, 8, 0, 9, 2, 5]]. It means: three 8s, then zero 9s, then two 5s.',
        'So the real roll is 8 8 8 5 5. A row of the same sticker is a **run**. Writing each run as “how many, then which” is called **run-length encoding**, or RLE.',
      ],
      note: 'Yes, “zero 9s” is allowed. That run has no stickers in it at all.',
      scene: {
        kind: 'story',
        headline: 'Tear off stickers, say the last one',
        props: [
          { icon: 'scroll', label: 'Short label', sub: '3 8 · 0 9 · 2 5', tone: 'orange' },
          { icon: 'cards', label: 'Real roll', sub: '8 8 8 5 5', tone: 'purple', badge: '5' },
          { icon: 'person', label: 'You', sub: 'tear off n', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'means', tone: 'faint' },
          { from: 2, to: 1, label: 'tear', tone: 'faint', dashed: true },
        ],
        footer: 'This time: write the real roll out first, then count.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep the label, or unroll it?',
      tone: 'pink',
      body: [
        'The main way keeps the short label and moves a finger from pack to pack, taking counts off as it goes.',
        'This way [[purple|unrolls the label once]], at the start, into the real roll 8 8 8 5 5. After that, next(n) only moves a finger n boxes. The catch: the row is as long as the whole roll, however short the label is.',
      ],
      note: 'next(2), next(1), next(1), next(2) — the presses from the main explainer, on the unrolled row.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to tear stickers',
        cards: [
          {
            title: 'Short label',
            lines: ['keep 3 8 0 9 2 5', 'finger jumps pack to pack', 'the main way'],
            value: 'O(1) extra',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Unrolled row',
            lines: ['write out 8 8 8 5 5', 'next(n): finger + n', 'one box per sticker'],
            value: 'O(T) space',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the unrolled row.',
      },
    },
    {
      id: 'unroll',
      label: 'Unroll it',
      title: 'Constructor writes out the roll',
      tone: 'orange',
      body: [
        'Read the label two boxes at a time: [[blue|how many]], then [[pink|which sticker]]. For each pack, write that sticker into new boxes, as many times as it says.',
        'The 9-pack says zero, so it writes nothing at all.',
      ],
      note: 'T is the total number of stickers: here 3 + 0 + 2 = 5 boxes.',
      scene: {
        kind: 'array',
        headline: 'Constructor([3, 8, 0, 9, 2, 5])',
        rows: [
          { label: 'label', values: label },
          { label: 'values', values: [_, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'Start: the values row is empty.',
            board: [
              { label: 'call', value: 'Constructor', tone: 'purple' },
              { label: 'boxes', value: '0' },
            ],
          },
          {
            hint: 'Pack at boxes 0 and 1: three 8s. Write 8 into three new boxes.',
            values: [label, [8, 8, 8, _, _]],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 0], tone: 'orange', label: '× 3' }],
            board: [
              { label: '8-pack', value: 'three 8s', tone: 'orange' },
              { label: 'boxes', value: '3' },
            ],
          },
          {
            hint: 'Pack at boxes 2 and 3: zero 9s. Nothing to write.',
            marks: [
              { row: 0, from: 2, to: 3, tone: 'orange', style: 'bracket' },
              { row: 0, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: '9-pack', value: 'zero 9s', tone: 'orange' },
              { label: 'boxes', value: '3' },
            ],
          },
          {
            hint: 'Pack at boxes 4 and 5: two 5s. Write 5 twice. The real roll is written out.',
            values: [label, roll],
            marks: [
              { row: 0, from: 4, to: 5, tone: 'orange', style: 'bracket' },
              { row: 1, from: 3, to: 4, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 5], to: [1, 3], tone: 'orange', label: '× 2' }],
            board: [
              { label: '5-pack', value: 'two 5s', tone: 'orange' },
              { label: 'boxes', value: '5', tone: 'purple' },
            ],
            say: { text: 'the label is not needed any more', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'rule',
      label: 'Enough, or too few?',
      title: 'A finger that only counts',
      tone: 'purple',
      body: [
        'Keep a finger, **index**, on the next sticker still on the roll. Stickers left = boxes − index.',
        '[[green|Enough left?]] Move the finger n boxes and say the box just behind it: the last one torn. [[red|Too few?]] Move the finger to the end and say **−1**.',
      ],
      note: 'No pack jumping, no counts to take off. Just one subtraction and one move.',
      scene: {
        kind: 'cards',
        headline: 'Two cases at the finger',
        cards: [
          {
            title: 'Enough left',
            lines: ['n ≤ boxes − index', 'index = index + n', 'say box index − 1'],
            tone: 'green',
            icon: 'cards',
          },
          {
            title: 'Too few left',
            lines: ['n > boxes − index', 'index = the end', 'say −1'],
            tone: 'red',
            icon: 'flag',
          },
        ],
        footer: 'The finger only ever moves forward.',
      },
    },
    {
      id: 'walk',
      label: 'Four tears',
      title: 'Tear, tear, tear, too few',
      tone: 'green',
      body: [
        'Press play. Torn stickers are crossed out, the [[blue|index]] finger sits on the next sticker, and the [[pink|ring]] is the last one torn.',
        'Every press is the same tiny job, however many stickers it tears.',
      ],
      note: 'After a −1 the finger is at the end for good: the roll is finished.',
      scene: {
        kind: 'array',
        headline: 'The roll: 8 8 8 5 5',
        rows: [{ label: 'values', values: roll }],
        frames: [
          {
            hint: 'Constructor is done: the finger, index, starts on box 0. Nothing torn yet.',
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            board: [
              { label: 'index', value: '0', tone: 'blue' },
              { label: 'left', value: '5 stickers' },
            ],
          },
          {
            hint: 'next(2): 5 left, enough. The finger moves 0 → 2. The last one torn is box 1: 8.',
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            hops: [{ from: 0, to: 2, tone: 'blue', label: '+2' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next(2)', tone: 'green' },
              { label: 'gives', value: '8', tone: 'pink' },
              { label: 'index', value: '0 → 2', tone: 'blue' },
            ],
          },
          {
            hint: 'next(1): 3 left, enough. The finger moves 2 → 3. The last one torn is box 2: 8.',
            pointers: [{ at: 3, label: 'index', tone: 'blue' }],
            hops: [{ from: 2, to: 3, tone: 'blue', label: '+1' }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next(1)', tone: 'green' },
              { label: 'gives', value: '8', tone: 'pink' },
              { label: 'index', value: '2 → 3', tone: 'blue' },
            ],
          },
          {
            hint: 'next(1): 2 left, enough. The finger moves 3 → 4. The last one torn is box 3: 5.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            hops: [{ from: 3, to: 4, tone: 'blue', label: '+1' }],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next(1)', tone: 'green' },
              { label: 'gives', value: '5', tone: 'pink' },
              { label: 'index', value: '3 → 4', tone: 'blue' },
            ],
          },
          {
            hint: 'next(2): only 1 left, and 2 > 1. Too few! The finger goes to the end, 5. Say −1.',
            pointers: [{ at: 5, label: 'index', tone: 'red' }],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'call', value: 'next(2)', tone: 'green' },
              { label: 'gives', value: '−1', tone: 'red' },
              { label: 'index', value: '4 → 5 (the end)', tone: 'red' },
            ],
            say: { text: 'the last 5 is skipped too: the roll is finished', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What next(n) said',
      tone: 'pink',
      body: [
        'Four presses asked for 2 + 1 + 1 + 2 = 6 stickers, but the roll only had 5. The first three found enough; the last one ran out.',
        'The same answers as the main way, read straight off the unrolled row.',
      ],
      note: 'Answers: 8, 8, 5, −1.',
      scene: {
        kind: 'array',
        headline: 'Each press and its answer',
        showIndex: false,
        rows: [
          { label: 'next(n)', values: [2, 1, 1, 2] },
          { label: 'answer', values: [8, 8, 5, -1] },
        ],
        frames: [
          {
            hint: 'Green: enough stickers were left. Red: fewer than n were left.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'asked for', value: '6 stickers', tone: 'orange' },
              { label: 'roll had', value: '5 stickers', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How long a row',
      title: 'Short label, long row',
      tone: 'red',
      body: [
        'Each next is instant: one subtraction and one move. That is the win.',
        'The price is the row: one box per sticker. Two label boxes can say “a billion 8s”, and unrolled that is [[red|a billion boxes]]: slow to write and too big for memory.',
      ],
      note: 'The main way never unrolls: it keeps the label’s two boxes per pack, whatever the counts.',
      scene: {
        kind: 'growth',
        headline: 'One pack on the label → boxes unrolled',
        rows: [
          { left: 'three 8s', right: '3 boxes' },
          { left: '1 million 8s', right: '1 million boxes' },
          { left: '1 billion 8s', right: 'won’t fit!' },
        ],
        mood: 'dizzy',
        footer: 'Fine for short rolls; risky when the counts are huge.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values is the unrolled roll and index is the finger. Constructor’s two loops write out every pack. Next is the two cases: too few, or move the finger.',
      ],
      note: 'it.values[it.index-1] is the box just behind the finger: the last sticker torn.',
      scene: {
        kind: 'code',
        code: 'type RLEIterator struct {\n\tvalues []int\n\tindex  int\n}\n\nfunc Constructor(encoding []int) RLEIterator {\n\tvalues := []int{}\n\tfor index := 0; index+1 < len(encoding); index += 2 {\n\t\tfor count := 0; count < encoding[index]; count++ {\n\t\t\tvalues = append(values, encoding[index+1])\n\t\t}\n\t}\n\treturn RLEIterator{values: values}\n}\n\nfunc (it *RLEIterator) Next(n int) int {\n\tif n > len(it.values)-it.index {\n\t\tit.index = len(it.values)\n\t\treturn -1\n\t}\n\tit.index += n\n\treturn it.values[it.index-1]\n}\n',
        notes: [
          {
            match: 'values []int',
            note: 'the unrolled roll: a box per sticker',
            tone: 'purple',
            role: 'setup',
            why: 'Unrolling once makes every next a single move, but the row is as long as the whole roll.',
          },
          {
            match: 'index  int',
            note: 'the finger: next sticker on the roll',
            tone: 'blue',
            role: 'setup',
            why: 'Boxes before the finger are torn; the finger alone tracks progress.',
          },
          {
            match: 'values := []int{}',
            note: 'start with no boxes',
            tone: 'orange',
            role: 'setup',
            why: 'Boxes are written pack by pack below.',
          },
          {
            match: 'for index := 0; index+1 < len(encoding); index += 2 {',
            note: 'read the label a pack at a time',
            tone: 'orange',
            role: 'loop',
            why: 'The label comes in pairs: how many, then which sticker.',
          },
          {
            match: 'for count := 0; count < encoding[index]; count++ {',
            note: 'how many: repeat that many times',
            tone: 'orange',
            role: 'loop',
            why: 'A count of 0, like the 9-pack, writes nothing at all.',
          },
          {
            match: 'values = append(values, encoding[index+1])',
            note: 'write the sticker into a new box',
            tone: 'orange',
            role: 'push',
            why: 'After all packs the row reads 8 8 8 5 5 — paid once, up front.',
          },
          {
            match: 'return RLEIterator{values: values}',
            note: 'the finger starts at box 0',
            tone: 'blue',
            role: 'result',
            why: 'Nothing torn yet, so index starts at 0.',
          },
          {
            match: 'if n > len(it.values)-it.index {',
            note: 'fewer than n stickers left?',
            tone: 'red',
            role: 'compare',
            why: 'Stickers left is just boxes minus the finger, so this check is one subtraction.',
          },
          {
            match: 'it.index = len(it.values)',
            note: 'finger to the end: roll finished',
            tone: 'red',
            role: 'update',
            why: 'Asking for too many uses up the rest of the roll, so later presses also find none.',
          },
          {
            match: 'return -1',
            note: 'not enough stickers',
            tone: 'red',
            role: 'result',
            why: 'The rules say −1 when the roll runs out — the last press asked for 2 with 1 left.',
          },
          {
            match: 'it.index += n',
            note: 'tear n: move the finger n boxes',
            tone: 'green',
            role: 'move',
            why: 'No packs to walk: tearing any number of stickers is one move.',
          },
          {
            match: 'return it.values[it.index-1]',
            note: 'say the last one torn',
            tone: 'pink',
            role: 'result',
            why: 'The box just behind the finger holds the last sticker torn.',
          },
        ],
        cost: {
          time: 'unroll once: O(T) · each next: O(1)',
          space: 'one box per sticker on the roll → O(T)',
        },
      },
    },
  ],
};

export default spec;
