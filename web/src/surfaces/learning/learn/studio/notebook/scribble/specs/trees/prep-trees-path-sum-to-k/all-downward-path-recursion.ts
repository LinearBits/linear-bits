import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [10, 5, -3, 3, 2, null, 11, 3, -2, null, 1], k = 8 → 3.
 * (10 on top; 5 and -3 under it; 3 and 2 under 5; 11 is -3's right child;
 *  3 and -2 under the first 3; 1 is 2's right child.)
 * Instrumented alternate (starts in pathSumToK's order; "need" = remaining on arrival):
 *   start 10: 10 need 8, 5 −2, 3 −7, 3 −10, −2 −10, 2 −7, 1 −9, −3 −2, 11 1   → 0
 *   start 5:  5 need 8, 3 need 3 ✓ (5→3), 3 need 0, −2 need 0, 2 need 3, 1 need 1 ✓ (5→2→1) → 2
 *   start 3:  3 need 8, 3 need 5, −2 need 5 → 0
 *   start 3 (bottom) need 8 → 0;  start −2 need 8 → 0
 *   start 2:  2 need 8, 1 need 6 → 0;  start 1 need 8 → 0
 *   start −3: −3 need 8, 11 need 11 ✓ (−3→11) → 1;  start 11 need 8 → 0
 *   total 3, after 26 stone visits.
 * Node ids are letters because the value 3 appears twice; labels show the values.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'a', x: 50, y: 4 },
    { id: 'b', x: 28, y: 32 },
    { id: 'c', x: 74, y: 32 },
    { id: 'd', x: 14, y: 60 },
    { id: 'e', x: 42, y: 60 },
    { id: 'f', x: 88, y: 60 },
    { id: 'g', x: 4, y: 90 },
    { id: 'h', x: 26, y: 90 },
    { id: 'i', x: 54, y: 90 },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'a', to: 'c' },
    { from: 'b', to: 'd' },
    { from: 'b', to: 'e' },
    { from: 'c', to: 'f' },
    { from: 'd', to: 'g' },
    { from: 'd', to: 'h' },
    { from: 'e', to: 'i' },
  ],
};

const VAL = {
  a: '10',
  b: '5',
  c: '-3',
  d: '3',
  e: '2',
  f: '11',
  g: '3',
  h: '-2',
  i: '1',
};

const ALL = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];

/**
 * One start's walk: the start stone blue (even in hand), stones already reached plain visited,
 * the stone in hand orange, stones that end a stretch of 8 pink, stones outside
 * this start's walk dim. Tags = what is still needed on arriving at the stone.
 */
function from(
  start: string,
  reach: string[],
  need: Record<string, string>,
  now: string | null,
  hits: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'labels'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of ALL) if (!reach.includes(id)) nodes[id] = 'dim';
  for (const id of reach) nodes[id] = 'visited';
  nodes[start] = 'visited';
  tones[start] = 'blue';
  for (const id of hits) {
    nodes[id] = 'done';
    tones[id] = 'pink';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = hits.includes(now) ? 'pink' : now === start ? 'blue' : 'orange';
  }
  return { nodes, tones, tags: need, labels: VAL };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-path-sum-to-k',
  solution: {
    approachId: 'all-downward-path-recursion',
    label: 'All downward path recursion',
    file: 'variants/all-downward-path-recursion.go',
  },
  title: 'Path Sum to K from every start',
  kicker: 'Stand on each stone in turn and walk down, carrying what is still needed',
  steps: [
    {
      id: 'story',
      label: 'Stones on a hill',
      title: 'Count the stretches that make 8',
      tone: 'teal',
      body: [
        'Nine stepping stones run down a hill, each with a number. Some are negative, like a hole that takes points away. From any stone you may only step **down** to one of its children.',
        'A stretch is a run of stones going down, from any start to any end, even a single stone. How many stretches add up to exactly [[teal|8]]?',
      ],
      note: 'The stretch doesn’t have to start at the top or end at the bottom.',
      scene: {
        kind: 'story',
        headline: 'Tree [10, 5, -3, 3, 2, -, 11, 3, -2, -, 1]',
        props: [
          {
            icon: 'mountain',
            label: 'Stone hill',
            sub: '9 number stones',
            tone: 'teal',
            badge: '9',
          },
          { icon: 'coin', label: 'Target', sub: 'k = 8', tone: 'orange', badge: '8' },
          { icon: 'magnifier', label: 'Count', sub: 'downward stretches', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'add up to', tone: 'faint' },
          { from: 1, to: 2, label: 'how many?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: try every stone as the start of a stretch.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A notebook, or every start?',
      tone: 'pink',
      body: [
        'The main way walks the hill once, carrying a running sum, and looks up sum − k in a notebook of sums seen above.',
        'This way needs no notebook: [[pink|stand on each stone]] and walk down every way from it, counting how much is [[green|still left]] to reach 8. Simpler, but it walks the same lower stones again for every start above them.',
      ],
      note: 'Every stretch has exactly one top stone, so trying every top stone finds each stretch once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count',
        cards: [
          {
            title: 'One walk + notes',
            lines: ['carry the running sum', 'look up sum − k in notes', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Every start',
            lines: ['stand on each stone', 'pass down what is left', 'lower stones rewalked'],
            value: 'O(n·h)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow every start. n = stones, h = hill height.',
      },
    },
    {
      id: 'idea',
      label: 'What is left',
      title: 'Carry what is still needed',
      tone: 'orange',
      body: [
        'Start on stone 5 needing [[orange|8]]. Taking the 5 leaves 8 − 5 = 3 for the stones below. If a stone is **exactly** what is still needed, the stretch ending there makes 8.',
        'Even after a match the walk keeps going down: with negative stones, a longer stretch could still make 8.',
      ],
      note: 'The need is passed down unchanged to both children: each child continues the same stretch.',
      scene: {
        kind: 'array',
        headline: 'One way down from stone 5',
        rows: [
          { label: 'stone', values: [5, 3, 3] },
          { label: 'need', values: [8, 3, 0] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Start on 5 needing 8. 5 is not 8, so the stones below need 8 − 5 = 3.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'orange', label: '8 − 5 = 3' }],
          },
          {
            hint: 'Stone 3 needs 3: it IS 3. The stretch 5 → 3 makes 8. Count 1.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'pink', style: 'bracket' },
              { row: 1, from: 1, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'count', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Keep going: the next 3 needs 3 − 3 = 0. It is 3, not 0, so no new stretch.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'pink', style: 'bracket' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'orange', label: '3 − 3 = 0' }],
            board: [{ label: 'count', value: '1' }],
            say: { text: 'a match does not stop the walk', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'from-top',
      label: 'Start at 10',
      title: 'The top stone’s walk finds nothing',
      tone: 'blue',
      body: [
        'pathSumToK starts with the top stone. Its helper countStartingAt walks every way down from 10, passing the need along.',
        'Taking 10 already overshoots 8, so the need drops below zero. Nothing down there brings it back to an exact match.',
      ],
      note: 'Tags = what is still needed when the walk reaches that stone. Blue = the start stone.',
      scene: {
        ...tree,
        headline: 'Tags = need on arrival, starting from 10',
        frames: [
          {
            hint: 'Start on stone 10 with the whole target: it needs 8.',
            ...from('a', ['a'], { a: '8' }, 'a'),
            board: [
              { label: 'start', value: '10', tone: 'blue' },
              { label: 'found', value: '0' },
            ],
          },
          {
            hint: '10 is not 8. Pass 8 − 10 = −2 down: stone 5 needs −2, and it is 5. No.',
            ...from('a', ['a', 'b'], { a: '8', b: '-2' }, 'b'),
            edges: [{ from: 'a', to: 'b', tone: 'orange' }],
            board: [
              { label: 'start', value: '10', tone: 'blue' },
              { label: 'found', value: '0' },
            ],
          },
          {
            hint: 'Deeper on the left: 3 needs −7, its kids −10, 2 needs −7, 1 needs −9. No match.',
            ...from(
              'a',
              ['a', 'b', 'd', 'e', 'g', 'h', 'i'],
              { a: '8', b: '-2', d: '-7', e: '-7', g: '-10', h: '-10', i: '-9' },
              null,
            ),
            board: [
              { label: 'start', value: '10', tone: 'blue' },
              { label: 'found', value: '0' },
            ],
          },
          {
            hint: 'The right side: −3 needs −2, so 11 needs −2 + 3 = 1. No match either.',
            ...from(
              'a',
              ALL,
              { a: '8', b: '-2', c: '-2', d: '-7', e: '-7', f: '1', g: '-10', h: '-10', i: '-9' },
              'f',
            ),
            edges: [
              { from: 'a', to: 'c', tone: 'orange' },
              { from: 'c', to: 'f', tone: 'orange' },
            ],
            board: [
              { label: 'start', value: '10', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'visits', value: '9' },
            ],
            say: { text: 'from 10: all 9 stones walked, 0 stretches', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'from-five',
      label: 'Start at 5',
      title: 'Stone 5 starts two stretches',
      tone: 'green',
      body: [
        'Next, pathSumToK moves down to stone 5 and starts over with the **whole** target, 8. Only the stones under 5 can be on its stretches.',
        'Two stones match what is left: the first 3 (needs 3) and the 1 (needs 1).',
      ],
      note: 'Pink = a stone that ends a stretch of 8. Dim = not reached by this start’s walk (yet).',
      scene: {
        ...tree,
        headline: 'Tags = need on arrival, starting from 5',
        frames: [
          {
            hint: 'Start on stone 5 with a fresh need of 8.',
            ...from('b', ['b'], { b: '8' }, 'b'),
            board: [
              { label: 'start', value: '5', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'ans', value: '0' },
            ],
          },
          {
            hint: '5 is not 8; pass 3 down. The first 3 needs 3: it IS 3. Stretch 5 → 3!',
            ...from('b', ['b', 'd'], { b: '8', d: '3' }, 'd', ['d']),
            edges: [{ from: 'b', to: 'd', tone: 'pink', style: 'bold' }],
            board: [
              { label: 'start', value: '5', tone: 'blue' },
              { label: 'found', value: '1', tone: 'pink' },
              { label: 'ans', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Keep going: its kids need 3 − 3 = 0. Stone 3 and stone −2 are not 0.',
            ...from('b', ['b', 'd', 'g', 'h'], { b: '8', d: '3', g: '0', h: '0' }, null, ['d']),
            edges: [
              { from: 'd', to: 'g', tone: 'orange' },
              { from: 'd', to: 'h', tone: 'orange' },
            ],
            board: [
              { label: 'start', value: '5', tone: 'blue' },
              { label: 'found', value: '1' },
              { label: 'ans', value: '1' },
            ],
          },
          {
            hint: 'Back to 5’s right child: stone 2 needs 3. It is 2, no. Pass 3 − 2 = 1 down.',
            ...from(
              'b',
              ['b', 'd', 'g', 'h', 'e'],
              { b: '8', d: '3', g: '0', h: '0', e: '3' },
              'e',
              ['d'],
            ),
            edges: [{ from: 'b', to: 'e', tone: 'orange' }],
            board: [
              { label: 'start', value: '5', tone: 'blue' },
              { label: 'found', value: '1' },
              { label: 'ans', value: '1' },
            ],
          },
          {
            hint: 'Stone 1 needs 1: it IS 1. Stretch 5 → 2 → 1!',
            ...from(
              'b',
              ['b', 'd', 'g', 'h', 'e', 'i'],
              { b: '8', d: '3', g: '0', h: '0', e: '3', i: '1' },
              'i',
              ['d', 'i'],
            ),
            edges: [
              { from: 'b', to: 'e', tone: 'pink', style: 'bold' },
              { from: 'e', to: 'i', tone: 'pink', style: 'bold' },
            ],
            board: [
              { label: 'start', value: '5', tone: 'blue' },
              { label: 'found', value: '2', tone: 'pink' },
              { label: 'ans', value: '2', tone: 'pink' },
            ],
            say: { text: 'from 5: 6 stones walked, 2 stretches', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'other-starts',
      label: 'Every other start',
      title: 'The other seven starts',
      tone: 'purple',
      body: [
        'pathSumToK keeps going: everything under 5 first, then the right side under −3. Each start begins needing 8 again and walks only the stones below it.',
        'Just one more stone matches: under −3, stone 11 needs [[pink|8 + 3 = 11]].',
      ],
      note: 'A single stone is a stretch too: each start first checks itself against 8.',
      scene: {
        ...tree,
        headline: 'One frame per start stone',
        frames: [
          {
            hint: 'Start on the first 3: it needs 8. Its kids then need 5: 3 and −2, no.',
            ...from('d', ['d', 'g', 'h'], { d: '8', g: '5', h: '5' }, null),
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'ans', value: '2' },
            ],
          },
          {
            hint: 'Start on the bottom 3: it needs 8 and has no kids. No.',
            ...from('g', ['g'], { g: '8' }, null),
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'ans', value: '2' },
            ],
          },
          {
            hint: 'Start on −2: it needs 8. No.',
            ...from('h', ['h'], { h: '8' }, null),
            board: [
              { label: 'start', value: '-2', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'ans', value: '2' },
            ],
          },
          {
            hint: 'Start on 2: it needs 8. Then 1 needs 8 − 2 = 6. No.',
            ...from('e', ['e', 'i'], { e: '8', i: '6' }, null),
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'ans', value: '2' },
            ],
          },
          {
            hint: 'Start on 1: it needs 8. No.',
            ...from('i', ['i'], { i: '8' }, null),
            board: [
              { label: 'start', value: '1', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'ans', value: '2' },
            ],
          },
          {
            hint: 'Start on −3: needs 8. Pass 8 + 3 = 11 down: stone 11 IS 11. Stretch −3 → 11!',
            ...from('c', ['c', 'f'], { c: '8', f: '11' }, 'f', ['f']),
            edges: [{ from: 'c', to: 'f', tone: 'pink', style: 'bold' }],
            board: [
              { label: 'start', value: '-3', tone: 'blue' },
              { label: 'found', value: '1', tone: 'pink' },
              { label: 'ans', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Start on 11: it needs 8. No. Every stone has had its turn as a start.',
            ...from('f', ['f'], { f: '8' }, null),
            board: [
              { label: 'start', value: '11', tone: 'blue' },
              { label: 'found', value: '0' },
              { label: 'ans', value: '3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Add up what each start found',
      tone: 'pink',
      body: [
        'Stone 5 started two stretches (5 → 3 and 5 → 2 → 1) and stone −3 started one (−3 → 11). The other seven starts found nothing.',
        'So the answer is [[pink|2 + 1 = 3]], the same as the main way.',
      ],
      note: 'pathSumToK([10, 5, -3, 3, 2, null, 11, 3, -2, null, 1], 8) → 3.',
      scene: {
        kind: 'array',
        headline: 'Stretches found by each start',
        rows: [
          { label: 'start', values: [10, 5, 3, 3, -2, 2, 1, -3, 11] },
          { label: 'found', values: [0, 2, 0, 0, 0, 0, 0, 1, 0] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Starts in the order pathSumToK tries them. Only 5 and −3 found any.',
            marks: [
              { row: 1, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 7, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 7, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'ans', value: '2 + 1 = 3', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many visits',
      title: 'Lower stones get walked again',
      tone: 'red',
      body: [
        'A stone is walked once for itself and once more for **every stone above it**. On our hill that is 26 visits for 9 stones.',
        'On a bushy hill that is fine. On a tall thin chain it grows like n × n, while the notebook way always visits each stone [[green|once]].',
      ],
      note: 'Each walk only remembers the way down to where it is, so the extra memory stays as small as the hill is tall.',
      scene: {
        kind: 'growth',
        headline: 'Stone visits for every start',
        rows: [
          { left: 'our 9 stones', right: '26 visits' },
          { left: '1,023 bushy', right: '9,217 visits' },
          { left: '1,000 chain', right: '500,500 visits' },
        ],
        mood: 'worried',
        footer: 'The notebook way: 9, 1,023 and 1,000 visits.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'pathSumToK tries this stone as a start, then hands both children the same job. countStartingAt walks down from one start, passing remaining − Val to the children.',
      ],
      note: 'The match test comes before the children, but it never stops them: the walk always goes all the way down.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc pathSumToK(root *TreeNode, k int) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\treturn countStartingAt(root, k) + pathSumToK(root.Left, k) + pathSumToK(root.Right, k)\n}\n\nfunc countStartingAt(root *TreeNode, remaining int) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\tcount := 0\n\tif root.Val == remaining {\n\t\tcount = 1\n\t}\n\tnext := remaining - root.Val\n\treturn count + countStartingAt(root.Left, next) + countStartingAt(root.Right, next)\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no stone here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Below the last stone there are no more starts to try.',
          },
          {
            match: 'return 0',
            note: 'no stretches',
            tone: 'yellow',
            role: 'result',
            why: 'An empty spot starts nothing.',
          },
          {
            match:
              'return countStartingAt(root, k) + pathSumToK(root.Left, k) + pathSumToK(root.Right, k)',
            note: 'start here, then every stone below',
            tone: 'blue',
            role: 'recurse',
            why: 'Every stretch has one top stone, so trying each stone as a start counts each stretch once.',
          },
          {
            match: 'func countStartingAt(root *TreeNode, remaining int) int {',
            note: 'walk down from one start',
            tone: 'purple',
            role: 'setup',
            why: 'This helper counts only stretches that begin at its start stone.',
          },
          {
            match: 'if root == nil {',
            note: 'walked off the hill?',
            tone: 'yellow',
            role: 'guard',
            why: 'The stretch can’t go further down here.',
          },
          {
            match: 'return 0',
            note: 'nothing found down here',
            tone: 'yellow',
            role: 'result',
            why: 'An empty spot ends no stretch.',
          },
          {
            match: 'count := 0',
            note: 'stretches ending here: none yet',
            tone: 'pink',
            role: 'setup',
            why: 'At most one stretch from this start ends at this stone.',
          },
          {
            match: 'if root.Val == remaining {',
            note: 'is this stone exactly what is left?',
            tone: 'pink',
            role: 'compare',
            why: 'Under 5, the first 3 arrives needing 3: a match.',
          },
          {
            match: 'count = 1',
            note: 'a stretch of k ends here',
            tone: 'pink',
            role: 'update',
            why: 'Counted, but the walk does not stop: a negative stone below could make 8 again.',
          },
          {
            match: 'next := remaining - root.Val',
            note: 'what the stones below must add',
            tone: 'orange',
            role: 'update',
            why: 'No notebook of sums: the need is just carried down, shrinking by each stone.',
          },
          {
            match:
              'return count + countStartingAt(root.Left, next) + countStartingAt(root.Right, next)',
            note: 'keep going down both sides',
            tone: 'green',
            role: 'recurse',
            why: 'Lower stones are walked again for every start above them: 26 visits here, about n²/2 on a long chain.',
          },
        ],
        cost: {
          time: 'each start rewalks the stones below it → O(n·h)',
          space: 'two recursions, each as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
