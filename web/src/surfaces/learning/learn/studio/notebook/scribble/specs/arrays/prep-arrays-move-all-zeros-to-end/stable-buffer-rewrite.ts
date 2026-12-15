import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: [0, 3, 0, 5, 1, 0, 2] → [3, 5, 1, 2, 0, 0, 0].
 * Read every spot, writing each car in the notebook (nonZeros): 3, 5, 1, 2.
 * copy parks them in slots 0–3 → [3, 5, 1, 2, 1, 0, 2]; slots 4–6 are painted 0.
 */

const lot = [0, 3, 0, 5, 1, 0, 2];
const goCode =
  'func moveAllZerosToEnd(nums []int) {\n\tnonZeros := make([]int, 0, len(nums))\n\tfor _, value := range nums {\n\t\tif value != 0 {\n\t\t\tnonZeros = append(nonZeros, value)\n\t\t}\n\t}\n\tcopy(nums, nonZeros)\n\tfor index := len(nonZeros); index < len(nums); index++ {\n\t\tnums[index] = 0\n\t}\n}\n';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-move-all-zeros-to-end',
  solution: {
    approachId: 'stable-buffer-rewrite',
    label: 'Stable buffer rewrite',
    file: 'variants/stable-buffer-rewrite.go',
  },
  title: 'Move zeros with a notebook',
  kicker: 'A row of parking spots, four cars, three gaps, and a notebook to keep the order',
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
        footer: 'This time: write the cars down, then park them again.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One finger, or a notebook?',
      tone: 'pink',
      body: [
        'The main way keeps one finger [[blue|w]] on the next free spot at the front, and each car drives straight there — all inside the same row.',
        'This way takes a [[orange|notebook]]: walk the row and write down every car in the order you meet it. Then park the cars from the notebook at the front, and mark the rest empty.',
      ],
      note: 'Both walk the row about twice. The notebook is the price: room for every spot.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pack the cars',
        cards: [
          {
            title: 'Fill the front',
            lines: ['finger w = next free spot', 'each car drives to w', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Notebook',
            lines: ['write each car down', 'park them again in order', 'mark the rest empty'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the notebook.',
      },
    },
    {
      id: 'idea',
      label: 'Write cars down',
      title: 'A notebook keeps the order',
      tone: 'orange',
      body: [
        'Read the spots left to right. A car? Write its number at the end of the [[orange|notebook]]. An empty spot? Skip it.',
        'The notebook ends up holding the cars in exactly the order they were parked: 3, 5, 1, 2. That order is what we must keep.',
      ],
      note: 'The notebook never holds a 0 — only cars.',
      scene: {
        kind: 'array',
        headline: 'Cars in the order you meet them',
        rows: [{ values: lot }],
        frames: [
          {
            hint: 'Four cars, three gaps. Reading left to right, the cars come as 3, 5, 1, 2.',
            marks: [
              { from: 1, tone: 'teal', style: 'ring' },
              { from: 3, to: 4, tone: 'teal', style: 'ring' },
              { from: 6, tone: 'teal', style: 'ring' },
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'fill' },
              { from: 5, tone: 'yellow', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1', '2'] },
          },
        ],
      },
    },
    {
      id: 'read',
      label: 'Read the row',
      title: 'Read every spot',
      tone: 'green',
      body: [
        'Finger [[orange|read]] visits each spot once. Cars go into the notebook; gaps are skipped.',
        'Nothing in the row changes yet — the notebook is a separate list.',
      ],
      note: 'In the code the notebook is called nonZeros.',
      scene: {
        kind: 'array',
        headline: 'read visits every spot once',
        rows: [{ values: lot }],
        frames: [
          {
            hint: 'Slot 0 is empty. Skip it.',
            pointers: [{ at: 0, label: 'read', tone: 'orange' }],
            marks: [{ from: 0, tone: 'yellow', style: 'fill' }],
            strip: { label: 'notebook', items: [] },
          },
          {
            hint: 'Slot 1 is car 3: write 3 in the notebook.',
            pointers: [{ at: 1, label: 'read', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['3'] },
          },
          {
            hint: 'Slot 2 is empty. Skip it.',
            pointers: [{ at: 2, label: 'read', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, tone: 'teal', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['3'] },
          },
          {
            hint: 'Slot 3 is car 5: write it down after the 3.',
            pointers: [{ at: 3, label: 'read', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, tone: 'teal', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'fill' },
              { from: 3, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['3', '5'] },
          },
          {
            hint: 'Slot 4 is car 1: write it down.',
            pointers: [{ at: 4, label: 'read', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, tone: 'teal', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'fill' },
              { from: 3, tone: 'teal', style: 'fill' },
              { from: 4, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1'] },
          },
          {
            hint: 'Slot 5 is empty. Skip it.',
            pointers: [{ at: 5, label: 'read', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, tone: 'teal', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'fill' },
              { from: 3, to: 4, tone: 'teal', style: 'fill' },
              { from: 5, tone: 'yellow', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1'] },
          },
          {
            hint: 'Slot 6 is car 2: write it down. Four cars in the notebook, in order.',
            pointers: [{ at: 6, label: 'read', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, tone: 'teal', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'fill' },
              { from: 3, to: 4, tone: 'teal', style: 'fill' },
              { from: 5, tone: 'yellow', style: 'fill' },
              { from: 6, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1', '2'] },
            board: [{ label: 'cars', value: '4', tone: 'teal' }],
          },
        ],
      },
    },
    {
      id: 'write-back',
      label: 'Write back',
      title: 'Park the cars, then paint the rest',
      tone: 'yellow',
      body: [
        'copy pours the notebook back into the row from slot 0: [[teal|3, 5, 1, 2]] land in slots 0–3, over whatever was there.',
        'Slots 4 to 6 still hold old numbers (1, 0, 2). A second loop paints each one [[yellow|0]].',
      ],
      note: 'The notebook holds 4 cars, so painting starts at slot 4.',
      scene: {
        kind: 'array',
        headline: 'Notebook → front, then 0s',
        rows: [{ values: lot }],
        frames: [
          {
            hint: 'The row hasn’t changed yet. The notebook holds 3, 5, 1, 2.',
            marks: [
              { from: 1, tone: 'teal', style: 'ring' },
              { from: 3, to: 4, tone: 'teal', style: 'ring' },
              { from: 6, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1', '2'] },
          },
          {
            hint: 'copy: the notebook fills slots 0–3 with 3, 5, 1, 2.',
            values: [[3, 5, 1, 2, 1, 0, 2]],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            strip: { label: 'notebook', items: ['3', '5', '1', '2'] },
            say: { text: 'slots 4–6 still hold 1, 0, 2', tone: 'red' },
          },
          {
            hint: 'index 4: paint it 0 — the old 1 goes.',
            values: [[3, 5, 1, 2, 0, 0, 2]],
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'yellow', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1', '2'] },
          },
          {
            hint: 'index 5: paint it 0 — it already was 0.',
            pointers: [{ at: 5, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 5, tone: 'yellow', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1', '2'] },
          },
          {
            hint: 'index 6: paint it 0 — the old 2 goes. Done: 3 5 1 2 0 0 0.',
            values: [[3, 5, 1, 2, 0, 0, 0]],
            pointers: [{ at: 6, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'yellow', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['3', '5', '1', '2'] },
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
        'The notebook made the order easy to keep — it was simply written down.',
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
      id: 'cost',
      label: 'Memory cost',
      title: 'The notebook’s cost',
      tone: 'purple',
      body: [
        'Time is fine: two short walks, like the main way. The cost is **memory**: the notebook gets room for every spot in the row, cars or not.',
        'For a huge car park, that is a whole second car park on paper.',
      ],
      note: 'make(…, 0, len(nums)) asks for that room before a single car is written.',
      scene: {
        kind: 'growth',
        headline: 'Room the notebook asks for',
        rows: [
          { left: '7 spots', right: 'room for 7 cars' },
          { left: '1,000 spots', right: 'room for 1,000' },
          { left: '1 million', right: 'room for 1 million' },
        ],
        mood: 'worried',
        footer: 'The main way needs only one finger, w, whatever the size.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'nonZeros is the notebook. The first loop writes the cars down; copy parks them at the front; the last loop paints the rest 0.',
      ],
      note: 'copy writes len(nonZeros) spots — exactly the cars, from slot 0.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'nonZeros := make([]int, 0, len(nums))',
            note: 'an empty notebook with room for n',
            tone: 'orange',
            role: 'setup',
            why: 'The notebook is the memory cost of this way: room for every spot, so no append ever has to grow it.',
          },
          {
            match: 'for _, value := range nums',
            note: 'read walks every spot',
            tone: 'orange',
            role: 'loop',
            why: 'Every spot is read once, left to right, so cars are met in their parking order.',
          },
          {
            match: 'if value != 0',
            note: 'found a car?',
            tone: 'teal',
            role: 'compare',
            why: 'Only cars are written down; empty spots are skipped, since the zeros get painted back at the end.',
          },
          {
            match: 'nonZeros = append(nonZeros, value)',
            note: 'write it in the notebook',
            tone: 'teal',
            role: 'push',
            why: 'Appending keeps the order for free: the notebook ends as 3, 5, 1, 2.',
          },
          {
            match: 'copy(nums, nonZeros)',
            note: 'park the cars from slot 0',
            tone: 'green',
            role: 'store',
            why: 'copy writes the cars over slots 0–3; the slots after them still hold old numbers.',
          },
          {
            match: 'index := len(nonZeros); index < len(nums)',
            note: 'from the spot after the cars…',
            tone: 'red',
            role: 'loop',
            why: 'Slots 4 to 6 still hold 1, 0, 2 from before, so each one must be cleared.',
          },
          {
            match: 'nums[index] = 0',
            note: '…paint every spot empty',
            tone: 'yellow',
            role: 'store',
            why: 'Painting 0 leaves every empty spot at the back: 3 5 1 2 0 0 0.',
          },
        ],
        cost: {
          time: 'read once, write back once → O(n)',
          space: 'a notebook with room for the whole row → O(n)',
        },
      },
    },
  ],
};

export default spec;
