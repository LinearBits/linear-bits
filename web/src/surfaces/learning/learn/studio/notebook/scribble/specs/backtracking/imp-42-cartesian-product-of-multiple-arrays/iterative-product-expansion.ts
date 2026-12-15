import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: lists [["a", "b"], ["x", "y", "x"]] → [[a x] [a y] [b x] [b y]].
 * Instrumented trace of variants/iterative-product-expansion.go:
 *   start products = [ [] ]
 *   bag 1: [] + a → [a], [] + b → [b]                        → 2 tuples
 *   bag 2: [a] + x, y, x → [a x] [a y] [a x]
 *          [b] + x, y, x → [b x] [b y] [b x]                  → 6 tuples, twins kept
 *   dedupe pass: [a x] key "1:a;1:x;" new (1) · [a y] new (2) · [a x] seen, skip
 *                [b x] new (3) · [b y] new (4) · [b x] seen, skip → 4 returned.
 */

type Pointers = NonNullable<ArrayFrame['pointers']>;
const pick = (tuple: number, tile: number): Pointers => [
  { row: 0, at: tuple, label: 'tuple', tone: 'purple' },
  { row: 1, at: tile, label: 'tile', tone: 'orange' },
];
const join = (tuple: number, tile: number) => [
  {
    from: [0, tuple] as [number, number],
    to: [1, tile] as [number, number],
    tone: 'green' as const,
  },
];
const next = (...items: string[]) => ({ label: 'next', items });
const seen = (...items: string[]) => ({ label: 'seen', items });
const key = (value: string) => ({ label: 'key', value, tone: 'orange' as const });
const kept = (n: number) => ({ label: 'kept', value: String(n), tone: 'green' as const });

const built = ['ax', 'ay', 'ax', 'bx', 'by', 'bx'];

const spec: ScribbleSpec = {
  itemId: 'imp-42-cartesian-product-of-multiple-arrays',
  solution: {
    approachId: 'iterative-product-expansion',
    label: 'Iterative product expansion',
    file: 'variants/iterative-product-expansion.go',
  },
  title: 'Cartesian Product, bag by bag',
  kicker: 'Grow every pair one bag at a time, then sweep the twins out at the end',
  steps: [
    {
      id: 'story',
      label: 'Two bags of tiles',
      title: 'One tile from every bag',
      tone: 'teal',
      body: [
        'Bag 1 holds the tiles [[purple|a]] and [[purple|b]]. Bag 2 holds [[orange|x]], [[orange|y]] and another [[orange|x]].',
        'Take one tile from bag 1, then one from bag 2, and lay them down in that order. List **every different** pair you can make.',
      ],
      note: 'With more bags, you take one tile from each bag, always in bag order.',
      scene: {
        kind: 'story',
        headline: 'One from bag 1, then one from bag 2',
        props: [
          { icon: 'backpack', label: 'Bag 1', sub: 'a, b', tone: 'purple', badge: '2' },
          { icon: 'backpack', label: 'Bag 2', sub: 'x, y, x', tone: 'orange', badge: '3' },
          { icon: 'letters', label: 'Pairs', sub: 'all different', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'then', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: grow all pairs bag by bag, drop twins last.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Drop twins at once, or at the end?',
      tone: 'pink',
      body: [
        'The main way picks tiles deep first and checks a [[green|seen]] list the moment each pair is finished, so a twin is never stored.',
        'This way is different: grow **all** the tuples together, one bag per round, twins included. Only at the very end does one pass [[red|sweep the twins out]]. Plain loops, no calls inside calls — but every tuple, twins too, is held at once.',
      ],
      note: 'A tuple is one pick from every bag, in bag order. With two bags it is a pair.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to list every different pair',
        cards: [
          {
            title: 'Pick + seen list',
            lines: ['pick deep first', 'check seen per pair', 'twins never stored'],
            value: 'holds 4',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Grow then dedupe',
            lines: ['add one bag per round', 'keep twins for now', 'sweep them out at the end'],
            value: 'holds 6',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the round-by-round build.',
      },
    },
    {
      id: 'rounds',
      label: 'Round by round',
      title: 'A whole level at a time',
      tone: 'purple',
      body: [
        'Each level of the tree is one bag. This build finishes a **whole level** before it starts the next: every tuple so far gets every tile of the next bag.',
        'It starts from one [[purple|empty]] tuple, so the first bag has something to grow from.',
      ],
      note: 'Red leaves are twins: a second copy of a pair already made.',
      scene: {
        kind: 'graph',
        headline: 'Level 1 = bag 1, level 2 = bag 2',
        nodes: [
          { id: 'r', x: 50, y: 0 },
          { id: 'a', x: 25, y: 45 },
          { id: 'b', x: 75, y: 45 },
          { id: 'ax', x: 6, y: 95 },
          { id: 'ay', x: 25, y: 95 },
          { id: 'ax2', x: 44, y: 95 },
          { id: 'bx', x: 56, y: 95 },
          { id: 'by', x: 75, y: 95 },
          { id: 'bx2', x: 94, y: 95 },
        ],
        edges: [
          { from: 'r', to: 'a' },
          { from: 'r', to: 'b' },
          { from: 'a', to: 'ax' },
          { from: 'a', to: 'ay' },
          { from: 'a', to: 'ax2' },
          { from: 'b', to: 'bx' },
          { from: 'b', to: 'by' },
          { from: 'b', to: 'bx2' },
        ],
        frames: [
          {
            hint: 'Before any bag: one empty tuple.',
            hide: ['a', 'b', 'ax', 'ay', 'ax2', 'bx', 'by', 'bx2'],
            labels: { r: '[ ]' },
            nodes: { r: 'current' },
            strip: { label: 'products', items: ['[ ]'] },
          },
          {
            hint: 'Round 1, bag 1: the empty tuple grows into a and into b.',
            hide: ['ax', 'ay', 'ax2', 'bx', 'by', 'bx2'],
            labels: { r: '[ ]' },
            nodes: { r: 'visited', a: 'current', b: 'current' },
            edges: [
              { from: 'r', to: 'a', tone: 'green' },
              { from: 'r', to: 'b', tone: 'green' },
            ],
            strip: { label: 'products', items: ['a', 'b'] },
          },
          {
            hint: 'Round 2, bag 2: a and b each grow by x, y, x. Six tuples, all kept for now.',
            labels: { r: '[ ]', ax2: 'ax', bx2: 'bx' },
            nodes: {
              r: 'visited',
              a: 'visited',
              b: 'visited',
              ax: 'done',
              ay: 'done',
              ax2: 'done',
              bx: 'done',
              by: 'done',
              bx2: 'done',
            },
            edges: [
              { from: 'a', to: 'ax', tone: 'green' },
              { from: 'a', to: 'ay', tone: 'green' },
              { from: 'a', to: 'ax2', tone: 'green' },
              { from: 'b', to: 'bx', tone: 'green' },
              { from: 'b', to: 'by', tone: 'green' },
              { from: 'b', to: 'bx2', tone: 'green' },
            ],
            strip: { label: 'products', items: built },
          },
          {
            hint: 'Only now, with no bags left, are the twins swept out: 4 different pairs stay.',
            labels: { r: '[ ]', ax2: 'ax', bx2: 'bx' },
            nodes: {
              r: 'visited',
              a: 'visited',
              b: 'visited',
              ax: 'done',
              ay: 'done',
              bx: 'done',
              by: 'done',
            },
            tones: { ax2: 'red', bx2: 'red' },
            tags: { ax2: 'twin', bx2: 'twin' },
            edges: [
              { from: 'a', to: 'ax2', tone: 'red', style: 'cross' },
              { from: 'b', to: 'bx2', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'unique', items: ['ax', 'ay', 'bx', 'by'] },
            say: { text: '6 built, 2 twins swept out, 4 kept', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2',
      title: 'Grow every tuple by bag 2',
      tone: 'green',
      body: [
        'After round 1, products holds two tuples: [[purple|a]] and [[purple|b]]. Round 2 takes each one in turn and gives it every tile of bag 2 on the end.',
        'Each grown tuple is a fresh copy, added to the [[green|next]] list. Nobody checks for twins yet.',
      ],
      note: 'The outer loop walks the tuples, the inner loop walks the tiles: a with x, y, x first, then b.',
      scene: {
        kind: 'array',
        headline: 'products on top, bag 2 below',
        showIndex: false,
        rows: [
          { label: 'products', values: ['a', 'b'] },
          { label: 'bag 2', values: ['x', 'y', 'x'] },
        ],
        frames: [
          {
            hint: 'Round 2 starts. The next list is empty.',
            strip: next(),
            board: [{ label: 'round', value: '2 of 2', tone: 'purple' }],
          },
          {
            hint: 'Tuple a, tile x: a copy of a with x on the end → ax.',
            pointers: pick(0, 0),
            links: join(0, 0),
            strip: next('ax'),
          },
          {
            hint: 'Tuple a, tile y → ay.',
            pointers: pick(0, 1),
            links: join(0, 1),
            strip: next('ax', 'ay'),
          },
          {
            hint: 'Tuple a, the second x → ax again. It goes on the list too.',
            pointers: pick(0, 2),
            links: join(0, 2),
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'ring' }],
            strip: next('ax', 'ay', 'ax'),
            say: { text: 'a twin, but nobody checks yet', tone: 'orange' },
          },
          {
            hint: 'Tuple a is done. Tuple b, tile x → bx.',
            pointers: pick(1, 0),
            links: join(1, 0),
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
            strip: next('ax', 'ay', 'ax', 'bx'),
          },
          {
            hint: 'Tuple b, tile y → by.',
            pointers: pick(1, 1),
            links: join(1, 1),
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
            strip: next('ax', 'ay', 'ax', 'bx', 'by'),
          },
          {
            hint: 'Tuple b, the second x → bx again. Round 2 is done: products = these 6.',
            pointers: pick(1, 2),
            links: join(1, 2),
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            strip: next(...built),
            say: { text: '2 tuples × 3 tiles = 6, twins and all', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Sweep the twins',
      title: 'One pass sweeps the twins out',
      tone: 'orange',
      body: [
        'No bags are left. Now one walk along the 6 tuples, with an empty [[green|seen]] set. Each tuple gets a name tag, its **key**.',
        'Key not seen yet? Remember it and keep the tuple. Already seen? Skip it.',
      ],
      note: 'The key writes each tile’s length first, like 1:a;1:x; — so tiles with a ; or : inside can never be mixed up.',
      scene: {
        kind: 'array',
        headline: 'The 6 tuples round 2 built',
        rows: [{ label: 'products', values: built }],
        frames: [
          {
            hint: 'Start the pass with an empty seen set and nothing kept.',
            strip: seen(),
            board: [kept(0)],
          },
          {
            hint: 'ax: its key is new. Remember it and keep ax.',
            pointers: [{ at: 0, label: 'now', tone: 'purple' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            strip: seen('ax'),
            board: [key('1:a;1:x;'), kept(1)],
          },
          {
            hint: 'ay: new. Keep it.',
            pointers: [{ at: 1, label: 'now', tone: 'purple' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            strip: seen('ax', 'ay'),
            board: [key('1:a;1:y;'), kept(2)],
          },
          {
            hint: 'ax again: that key is already in seen. Skip it.',
            pointers: [{ at: 2, label: 'now', tone: 'purple' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            strip: seen('ax', 'ay'),
            board: [key('1:a;1:x;'), kept(2)],
            say: { text: 'seen before → skip', tone: 'red' },
          },
          {
            hint: 'bx: new. Keep it.',
            pointers: [{ at: 3, label: 'now', tone: 'purple' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            strip: seen('ax', 'ay', 'bx'),
            board: [key('1:b;1:x;'), kept(3)],
          },
          {
            hint: 'by: new. Keep it.',
            pointers: [{ at: 4, label: 'now', tone: 'purple' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            strip: seen('ax', 'ay', 'bx', 'by'),
            board: [key('1:b;1:y;'), kept(4)],
          },
          {
            hint: 'bx again: seen. Skip it. Four tuples stay, in the order they were first built.',
            pointers: [{ at: 5, label: 'now', tone: 'purple' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'red', style: 'cross' },
            ],
            strip: seen('ax', 'ay', 'bx', 'by'),
            board: [key('1:b;1:x;'), kept(4)],
            say: { text: '6 tuples in, 2 twins out, 4 kept', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four different pairs',
      tone: 'pink',
      body: [
        'Each row is one kept pair, in the order the sweep kept it. Every bag-1 tile meets every **different** bag-2 tile once.',
      ],
      note: 'Any order of the rows is accepted. Here it matches the main way’s order.',
      scene: {
        kind: 'grid',
        headline: 'Bag 1 tile, bag 2 tile',
        colLabels: ['bag1', 'bag2'],
        rowLabels: ['1st', '2nd', '3rd', '4th'],
        cells: [
          ['a', 'x'],
          ['a', 'y'],
          ['b', 'x'],
          ['b', 'y'],
        ],
        frames: [
          {
            hint: 'a x · a y · b x · b y — no twins.',
            marks: [
              { r: 0, c: 0, r2: 3, tone: 'purple', style: 'fill' },
              { r: 0, c: 1, r2: 3, c2: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '4 pairs', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The catch',
      title: 'Twins take up room until the end',
      tone: 'red',
      body: [
        'Both ways try every pick: one tile from each bag, every way. The difference is what they **hold**.',
        'This build stores every tuple, twins too, before the sweep. When the bags are full of twins, almost everything it stores is thrown away.',
      ],
      note: 'P = the bag sizes multiplied together: how many tuples get built before the sweep.',
      scene: {
        kind: 'growth',
        headline: 'Built before the sweep, kept after it',
        rows: [
          { left: 'our 2 bags', right: '6 built, 4 kept' },
          { left: '3 bags of xxx', right: '27 built, 1 kept' },
          { left: '5 bags of xxx', right: '243 built, 1 kept' },
        ],
        mood: 'worried',
        footer: 'The seen-list way never stores a twin at all.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop is one round per bag: every tuple so far, times every tile of this bag, makes the next list. The second loop is the sweep with the seen set.',
      ],
      note: 'unique starts with room for every tuple, in case there are no twins at all.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc permMultipleArrays(lists [][]string) [][]string {\n\tproducts := [][]string{{}}\n\tfor _, choices := range lists {\n\t\tnext := make([][]string, 0)\n\t\tfor _, product := range products {\n\t\t\tfor _, choice := range choices {\n\t\t\t\trow := make([]string, len(product)+1)\n\t\t\t\tcopy(row, product)\n\t\t\t\trow[len(product)] = choice\n\t\t\t\tnext = append(next, row)\n\t\t\t}\n\t\t}\n\t\tproducts = next\n\t}\n\tunique := make([][]string, 0, len(products))\n\tseen := make(map[string]bool)\n\tfor _, product := range products {\n\t\tkey := productRowKey(product)\n\t\tif seen[key] {\n\t\t\tcontinue\n\t\t}\n\t\tseen[key] = true\n\t\tunique = append(unique, product)\n\t}\n\treturn unique\n}\n\nfunc productRowKey(row []string) string {\n\tkey := ""\n\tfor _, value := range row {\n\t\tkey += strconv.Itoa(len(value)) + ":" + value + ";"\n\t}\n\treturn key\n}\n',
        notes: [
          {
            match: 'products := [][]string{{}}',
            note: 'start: one empty tuple',
            tone: 'purple',
            role: 'setup',
            why: 'One empty tuple is the seed every tuple grows from.',
          },
          {
            match: 'for _, choices := range lists',
            note: 'one round per bag',
            tone: 'purple',
            role: 'loop',
            why: 'One bag per round: first [a b], then [x y x].',
          },
          {
            match: 'next := make([][]string, 0)',
            note: 'the new round’s tuples',
            tone: 'green',
            role: 'setup',
            why: 'A fresh list for the longer tuples of this round.',
          },
          {
            match: 'for _, product := range products',
            note: 'every tuple so far…',
            tone: 'purple',
            role: 'loop',
            why: 'Every tuple from the last round grows here, so none is missed.',
          },
          {
            match: 'for _, choice := range choices',
            note: '…times every tile of this bag',
            tone: 'orange',
            role: 'loop',
            why: 'Each tile makes its own copy, twins included: x shows up twice.',
          },
          {
            match: 'row := make([]string, len(product)+1)',
            note: 'a new row, one spot longer',
            tone: 'blue',
            role: 'setup',
            why: 'A brand-new slice, so no two tuples share memory.',
          },
          {
            match: 'copy(row, product)',
            note: 'a fresh copy of the old tuple',
            tone: 'blue',
            role: 'store',
            why: 'The old tuple’s tiles go in front.',
          },
          {
            match: 'row[len(product)] = choice',
            note: 'the tile goes on the end',
            tone: 'orange',
            role: 'store',
            why: '[a] + x → [a x].',
          },
          {
            match: 'next = append(next, row)',
            note: 'keep the longer tuple',
            tone: 'green',
            role: 'push',
            why: 'Twins are kept for now; they are swept out after the loop.',
          },
          {
            match: 'products = next',
            note: 'round done: twins and all',
            tone: 'green',
            role: 'update',
            why: '6 tuples, with [a x] and [b x] each twice.',
          },
          {
            match: 'unique := make([][]string, 0, len(products))',
            note: 'the twin-free list',
            tone: 'green',
            role: 'setup',
            why: 'At most every tuple survives, so that is the room needed.',
          },
          {
            match: 'seen := make(map[string]bool)',
            note: 'the seen set, used only now',
            tone: 'green',
            role: 'setup',
            why: 'Remembers which tuples were already kept, so the sweep costs one pass.',
          },
          {
            match: 'for _, product := range products',
            note: 'the sweep: one pass over all',
            tone: 'orange',
            role: 'loop',
            why: 'One pass over all 6 tuples, in order, so the first copy is the one kept.',
          },
          {
            match: 'key := productRowKey(product)',
            note: 'the tuple’s name tag',
            tone: 'orange',
            role: 'lookup',
            why: 'Turns a tuple into a string so it can be looked up in the map.',
          },
          {
            match: 'if seen[key]',
            note: 'a twin? skip it',
            tone: 'red',
            role: 'compare',
            why: 'The second [a x] has the same key, so it is dropped.',
          },
          {
            match: 'continue',
            note: 'drop the twin',
            tone: 'red',
            role: 'guard',
            why: 'Seen already, so skip it.',
          },
          {
            match: 'seen[key] = true',
            note: 'new: remember it…',
            tone: 'green',
            role: 'store',
            why: 'Marks this tuple as kept.',
          },
          {
            match: 'unique = append(unique, product)',
            note: '…and keep it',
            tone: 'green',
            role: 'push',
            why: 'Only first copies arrive: [a x] [a y] [b x] [b y].',
          },
          {
            match: 'return unique',
            note: '[a x] [a y] [b x] [b y]',
            tone: 'green',
            role: 'result',
            why: '6 tuples went in and the two twins were dropped, so 4 come out, in the order they were built.',
          },
          {
            match: 'key := ""',
            note: 'an empty name tag',
            tone: 'orange',
            role: 'setup',
            why: 'The tag is built one tile at a time.',
          },
          {
            match: 'for _, value := range row',
            note: 'every tile of the tuple',
            tone: 'orange',
            role: 'loop',
            why: 'Each tile adds its piece to the tag.',
          },
          {
            match: 'strconv.Itoa(len(value))',
            note: 'length first: 1:a;1:x;',
            tone: 'orange',
            role: 'update',
            why: 'Writing each tile’s length first means no tile text, even one holding : or ;, can give two tuples the same tag.',
          },
          {
            match: 'return key',
            note: 'the tag: 1:a;1:x;',
            tone: 'orange',
            role: 'result',
            why: 'Equal tuples give equal tags, so the second [a x] and [b x] are caught by seen.',
          },
        ],
        cost: {
          time: 'P tuples built, each up to D tiles long → O(D · P)',
          space: 'all P tuples, twins too, before the sweep',
        },
      },
    },
  ],
};

export default spec;
