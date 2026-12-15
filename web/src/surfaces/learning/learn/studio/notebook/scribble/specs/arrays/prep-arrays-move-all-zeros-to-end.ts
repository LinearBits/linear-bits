import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: [0, 3, 0, 5, 1, 0, 2] → [3, 5, 1, 2, 0, 0, 0]. */

const lot = [0, 3, 0, 5, 1, 0, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-move-all-zeros-to-end',
  title: 'How Move Zeros to End works',
  kicker: 'A row of parking spots, four cars, three gaps, and no overtaking',
  steps: [
    {
      id: 'story',
      label: 'The car park',
      title: 'Cars to the front',
      tone: 'teal',
      body: [
        'A one-lane car park has 7 spots: [[teal|0 3 0 5 1 0 2]]. A number is a car; a [[yellow|0]] is an empty spot.',
        'Move every car toward the exit at the front so all the empty spots end up at the back. Cars can’t overtake, so they must **keep their order**: 3, 5, 1, 2.',
      ],
      note: 'Goal: 3 5 1 2 0 0 0, rearranged inside the same row.',
      scene: {
        kind: 'story',
        headline: 'Cars to the front, gaps to the back',
        props: [
          { icon: 'car', label: 'Four cars', sub: '3, 5, 1, 2', tone: 'teal' },
          { icon: 'map', label: 'Three gaps', sub: 'the 0s', tone: 'yellow' },
          { icon: 'flag', label: 'Goal', sub: '3 5 1 2 0 0 0', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Same row, same cars, same order — gaps at the back.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to park',
      title: 'Close every gap, or fill the front?',
      tone: 'pink',
      body: [
        'The obvious way: every time you find a gap, shuffle **every car behind it** one spot forward. Lots of gaps means the same cars get shuffled again and again.',
        'The smart way: keep a finger [[blue|w]] on the next free spot at the front. Each car you meet drives straight there — **one move per car**.',
      ],
      note: 'Shuffling on every gap ≈ n × n moves. One finger = one walk.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pack the cars',
        cards: [
          {
            title: 'Close each gap',
            lines: ['every 0: slide all cars', 'behind it one spot', 'cars move over and over'],
            value: 'slow',
            tone: 'red',
            icon: 'car',
          },
          {
            title: 'Fill the front',
            lines: ['finger w = next free spot', 'each car drives to w', 'every car moves once'],
            value: 'one walk',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The next free spot',
      title: 'Two fingers: read and w',
      tone: 'orange',
      body: [
        'Finger [[orange|read]] walks past every spot, one by one. Finger [[blue|w]] points at the **next spot to fill** at the front.',
        'When read finds a car, the car is copied to w and w moves one step. When read finds a 0, nothing happens — w waits.',
      ],
      note: 'w never passes read, so a car is never written over before it has been read.',
      scene: {
        kind: 'array',
        headline: 'w = the next spot to fill at the front',
        rows: [{ values: lot }],
        frames: [
          {
            hint: 'Car 3 (slot 1) drives to w = slot 0, the front-most free spot. Then w moves to 1.',
            pointers: [
              { at: 0, label: 'w', tone: 'blue' },
              { at: 1, label: 'read', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 0, tone: 'teal', label: 'drive' }],
            marks: [{ from: 0, tone: 'blue', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read and write',
      title: 'read walks, w fills the front',
      tone: 'green',
      body: [
        'Press play and watch both fingers. A car is **copied** forward to w; its old copy stays behind for now.',
        'The green ticks are the front spots that are finished.',
      ],
      note: 'Some old copies get written over later (the second 5 becomes the 2). The rest get cleaned up in the next step.',
      scene: {
        kind: 'array',
        headline: 'read visits every spot once',
        rows: [{ values: lot }],
        frames: [
          {
            hint: 'Slot 0 is empty (0). Skip it — w stays at 0.',
            pointers: [
              { at: 0, label: 'read', tone: 'orange' },
              { at: 0, label: 'w', tone: 'blue' },
            ],
            marks: [{ from: 0, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Slot 1 is car 3: copy it to w = 0, then w → 1.',
            values: [[3, 3, 0, 5, 1, 0, 2]],
            pointers: [
              { at: 1, label: 'read', tone: 'orange' },
              { at: 0, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Slot 2 is empty. Skip it — w waits at 1.',
            pointers: [
              { at: 2, label: 'read', tone: 'orange' },
              { at: 1, label: 'w', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'yellow', style: 'fill' },
            ],
          },
          {
            hint: 'Slot 3 is car 5: copy it to w = 1, then w → 2.',
            values: [[3, 5, 0, 5, 1, 0, 2]],
            pointers: [
              { at: 3, label: 'read', tone: 'orange' },
              { at: 1, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 3, to: 1, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Slot 4 is car 1: copy it to w = 2, then w → 3.',
            values: [[3, 5, 1, 5, 1, 0, 2]],
            pointers: [
              { at: 4, label: 'read', tone: 'orange' },
              { at: 2, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 4, to: 2, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Slot 5 is empty. Skip it — w waits at 3.',
            pointers: [
              { at: 5, label: 'read', tone: 'orange' },
              { at: 3, label: 'w', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 5, tone: 'yellow', style: 'fill' },
            ],
          },
          {
            hint: 'Slot 6 is car 2: copy it to w = 3, then w → 4. Every spot has been read.',
            values: [[3, 5, 1, 2, 1, 0, 2]],
            pointers: [
              { at: 6, label: 'read', tone: 'orange' },
              { at: 3, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 6, to: 3, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            say: { text: '4 cars found, all at the front in order', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'clean-up',
      label: 'Sweep the back',
      title: 'Sweep the leftovers',
      tone: 'yellow',
      body: [
        'Once read reaches the end, w = [[blue|4]]: exactly four cars were found, and they sit in slots 0–3 in their old order.',
        'Slots 4 to 6 still hold leftovers: 1, 0, 2 (the 1 and the 2 are old copies). A second little loop paints every slot from w to the end [[yellow|0]].',
      ],
      note: 'Number of cars = w. Everything from w on becomes an empty spot.',
      scene: {
        kind: 'array',
        headline: 'Everything from w on becomes 0',
        rows: [{ values: [3, 5, 1, 2, 1, 0, 2] }],
        frames: [
          {
            hint: 'w = 4. Slots 0–3 hold the cars. Slots 4–6 are leftovers.',
            pointers: [{ at: 4, label: 'w', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'red', style: 'cross' },
            ],
          },
          {
            hint: 'Fill slots 4, 5 and 6 with 0 (slot 5 was already 0).',
            values: [[3, 5, 1, 2, 0, 0, 0]],
            pointers: [{ at: 4, label: 'w', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'yellow', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The row is [[pink|3 5 1 2 0 0 0]]: cars at the front in their original order, gaps at the back.',
        'read visited each spot once, and the sweep visited each leftover once — two short walks, no second row.',
      ],
      note: 'Nothing is returned: nums itself is the answer.',
      scene: {
        kind: 'array',
        headline: 'Cars packed, nobody overtook',
        rows: [{ values: [3, 5, 1, 2, 0, 0, 0] }],
        frames: [
          {
            hint: 'Cars 3, 5, 1, 2 in their old order, then three empty spots.',
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'fill' },
              { from: 4, to: 6, tone: 'yellow', style: 'fill' },
              { from: 0, to: 6, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'nums', value: '3 5 1 2 0 0 0', tone: 'pink' }],
            say: { text: 'order kept: 3, 5, 1, 2 ✓', tone: 'green' },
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
        'Two loops: the first is the read-and-write walk, the second is the sweep. Each coloured line is something you just played.',
      ],
      note: 'range gives each value v in turn — that is the read finger.',
      scene: {
        kind: 'code',
        code: 'func moveAllZerosToEnd(nums []int) {\n\tw := 0\n\tfor _, v := range nums {\n\t\tif v != 0 {\n\t\t\tnums[w] = v\n\t\t\tw++\n\t\t}\n\t}\n\tfor i := w; i < len(nums); i++ {\n\t\tnums[i] = 0\n\t}\n}\n',
        notes: [
          {
            match: 'w := 0',
            note: 'w: the next free spot at the front',
            tone: 'blue',
            role: 'setup',
            why: 'Cars are packed from slot 0, so the first spot to fill is slot 0.',
          },
          {
            match: 'for _, v := range nums',
            note: 'read walks every spot',
            tone: 'orange',
            role: 'loop',
            why: 'One walk finds every car in its old order — no car overtakes another.',
          },
          {
            match: 'if v != 0',
            note: 'found a car?',
            tone: 'teal',
            role: 'compare',
            why: 'Gaps are skipped; w waits until a car shows up.',
          },
          {
            match: 'nums[w] = v',
            note: 'drive it to the front spot',
            tone: 'teal',
            role: 'store',
            why: 'w never runs ahead of read, so this never overwrites a car not yet read.',
          },
          {
            match: 'w++',
            note: 'the next free spot moves up',
            tone: 'blue',
            role: 'update',
            why: 'After the walk, w = 4: four cars sit in slots 0–3.',
          },
          {
            match: 'for i := w',
            note: 'leftovers from w onward…',
            tone: 'red',
            role: 'loop',
            why: 'Slots from w on still hold old copies (1, 0, 2), so they must be cleared.',
          },
          {
            match: 'nums[i] = 0',
            note: '…become empty spots',
            tone: 'yellow',
            role: 'store',
            why: 'Paint every leftover slot as a gap: 3 5 1 2 0 0 0.',
          },
        ],
        cost: {
          time: 'one walk to read + one to sweep → O(n)',
          space: 'just w — the cars move inside the same row → O(1)',
        },
      },
    },
  ],
};

export default spec;
