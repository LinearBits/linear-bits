import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): Constructor(1, 2, 1), then addCar(1)
 * addCar(3) addCar(3) addCar(2) addCar(1) addCar(2) addCar(2)
 * → true, true, false, true, false, true, false.
 * The map remaining[type] after each call, from the instrumented Go
 * (types 1, 2, 3): start {1 2 1} → {0 2 1} {0 2 0} {0 2 0} {0 1 0} {0 1 0}
 * {0 0 0} {0 0 0}. The map keeps exactly 3 keys the whole time; reading a
 * missing key (e.g. type 4) gives 0 and adds nothing, so addCar(4) → false.
 */

const types = [1, 2, 3];

const mapRows: ArrayScene['rows'] = [
  { label: 'car type', values: types, showIndex: false },
  { label: 'free bays', values: [1, 2, 1], showIndex: false },
];

type Frame = ArrayScene['frames'][number];

/** The car's type picks a label (top row) and the arrow points at its count. */
const car = (type: number): Pick<Frame, 'pointers'> => ({
  pointers: [{ row: 1, at: type - 1, label: 'car', tone: 'pink' }],
});
const label = (type: number): NonNullable<Frame['marks']>[number] => ({
  row: 0,
  from: type - 1,
  tone: 'pink',
  style: 'fill',
});

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-parking-system',
  solution: {
    approachId: 'type-keyed-capacity-map',
    label: 'Type-keyed capacity map',
    file: 'variants/type-keyed-capacity-map.go',
  },
  title: 'Parking System with a type map',
  kicker: 'Each car type is a label, and each label points at its free bays',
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
      note: 'The gate answers **true** (come in!) or **false** (sorry, no room). Car types: 1 = big, 2 = medium, 3 = small.',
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
        footer: 'This time the gate keeps a labelled list: type → bays.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A row of boxes, or labels?',
      tone: 'pink',
      body: [
        'The main way keeps the free bays in a **row of 4 boxes**: a spare box 0 that no car uses, then big, medium and small, so car type 1 reads box 1.',
        'This way uses a [[green|map]]: a little table of **labels**. The label is the car type itself (1, 2 or 3), and next to it sits that size’s count of free bays.',
        'Both answer every car in one look and stay tiny: O(1) time, O(1) space. The map needs no spare box; looking up a label costs a tiny bit more than jumping to a box.',
      ],
      note: 'Same car park, same answers — only the way the gate writes its counts changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep three counts',
        cards: [
          {
            title: 'Row of boxes',
            lines: ['spare box 0, then', 'big, medium, small', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Labelled map',
            lines: ['label = car type', 'no spare box needed', 'one look-up per car'],
            value: 'O(1)',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
        footer: 'Here we follow the labelled map.',
      },
    },
    {
      id: 'labels',
      label: 'Labels, not places',
      title: 'The car type is the label',
      tone: 'purple',
      body: [
        'The map has three labels, 1, 2 and 3, each pointing at a number: how many bays of that size are still free.',
        'A car does not count boxes from the left. It says its type, and the map hands back the number filed under that [[pink|label]].',
      ],
      note: 'In Go, asking a map for a label it does not have gives 0. So a made-up type would just be told “no room”.',
      scene: {
        kind: 'array',
        headline: 'Constructor(1, 2, 1) fills the map',
        rows: mapRows,
        frames: [
          {
            hint: 'Constructor(1, 2, 1) files three labels: 1 → 1 bay, 2 → 2 bays, 3 → 1 bay.',
            links: [
              { from: [0, 0], to: [1, 0], tone: 'purple' },
              { from: [0, 1], to: [1, 1], tone: 'purple' },
              { from: [0, 2], to: [1, 2], tone: 'purple' },
            ],
            board: [
              { label: 'call', value: 'Constructor(1, 2, 1)', tone: 'purple' },
              { label: 'labels', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'A big car says “type 1”. The map hands back what label 1 holds: 1 free bay.',
            ...car(1),
            marks: [label(1), { row: 1, from: 0, tone: 'green', style: 'ring' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'pink' }],
            board: [{ label: 'label 1', value: '1 free bay', tone: 'green' }],
          },
          {
            hint: 'A small car says “type 3”. Label 3 holds 1 free bay. No spare box, no off-by-one.',
            ...car(3),
            marks: [label(3), { row: 1, from: 2, tone: 'green', style: 'ring' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'pink' }],
            board: [{ label: 'label 3', value: '1 free bay', tone: 'green' }],
          },
          {
            hint: 'Even a made-up type 4 is safe: the map has no label 4, so Go reads 0. No room.',
            pointers: [{ row: 0, at: 3, label: 'type 4', tone: 'red' }],
            board: [
              { label: 'label 4', value: 'missing → 0', tone: 'red' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'a missing label reads 0', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'check-first',
      label: 'Check, then count',
      title: 'Look first, then cross one off',
      tone: 'orange',
      body: [
        'Each addCar does the same two moves. First it reads the car’s label: is the number **0 or less**? Then the gate stays shut and nothing changes.',
        'Otherwise there is a free bay: count that label down by **one** and answer [[green|true]]. Forgetting the count-down would let two cars into one bay.',
      ],
      note: 'Only the car’s own label is read or changed. The other two counts never move.',
      scene: {
        kind: 'cards',
        headline: 'One press of addCar(carType)',
        cards: [
          {
            title: 'None left',
            lines: ['label says 0', 'change nothing', 'answer false'],
            value: 'false',
            tone: 'red',
            icon: 'lock',
          },
          {
            title: 'Some left',
            lines: ['label says 1 or more', 'count it down by 1', 'answer true'],
            value: 'true',
            tone: 'green',
            icon: 'car',
          },
        ],
        footer: 'Medium bays never help a small car: different label.',
      },
    },
    {
      id: 'walk',
      label: 'Seven cars',
      title: 'Seven cars at the gate',
      tone: 'green',
      body: [
        'Press play. First Constructor fills the map with 1 big, 2 medium and 1 small bay. Then each frame is one car pressing addCar.',
        'The car’s [[pink|label]] is shaded and the arrow shows the count it reads. A true crosses the old number out and writes one less.',
      ],
      note: 'Look for the small car that gets false while medium bays are still free.',
      scene: {
        kind: 'array',
        headline: 'Constructor(1, 2, 1)',
        rows: mapRows,
        frames: [
          {
            hint: 'Constructor(1, 2, 1): label 1 → 1, label 2 → 2, label 3 → 1. Four bays free.',
            values: [types, [1, 2, 1]],
            board: [
              { label: 'call', value: 'Constructor(1, 2, 1)', tone: 'purple' },
              { label: 'free bays', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(1): a big car. Label 1 says 1, more than 0, so true! Count down: 1 → 0.',
            values: [types, [0, 2, 1]],
            ...car(1),
            marks: [label(1)],
            board: [
              { label: 'call', value: 'addCar(1)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(3): a small car. Label 3 says 1, so true! 1 → 0.',
            values: [types, [0, 2, 0]],
            ...car(3),
            marks: [label(3)],
            board: [
              { label: 'call', value: 'addCar(3)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(3): another small car. Label 3 says 0. False, even with 2 medium bays free.',
            ...car(3),
            marks: [label(3), { row: 1, from: 2, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'addCar(3)', tone: 'pink' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'label 2 is not label 3: medium bays don’t count', tone: 'red' },
          },
          {
            hint: 'addCar(2): a medium car. Label 2 says 2, so true! 2 → 1.',
            values: [types, [0, 1, 0]],
            ...car(2),
            marks: [label(2)],
            board: [
              { label: 'call', value: 'addCar(2)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(1): a big car. Label 1 says 0: the big bay is still taken. False.',
            ...car(1),
            marks: [label(1), { row: 1, from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'addCar(1)', tone: 'pink' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'addCar(2): a medium car. Label 2 says 1, so true! 1 → 0.',
            values: [types, [0, 0, 0]],
            ...car(2),
            marks: [label(2)],
            board: [
              { label: 'call', value: 'addCar(2)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'addCar(2): one more medium car. Label 2 says 0. False: every bay is taken now.',
            ...car(2),
            marks: [label(2), { row: 1, from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'addCar(2)', tone: 'pink' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'every label says 0: the car park is full', tone: 'red' },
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
        'Every no had the same reason: the car’s own label said 0.',
      ],
      note: 'Answers: true, true, false, true, false, true, false — the same as the main way.',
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
            hint: 'Green: the car parked. Red: its own label had no free bay left.',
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
        'remaining is the labelled map: car type → free bays. Constructor files the three labels; AddCar reads the car’s label, says no if it is 0, or counts it down and says yes.',
      ],
      note: 'The map always holds exactly three labels, however many cars come.',
      scene: {
        kind: 'code',
        code: 'type ParkingSystem struct {\n\tremaining map[int]int\n}\n\nfunc Constructor(big int, medium int, small int) ParkingSystem {\n\treturn ParkingSystem{\n\t\tremaining: map[int]int{1: big, 2: medium, 3: small},\n\t}\n}\n\nfunc (p *ParkingSystem) AddCar(carType int) bool {\n\tif p.remaining[carType] <= 0 {\n\t\treturn false\n\t}\n\tp.remaining[carType]--\n\treturn true\n}\n',
        notes: [
          {
            match: 'remaining map[int]int',
            note: 'the labelled map: car type → free bays',
            tone: 'purple',
            role: 'setup',
            why: "Filing counts under the car type itself means no spare box 0 is needed, unlike the main way's row of boxes.",
          },
          {
            match: 'return ParkingSystem{',
            note: 'hand back the car park',
            tone: 'purple',
            role: 'result',
            why: 'Constructor(1, 2, 1) returns a car park whose map starts as {1: 1, 2: 2, 3: 1}.',
          },
          {
            match: 'remaining: map[int]int{1: big, 2: medium, 3: small},',
            note: 'three labels, no spare box',
            tone: 'purple',
            role: 'store',
            why: "Each size's starting count goes under its own label: 1 big, 2 medium, 1 small in our car park.",
          },
          {
            match: 'if p.remaining[carType] <= 0 {',
            note: "read the car's label: none left?",
            tone: 'pink',
            role: 'lookup',
            why: 'One map look tells whether a bay of this size is free — the same O(1) answer as the row of boxes.',
          },
          {
            match: 'return false',
            note: 'gate stays shut, nothing changes',
            tone: 'red',
            role: 'result',
            why: 'Returning before the count-down means a turned-away car never pushes the count below 0.',
          },
          {
            match: 'p.remaining[carType]--',
            note: 'cross one bay off that label',
            tone: 'green',
            role: 'update',
            why: "Counting down claims the bay, so the next car of this size can't be let into the same one.",
          },
          {
            match: 'return true',
            note: 'the gate opens',
            tone: 'green',
            role: 'result',
            why: 'A free bay was found and claimed, so the car parks.',
          },
        ],
        cost: {
          time: 'each addCar is one map look-up → O(1)',
          space: 'three labels, however many cars come → O(1)',
        },
      },
    },
  ],
};

export default spec;
