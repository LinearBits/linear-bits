import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums [1, 2, 3] → 6 orders, in the order the code finds them:
 *   [1 2 3] [1 3 2] [2 1 3] [2 3 1] [3 2 1] [3 1 2].
 * Instrumented trace of the catalog solution (swap, recurse, swap back):
 *   idx0 swap 0↔0 [1 2 3] → idx1 swap 1↔1 → idx2 swap 2↔2 → idx3: collect 123
 *                          idx1 swap 1↔2 [1 3 2] → collect 132 → undo [1 2 3]
 *   undo 0↔0; idx0 swap 0↔1 [2 1 3] → collect 213; idx1 swap 1↔2 [2 3 1] → collect 231
 *                          undo 1↔2 [2 1 3]; undo 0↔1 [1 2 3]
 *   idx0 swap 0↔2 [3 2 1] → collect 321; idx1 swap 1↔2 [3 1 2] → collect 312
 *                          undo 1↔2 [3 2 1]; undo 0↔2 [1 2 3]
 * Note: swapping 0↔2 gives [3 2 1], so 321 comes before 312.
 */

type Pointers = NonNullable<ArrayFrame['pointers']>;
const at = (idx: number, i?: number): Pointers => [
  { at: idx, label: 'idx', tone: 'purple' },
  ...(i === undefined ? [] : [{ at: i, label: 'i', tone: 'orange' as const }]),
];
const fixed = (count: number): NonNullable<ArrayFrame['marks']> =>
  count > 0 ? [{ from: 0, to: count - 1, tone: 'green', style: 'done' }] : [];
const found = (...items: string[]) => ({ label: 'found', items });

const spec: ScribbleSpec = {
  itemId: 'imp-41-permutations',
  title: 'How Permutations works',
  kicker: 'Three friends, one photo bench, and every way to sit in a row',
  steps: [
    {
      id: 'story',
      label: 'The photo bench',
      title: 'Every way to line up',
      tone: 'teal',
      body: [
        'Three friends wear shirts with the numbers [[blue|1]], [[pink|2]] and [[orange|3]]. They sit on a bench with three seats for a photo.',
        'They want a photo of **every** different order: 1 2 3, then 1 3 2, and so on. How do we list every order, each one exactly once?',
      ],
      note: 'An order like this is called a **permutation**. The numbers are all different.',
      scene: {
        kind: 'story',
        headline: 'List every seating order',
        props: [
          { icon: 'person', label: 'Friend 1', tone: 'blue', badge: '1' },
          { icon: 'person', label: 'Friend 2', tone: 'pink', badge: '2' },
          { icon: 'person', label: 'Friend 3', tone: 'orange', badge: '3' },
          { icon: 'camera', label: 'Photo', sub: 'one per order', tone: 'teal' },
        ],
        arrows: [{ from: 2, to: 3, tone: 'faint', dashed: true }],
        footer: 'Seat 0, seat 1, seat 2 — who sits where?',
      },
    },
    {
      id: 'how-many',
      label: 'How many orders?',
      title: 'The orders pile up fast',
      tone: 'pink',
      body: [
        'Seat 0 can take any of the 3 friends. Seat 1 any of the 2 left. Seat 2 takes the last one. That is 3 × 2 × 1 = [[pink|6]] orders.',
        'With more friends it explodes. The answer itself is that long, so every method has to write them all.',
      ],
      note: '3 × 2 × 1 is written 3! and called “3 factorial”.',
      scene: {
        kind: 'growth',
        headline: 'n friends → n! orders',
        icon: 'camera',
        mood: 'dizzy',
        rows: [
          { left: '3 friends', right: '6 orders' },
          { left: '5 friends', right: '120 orders' },
          { left: '8 friends', right: '40,320 orders' },
          { left: '10 friends', right: '3,628,800' },
        ],
        footer: 'We cannot skip work, but we can avoid repeats and misses.',
      },
    },
    {
      id: 'two-ways',
      label: 'Loops or swaps',
      title: 'One loop per seat?',
      tone: 'orange',
      body: [
        'For 3 seats you could write 3 loops inside each other. But 10 friends need 10 loops, and the code cannot change its own number of loops.',
        'Better: fill **one seat at a time**. Swap a friend into the seat, fill the rest the same way, then [[green|swap back]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Fill the bench one seat at a time',
        cards: [
          {
            title: 'A loop per seat',
            lines: ['3 seats → 3 loops', '10 seats → 10 loops', 'loop count is fixed'],
            value: 'stuck',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Swap, go, undo',
            lines: ['swap a friend in', 'fill the other seats', 'swap back after'],
            value: 'any n',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'one-swap',
      label: 'One swap',
      title: 'Swap in, then swap back',
      tone: 'purple',
      body: [
        '[[purple|idx]] is the seat we are filling. [[orange|i]] points at the friend we bring into it. They swap places.',
        'After every order that starts this way is listed, we swap them back. The bench is exactly as before, ready for the next friend.',
      ],
      note: 'Friends to the right of idx are the ones still waiting for a seat.',
      scene: {
        kind: 'array',
        headline: 'Bring friend 3 into seat 0',
        rows: [{ label: 'bench', values: [1, 2, 3] }],
        frames: [
          {
            hint: 'Filling seat 0. Every friend gets a turn there, friend 3 too.',
            pointers: at(0, 2),
          },
          {
            hint: 'Swap seat 0 and seat 2: friend 3 now sits in seat 0.',
            values: [[3, 2, 1]],
            pointers: at(0, 2),
            hops: [{ from: 0, to: 2, tone: 'orange', both: true, label: 'swap' }],
            marks: fixed(1),
          },
          {
            hint: 'Later, when every order starting with 3 is done: swap back.',
            values: [[1, 2, 3]],
            pointers: at(0, 2),
            hops: [{ from: 0, to: 2, tone: 'green', both: true, label: 'undo' }],
            say: { text: 'swap back = the bench is clean again', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'The choice tree',
      title: 'Seat by seat, a tree of choices',
      tone: 'blue',
      body: [
        'At the top the bench is empty. One level down, seat 0 has picked a friend. At the bottom, seat 1 picks from who is left and seat 2 gets the last friend.',
        'The code walks the tree left to right, [[blue|deep first]]: it finishes every order that starts with 1 before trying 2.',
      ],
      note: 'Swapping 1 and 3 leaves 2 in the middle, so under 3 the code meets 321 before 312.',
      scene: {
        kind: 'graph',
        headline: 'Empty bench → seat 0 → full bench',
        nodes: [
          { id: 'r', x: 50, y: 0 },
          { id: '1', x: 16, y: 45 },
          { id: '2', x: 50, y: 45 },
          { id: '3', x: 84, y: 45 },
          { id: '123', x: 6, y: 95 },
          { id: '132', x: 26, y: 95 },
          { id: '213', x: 40, y: 95 },
          { id: '231', x: 60, y: 95 },
          { id: '321', x: 74, y: 95 },
          { id: '312', x: 94, y: 95 },
        ],
        edges: [
          { from: 'r', to: '1' },
          { from: 'r', to: '2' },
          { from: 'r', to: '3' },
          { from: '1', to: '123' },
          { from: '1', to: '132' },
          { from: '2', to: '213' },
          { from: '2', to: '231' },
          { from: '3', to: '321' },
          { from: '3', to: '312' },
        ],
        frames: [
          {
            hint: 'The empty bench. Seat 0 can take 1, 2 or 3.',
            hide: ['1', '2', '3', '123', '132', '213', '231', '321', '312'],
            labels: { r: '___' },
            nodes: { r: 'current' },
          },
          {
            hint: '1 in seat 0. Seat 1 takes 2 or 3; seat 2 gets the last one.',
            hide: ['2', '3', '213', '231', '321', '312'],
            labels: { r: '___', '1': '1__' },
            nodes: { r: 'visited', '1': 'current', '123': 'done', '132': 'done' },
            edges: [
              { from: '1', to: '123', tone: 'green' },
              { from: '1', to: '132', tone: 'green' },
            ],
            strip: found('123', '132'),
          },
          {
            hint: 'Back up. 2 in seat 0 gives 213 and 231.',
            hide: ['3', '321', '312'],
            labels: { r: '___', '1': '1__', '2': '2__' },
            nodes: {
              r: 'visited',
              '1': 'visited',
              '2': 'current',
              '123': 'done',
              '132': 'done',
              '213': 'done',
              '231': 'done',
            },
            edges: [
              { from: '2', to: '213', tone: 'green' },
              { from: '2', to: '231', tone: 'green' },
            ],
            strip: found('123', '132', '213', '231'),
          },
          {
            hint: 'Back up again. 3 in seat 0 gives 321, then 312. Six leaves, six orders.',
            labels: { r: '___', '1': '1__', '2': '2__', '3': '3__' },
            nodes: {
              r: 'visited',
              '1': 'visited',
              '2': 'visited',
              '3': 'current',
              '123': 'done',
              '132': 'done',
              '213': 'done',
              '231': 'done',
              '321': 'done',
              '312': 'done',
            },
            edges: [
              { from: '3', to: '321', tone: 'green' },
              { from: '3', to: '312', tone: 'green' },
            ],
            strip: found('123', '132', '213', '231', '321', '312'),
            say: { text: '3 × 2 × 1 = 6 leaves', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Run the swaps',
      title: 'Watch the bench while it runs',
      tone: 'green',
      body: [
        'Now the real moves on the bench. [[green|Ticked]] seats are filled. When idx runs past the last seat, the bench holds a full order: copy it into the answer.',
        'After each copy, the swaps are undone in reverse order.',
      ],
      note: 'Swapping a friend with itself (i = idx) changes nothing — that is how the friend already sitting there gets its turn.',
      scene: {
        kind: 'array',
        headline: 'Swap, go deeper, swap back',
        rows: [{ label: 'bench', values: [1, 2, 3] }],
        frames: [
          {
            hint: 'Seat 0, i = 0: friend 1 swaps with itself. Nothing moves.',
            pointers: at(0, 0),
            strip: found(),
          },
          {
            hint: 'Seats 1 and 2 also keep their friend. idx = 3: full! Copy 1 2 3.',
            pointers: at(3),
            marks: fixed(3),
            strip: found('123'),
          },
          {
            hint: 'Back at seat 1, i = 2: swap seats 1 and 2. Full again: copy 1 3 2.',
            values: [[1, 3, 2]],
            pointers: at(1, 2),
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('123', '132'),
          },
          {
            hint: 'Undo that swap. Seat 1 has no friends left to try, so undo seat 0 too.',
            values: [[1, 2, 3]],
            pointers: at(1, 2),
            hops: [{ from: 1, to: 2, tone: 'green', both: true, label: 'undo' }],
            strip: found('123', '132'),
          },
          {
            hint: 'Seat 0, i = 1: swap seats 0 and 1. Friend 2 sits first. Copy 2 1 3.',
            values: [[2, 1, 3]],
            pointers: at(0, 1),
            hops: [{ from: 0, to: 1, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('123', '132', '213'),
          },
          {
            hint: 'Seat 1, i = 2: swap seats 1 and 2. Copy 2 3 1.',
            values: [[2, 3, 1]],
            pointers: at(1, 2),
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('123', '132', '213', '231'),
          },
          {
            hint: 'Undo seats 1 and 2: back to 2 1 3.',
            values: [[2, 1, 3]],
            pointers: at(1, 2),
            hops: [{ from: 1, to: 2, tone: 'green', both: true, label: 'undo' }],
            marks: fixed(1),
            strip: found('123', '132', '213', '231'),
          },
          {
            hint: 'Undo seats 0 and 1: the bench is 1 2 3 again.',
            values: [[1, 2, 3]],
            pointers: at(0, 1),
            hops: [{ from: 0, to: 1, tone: 'green', both: true, label: 'undo' }],
            strip: found('123', '132', '213', '231'),
          },
          {
            hint: 'Seat 0, i = 2: swap seats 0 and 2. That gives 3 2 1. Copy it.',
            values: [[3, 2, 1]],
            pointers: at(0, 2),
            hops: [{ from: 0, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('123', '132', '213', '231', '321'),
          },
          {
            hint: 'Seat 1, i = 2: swap seats 1 and 2. Copy 3 1 2.',
            values: [[3, 1, 2]],
            pointers: at(1, 2),
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('123', '132', '213', '231', '321', '312'),
          },
          {
            hint: 'Undo seats 1 and 2: back to 3 2 1.',
            values: [[3, 2, 1]],
            pointers: at(1, 2),
            hops: [{ from: 1, to: 2, tone: 'green', both: true, label: 'undo' }],
            marks: fixed(1),
            strip: found('123', '132', '213', '231', '321', '312'),
          },
          {
            hint: 'Undo seats 0 and 2: 1 2 3, just like the start. All 6 orders found.',
            values: [[1, 2, 3]],
            pointers: at(0, 2),
            hops: [{ from: 0, to: 2, tone: 'green', both: true, label: 'undo' }],
            strip: found('123', '132', '213', '231', '321', '312'),
            say: { text: 'every swap undone: the bench is untouched', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Six photos, six orders',
      tone: 'pink',
      body: [
        'Each row is one photo, in the order the code copied it. Every friend sits in every seat exactly twice, and no row repeats.',
      ],
      note: 'Any order of the rows is a correct answer; this is the order the swaps make.',
      scene: {
        kind: 'grid',
        headline: 'All 3! = 6 orders',
        colLabels: ['s0', 's1', 's2'],
        rowLabels: ['1st', '2nd', '3rd', '4th', '5th', '6th'],
        cells: [
          [1, 2, 3],
          [1, 3, 2],
          [2, 1, 3],
          [2, 3, 1],
          [3, 2, 1],
          [3, 1, 2],
        ],
        frames: [
          {
            hint: 'Two rows start with each friend: the three branches of the tree.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, r2: 3, c2: 2, tone: 'pink', style: 'fill' },
              { r: 4, c: 0, r2: 5, c2: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '6 orders', tone: 'pink' }],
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
        'btPerm fills seat idx. The loop brings each waiting friend into it with a swap, calls itself for the next seat, and swaps back.',
      ],
      note: 'The copy matters: the bench keeps changing, so we save a snapshot, not the bench itself.',
      scene: {
        kind: 'code',
        code: 'func permArray(a []int) [][]int {\n\tres := make([][]int, 0)\n\tnums := make([]int, len(a))\n\tcopy(nums, a)\n\tbtPerm(nums, 0, &res)\n\treturn res\n}\n\nfunc btPerm(a []int, idx int, res *[][]int) {\n\tif idx == len(a) {\n\t\trow := make([]int, len(a))\n\t\tcopy(row, a)\n\t\t*res = append(*res, row)\n\t\treturn\n\t}\n\tfor i := idx; i < len(a); i++ {\n\t\ta[idx], a[i] = a[i], a[idx]\n\t\tbtPerm(a, idx+1, res)\n\t\ta[idx], a[i] = a[i], a[idx]\n\t}\n}\n',
        notes: [
          {
            match: 'res := make([][]int, 0)',
            note: 'an empty album of photos',
            tone: 'green',
            role: 'setup',
            why: 'Every full bench order is copied in here.',
          },
          {
            match: 'nums := make([]int, len(a))',
            note: 'a bench of our own',
            tone: 'blue',
            role: 'setup',
            why: 'The swaps move friends around, so we work on a separate slice.',
          },
          {
            match: 'copy(nums, a)',
            note: 'work on a copy, keep the input safe',
            tone: 'blue',
            role: 'store',
            why: "The caller's [1 2 3] stays untouched while our bench gets swapped.",
          },
          {
            match: 'btPerm(nums, 0, &res)',
            note: 'start by filling seat 0',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the tree: no seat filled yet.',
          },
          {
            match: 'return res',
            note: 'all six orders',
            tone: 'pink',
            role: 'result',
            why: 'In swap order: 123, 132, 213, 231, 321, 312.',
          },
          {
            match: 'if idx == len(a) {',
            note: 'idx ran past the last seat: full!',
            tone: 'green',
            role: 'guard',
            why: 'Every seat is filled, so the bench shows one complete order.',
          },
          {
            match: 'row := make([]int, len(a))',
            note: 'a fresh row for the photo',
            tone: 'green',
            role: 'setup',
            why: 'The bench keeps changing, so the photo needs its own slice.',
          },
          {
            match: 'copy(row, a)',
            note: 'snapshot the bench into the answer',
            tone: 'green',
            role: 'store',
            why: 'Without the copy, every saved photo would show the bench as it ends: [1 2 3].',
          },
          {
            match: '*res = append(*res, row)',
            note: 'add the photo',
            tone: 'green',
            role: 'push',
            why: 'One leaf of the tree becomes one row of the answer.',
          },
          {
            match: 'return',
            note: 'back to the seat before',
            tone: 'green',
            role: 'guard',
            why: 'No seats are left to fill, so the parent can swap back and try its next friend.',
          },
          {
            match: 'for i := idx; i < len(a); i++ {',
            note: 'each waiting friend gets a turn',
            tone: 'orange',
            role: 'loop',
            why: 'Seats left of idx are fixed; any friend from idx on may sit in seat idx.',
          },
          {
            match: 'a[idx], a[i] = a[i], a[idx]',
            note: 'swap friend i into seat idx',
            tone: 'orange',
            role: 'move',
            why: 'Swapping keeps every friend on the bench once, so no used list is needed.',
          },
          {
            match: 'btPerm(a, idx+1, res)',
            note: 'fill the next seat',
            tone: 'purple',
            role: 'recurse',
            why: 'Lists every order that starts with the seats filled so far.',
          },
          {
            match: 'a[idx], a[i] = a[i], a[idx]',
            note: 'swap back: the bench is clean again',
            tone: 'green',
            role: 'move',
            why: 'Undoing the swap puts the bench back, so the next friend is swapped into the same starting bench.',
          },
        ],
        cost: {
          time: 'n! orders, each copied in n steps → O(n · n!)',
          space: 'n! answers of n numbers; the calls go n deep',
        },
      },
    },
  ],
};

export default spec;
