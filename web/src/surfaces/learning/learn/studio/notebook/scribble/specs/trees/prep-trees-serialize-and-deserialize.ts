import type { ArrayFrame, GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-trees-serialize-and-deserialize/stepsPart2';

/*
 * Example: the tree [1, 2, 3, null, null, 4, 5] → "1,2,3,#,#,4,5,#,#,#,#" and the same tree back.
 * Instrumented catalog solution.
 * Serialize (pop from the queue front → token written, queue after):
 *   1 → 1   q [2 3]        2 → 2   q [3 # #]     3 → 3   q [# # 4 5]
 *   # → #   q [# 4 5]      # → #   q [4 5]       4 → 4   q [5 # #]
 *   5 → 5   q [# # # #]    then four # pops empty the queue.
 * Deserialize (parent takes vals[idx], vals[idx+1]):
 *   start root 1, idx 1, q [1]
 *   1 takes 2,3  idx 3  q [2 3]     2 takes #,#  idx 5  q [3]
 *   3 takes 4,5  idx 7  q [4 5]     4 takes #,#  idx 9  q [5]
 *   5 takes #,#  idx 11 = len(vals) → loop stops; tree [1, 2, 3, null, null, 4, 5].
 * Graph: n1..n6 are the empty spots, drawn with a # label.
 */

const NILS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
const HASH: Record<string, string> = Object.fromEntries(NILS.map((id) => [id, '#']));

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 26, y: 36 },
    { id: '3', x: 74, y: 36 },
    { id: 'n1', x: 12, y: 66 },
    { id: 'n2', x: 38, y: 66 },
    { id: '4', x: 60, y: 66 },
    { id: '5', x: 88, y: 66 },
    { id: 'n3', x: 52, y: 94 },
    { id: 'n4', x: 68, y: 94 },
    { id: 'n5', x: 80, y: 94 },
    { id: 'n6', x: 96, y: 94 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: 'n1' },
    { from: '2', to: 'n2' },
    { from: '3', to: '4' },
    { from: '3', to: '5' },
    { from: '4', to: 'n3' },
    { from: '4', to: 'n4' },
    { from: '5', to: 'n5' },
    { from: '5', to: 'n6' },
  ],
};

const ALL = ['1', '2', '3', 'n1', 'n2', '4', '5', 'n3', 'n4', 'n5', 'n6'];

const _ = '';

function written(tokens: string[]): (string | number)[][] {
  return [[...tokens, ...Array<string>(11 - tokens.length).fill(_)]];
}

function pop(
  hint: string,
  tokens: string[],
  queue: string[],
  took: string,
  extra: Pick<ArrayFrame, 'say'> = {},
): ArrayFrame {
  const last = tokens.length - 1;
  return {
    hint,
    values: written(tokens),
    marks: [
      ...(last > 0
        ? [{ from: 0, to: last - 1, tone: 'green' as const, style: 'done' as const }]
        : []),
      { from: last, tone: 'orange', style: 'ring' },
    ],
    pointers: [{ at: tokens.length, label: 'next', tone: 'blue' }],
    strip: { label: 'queue', items: queue },
    board: [{ label: 'took', value: took, tone: 'orange' }],
    ...extra,
  };
}

/** Build frame: `built` nodes are on the page (done), the parent is current, the rest hidden. */
function build(
  hint: string,
  built: string[],
  parent: string | null,
  queue: string[],
  board: GraphFrame['board'],
  extra: Pick<GraphFrame, 'edges' | 'say'> = {},
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const labels: NonNullable<GraphFrame['labels']> = {};
  for (const id of built) {
    nodes[id] = id.startsWith('n') ? 'dim' : 'done';
    if (id.startsWith('n')) labels[id] = '#';
  }
  if (parent) nodes[parent] = 'current';
  return {
    hint,
    nodes,
    labels,
    hide: ALL.filter((id) => !built.includes(id)),
    strip: { label: 'queue', items: queue },
    ...(board ? { board } : {}),
    ...extra,
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-serialize-and-deserialize',
  title: 'How Serialize and Deserialize works',
  kicker: 'Text a whole tree to a friend: one line of numbers, with a # for every gap',
  steps: [
    {
      id: 'story',
      label: 'Text a tree',
      title: 'Send a tree as one line of text',
      tone: 'teal',
      body: [
        'You built a tree of numbered balls and sticks. Your friend wants an exact copy, but you can only send **one line of text**.',
        'Write the tree as a string (**serialize**), then show your friend can rebuild the very same shape from it (**deserialize**).',
      ],
      note: 'The reference writes floor by floor, with commas between tokens. An empty tree is the empty string.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, -, -, 4, 5]',
        props: [
          { icon: 'tree', label: 'Your tree', sub: '5 balls', tone: 'teal', badge: '5' },
          { icon: 'phone', label: 'One text', sub: 'tokens + commas', tone: 'orange' },
          { icon: 'tree', label: 'Friend’s copy', sub: 'same shape', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'serialize', tone: 'faint' },
          { from: 1, to: 2, label: 'deserialize', tone: 'faint' },
        ],
        footer: 'The copy must match every value and every branch.',
      },
    },
    {
      id: 'gaps',
      label: 'Why write gaps?',
      title: 'Numbers alone lose the shape',
      tone: 'pink',
      body: [
        'Write just the numbers floor by floor: 1,2,3,4,5. Is 4 under 2, or under 3? The text cannot say. Many trees read the same.',
        'So write a [[red|#]] for every **empty spot** too. Then each parent always owns exactly two tokens, and nothing is a guess.',
      ],
      note: 'An empty spot is a missing child: 2 has none at all here, so it gets two #s.',
      scene: {
        kind: 'cards',
        headline: 'Where do 4 and 5 hang?',
        cards: [
          {
            title: 'Numbers only',
            lines: ['1,2,3,4,5', '4 under 2? under 3?', 'many trees, one text'],
            tone: 'red',
            icon: 'puzzle',
          },
          {
            title: 'With # for gaps',
            lines: ['1,2,3,#,#,4,5,#,#,#,#', '2 has two empty spots', 'so 4 and 5 are under 3'],
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'A # is a placeholder: “nothing hangs here”.',
      },
    },
    {
      id: 'floors',
      label: 'Floor by floor',
      title: 'Read the tree floor by floor',
      tone: 'blue',
      body: [
        'Draw the empty spots as [[red|#]] balls. Now read the floors top to bottom, each floor left to right. Tags show the reading order.',
        'A waiting line, a [[purple|queue]], gives that order: take the front, write it, and send its two children (even empty ones) to the back.',
      ],
      note: 'A # has no children, so nothing joins the queue behind it.',
      scene: {
        ...tree,
        headline: 'Tags = position in the text',
        frames: [
          {
            hint: 'The tree with just its numbers. Where are the gaps?',
            hide: NILS,
          },
          {
            hint: 'Add a # for every empty spot. 2 gets two, and so do 4 and 5.',
            labels: HASH,
            nodes: { n1: 'dim', n2: 'dim', n3: 'dim', n4: 'dim', n5: 'dim', n6: 'dim' },
          },
          {
            hint: 'Floor by floor, left to right: 11 tokens in all.',
            labels: HASH,
            nodes: { n1: 'dim', n2: 'dim', n3: 'dim', n4: 'dim', n5: 'dim', n6: 'dim' },
            tags: {
              '1': '1st',
              '2': '2nd',
              '3': '3rd',
              n1: '4th',
              n2: '5th',
              '4': '6th',
              '5': '7th',
              n3: '8th',
              n4: '9th',
              n5: '10th',
              n6: '11th',
            },
            say: { text: '1, 2, 3, #, #, 4, 5, #, #, #, #', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'serialize',
      label: 'Write the text',
      title: 'Serialize: take, write, queue kids',
      tone: 'green',
      body: [
        'Take the front of the [[purple|queue]]. A ball? Write its number and add **both** children to the back. A #? Write # and add nothing.',
        'The boxes are the tokens written so far; the commas come at the end.',
      ],
      note: 'The queue never needs the # children of a #: empty spots have no children.',
      scene: {
        kind: 'array',
        headline: 'Tokens of the text',
        rows: [{ label: 'text', values: [_, _, _, _, _, _, _, _, _, _, _] }],
        frames: [
          {
            hint: 'Start: the queue holds just the top ball, 1. Nothing written yet.',
            pointers: [{ at: 0, label: 'next', tone: 'blue' }],
            strip: { label: 'queue', items: ['1'] },
          },
          pop('Take 1, write 1. Its children 2 and 3 join the queue.', ['1'], ['2', '3'], '1'),
          pop(
            'Take 2, write 2. Its two empty spots join as #, #.',
            ['1', '2'],
            ['3', '#', '#'],
            '2',
          ),
          pop(
            'Take 3, write 3. Its children 4 and 5 join behind the #s.',
            ['1', '2', '3'],
            ['#', '#', '4', '5'],
            '3',
          ),
          pop('Take a #, write #. Nothing joins.', ['1', '2', '3', '#'], ['#', '4', '5'], '#'),
          pop('Take the other #, write #.', ['1', '2', '3', '#', '#'], ['4', '5'], '#'),
          pop(
            'Take 4, write 4. Its two empty spots join: #, #.',
            ['1', '2', '3', '#', '#', '4'],
            ['5', '#', '#'],
            '4',
          ),
          pop(
            'Take 5, write 5. Two more #s join.',
            ['1', '2', '3', '#', '#', '4', '5'],
            ['#', '#', '#', '#'],
            '5',
          ),
          {
            hint: 'Four # in a row: write #, #, #, #. The queue is empty. Glue with commas.',
            values: written(['1', '2', '3', '#', '#', '4', '5', '#', '#', '#', '#']),
            marks: [
              { from: 0, to: 6, tone: 'green', style: 'done' },
              { from: 7, to: 10, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'tokens', value: '11', tone: 'green' }],
            say: { text: '"1,2,3,#,#,4,5,#,#,#,#"', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'deserialize',
      label: 'Rebuild the tree',
      title: 'Deserialize: each parent takes two',
      tone: 'orange',
      body: [
        'Cut the text at the commas. The first token is the top ball. Then each parent from the [[purple|queue]] takes the **next two tokens**: left child, then right child.',
        'A number becomes a new ball and joins the queue; a # is an empty spot. [[blue|idx]] points at the next unread token.',
      ],
      note: 'The loop stops when the queue runs dry or the tokens run out.',
      scene: {
        ...tree,
        headline: 'Tokens: 1,2,3,#,#,4,5,#,#,#,#',
        frames: [
          build(
            'Start: token 0 is 1, the top ball. It waits in the queue.',
            ['1'],
            null,
            ['1'],
            [{ label: 'idx', value: '1', tone: 'blue' }],
          ),
          build(
            'Parent 1 takes tokens 1 and 2: balls 2 and 3. Both join the queue.',
            ['1', '2', '3'],
            '1',
            ['2', '3'],
            [
              { label: 'takes', value: '2, 3', tone: 'orange' },
              { label: 'idx', value: '3', tone: 'blue' },
            ],
            {
              edges: [
                { from: '1', to: '2', tone: 'orange', style: 'bold' },
                { from: '1', to: '3', tone: 'orange', style: 'bold' },
              ],
            },
          ),
          build(
            'Parent 2 takes tokens 3 and 4: #, #. Two empty spots, nobody joins.',
            ['1', '2', '3', 'n1', 'n2'],
            '2',
            ['3'],
            [
              { label: 'takes', value: '#, #', tone: 'orange' },
              { label: 'idx', value: '5', tone: 'blue' },
            ],
          ),
          build(
            'Parent 3 takes tokens 5 and 6: balls 4 and 5. They join the queue.',
            ['1', '2', '3', 'n1', 'n2', '4', '5'],
            '3',
            ['4', '5'],
            [
              { label: 'takes', value: '4, 5', tone: 'orange' },
              { label: 'idx', value: '7', tone: 'blue' },
            ],
            {
              edges: [
                { from: '3', to: '4', tone: 'orange', style: 'bold' },
                { from: '3', to: '5', tone: 'orange', style: 'bold' },
              ],
            },
          ),
          build(
            'Parent 4 takes tokens 7 and 8: #, #.',
            ['1', '2', '3', 'n1', 'n2', '4', '5', 'n3', 'n4'],
            '4',
            ['5'],
            [
              { label: 'takes', value: '#, #', tone: 'orange' },
              { label: 'idx', value: '9', tone: 'blue' },
            ],
          ),
          build(
            'Parent 5 takes tokens 9 and 10: #, #. idx is 11, the end. Done!',
            ALL,
            '5',
            [],
            [
              { label: 'takes', value: '#, #', tone: 'orange' },
              { label: 'idx', value: '11 = end', tone: 'blue' },
            ],
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The text and the same tree back',
      tone: 'pink',
      body: [
        'The function gives back two things: the text **"1,2,3,#,#,4,5,#,#,#,#"** and the tree rebuilt from it.',
        'The rebuilt tree is **[1, 2, 3, null, null, 4, 5]**: same numbers, same branches.',
      ],
      note: 'Rebuild works because the writer and the reader use the same floor-by-floor order.',
      scene: {
        ...tree,
        headline: 'The rebuilt tree',
        frames: [
          {
            hint: 'Every ball and every empty spot is back where it was.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: { '1': 'green', '2': 'green', '3': 'green', '4': 'green', '5': 'green' },
            hide: NILS,
            board: [
              { label: 'balls', value: '5' },
              { label: 'tokens', value: '11' },
            ],
            say: { text: '"1,2,3,#,#,4,5,#,#,#,#"', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
