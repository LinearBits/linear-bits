import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: lists [["a", "b"], ["x", "y", "x"]] → [[a x] [a y] [b x] [b y]].
 * Instrumented trace of the catalog solution:
 *   pick a → pick x: add [a x] (seen 1) · pick y: add [a y] (seen 2) · pick x: [a x] again, skip
 *   pick b → pick x: add [b x] (seen 3) · pick y: add [b y] (seen 4) · pick x: [b x] again, skip
 * Six tuples built, two duplicates dropped, four returned.
 * The Go key is length-prefixed: [a x] → "1:a;1:x;" (Python uses a tuple instead).
 */

type Pointers = NonNullable<ArrayFrame['pointers']>;
const pick = (first: number, second?: number): Pointers => [
  { row: 0, at: first, label: 'pick', tone: 'purple' },
  ...(second === undefined ? [] : [{ row: 1, at: second, label: 'pick', tone: 'orange' as const }]),
];
const pair = (first: number, second: number, tone: 'green' | 'red') => [
  { from: [0, first] as [number, number], to: [1, second] as [number, number], tone },
];
const seen = (...items: string[]) => ({ label: 'seen', items });
const found = (n: number) => ({ label: 'found', value: String(n), tone: 'green' as const });

const spec: ScribbleSpec = {
  itemId: 'imp-42-cartesian-product-of-multiple-arrays',
  title: 'How the Cartesian Product works',
  kicker: 'Two bags of letter tiles, one from each, and a twin tile trying to sneak in',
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
        footer: 'Bag 2 has two x tiles. Is a x twice two answers?',
      },
    },
    {
      id: 'twins',
      label: 'The twin tile',
      title: 'Every pick, or every different pair?',
      tone: 'pink',
      body: [
        'Picking every tile with every tile gives 2 × 3 = 6 pairs. But a x shows up [[red|twice]], and so does b x, because bag 2 has two x tiles.',
        'The answer wants each pair only once. So we keep a [[green|seen]] list and skip any pair already on it.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Twin tiles make twin pairs',
        cards: [
          {
            title: 'Every pick',
            lines: ['ax ay ax', 'bx by bx', 'ax and bx twice'],
            value: '6 ✗',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Pick + seen list',
            lines: ['made it before?', 'skip it', 'ax ay bx by'],
            value: '4 ✓',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'A tree of picks',
      title: 'Pick bag by bag',
      tone: 'purple',
      body: [
        'Each level of the tree is one bag. From the top, choose a tile from bag 1. Under each choice, choose a tile from bag 2.',
        'When there are no bags left, the path from the top is one pair. The code walks the tree deep first, left to right.',
      ],
      note: 'Red leaves are twins of a pair that was already made.',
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
            hint: 'Bag 1 first: the path can start with a or with b.',
            hide: ['ax', 'ay', 'ax2', 'bx', 'by', 'bx2'],
            labels: { r: '?' },
            nodes: { r: 'current', a: 'frontier', b: 'frontier' },
          },
          {
            hint: 'Under each, bag 2 gives x, y, x. Six leaves, but ax and bx come twice.',
            labels: { r: '?', ax2: 'ax', bx2: 'bx' },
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
            say: { text: '6 leaves, 4 different pairs', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the picks',
      title: 'Pick, check the seen list, keep',
      tone: 'green',
      body: [
        'The [[purple|purple]] arrow is the tile from bag 1, the [[orange|orange]] one the tile from bag 2. A finished pair is checked against the [[green|seen]] list.',
        'New pair? Add it to seen and to the answer. Already seen? Drop it.',
      ],
      note: 'The code finishes every pair that starts with a before it ever touches b.',
      scene: {
        kind: 'array',
        headline: 'Bag 1 on top, bag 2 below',
        showIndex: false,
        rows: [
          { label: 'bag 1', values: ['a', 'b'] },
          { label: 'bag 2', values: ['x', 'y', 'x'] },
        ],
        frames: [
          {
            hint: 'Bag 1: take a. One bag is left, so keep going.',
            pointers: pick(0),
            strip: seen(),
            board: [found(0)],
          },
          {
            hint: 'Bag 2: take x. No bags left: a x is new. Keep it!',
            pointers: pick(0, 0),
            links: pair(0, 0, 'green'),
            strip: seen('ax'),
            board: [found(1)],
          },
          {
            hint: 'Next tile in bag 2: y. a y is new. Keep it!',
            pointers: pick(0, 1),
            links: pair(0, 1, 'green'),
            strip: seen('ax', 'ay'),
            board: [found(2)],
          },
          {
            hint: 'The second x: a x again. It is on the seen list, so drop it.',
            pointers: pick(0, 2),
            links: pair(0, 2, 'red'),
            marks: [{ row: 1, from: 2, tone: 'red', style: 'ring' }],
            strip: seen('ax', 'ay'),
            board: [found(2)],
          },
          {
            hint: 'Bag 2 is used up. Back up to bag 1 and take b.',
            pointers: pick(1),
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
            strip: seen('ax', 'ay'),
            board: [found(2)],
          },
          {
            hint: 'b with x: b x is new. Keep it!',
            pointers: pick(1, 0),
            links: pair(1, 0, 'green'),
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
            strip: seen('ax', 'ay', 'bx'),
            board: [found(3)],
          },
          {
            hint: 'b with y: b y is new. Keep it!',
            pointers: pick(1, 1),
            links: pair(1, 1, 'green'),
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
            strip: seen('ax', 'ay', 'bx', 'by'),
            board: [found(4)],
          },
          {
            hint: 'b with the second x: b x is already seen. Drop it. All done!',
            pointers: pick(1, 2),
            links: pair(1, 2, 'red'),
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            strip: seen('ax', 'ay', 'bx', 'by'),
            board: [found(4)],
            say: { text: '6 pairs built, 2 twins dropped, 4 kept', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'safe-key',
      label: 'A safe name tag',
      title: 'Give each pair a safe name tag',
      tone: 'orange',
      body: [
        'The seen list stores each pair as one string, a **key**. Gluing the tiles with commas sounds fine, until a tile has a comma inside it.',
        '“a,b” then “c” and “a” then “b,c” both glue to a,b,c. Go writes each tile’s [[orange|length]] first, so the two keys differ.',
      ],
      note: 'Our pair a x gets the key 1:a;1:x; — one letter, a, then one letter, x.',
      scene: {
        kind: 'cards',
        headline: 'Two different pairs, one key?',
        cards: [
          {
            title: 'Glue with commas',
            lines: ['“a,b” + “c” → a,b,c', '“a” + “b,c” → a,b,c', 'same key: wrong!'],
            value: 'clash',
            tone: 'red',
            icon: 'chain',
          },
          {
            title: 'Length first',
            lines: ['“a,b” + “c” → 3:a,b;1:c;', '“a” + “b,c” → 1:a;3:b,c;', 'never the same'],
            value: 'safe',
            tone: 'green',
            icon: 'key',
            wins: true,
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
        'Each row is one kept pair, in the order the walk found it. Every bag-1 tile meets every **different** bag-2 tile once.',
      ],
      note: 'Any order of the rows is accepted.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'btPermLists takes a tile from the first bag left, then calls itself on the bags after it. When no bags are left, the path is one finished pair.',
      ],
      note: 'lists[1:] is “the bags after this one”, so each call has one bag fewer.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc permMultipleArrays(lists [][]string) [][]string {\n\tres := make([][]string, 0)\n\tseen := make(map[string]bool)\n\tbtPermLists(lists, []string{}, &res, seen)\n\treturn res\n}\n\nfunc btPermLists(lists [][]string, path []string, res *[][]string, seen map[string]bool) {\n\tif len(lists) == 0 {\n\t\tkey := btPathKey(path)\n\t\tif seen[key] {\n\t\t\treturn\n\t\t}\n\t\tseen[key] = true\n\t\trow := make([]string, len(path))\n\t\tcopy(row, path)\n\t\t*res = append(*res, row)\n\t\treturn\n\t}\n\tfor _, s := range lists[0] {\n\t\tbtPermLists(lists[1:], append(path, s), res, seen)\n\t}\n}\n\n// btPathKey length-prefixes every element, so ["a,b" "c"] and ["a" "b,c"] get different keys.\nfunc btPathKey(path []string) string {\n\tkey := ""\n\tfor _, s := range path {\n\t\tkey += strconv.Itoa(len(s)) + ":" + s + ";"\n\t}\n\treturn key\n}\n',
        notes: [
          {
            match: 'res := make([][]string, 0)',
            note: 'an empty list of pairs',
            tone: 'pink',
            role: 'setup',
            why: 'Every new, different pair is added here.',
          },
          {
            match: 'seen := make(map[string]bool)',
            note: 'the seen list',
            tone: 'green',
            role: 'setup',
            why: 'Bag 2 has two x tiles, so pairs can repeat; the map remembers which pairs are already kept.',
          },
          {
            match: 'btPermLists(lists, []string{}, &res, seen)',
            note: 'start: no tile picked, all bags',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the tree: every bag is still waiting for a pick.',
          },
          {
            match: 'return res',
            note: '[a x] [a y] [b x] [b y]',
            tone: 'pink',
            role: 'result',
            why: 'Six pairs were built; the two twin [a x] and [b x] were dropped, so four are left.',
          },
          {
            match: 'if len(lists) == 0 {',
            note: 'no bags left: the pair is finished',
            tone: 'purple',
            role: 'guard',
            why: 'One tile was taken from every bag, so the path is a full pair.',
          },
          {
            match: 'key := btPathKey(path)',
            note: 'the pair’s safe name tag',
            tone: 'orange',
            role: 'setup',
            why: "A slice can't be a map key in Go, so the pair is turned into one string.",
          },
          {
            match: 'if seen[key] {',
            note: 'a twin? drop it',
            tone: 'red',
            role: 'lookup',
            why: 'The second x in bag 2 makes [a x] again; the seen list catches it.',
          },
          {
            match: 'return',
            note: 'skip the twin',
            tone: 'red',
            role: 'guard',
            why: 'A twin pair is not added again.',
          },
          {
            match: 'seen[key] = true',
            note: 'new: remember it…',
            tone: 'green',
            role: 'store',
            why: 'So the next time this pair appears it is recognised as a twin.',
          },
          {
            match: 'row := make([]string, len(path))',
            note: 'a fresh row',
            tone: 'green',
            role: 'setup',
            why: "path's memory is reused by later picks, so the kept pair needs its own slice.",
          },
          {
            match: 'copy(row, path)',
            note: '…and copy it into the answer',
            tone: 'green',
            role: 'store',
            why: 'Freezes the pair as it is now.',
          },
          {
            match: '*res = append(*res, row)',
            note: 'keep the pair',
            tone: 'green',
            role: 'push',
            why: 'New pairs are kept in the order the walk finds them.',
          },
          {
            match: 'return',
            note: 'back to the bag before',
            tone: 'purple',
            role: 'guard',
            why: 'There are no bags left to pick from below this leaf.',
          },
          {
            match: 'for _, s := range lists[0] {',
            note: 'each tile of the first bag left',
            tone: 'purple',
            role: 'loop',
            why: 'Every tile in this bag starts its own branch of the tree.',
          },
          {
            match: 'btPermLists(lists[1:], append(path, s), res, seen)',
            note: 'take it, move on to the next bag',
            tone: 'orange',
            role: 'recurse',
            why: 'lists[1:] drops the bag just used, so each deeper call picks from the next bag.',
          },
          {
            match: 'key := ""',
            note: 'start an empty tag',
            tone: 'orange',
            role: 'setup',
            why: 'The tag is built tile by tile.',
          },
          {
            match: 'for _, s := range path {',
            note: 'each tile of the pair',
            tone: 'orange',
            role: 'loop',
            why: 'Every tile adds its own piece to the tag, in order.',
          },
          {
            match: 'key += strconv.Itoa(len(s)) + ":" + s + ";"',
            note: 'length first: 1:a;1:x;',
            tone: 'orange',
            role: 'update',
            why: 'Writing the length first means a tile with a comma inside can never be mistaken for two tiles.',
          },
          {
            match: 'return key',
            note: 'the tag: 1:a;1:x;',
            tone: 'orange',
            role: 'result',
            why: '[a x] always gives "1:a;1:x;", so the second [a x] finds its tag already in seen.',
          },
        ],
        cost: {
          time: 'every pick of one tile per bag: product of sizes × k',
          space: 'the seen list holds every kept tuple; k calls deep',
        },
      },
    },
  ],
};

export default spec;
