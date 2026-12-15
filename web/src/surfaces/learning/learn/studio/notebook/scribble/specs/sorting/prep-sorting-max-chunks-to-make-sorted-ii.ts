import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: books [1, 3, 2, 4, 2, 5] → 3 groups: [1], [3, 2, 4, 2], [5].
 * Trace from the catalog solution (stack = each group's biggest book):
 *   1 → [1];  3 → [1, 3];  2: pop 3, push 3 → [1, 3];  4 → [1, 3, 4];
 *   2: pop 4, pop 3 (1 is not bigger), push 4 → [1, 4];  5 → [1, 4, 5].  len = 3.
 * Copies walk: [2, 1, 3, 4, 4] → 4:
 *   2 → [2];  1: pop 2, push 2 → [2];  3 → [2, 3];  4 → [2, 3, 4];
 *   4: top 4 is not bigger than 4 → [2, 3, 4, 4].  len = 4.
 * Cut-at-every-rise trap: [1] [3, 2] [4, 2] [5] sorts to 1, 2, 3, 2, 4, 5 (wrong).
 */

const shelf = [1, 3, 2, 4, 2, 5];
const copies = [2, 1, 3, 4, 4];

type Marks = NonNullable<ArrayFrame['marks']>;

/** One purple bracket per group, by [from, to] index ranges. */
const groups = (...ranges: [number, number][]): Marks =>
  ranges.map(([from, to]) => ({ from, to, tone: 'purple', style: 'bracket' }));

const book = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { at, label: 'book', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-max-chunks-to-make-sorted-ii',
  title: 'How Max Chunks To Make Sorted II works',
  kicker: 'Six books on a shelf, a team of helpers, and a stack of labelled trays',
  steps: [
    {
      id: 'story',
      label: 'The messy shelf',
      title: 'Most helpers for one shelf',
      tone: 'teal',
      body: [
        'Six numbered books sit on a shelf: 1, 3, 2, 4, 2, 5. There are two copies of book 2.',
        'You cut the row into **groups** of neighbours. Each group goes to its own helper, who sorts only that group and puts it back in the same spot.',
        'The whole shelf must end up in order: 1, 2, 2, 3, 4, 5. What is the **most** groups you can make?',
      ],
      note: 'A group can be one book. One big group always works, so the answer is at least 1.',
      scene: {
        kind: 'story',
        headline: 'Cut into as many groups as you can',
        props: [
          { icon: 'shelf', label: 'Six books', sub: '1 3 2 4 2 5', tone: 'blue', badge: '6' },
          { icon: 'person', label: 'Helpers', sub: 'one per group', tone: 'orange' },
          { icon: 'trophy', label: 'Sorted shelf', sub: '1 2 2 3 4 5', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'sort each', tone: 'faint', dashed: true },
        ],
        footer: 'Groups keep their places. Only the books inside move.',
      },
    },
    {
      id: 'every-cut',
      label: 'Try every cut?',
      title: 'Trying every cut is slow',
      tone: 'pink',
      body: [
        'Between two neighbour books you either cut or you don’t. Six books have 5 gaps, so there are 32 ways to cut.',
        'You could try each way, sort every group, and check the shelf. But each extra book **doubles** the number of ways.',
      ],
      note: 'A shelf of 50 books has about 563 trillion ways to cut.',
      scene: {
        kind: 'growth',
        headline: 'How many ways to cut the shelf?',
        rows: [
          { left: '6 books', right: '32 ways' },
          { left: '20 books', right: '524,288 ways' },
          { left: '50 books', right: '563 trillion ways' },
        ],
        mood: 'worried',
        footer: 'We need one walk along the shelf instead.',
      },
    },
    {
      id: 'trap',
      label: 'Cut at every rise?',
      title: 'A tempting cut that breaks',
      tone: 'orange',
      body: [
        'A quick idea: cut wherever the next book is bigger. That gives four groups: 1 | 3 2 | 4 2 | 5.',
        'After sorting, the shelf reads 1, 2, 3, **2**, 4, 5. The second 2 is stuck after the 3! It needed to slide left, past 4 and 3.',
      ],
      note: 'A small book late on the shelf pulls earlier bigger books into its group.',
      scene: {
        kind: 'cards',
        headline: 'Does cutting at every rise work?',
        cards: [
          {
            title: 'Cut every rise',
            lines: ['1 | 3 2 | 4 2 | 5', 'sorts to 1 2 3 2 4 5', 'a 2 lands after the 3!'],
            value: 'wrong',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'What is true',
            lines: ['the late 2 must slide left', 'so 3 2 4 2 is one group', '1 | 3 2 4 2 | 5'],
            value: '3 groups',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'So every new book must look back. Trays make that quick.',
      },
    },
    {
      id: 'trays',
      label: 'The tray rule',
      title: 'One tray per group, biggest on it',
      tone: 'purple',
      body: [
        'Put each group on a [[purple|tray]] and write the group’s **biggest** book on it. Stack the trays in shelf order, newest on top.',
        'A **stack** is a pile where you only touch the top, like plates. Here the tray numbers never go down from bottom to top.',
        'A new book looks at the top tray. [[green|At least as big]]? It starts a new tray. [[orange|Smaller]]? It joins that group, and trays merge.',
      ],
      note: 'Big enough means every book before it is no bigger. So a cut right before it is safe.',
      scene: {
        kind: 'cards',
        headline: 'The new book checks the top tray',
        cards: [
          {
            title: 'Big enough',
            lines: ['book ≥ top tray', 'nothing earlier is bigger', 'push a new tray'],
            value: 'new tray',
            tone: 'green',
            icon: 'plates',
          },
          {
            title: 'Too small',
            lines: ['book < top tray', 'tip off every bigger tray', 'put back one: the biggest'],
            value: 'merge',
            tone: 'orange',
            icon: 'plates',
          },
        ],
        footer: 'At the end, count the trays. Each tray is one group.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the shelf',
      title: 'Stack trays along the shelf',
      tone: 'green',
      body: [
        'Press play. The [[blue|book]] arrow takes one book at a time. [[purple|Purple brackets]] are the groups so far. The tray stack is drawn underneath, top on the right.',
        'Watch the second 2. It tips off two trays and glues four books into one group.',
      ],
      note: 'An [[orange|orange]] fill marks the group that just merged.',
      scene: {
        kind: 'array',
        headline: 'Books 1, 3, 2, 4, 2, 5',
        rows: [{ label: 'shelf', values: shelf }],
        frames: [
          {
            hint: 'Book 1: there are no trays yet. It starts a group. Push a tray marked 1.',
            pointers: book(0),
            marks: groups([0, 0]),
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'groups', value: '1' }],
          },
          {
            hint: 'Book 3 is at least as big as the top tray (1). New group, new tray marked 3.',
            pointers: book(1),
            marks: groups([0, 0], [1, 1]),
            strip: { label: 'stack', items: ['1', '3'] },
            board: [{ label: 'groups', value: '2' }],
          },
          {
            hint: 'Book 2 is smaller than tray 3, so it joins that group. Tip off 3, put back 3.',
            pointers: book(2),
            marks: [...groups([0, 0], [1, 2]), { from: 1, to: 2, tone: 'orange', style: 'fill' }],
            strip: { label: 'stack', items: ['1', '3'] },
            board: [
              { label: 'biggest', value: '3', tone: 'orange' },
              { label: 'groups', value: '2' },
            ],
            say: { text: 'the group 3 2 is still topped by 3', tone: 'orange' },
          },
          {
            hint: 'Book 4 is at least as big as the top tray (3). New group, new tray marked 4.',
            pointers: book(3),
            marks: groups([0, 0], [1, 2], [3, 3]),
            strip: { label: 'stack', items: ['1', '3', '4'] },
            board: [{ label: 'groups', value: '3' }],
          },
          {
            hint: 'Book 2 is smaller than tray 4: tip it off. Tray 3 is bigger than 2 too: tip it off.',
            pointers: book(4),
            marks: [...groups([0, 0]), { from: 1, to: 4, tone: 'orange', style: 'fill' }],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'tipped off', value: '4, 3', tone: 'orange' },
              { label: 'biggest', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'Tray 1 is not bigger than 2, so stop. Put back one tray with the biggest: 4.',
            pointers: book(4),
            marks: [...groups([0, 0], [1, 4]), { from: 1, to: 4, tone: 'orange', style: 'fill' }],
            strip: { label: 'stack', items: ['1', '4'] },
            board: [{ label: 'groups', value: '2' }],
            say: { text: '3 2 4 2 is now one group, topped by 4', tone: 'orange' },
          },
          {
            hint: 'Book 5 is at least as big as the top tray (4). New group, new tray marked 5.',
            pointers: book(5),
            marks: groups([0, 0], [1, 4], [5, 5]),
            strip: { label: 'stack', items: ['1', '4', '5'] },
            board: [{ label: 'groups', value: '3', tone: 'green' }],
            say: { text: 'three trays on the stack = three groups', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'copies',
      label: 'Equal books',
      title: 'Equal books can stay apart',
      tone: 'blue',
      body: [
        'This puzzle allows copies, so look at a new shelf: 2, 1, 3, 4, 4.',
        'A tray only tips off when it is [[orange|bigger]] than the new book. Book 4 meets tray 4: equal, so nothing tips. It gets a tray of its own.',
      ],
      note: 'Sorted, the shelf ends 4, 4 either way. So two equal books never need the same group.',
      scene: {
        kind: 'array',
        headline: 'Books 2, 1, 3, 4, 4',
        rows: [{ label: 'shelf', values: copies }],
        frames: [
          {
            hint: 'Book 2: no trays yet. New group, push a tray marked 2.',
            pointers: book(0),
            marks: groups([0, 0]),
            strip: { label: 'stack', items: ['2'] },
            board: [{ label: 'groups', value: '1' }],
          },
          {
            hint: 'Book 1 is smaller than tray 2. It joins: tip off 2, put back 2.',
            pointers: book(1),
            marks: [...groups([0, 1]), { from: 0, to: 1, tone: 'orange', style: 'fill' }],
            strip: { label: 'stack', items: ['2'] },
            board: [{ label: 'groups', value: '1' }],
          },
          {
            hint: 'Book 3 is at least as big as the top tray (2). New group, new tray marked 3.',
            pointers: book(2),
            marks: groups([0, 1], [2, 2]),
            strip: { label: 'stack', items: ['2', '3'] },
            board: [{ label: 'groups', value: '2' }],
          },
          {
            hint: 'Book 4 is at least as big as the top tray (3). New group, new tray marked 4.',
            pointers: book(3),
            marks: groups([0, 1], [2, 2], [3, 3]),
            strip: { label: 'stack', items: ['2', '3', '4'] },
            board: [{ label: 'groups', value: '3' }],
          },
          {
            hint: 'The last book 4 meets tray 4. Equal is not bigger, so it starts a new tray.',
            pointers: book(4),
            marks: [
              ...groups([0, 1], [2, 2], [3, 3], [4, 4]),
              { from: 4, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2', '3', '4', '4'] },
            board: [{ label: 'groups', value: '4', tone: 'green' }],
            say: { text: '2 1 | 3 | 4 | 4 → four groups', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three groups for the first shelf',
      tone: 'pink',
      body: [
        'For 1, 3, 2, 4, 2, 5 the trays say **3** groups: 1 | 3 2 4 2 | 5.',
        'Each helper sorts their group. The middle helper turns 3, 2, 4, 2 into 2, 2, 3, 4. Now the whole shelf is in order.',
      ],
      note: 'Answer: 3. (The copies shelf 2, 1, 3, 4, 4 gives 4.)',
      scene: {
        kind: 'array',
        headline: 'Each helper sorts one group',
        rows: [{ label: 'shelf', values: shelf }],
        frames: [
          {
            hint: 'The three groups, as the trays found them.',
            marks: groups([0, 0], [1, 4], [5, 5]),
            board: [{ label: 'groups', value: '3', tone: 'green' }],
          },
          {
            hint: 'Each helper sorts their own group. The shelf reads 1, 2, 2, 3, 4, 5. Sorted!',
            values: [[1, 2, 2, 3, 4, 5]],
            marks: [
              ...groups([0, 0], [1, 4], [5, 5]),
              { from: 0, to: 5, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'groups', value: '3', tone: 'green' }],
            say: { text: 'three helpers, one sorted shelf ✓', tone: 'green' },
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
        'stack is the pile of trays. The loop takes the books left to right. The inner loop tips off every tray bigger than the book, keeping the biggest number in mx.',
      ],
      note: 'The stack holds tray numbers (each group’s biggest book), not book positions.',
      scene: {
        kind: 'code',
        code: 'func maxChunksToSorted(arr []int) int {\n\tvar stack []int\n\tfor _, val := range arr {\n\t\tmx := val\n\t\tfor len(stack) > 0 && stack[len(stack)-1] > val {\n\t\t\ttop := stack[len(stack)-1]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tif top > mx {\n\t\t\t\tmx = top\n\t\t\t}\n\t\t}\n\t\tstack = append(stack, mx)\n\t}\n\treturn len(stack)\n}\n',
        notes: [
          {
            match: 'var stack []int',
            note: 'the tray stack, empty to start',
            tone: 'purple',
            role: 'setup',
            why: 'Each tray is one group, labelled with its biggest book; trays never go down from bottom to top.',
          },
          {
            match: 'for _, val := range arr',
            note: 'take the books left to right',
            tone: 'blue',
            role: 'loop',
            why: 'One walk: each book either starts a group or glues groups together.',
          },
          {
            match: 'mx := val',
            note: 'biggest book in this group so far',
            tone: 'orange',
            role: 'setup',
            why: 'The new book starts as its own group.',
          },
          {
            match: 'stack[len(stack)-1] > val',
            note: 'top tray bigger than the book? merge',
            tone: 'orange',
            role: 'loop',
            why: 'A bigger book before it would end up after it once sorted, so they must share a group.',
          },
          {
            match: 'top := stack',
            note: 'read the top tray',
            tone: 'purple',
            role: 'lookup',
            why: 'Its label may be the new group’s biggest.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'tip it off the stack',
            tone: 'orange',
            role: 'pop',
            why: 'That group is glued into the new one.',
          },
          {
            match: 'if top > mx',
            note: 'keep the biggest number',
            tone: 'orange',
            role: 'compare',
            why: 'The merged group’s label must be its biggest book.',
          },
          {
            match: 'mx = top',
            note: 'new biggest for the group',
            tone: 'orange',
            role: 'update',
            why: 'The second 2 tips trays 4 and 3; the label becomes 4.',
          },
          {
            match: 'stack = append(stack, mx)',
            note: 'put back one tray for the group',
            tone: 'green',
            role: 'push',
            why: 'One tray replaces all the trays it swallowed.',
          },
          {
            match: 'return len(stack)',
            note: 'one tray per group: count them',
            tone: 'green',
            role: 'result',
            why: 'Trays 1, 4, 5: three groups.',
          },
        ],
        cost: {
          time: 'each tray goes on and off once → O(n)',
          space: 'up to one tray per book → O(n)',
        },
      },
    },
  ],
};

export default spec;
