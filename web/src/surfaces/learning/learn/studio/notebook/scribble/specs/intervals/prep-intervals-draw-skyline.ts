import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: buildings [[1,4,3], [2,6,5], [6,8,5], [7,10,2]]
 *   → [[1,3], [2,5], [8,2], [10,0]].
 * Trace from the catalog solution (Python and Go agree):
 *   events as built: (1,−3) (4,3) (2,−5) (6,5) (6,−5) (8,5) (7,−2) (10,2)
 *   sorted by (x, height): (1,−3) (2,−5) (4,3) (6,−5) (6,5) (7,−2) (8,5) (10,2)
 *   x=1  add 3     {0,3}     max 3 → emit [1,3]
 *   x=2  add 5     {0,3,5}   max 5 → emit [2,5]
 *   x=4  remove 3  {0,5}     max 5
 *   x=6  add 5     {0,5,5}   max 5     (start sorts before end at the same x)
 *   x=6  remove 5  {0,5}     max 5
 *   x=7  add 2     {0,2,5}   max 5
 *   x=8  remove 5  {0,2}     max 2 → emit [8,2]
 *   x=10 remove 2  {0}       max 0 → emit [10,0]
 * With ends sorted first, x=6 would emit [6,0] then [6,5] (checked by running it).
 * Bar i is the outline height from x = i to x = i + 1.
 */

const outline = [0, 3, 5, 5, 5, 5, 5, 5, 2, 2, 0, 0];
const builtX = [1, 4, 2, 6, 6, 8, 7, 10];
const builtH = [-3, 3, -5, 5, -5, 5, -2, 2];
const xs = [1, 2, 4, 6, 6, 7, 8, 10];
const hs = [-3, -5, 3, -5, 5, -2, 5, 2];

type Marks = NonNullable<ArrayFrame['marks']>;

/** Events 0..k−1 already handled. */
const handled = (k: number): Marks =>
  k === 0
    ? []
    : [
        { row: 0, from: 0, to: k - 1, tone: 'faint', style: 'fill' },
        { row: 1, from: 0, to: k - 1, tone: 'faint', style: 'fill' },
      ];

const now = (k: number, tone: 'green' | 'orange'): Marks => [
  { row: 0, from: k, tone, style: 'fill' },
  { row: 1, from: k, tone, style: 'fill' },
];

const ev = (k: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 1, at: k, label: 'ev', tone: 'purple' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-draw-skyline',
  title: 'How Draw Skyline works',
  kicker: 'Four buildings at sunset, and a pencil that only moves at the corners',
  steps: [
    {
      id: 'story',
      label: 'The city',
      title: 'Trace the city’s outline',
      tone: 'teal',
      body: [
        'Four buildings stand in a row. Each is written [left, right, height]: **[1, 4, 3]**, **[2, 6, 5]**, **[6, 8, 5]** and **[7, 10, 2]**. Some stand in front of others.',
        'At sunset you only see their outline against the sky. List the [[pink|key points]] [x, height] where the outline changes height, ending with a drop to 0.',
      ],
      note: 'A key point says: from this x on, the outline is this tall.',
      scene: {
        kind: 'story',
        headline: 'Where does the outline change height?',
        props: [
          {
            icon: 'building',
            label: 'Four buildings',
            sub: 'left right height',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'mountain', label: 'The outline', sub: 'against the sky', tone: 'purple' },
          { icon: 'flag', label: 'Key points', sub: '[x, height]', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Only the tallest building at each x shows.',
      },
    },
    {
      id: 'buildings',
      label: 'The buildings',
      title: 'Four buildings, one outline',
      tone: 'blue',
      body: [
        'The bars are the outline: bar x is how tall the city looks between x and x + 1. Each frame shades one building inside it.',
        'Building 1 hides behind building 2 after x = 2. Building 4 hides behind building 3 until x = 8.',
      ],
      note: 'Buildings 2 and 3 are both 5 tall and meet at x = 6: the roof runs straight on.',
      scene: {
        kind: 'array',
        headline: 'The outline, x = 0 to 12',
        display: 'bars',
        rows: [{ values: outline }],
        frames: [
          {
            hint: 'The outline the sky sees: 3 tall, then 5 tall, then 2, then nothing.',
          },
          {
            hint: 'Building [1, 4, 3]: x 1 to 4, 3 tall. Only its first block, x 1 to 2, peeks out.',
            marks: [{ from: 1, to: 3, tone: 'blue', style: 'fill', level: 3 }],
          },
          {
            hint: 'Building [2, 6, 5]: x 2 to 6, 5 tall. It covers the rest of building 1.',
            marks: [{ from: 2, to: 5, tone: 'orange', style: 'fill', level: 5 }],
          },
          {
            hint: 'Building [6, 8, 5]: x 6 to 8, also 5 tall. It starts just where building 2 ends.',
            marks: [{ from: 6, to: 7, tone: 'green', style: 'fill', level: 5 }],
          },
          {
            hint: 'Building [7, 10, 2]: x 7 to 10, 2 tall. It shows only after building 3 ends at 8.',
            marks: [{ from: 7, to: 9, tone: 'purple', style: 'fill', level: 2 }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Every x, or edges?',
      title: 'Check every x, or only the edges?',
      tone: 'pink',
      body: [
        'The obvious way: for every x, find the tallest building over it. A city a million wide means a million checks, each scanning every building.',
        'The smart way: the outline can only change where a building [[green|starts]] or [[orange|ends]]. Four buildings give just 8 such moments: the **events**.',
      ],
      note: 'Between two events nothing starts or stops, so the outline stays flat.',
      scene: {
        kind: 'cards',
        headline: 'Where can the height change?',
        cards: [
          {
            title: 'Every x',
            lines: ['tallest building at x = 0', 'then x = 1, x = 2, …', 'a wide city: endless'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Only edges',
            lines: ['a start or an end', '2 events per building', '4 buildings → 8 events'],
            value: '8 events',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'events',
      label: 'Events',
      title: 'A start is −height, an end is +height',
      tone: 'orange',
      body: [
        'Each building makes two events: [[green|(left, −height)]] for its start and [[orange|(right, +height)]] for its end. The minus sign is just a tag that says “start”.',
        'Then sort the events by x, left to right. At the same x, the smaller height number goes first, so a start (negative) comes before an end.',
      ],
      note: 'Building [2, 6, 5] gives (2, −5) and (6, 5).',
      scene: {
        kind: 'array',
        headline: 'Eight events, then sorted',
        rows: [
          { label: 'x', values: builtX },
          { label: 'height', values: builtH },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Two events per building, in building order: (1, −3) (4, 3), (2, −5) (6, 5), …',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
              { row: 1, from: 6, tone: 'green', style: 'fill' },
              { row: 1, from: 7, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Sorted by x. Two events share x = 6: the start (−5) goes before the end (5).',
            values: [xs, hs],
            fresh: true,
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
              { row: 1, from: 5, tone: 'green', style: 'fill' },
              { row: 1, from: 6, to: 7, tone: 'orange', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'purple', style: 'bracket' },
            ],
            say: { text: 'x = 6: −5 sorts before 5', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'tie',
      label: 'Starts go first',
      title: 'Why a start beats an end at the same x',
      tone: 'purple',
      body: [
        'At x = 6, building 2 (5 tall) ends and building 3 (5 tall) starts. The roof should run straight on.',
        'If the end went first, the city would look empty for a moment: the code would write **[6, 0] then [6, 5]**, a dip that isn’t there. Start first, and the height never wobbles.',
      ],
      note: 'Checked by running the code with ends sorted first: it really writes [6, 0], [6, 5].',
      scene: {
        kind: 'cards',
        headline: 'Two events at x = 6',
        cards: [
          {
            title: 'End first',
            lines: ['remove 5: tallest is 0', 'add 5: tallest is 5', 'writes [6, 0], [6, 5]'],
            value: 'dip ✗',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Start first',
            lines: ['add 5: two 5s', 'remove 5: one 5 left', 'tallest stays 5'],
            value: 'flat ✓',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'The sweep',
      title: 'Sweep the events, watch the tallest',
      tone: 'green',
      body: [
        'Keep a bag of the [[blue|heights]] standing right now. It starts with a 0: the ground. A start puts its height in the bag; an end takes one copy out.',
        'After each event, find the tallest height in the bag. If it changed, write a [[pink|key point]]: [x, new tallest].',
      ],
      note: 'Green = start event, orange = end event. The bag can hold the same height twice.',
      scene: {
        kind: 'array',
        headline: 'One event at a time',
        rows: [
          { label: 'x', values: xs },
          { label: 'height', values: hs },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Before any event: the bag holds just the ground, 0. Tallest = 0.',
            strip: { label: 'heights', items: ['0'] },
            board: [
              { label: 'currMax', value: '0', tone: 'blue' },
              { label: 'points', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'x = 1, −3: a start. Put 3 in the bag. Tallest 0 → 3: write [1, 3].',
            pointers: ev(0),
            marks: now(0, 'green'),
            strip: { label: 'heights', items: ['0', '3'] },
            board: [
              { label: 'currMax', value: '0 → 3', tone: 'blue' },
              { label: 'write', value: '[1, 3]', tone: 'pink' },
            ],
          },
          {
            hint: 'x = 2, −5: a start. Put 5 in. Tallest 3 → 5: write [2, 5].',
            pointers: ev(1),
            marks: [...handled(1), ...now(1, 'green')],
            strip: { label: 'heights', items: ['0', '3', '5'] },
            board: [
              { label: 'currMax', value: '3 → 5', tone: 'blue' },
              { label: 'write', value: '[2, 5]', tone: 'pink' },
            ],
          },
          {
            hint: 'x = 4, 3: building 1 ends. Take 3 out. Tallest is still 5: write nothing.',
            pointers: ev(2),
            marks: [...handled(2), ...now(2, 'orange')],
            strip: { label: 'heights', items: ['0', '5'] },
            board: [
              { label: 'currMax', value: '5', tone: 'blue' },
              { label: 'write', value: '—', tone: 'pink' },
            ],
            say: { text: 'it was hidden behind the 5 anyway', tone: 'ink' },
          },
          {
            hint: 'x = 6, −5: building 3 starts. Now the bag has two 5s. Tallest still 5.',
            pointers: ev(3),
            marks: [...handled(3), ...now(3, 'green')],
            strip: { label: 'heights', items: ['0', '5', '5'] },
            board: [
              { label: 'currMax', value: '5', tone: 'blue' },
              { label: 'write', value: '—', tone: 'pink' },
            ],
          },
          {
            hint: 'x = 6, 5: building 2 ends. Take one 5 out; one 5 is left. Still 5.',
            pointers: ev(4),
            marks: [...handled(4), ...now(4, 'orange')],
            strip: { label: 'heights', items: ['0', '5'] },
            board: [
              { label: 'currMax', value: '5', tone: 'blue' },
              { label: 'write', value: '—', tone: 'pink' },
            ],
            say: { text: 'start went first: the roof runs on', tone: 'purple' },
          },
          {
            hint: 'x = 7, −2: building 4 starts. Put 2 in. Tallest is still 5.',
            pointers: ev(5),
            marks: [...handled(5), ...now(5, 'green')],
            strip: { label: 'heights', items: ['0', '2', '5'] },
            board: [
              { label: 'currMax', value: '5', tone: 'blue' },
              { label: 'write', value: '—', tone: 'pink' },
            ],
          },
          {
            hint: 'x = 8, 5: building 3 ends. Take 5 out. Tallest 5 → 2: write [8, 2].',
            pointers: ev(6),
            marks: [...handled(6), ...now(6, 'orange')],
            strip: { label: 'heights', items: ['0', '2'] },
            board: [
              { label: 'currMax', value: '5 → 2', tone: 'blue' },
              { label: 'write', value: '[8, 2]', tone: 'pink' },
            ],
          },
          {
            hint: 'x = 10, 2: building 4 ends. Take 2 out. Only the ground is left: write [10, 0].',
            pointers: ev(7),
            marks: [...handled(7), ...now(7, 'orange')],
            strip: { label: 'heights', items: ['0'] },
            board: [
              { label: 'currMax', value: '2 → 0', tone: 'blue' },
              { label: 'write', value: '[10, 0]', tone: 'pink' },
            ],
            say: { text: 'the 0 never leaves: the ground', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four key points draw the outline',
      tone: 'pink',
      body: [
        'Eight events, but only four changed the tallest height: **[1, 3], [2, 5], [8, 2], [10, 0]**.',
        'Join them up: up to 3 at x = 1, up to 5 at x = 2, down to 2 at x = 8, down to the ground at x = 10.',
      ],
      note: 'Each arrow marks the left edge of a bar where the outline changes height.',
      scene: {
        kind: 'array',
        headline: '[1, 3] [2, 5] [8, 2] [10, 0]',
        display: 'bars',
        rows: [{ values: outline }],
        frames: [
          {
            hint: 'At x = 1 the outline rises to 3, at 2 to 5, at 8 it drops to 2, at 10 to 0.',
            pointers: [
              { at: 1, label: '1,3', tone: 'pink' },
              { at: 2, label: '2,5', tone: 'pink' },
              { at: 8, label: '8,2', tone: 'pink' },
              { at: 10, label: '10,0', tone: 'pink' },
            ],
            marks: [
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 8, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '4 key points', tone: 'pink' }],
            say: { text: 'every point is a change in height ✓', tone: 'green' },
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
        'events holds the starts (−height) and ends (+height). heights is the bag: a map from height to how many copies are standing. currMax is the last height written.',
      ],
      note: 'Finding the tallest loops over the bag each time; a heap or sorted map would make that faster.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\ntype SkyEvent struct {\n\tX      int\n\tHeight int\n}\n\nfunc drawSkyline(buildings [][]int) [][]int {\n\tevents := make([]SkyEvent, 0, len(buildings)*2)\n\tfor _, b := range buildings {\n\t\tevents = append(events, SkyEvent{X: b[0], Height: -b[2]})\n\t\tevents = append(events, SkyEvent{X: b[1], Height: b[2]})\n\t}\n\tsort.Slice(events, func(i, j int) bool {\n\t\tif events[i].X != events[j].X {\n\t\t\treturn events[i].X < events[j].X\n\t\t}\n\t\treturn events[i].Height < events[j].Height\n\t})\n\theights := map[int]int{0: 1}\n\tcurrMax := 0\n\tres := make([][]int, 0)\n\tfor _, ev := range events {\n\t\tif ev.Height < 0 {\n\t\t\theights[-ev.Height]++\n\t\t} else {\n\t\t\theights[ev.Height]--\n\t\t\tif heights[ev.Height] == 0 {\n\t\t\t\tdelete(heights, ev.Height)\n\t\t\t}\n\t\t}\n\t\tnewMax := 0\n\t\tfor h := range heights {\n\t\t\tif h > newMax {\n\t\t\t\tnewMax = h\n\t\t\t}\n\t\t}\n\t\tif newMax != currMax {\n\t\t\tres = append(res, []int{ev.X, newMax})\n\t\t\tcurrMax = newMax\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'events := make',
            note: 'room for two events per building',
            tone: 'orange',
            role: 'setup',
            why: 'The outline can only change where a building starts or ends — 8 events for 4 buildings.',
          },
          {
            match: 'for _, b := range buildings',
            note: 'turn each building into events',
            tone: 'orange',
            role: 'loop',
            why: 'Every building adds one start and one end.',
          },
          {
            match: 'Height: -b[2]',
            note: 'a start, tagged with a minus',
            tone: 'green',
            role: 'push',
            why: 'The minus sign says “start” and makes starts sort before ends at the same x.',
          },
          {
            match: 'Height: b[2]}',
            note: 'an end',
            tone: 'orange',
            role: 'push',
            why: 'A plain height marks where the building stops.',
          },
          {
            match: 'sort.Slice(events',
            note: 'sort the events…',
            tone: 'purple',
            role: 'sort',
            why: 'The sweep must meet the events left to right.',
          },
          {
            match: 'if events[i].X != events[j].X',
            note: 'different x?',
            tone: 'purple',
            role: 'compare',
            why: 'Position decides first.',
          },
          {
            match: 'return events[i].X < events[j].X',
            note: 'smaller x first',
            tone: 'purple',
            role: 'sort',
            why: 'Events happen in left-to-right order.',
          },
          {
            match: 'return events[i].Height < events[j].Height',
            note: 'same x: starts go first',
            tone: 'purple',
            role: 'sort',
            why: 'At x = 6, building 3 starts before building 2 ends — no fake dip to [6, 0].',
          },
          {
            match: 'heights := map[int]int{0: 1}',
            note: 'the bag starts with the ground',
            tone: 'blue',
            role: 'setup',
            why: 'The 0 keeps the bag from ever being empty, so the tallest is 0 when no building stands.',
          },
          {
            match: 'currMax := 0',
            note: 'the height drawn so far',
            tone: 'blue',
            role: 'setup',
            why: 'The outline begins on the ground.',
          },
          {
            match: 'res := make([][]int, 0)',
            note: 'the key points',
            tone: 'pink',
            role: 'setup',
            why: 'Only changes in the tallest height go here.',
          },
          {
            match: 'for _, ev := range events',
            note: 'sweep the events',
            tone: 'orange',
            role: 'loop',
            why: 'Each event changes which buildings stand, so we check the tallest after each.',
          },
          {
            match: 'if ev.Height < 0',
            note: 'a start?',
            tone: 'green',
            role: 'branch',
            why: 'A negative height is a building starting.',
          },
          {
            match: 'heights[-ev.Height]++',
            note: 'start: put the height in',
            tone: 'green',
            role: 'store',
            why: 'The map counts copies, since two buildings can share a height.',
          },
          {
            match: 'heights[ev.Height]--',
            note: 'end: take one copy out',
            tone: 'orange',
            role: 'store',
            why: 'Only one building ends, so only one copy leaves.',
          },
          {
            match: 'if heights[ev.Height] == 0',
            note: 'no copies left?',
            tone: 'orange',
            role: 'guard',
            why: 'An empty count must go, or it would still be seen as standing.',
          },
          {
            match: 'delete(heights, ev.Height)',
            note: 'remove that height',
            tone: 'orange',
            role: 'store',
            why: 'Building 1’s height 3 leaves the bag at x = 4.',
          },
          {
            match: 'newMax := 0',
            note: 'find the tallest…',
            tone: 'blue',
            role: 'setup',
            why: 'Start from the ground and look through the bag.',
          },
          {
            match: 'for h := range heights',
            note: 'look at every height in the bag',
            tone: 'blue',
            role: 'loop',
            why: 'The bag has no order, so every height is checked.',
          },
          {
            match: 'if h > newMax',
            note: 'tallest height in the bag',
            tone: 'blue',
            role: 'compare',
            why: 'The tallest standing building is what you see.',
          },
          {
            match: 'newMax = h',
            note: 'a taller one',
            tone: 'blue',
            role: 'update',
            why: 'At x = 2 the tallest becomes 5.',
          },
          {
            match: 'if newMax != currMax',
            note: 'changed? write a key point',
            tone: 'pink',
            role: 'compare',
            why: 'Only a change bends the outline; at x = 4 the tallest stays 5.',
          },
          {
            match: 'res = append(res, []int{ev.X, newMax})',
            note: 'the outline bends here',
            tone: 'pink',
            role: 'push',
            why: 'Like [8, 2]: building 3 ends and building 4 shows.',
          },
          {
            match: 'currMax = newMax',
            note: 'remember the new height',
            tone: 'blue',
            role: 'update',
            why: 'The next change is measured from here.',
          },
          {
            match: 'return res',
            note: 'the key points of the outline',
            tone: 'pink',
            role: 'result',
            why: '[1, 3], [2, 5], [8, 2], [10, 0].',
          },
        ],
        cost: {
          time: 'sort 2n events, then scan the bag each time → O(n²)',
          space: 'the events and the bag → O(n)',
        },
      },
    },
  ],
};

export default spec;
