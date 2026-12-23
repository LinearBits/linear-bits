import type { GraphFrame, GraphScene, ScribbleSpec, SpecTone } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-design-range-module/dynamic-coverage-segment-treePart2';

/*
 * Example (different from the main explainer's, so the tree fits the paper):
 * a road of 8 metres instead of 11, and fewer presses —
 *   addRange(2,6) addRange(0,2) removeRange(3,4) queryRange(4,6) queryRange(1,5)
 *   → queries answer true, false.
 * Traced with the Go code's rangeLimit set to 8 (instrumented); with the real
 * rangeLimit = 1_000_000_000 the answers are the same (true, false), the tree just
 * has ~30 floors (65 nodes after the first press). Node "a-b" = the stretch [a, b).
 *   addRange(2,6): create 0-8 (bare), split → 0-4, 4-8 bare; 0-4 split → 0-2 bare,
 *     2-4 fully inside → on; 4-8 split → 4-6 on, 6-8 bare.
 *   addRange(0,2): 0-2 → on; 0-4's halves both on → tidy: 0-4 on, children dropped.
 *   removeRange(3,4): 0-4 split → 0-2 on, 2-4 on; 2-4 split → 2-3 on, 3-4 → off.
 *   queryRange(4,6): 0-8 mixed; 0-4 outside → ok; 4-8 mixed; 4-6 on; 6-8 outside → true.
 *   queryRange(1,5): 0-8 mixed; 0-4 mixed; 0-2 on; 2-4 mixed; 2-3 on; 3-4 off → false
 *     (stops there: 4-8 is never asked).
 */

type State = 'on' | 'off' | 'mix';
type Tree = Record<string, State | undefined>;

const ALL = ['0-8', '0-4', '4-8', '0-2', '2-4', '4-6', '6-8', '2-3', '3-4'];

const nodes: GraphScene['nodes'] = [
  { id: '0-8', x: 50, y: 6 },
  { id: '0-4', x: 25, y: 36 },
  { id: '4-8', x: 75, y: 36 },
  { id: '0-2', x: 12, y: 66 },
  { id: '2-4', x: 38, y: 66 },
  { id: '4-6', x: 62, y: 66 },
  { id: '6-8', x: 88, y: 66 },
  { id: '2-3', x: 29, y: 96 },
  { id: '3-4', x: 47, y: 96 },
];

const edges: GraphScene['edges'] = [
  { from: '0-8', to: '0-4' },
  { from: '0-8', to: '4-8' },
  { from: '0-4', to: '0-2' },
  { from: '0-4', to: '2-4' },
  { from: '4-8', to: '4-6' },
  { from: '4-8', to: '6-8' },
  { from: '2-4', to: '2-3' },
  { from: '2-4', to: '3-4' },
];

const toneOf: Record<State, SpecTone | undefined> = {
  on: 'green',
  off: undefined,
  mix: 'purple',
};

/** Draw a tree: every listed node gets its colour and an on/off/mix tag; the rest are hidden. */
function draw(tree: Tree, ids = ALL): Pick<GraphFrame, 'tones' | 'tags' | 'hide'> {
  const tones: Record<string, SpecTone> = {};
  const tags: Record<string, string> = {};
  const hide: string[] = [];
  for (const id of ids) {
    const state = tree[id];
    if (!state) {
      hide.push(id);
      continue;
    }
    const tone = toneOf[state];
    if (tone) tones[id] = tone;
    tags[id] = state;
  }
  return { tones, tags, hide };
}

const afterFirst: Tree = {
  '0-8': 'mix',
  '0-4': 'mix',
  '4-8': 'mix',
  '0-2': 'off',
  '2-4': 'on',
  '4-6': 'on',
  '6-8': 'off',
};

const afterDig: Tree = {
  '0-8': 'mix',
  '0-4': 'mix',
  '4-8': 'mix',
  '0-2': 'on',
  '2-4': 'mix',
  '4-6': 'on',
  '6-8': 'off',
  '2-3': 'on',
  '3-4': 'off',
};

const spec: ScribbleSpec = {
  itemId: 'prep-design-range-module',
  solution: {
    approachId: 'dynamic-coverage-segment-tree',
    label: 'Dynamic coverage segment tree',
    file: 'variants/dynamic-coverage-segment-tree.go',
  },
  title: 'Range Module by a tree of halves',
  kicker: 'Cut the road in halves, and halves of halves, but only where the paint changes',
  steps: [
    {
      id: 'story',
      label: 'The bike lane',
      title: 'Paint it, dig it, ride it',
      tone: 'teal',
      body: [
        'A long road gets a [[green|green bike lane]], one stretch at a time. The paint crew rolls on green, roadworks dig some of it up, and cyclists ask: “Is it green **all the way** from here to there?”',
        'Each box is one metre: box 1 runs from mark 1 to mark 2. A stretch 1 to 3 is half-open: from mark 1 up to, but not including, mark 3. That is boxes 1 and 2.',
      ],
      note: 'The code’s road is a billion metres long. To draw its tree on paper, our road has only marks 0 to 8.',
      scene: {
        kind: 'story',
        headline: 'Is it green all the way from 1 to 5?',
        props: [
          { icon: 'roller', label: 'Paint crew', sub: 'rolls green on', tone: 'green' },
          { icon: 'car', label: 'Roadworks', sub: 'dig a stretch up', tone: 'orange' },
          { icon: 'person', label: 'A cyclist', sub: 'all green?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: cut the road in halves, and halves of halves.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A list of stretches, or a tree?',
      tone: 'pink',
      body: [
        'The main way keeps a sorted **list** of green stretches: paint glues them, digging splits them, and a question binary-searches the list. Paint and dig rebuild the whole list.',
        'This way keeps a [[purple|tree of halves]] of the road. Every press walks down the tree, about 30 floors for a billion metres, however many stretches there are. The price: each press can leave new nodes behind.',
      ],
      note: 'U is the road length (a billion) and M the number of presses. Each press adds at most a few new nodes per floor.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember the paint',
        cards: [
          {
            title: 'Stretch list',
            lines: ['sorted green stretches', 'glue and split them', 'the main way'],
            value: 'O(n) add',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Tree of halves',
            lines: ['halves of the road', 'green, bare or mixed', 'split only if needed'],
            value: 'O(log U)',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Here we follow the tree of halves.',
      },
    },
    {
      id: 'key-idea',
      label: 'A tree of halves',
      title: 'Every node is a stretch of road',
      tone: 'orange',
      body: [
        'The top node is the whole road, **0–8**. Its two children are its halves, 0–4 and 4–8; their children are quarters, and so on, down to 1 metre.',
        'Each node is [[green|on]] (all green), **off** (all bare), or [[purple|mix]]. Only a mixed node has children: to know more, ask its two halves. An all-one-colour node needs nothing below it.',
      ],
      note: 'A node that is not there at all counts as bare road. That is why an empty tree is a bare road.',
      scene: {
        kind: 'graph',
        headline: 'A road of 8 metres, cut in halves',
        nodes,
        edges,
        frames: [
          {
            hint: 'Whole road at the top, halves below it, quarters below those. Node 2-4 = marks 2 up to 4.',
            hide: ['2-3', '3-4'],
            board: [
              { label: 'top', value: '0-8: the whole road' },
              { label: 'children', value: 'left and right half' },
            ],
          },
          {
            hint: 'Lane green from 2 to 6: 2-4 and 4-6 are all green, 0-2 and 6-8 bare, the rest mixed.',
            ...draw(afterFirst),
            board: [
              { label: 'lane', value: 'green 2–6', tone: 'green' },
              { label: 'mixed', value: 'ask the halves', tone: 'purple' },
            ],
            say: { text: 'only mixed nodes need children', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'paint',
      label: 'The first paint',
      title: 'addRange(2, 6) builds the tree',
      tone: 'green',
      body: [
        'The tree starts empty: no nodes, so the whole road is bare. A press walks down from the top. A node **fully inside** the stretch takes the new colour at once. A node only **partly** inside splits into two halves and asks them.',
        'Nodes are made only when a press needs them.',
      ],
      note: 'A split gives both halves the parent’s colour first. Then each half is painted, or left alone.',
      scene: {
        kind: 'graph',
        headline: 'Paint from 2 up to 6',
        nodes,
        edges,
        frames: [
          {
            hint: 'Constructor(): no nodes at all. The root is nil, so the whole road is bare.',
            hide: ALL.slice(1),
            labels: { '0-8': 'nil' },
            nodes: { '0-8': 'dim' },
            board: [
              { label: 'call', value: 'Constructor()', tone: 'blue' },
              { label: 'lane', value: 'all bare' },
            ],
          },
          {
            hint: '0-8 is made, bare. 2–6 covers only part of it, so it splits: 0-4 and 4-8, both bare.',
            ...draw({ '0-8': 'mix', '0-4': 'off', '4-8': 'off' }),
            nodes: { '0-8': 'current' },
            board: [
              { label: 'call', value: 'addRange(2, 6)', tone: 'green' },
              { label: '0-8', value: 'partly inside: split', tone: 'purple' },
            ],
          },
          {
            hint: '0-4 is partly inside too: split. 0-2 is outside, left bare. 2-4 is fully inside: on!',
            ...draw({ '0-8': 'mix', '0-4': 'mix', '4-8': 'off', '0-2': 'off', '2-4': 'on' }),
            nodes: { '0-4': 'current' },
            edges: [{ from: '0-8', to: '0-4', tone: 'green', style: 'bold' }],
            board: [
              { label: 'call', value: 'addRange(2, 6)', tone: 'green' },
              { label: '2-4', value: 'fully inside: on', tone: 'green' },
            ],
          },
          {
            hint: '4-8 splits the same way: 4-6 is fully inside, on. 6-8 is outside, bare.',
            ...draw(afterFirst),
            nodes: { '4-8': 'current' },
            edges: [{ from: '0-8', to: '4-8', tone: 'green', style: 'bold' }],
            board: [
              { label: 'call', value: 'addRange(2, 6)', tone: 'green' },
              { label: '4-6', value: 'fully inside: on', tone: 'green' },
              { label: 'lane', value: 'green 2–6', tone: 'green' },
            ],
            say: { text: '7 nodes describe the whole road', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tidy-and-split',
      label: 'Tidy up, split again',
      title: 'Halves that match get tidied away',
      tone: 'purple',
      body: [
        'After every press, a node checks its two halves. Same colour, both all-one-colour? Then it [[green|takes that colour and drops them]].',
        'Digging works the same way as painting, only with bare instead of green. An all-green node that is dug **partly** splits again, as deep as the dig needs.',
      ],
      note: 'Tidying is what keeps the tree small: a long green stretch is one node, not many.',
      scene: {
        kind: 'graph',
        headline: 'Two more presses',
        nodes,
        edges,
        frames: [
          {
            hint: 'Start: the tree after addRange(2, 6). The lane is green from 2 to 6.',
            ...draw(afterFirst),
            board: [{ label: 'lane', value: 'green 2–6', tone: 'green' }],
          },
          {
            hint: 'addRange(0, 2): 0-2 is fully inside, so it turns on. Now both halves of 0-4 are on.',
            ...draw({ ...afterFirst, '0-2': 'on' }),
            nodes: { '0-2': 'current' },
            edges: [
              { from: '0-8', to: '0-4', tone: 'green', style: 'bold' },
              { from: '0-4', to: '0-2', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'call', value: 'addRange(0, 2)', tone: 'green' },
              { label: '0-2', value: 'fully inside: on', tone: 'green' },
            ],
          },
          {
            hint: 'Tidy up: 0-4’s halves match, so 0-4 itself is on and drops 0-2 and 2-4.',
            ...draw({ ...afterFirst, '0-4': 'on', '0-2': undefined, '2-4': undefined }),
            nodes: { '0-4': 'current' },
            board: [
              { label: 'call', value: 'addRange(0, 2)', tone: 'green' },
              { label: 'tidied', value: '0-4 is on', tone: 'green' },
              { label: 'lane', value: 'green 0–6', tone: 'green' },
            ],
            say: { text: 'two matching halves become one node', tone: 'green' },
          },
          {
            hint: 'removeRange(3, 4): 0-4 is only partly dug, so it splits: 0-2 on, 2-4 on.',
            ...draw({ ...afterFirst, '0-2': 'on', '2-4': 'on' }),
            nodes: { '0-4': 'current' },
            edges: [{ from: '0-8', to: '0-4', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'call', value: 'removeRange(3, 4)', tone: 'orange' },
              { label: '0-4', value: 'partly dug: split', tone: 'purple' },
            ],
          },
          {
            hint: '2-4 is partly dug too: split into 2-3 and 3-4. 3-4 is fully dug: off.',
            ...draw(afterDig),
            nodes: { '2-4': 'current' },
            edges: [
              { from: '0-4', to: '2-4', tone: 'orange', style: 'bold' },
              { from: '2-4', to: '3-4', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'call', value: 'removeRange(3, 4)', tone: 'orange' },
              { label: '3-4', value: 'fully dug: off', tone: 'orange' },
              { label: 'lane', value: '0–3, 4–6', tone: 'green' },
            ],
            say: { text: '2-3 on, 3-4 off: different, so no tidying', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'ask',
      label: 'Ask the cyclists',
      title: 'Walk down only where it is mixed',
      tone: 'pink',
      body: [
        'queryRange asks every node that overlaps the ride. A node **outside** the ride has no objection. An all-one-colour node answers at once: on is yes, off is no. Only a [[purple|mixed]] node sends the question to its halves.',
        'The first **no** ends the whole question.',
      ],
      note: 'The ride 1 to 5 never even reaches 4-8: the hole at 3-4 has already said no.',
      scene: {
        kind: 'graph',
        headline: 'Lane green 0–3 and 4–6',
        nodes,
        edges,
        frames: [
          {
            hint: 'queryRange(4, 6): 0-8 is mixed, ask its halves. 0-4 lies outside 4–6: no objection.',
            ...draw(afterDig),
            nodes: {
              '0-8': 'current',
              '0-4': 'done',
              '0-2': 'dim',
              '2-4': 'dim',
              '2-3': 'dim',
              '3-4': 'dim',
            },
            board: [
              { label: 'call', value: 'queryRange(4, 6)', tone: 'pink' },
              { label: '0-4', value: 'outside: fine', tone: 'green' },
            ],
          },
          {
            hint: '4-8 is mixed: ask its halves. 4-6 is on: yes. 6-8 lies outside the ride: fine.',
            ...draw(afterDig),
            nodes: {
              '0-4': 'done',
              '4-8': 'current',
              '4-6': 'done',
              '6-8': 'done',
              '0-2': 'dim',
              '2-4': 'dim',
              '2-3': 'dim',
              '3-4': 'dim',
            },
            edges: [{ from: '0-8', to: '4-8', tone: 'pink', style: 'bold' }],
            board: [
              { label: 'call', value: 'queryRange(4, 6)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
            say: { text: 'every part said yes → green all the way', tone: 'green' },
          },
          {
            hint: 'queryRange(1, 5): 0-8 mixed, then 0-4 mixed. 0-2 is on and covers 1–2: yes.',
            ...draw(afterDig),
            nodes: { '0-4': 'current', '0-2': 'done', '4-8': 'dim', '4-6': 'dim', '6-8': 'dim' },
            edges: [
              { from: '0-8', to: '0-4', tone: 'pink', style: 'bold' },
              { from: '0-4', to: '0-2', tone: 'pink', style: 'bold' },
            ],
            board: [
              { label: 'call', value: 'queryRange(1, 5)', tone: 'pink' },
              { label: '0-2', value: 'on: yes', tone: 'green' },
            ],
          },
          {
            hint: '2-4 is mixed: 2-3 is on, yes. 3-4 is off: no! The answer is false, and the walk stops.',
            ...draw(afterDig),
            nodes: {
              '0-2': 'done',
              '2-3': 'done',
              '3-4': 'current',
              '4-8': 'dim',
              '4-6': 'dim',
              '6-8': 'dim',
            },
            edges: [
              { from: '0-4', to: '2-4', tone: 'pink', style: 'bold' },
              { from: '2-4', to: '3-4', tone: 'red', style: 'bold' },
            ],
            board: [
              { label: 'call', value: 'queryRange(1, 5)', tone: 'pink' },
              { label: '3-4', value: 'off: no', tone: 'red' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'the hole at 3–4 breaks the ride', tone: 'red' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
