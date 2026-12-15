import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: Constructor(1, 2, 1), then addCar(1) addCar(3) addCar(3) addCar(2)
 * addCar(1) addCar(2) addCar(2) → true, true, false, true, false, true, false.
 * Boxes [spare, big, medium, small] after each call, from the catalog solution:
 *   start [0 1 2 1] → [0 0 2 1] [0 0 2 0] [0 0 2 0] [0 0 1 0] [0 0 1 0]
 *   [0 0 0 0] [0 0 0 0].
 */

const sizes = ['—', 'big', 'med', 'sm'];

const lotRows: ArrayScene['rows'] = [
  { label: 'bay size', values: sizes, showIndex: false },
  { label: 'free bays', values: [0, 1, 2, 1] },
];

type Frame = ArrayScene['frames'][number];

const spare: NonNullable<Frame['marks']>[number] = {
  row: 1,
  from: 0,
  tone: 'faint',
  style: 'cross',
};

const car = (type: number): NonNullable<Frame['pointers']> => [
  { row: 1, at: type, label: 'car', tone: 'pink' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-parking-system',
  title: 'How the Parking System works',
  kicker: 'A car park with big, medium and small bays, and a gate that counts',
  steps: [
    {
      id: 'story',
      label: 'The car park',
      title: 'Three sizes of parking bay',
      tone: 'teal',
      body: [
        'A little car park has **1 big**, **2 medium** and **1 small** parking **bay** (a bay is a space for one car). Every car that drives up is big, medium or small.',
        'At the gate, a car may only park in a free bay of **its own size**. If there is one, the gate opens and the car takes it. If not, the gate stays shut.',
      ],
      note: 'The gate answers **true** (come in!) or **false** (sorry, no room).',
      scene: {
        kind: 'story',
        headline: 'Each car needs a bay of its own size',
        props: [
          { icon: 'car', label: 'A car arrives', sub: 'big, medium, small', tone: 'pink' },
          { icon: 'door', label: 'The gate', sub: 'my size free?', tone: 'purple' },
          { icon: 'building', label: 'Car park', sub: '4 bays, 3 sizes', tone: 'teal', badge: '4' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'drives up', tone: 'faint' },
          { from: 1, to: 2, label: 'true: park', tone: 'faint', dashed: true },
        ],
        footer: 'No free bay of your size → the gate stays shut.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The car park has two buttons',
      tone: 'blue',
      body: [
        '[[purple|Constructor(big, medium, small)]] builds the car park and says how many bays of each size it has. Ours is Constructor(1, 2, 1).',
        '[[green|addCar(carType)]] is pressed by each car at the gate. Type 1 is big, 2 is medium, 3 is small. It answers true (park!) or false (no room).',
      ],
      note: 'When the gate says true, that bay is now taken.',
      scene: {
        kind: 'cards',
        headline: 'Build it once, then one press per car',
        cards: [
          {
            title: 'Constructor',
            lines: ['big, medium, small:', 'how many bays of', 'each size there are'],
            tone: 'purple',
            icon: 'building',
          },
          {
            title: 'addCar(carType)',
            lines: ['free bay of my size?', 'yes: true · no: false', '1 big · 2 medium · 3 small'],
            tone: 'green',
            icon: 'car',
          },
        ],
        footer: 'Our car park: Constructor(1, 2, 1).',
      },
    },
    {
      id: 'forgetful',
      label: 'The forgetful gate',
      title: 'The gate that forgets to count',
      tone: 'red',
      body: [
        'The classic mistake: the gate checks for a free bay, says true… and never crosses that bay off.',
        'There is only 1 big bay. The first big car gets true. Then another big car comes, and the forgetful gate says true **again**. Two cars, one bay. Crunch!',
      ],
      note: 'Every true must use up a bay: count that size down by one.',
      scene: {
        kind: 'cards',
        headline: 'One big bay, two big cars',
        cards: [
          {
            title: 'Forgets',
            lines: ['big car 1: true', 'big car 2: true!?', '2 cars in 1 bay'],
            value: 'crunch',
            tone: 'red',
            icon: 'car',
          },
          {
            title: 'Counts down',
            lines: ['big car 1: true, 1 → 0', 'big car 2: 0 left', 'so the answer is false'],
            value: 'safe',
            tone: 'green',
            icon: 'lock',
            wins: true,
          },
        ],
        footer: 'Say true → cross one bay off.',
      },
    },
    {
      id: 'own-size',
      label: 'Only your own size',
      title: 'No borrowing a bigger bay',
      tone: 'orange',
      body: [
        'In real life a small car could squeeze into a medium bay. **This** car park says no: each size has its own bays, and a car may only use its own.',
        'So when the small bay is taken, a small car gets [[green|false]], even if medium bays are empty. That is the right answer!',
      ],
      note: 'Three sizes → three separate counts that never mix.',
      scene: {
        kind: 'cards',
        headline: 'A small car, and no small bay left',
        cards: [
          {
            title: 'Borrow a bay',
            lines: ['small bay: taken', 'medium bays: free', 'park in a medium?'],
            value: 'wrong',
            tone: 'red',
            icon: 'car',
          },
          {
            title: 'Own size only',
            lines: ['small bay: taken', 'medium bays don’t count', 'so the answer is false'],
            value: 'false',
            tone: 'green',
            icon: 'lock',
            wins: true,
          },
        ],
        footer: 'Only the count for the car’s own size matters.',
      },
    },
    {
      id: 'boxes',
      label: 'A spare box',
      title: 'Four boxes for three sizes',
      tone: 'purple',
      body: [
        'Keep one number per size: how many of its bays are still free. Put the numbers in a row of boxes and let the car’s type pick the box.',
        'Boxes are numbered from 0, but car types start at 1. So the code puts a **spare box 0** in front that no car ever uses. Now type 1 → box 1, type 2 → box 2, type 3 → box 3.',
      ],
      note: 'Forgetting the spare box is an off-by-one slip: every car reads the wrong count.',
      scene: {
        kind: 'array',
        headline: 'Free bays: big 1, medium 2, small 1',
        rows: [
          { label: 'no spare', values: [1, 2, 1] },
          { label: 'with spare', values: [0, 1, 2, 1] },
        ],
        frames: [
          {
            hint: 'No spare box: a big car (type 1) reads box 1. That holds 2, the medium count!',
            pointers: [{ row: 0, at: 1, label: 'type 1', tone: 'red' }],
            marks: [{ row: 0, from: 1, tone: 'red', style: 'ring' }],
            say: { text: 'big car, medium count: wrong box', tone: 'red' },
          },
          {
            hint: 'And a small car (type 3) reads box 3… there is no box 3 at all!',
            pointers: [{ row: 0, at: 3, label: 'type 3', tone: 'red' }],
            say: { text: 'off the end of the row', tone: 'red' },
          },
          {
            hint: 'With the spare box 0 in front, a big car (type 1) reads box 1: the big count.',
            pointers: [{ row: 1, at: 1, label: 'type 1', tone: 'green' }],
            marks: [spare, { row: 1, from: 1, tone: 'green', style: 'ring' }],
            board: [{ label: 'Constructor', value: '(1, 2, 1)', tone: 'purple' }],
          },
          {
            hint: 'A small car (type 3) reads box 3: the small count. Box 0 is never used.',
            pointers: [{ row: 1, at: 3, label: 'type 3', tone: 'green' }],
            marks: [spare, { row: 1, from: 3, tone: 'green', style: 'ring' }],
            board: [{ label: 'Constructor', value: '(1, 2, 1)', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Seven cars',
      title: 'Seven cars at the gate',
      tone: 'green',
      body: [
        'Press play. First the car park is built with 1 big, 2 medium and 1 small bay free. Then each frame is one car pressing addCar.',
        'The [[pink|car]] arrow shows which box the car looks in. Box 0 stays crossed out: it is the spare. A true crosses the old number out and writes one less.',
      ],
      note: 'Look for the small car that gets false while medium bays are still free.',
      scene: {
        kind: 'array',
        headline: 'Constructor(1, 2, 1)',
        rows: lotRows,
        frames: [
          {
            hint: 'Constructor(1, 2, 1): 1 big, 2 medium and 1 small bay are free. Box 0 is the spare.',
            values: [sizes, [0, 1, 2, 1]],
            marks: [spare],
            board: [
              { label: 'call', value: 'Constructor(1, 2, 1)', tone: 'purple' },
              { label: 'free bays', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(1): a big car. Box 1 has 1 free bay, so true! Cross it off: 1 → 0.',
            values: [sizes, [0, 0, 2, 1]],
            pointers: car(1),
            marks: [spare],
            board: [
              { label: 'call', value: 'addCar(1)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(3): a small car. Box 3 has 1 free bay, so true! 1 → 0.',
            values: [sizes, [0, 0, 2, 0]],
            pointers: car(3),
            marks: [spare],
            board: [
              { label: 'call', value: 'addCar(3)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(3): another small car. Box 3 says 0. False, even with 2 medium bays free.',
            pointers: car(3),
            marks: [spare, { row: 1, from: 3, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'addCar(3)', tone: 'pink' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'medium bays don’t count for a small car', tone: 'red' },
          },
          {
            hint: 'addCar(2): a medium car. Box 2 has 2 free bays, so true! 2 → 1.',
            values: [sizes, [0, 0, 1, 0]],
            pointers: car(2),
            marks: [spare],
            board: [
              { label: 'call', value: 'addCar(2)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(1): a big car. Box 1 says 0: the big bay is still taken. False.',
            pointers: car(1),
            marks: [spare, { row: 1, from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'addCar(1)', tone: 'pink' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'addCar(2): a medium car. Box 2 has 1 free bay, so true! 1 → 0.',
            values: [sizes, [0, 0, 0, 0]],
            pointers: car(2),
            marks: [spare],
            board: [
              { label: 'call', value: 'addCar(2)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(2): one more medium car. Box 2 says 0. False: every bay is taken now.',
            pointers: car(2),
            marks: [spare, { row: 1, from: 2, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'addCar(2)', tone: 'pink' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'big 0, medium 0, small 0: the car park is full', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the gate said',
      tone: 'pink',
      body: [
        'Seven cars, four parked, three turned away. Each yes is a true, each no is a false.',
        'Every no had the same reason: the box for that car’s own size said 0.',
      ],
      note: 'Answers: true, true, false, true, false, true, false.',
      scene: {
        kind: 'array',
        headline: 'Each car and the gate’s answer',
        showIndex: false,
        rows: [
          { label: 'addCar', values: [1, 3, 3, 2, 1, 2, 2] },
          { label: 'answer', values: ['yes', 'yes', 'no', 'yes', 'no', 'yes', 'no'] },
        ],
        frames: [
          {
            hint: 'Green: the car parked. Red: its own size had no free bay.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 5, tone: 'green', style: 'fill' },
              { row: 1, from: 6, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'parked', value: '4 cars', tone: 'green' },
              { label: 'turned away', value: '3 cars', tone: 'red' },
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
        'The row of boxes is a Go array of 4 numbers: the spare box 0, then the free bays for big, medium and small.',
      ],
      note: 'Each press reads one box and changes at most one number.',
      scene: {
        kind: 'code',
        code: 'type ParkingSystem struct{ slots [4]int }\n\nfunc Constructor(big, medium, small int) ParkingSystem {\n\treturn ParkingSystem{slots: [4]int{0, big, medium, small}}\n}\n\nfunc (p *ParkingSystem) AddCar(carType int) bool {\n\tif p.slots[carType] > 0 {\n\t\tp.slots[carType]--\n\t\treturn true\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'slots [4]int',
            note: 'four boxes of free bays',
            tone: 'purple',
            role: 'setup',
            why: 'One box per car size holds how many bays of that size are still free.',
          },
          {
            match: 'return ParkingSystem{',
            note: 'spare box 0, then big, medium, small',
            tone: 'purple',
            role: 'result',
            why: 'The spare box 0 lets car type 1, 2 or 3 read box 1, 2 or 3 straight away — no minus one.',
          },
          {
            match: 'if p.slots[carType] > 0 {',
            note: 'the car’s type picks its box: any free?',
            tone: 'pink',
            role: 'lookup',
            why: 'A car may only use its own size, so a small car checks box 3 even when medium bays are free.',
          },
          {
            match: 'p.slots[carType]--',
            note: 'cross one bay off (don’t forget!)',
            tone: 'green',
            role: 'update',
            why: 'Without counting down, the gate would let a second big car into the one big bay.',
          },
          {
            match: 'return true',
            note: 'the gate opens',
            tone: 'green',
            role: 'result',
            why: 'There was a free bay of its size, so the car parks: addCar(1) says true.',
          },
          {
            match: 'return false',
            note: 'none of its size left: gate stays shut',
            tone: 'red',
            role: 'result',
            why: 'Box says 0, so the car is turned away — like the second small car.',
          },
        ],
        cost: {
          time: 'each addCar reads one box → O(1)',
          space: 'four boxes, however many cars come → O(1)',
        },
      },
    },
  ],
};

export default spec;
