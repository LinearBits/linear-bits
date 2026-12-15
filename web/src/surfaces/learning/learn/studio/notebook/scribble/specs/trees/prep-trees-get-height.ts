import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 6, 7] → 4.
 * (1 on top; 2 left, 3 right; 4 and 5 under 2; 6 is 3's right child; 7 is 4's left child.)
 * Instrumented catalog solution, post-order (left, right, then the node):
 *   7: l=0 r=0 → r+1 = 1
 *   4: l=1 r=0 → l+1 = 2
 *   5: l=0 r=0 → r+1 = 1
 *   2: l=2 r=1 → l+1 = 3
 *   6: l=0 r=0 → r+1 = 1
 *   3: l=0 r=1 → r+1 = 2
 *   1: l=3 r=2 → l+1 = 4
 *   getHeight = 4 (the path 1 – 2 – 4 – 7).
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 32 },
    { id: '3', x: 72, y: 32 },
    { id: '4', x: 16, y: 60 },
    { id: '5', x: 40, y: 60 },
    { id: '6', x: 84, y: 60 },
    { id: '7', x: 8, y: 88 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: '6' },
    { from: '4', to: '7' },
  ],
};

/** Finished nodes green with the height they reported as a tag; the current node orange. */
function post(
  told: Record<string, string>,
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of Object.keys(told)) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: told };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-get-height',
  title: 'How Get Height works',
  kicker: 'How many birdhouses tall is the tree? Every branch just asks its two kids',
  steps: [
    {
      id: 'story',
      label: 'Birdhouse tree',
      title: 'How tall is the birdhouse tree?',
      tone: 'teal',
      body: [
        'Seven birdhouses hang on a tree. Each one can have a birdhouse below it on the left and one on the right.',
        'A squirrel starts at the top and climbs straight down as far as it can. Count the birdhouses on the [[teal|longest]] climb, top one included. That count is the tree’s **height**.',
      ],
      note: 'No birdhouses at all? Then the height is 0.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5, -, 6, 7]',
        props: [
          { icon: 'tree', label: 'Birdhouse tree', sub: '7 birdhouses', tone: 'teal', badge: '7' },
          { icon: 'stairs', label: 'Climb down', sub: 'top to the bottom', tone: 'orange' },
          { icon: 'trophy', label: 'Height', sub: 'longest climb', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint' },
        ],
        footer: 'A bottom birdhouse has nothing hanging under it.',
      },
    },
    {
      id: 'every-climb',
      label: 'Try every climb?',
      title: 'Walk every climb and count?',
      tone: 'pink',
      body: [
        'One way: climb from the top to each bottom birdhouse (7, 5 and 6), count, and keep the biggest: 4, 3 and 3.',
        'But every climb starts again at the top. In a big tree the top branches get walked over and over.',
      ],
      note: 'Better: let each birdhouse work out its own height once, and tell its parent.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the height',
        cards: [
          {
            title: 'Every climb',
            lines: ['1-2-4-7, 1-2-5, 1-3-6', 'top walked 3 times', 'keep the longest'],
            value: '4',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Ask the kids',
            lines: ['each kid says its height', 'I am 1 + the taller', 'every node visited once'],
            value: '4',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Same answer, but asking the kids never walks a branch twice.',
      },
    },
    {
      id: 'base',
      label: 'Tiny trees',
      title: 'Start with the tiniest trees',
      tone: 'yellow',
      body: [
        'An **empty** spot has height [[yellow|0]]: nothing to count.',
        'A bottom birdhouse has two empty spots under it, so its height is 1 + the taller of 0 and 0 = [[green|1]].',
        'Birdhouse 4 has 7 on its left (height 1) and an empty right (0). So 4 is 1 + 1 = 2.',
      ],
      note: 'Every bigger tree is built the same way from its two smaller ones.',
      scene: {
        kind: 'cards',
        headline: 'Height = 1 + the taller kid',
        cards: [
          {
            title: 'Empty spot',
            lines: ['no birdhouse', 'nothing to count'],
            value: '0',
            tone: 'yellow',
            icon: 'box',
          },
          {
            title: 'Bottom one',
            lines: ['kids: 0 and 0', '1 + 0'],
            value: '1',
            tone: 'green',
            icon: 'house',
          },
          {
            title: 'Birdhouse 4',
            lines: ['kids: 1 and 0', '1 + 1'],
            value: '2',
            tone: 'orange',
            icon: 'house',
          },
        ],
        footer: 'Kids first, then the parent: the answer flows up.',
      },
    },
    {
      id: 'idea',
      label: 'Ask both kids',
      title: 'A birdhouse asks its two kids',
      tone: 'orange',
      body: [
        'Look at birdhouse 2. Its left kid 4 says [[green|2]], its right kid 5 says [[green|1]].',
        'The longest climb from 2 goes into the **taller** side, so 2 says 1 + 2 = [[orange|3]] to its own parent.',
      ],
      note: 'The +1 counts the birdhouse itself.',
      scene: {
        ...tree,
        headline: 'Tags = height each birdhouse reports',
        frames: [
          {
            hint: '4 reports 2 and 5 reports 1. The taller is 2, so 2 reports 1 + 2 = 3.',
            nodes: { '2': 'current', '4': 'done', '5': 'done', '7': 'done' },
            tones: { '2': 'orange', '4': 'green', '5': 'green', '7': 'green' },
            tags: { '7': '1', '4': '2', '5': '1', '2': '3' },
            edges: [
              { from: '2', to: '4', tone: 'orange', style: 'bold' },
              { from: '2', to: '5', tone: 'faint' },
            ],
            board: [
              { label: 'l', value: '2' },
              { label: 'r', value: '1' },
              { label: 'returns', value: '2 + 1 = 3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Bottom-up walk',
      title: 'Kids first, then the parent',
      tone: 'green',
      body: [
        'The walk goes **left, right, then me**. Each birdhouse waits for both kids’ numbers, then reports 1 + the taller one.',
        'Tags show the height each finished birdhouse [[green|reported]].',
      ],
      note: 'When both kids tie (like 0 and 0), the code takes r + 1. Same number either way.',
      scene: {
        ...tree,
        headline: 'Tags = height reported to the parent',
        frames: [
          {
            hint: 'Start at the top. Nothing is known yet: go down the left side first.',
            ...post({}, '1'),
          },
          {
            hint: 'Birdhouse 7 is at the bottom: kids 0 and 0, so it reports 1.',
            ...post({ '7': '1' }, '7'),
            board: [
              { label: 'l', value: '0' },
              { label: 'r', value: '0' },
              { label: 'returns', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Birdhouse 4: left says 1, right is empty (0). 1 is bigger: report 2.',
            ...post({ '7': '1', '4': '2' }, '4'),
            edges: [{ from: '4', to: '7', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'l', value: '1' },
              { label: 'r', value: '0' },
              { label: 'returns', value: '1 + 1 = 2', tone: 'green' },
            ],
          },
          {
            hint: 'Now 2’s right kid, birdhouse 5: kids 0 and 0, so it reports 1.',
            ...post({ '7': '1', '4': '2', '5': '1' }, '5'),
            board: [
              { label: 'l', value: '0' },
              { label: 'r', value: '0' },
              { label: 'returns', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Birdhouse 2 hears 2 and 1. The left is taller: report 1 + 2 = 3.',
            ...post({ '7': '1', '4': '2', '5': '1', '2': '3' }, '2'),
            edges: [{ from: '2', to: '4', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'l', value: '2' },
              { label: 'r', value: '1' },
              { label: 'returns', value: '2 + 1 = 3', tone: 'green' },
            ],
          },
          {
            hint: 'Over to the right side. Birdhouse 3 has no left kid, so first its right: 6 reports 1.',
            ...post({ '7': '1', '4': '2', '5': '1', '2': '3', '6': '1' }, '6'),
            board: [
              { label: 'l', value: '0' },
              { label: 'r', value: '0' },
              { label: 'returns', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Birdhouse 3: left empty (0), right says 1. Report 1 + 1 = 2.',
            ...post({ '7': '1', '4': '2', '5': '1', '2': '3', '6': '1', '3': '2' }, '3'),
            edges: [{ from: '3', to: '6', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'l', value: '0' },
              { label: 'r', value: '1' },
              { label: 'returns', value: '1 + 1 = 2', tone: 'green' },
            ],
          },
          {
            hint: 'The top, birdhouse 1, hears 3 and 2. The left is taller: report 3 + 1 = 4.',
            ...post({ '7': '1', '4': '2', '5': '1', '2': '3', '6': '1', '3': '2', '1': '4' }, '1'),
            edges: [{ from: '1', to: '2', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'l', value: '3' },
              { label: 'r', value: '2' },
              { label: 'returns', value: '3 + 1 = 4', tone: 'pink' },
            ],
            say: { text: 'the top’s number is the whole tree’s height', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The tree is 4 birdhouses tall',
      tone: 'pink',
      body: [
        'The top reported [[pink|4]]. Follow the taller side at every stop and you trace the longest climb: 1 → 2 → 4 → 7.',
        'The other climbs, 1 → 2 → 5 and 1 → 3 → 6, pass only 3 birdhouses.',
      ],
      note: 'getHeight([1, 2, 3, 4, 5, null, 6, 7]) → 4.',
      scene: {
        ...tree,
        headline: 'The longest climb: 1 – 2 – 4 – 7',
        frames: [
          {
            hint: 'Four birdhouses on the pink climb, so the height is 4.',
            nodes: {
              '1': 'done',
              '2': 'done',
              '4': 'done',
              '7': 'done',
              '3': 'dim',
              '5': 'dim',
              '6': 'dim',
            },
            tones: { '1': 'pink', '2': 'pink', '4': 'pink', '7': 'pink' },
            tags: { '1': '4', '2': '3', '4': '2', '7': '1' },
            edges: [
              { from: '1', to: '2', tone: 'pink', style: 'bold' },
              { from: '2', to: '4', tone: 'pink', style: 'bold' },
              { from: '4', to: '7', tone: 'pink', style: 'bold' },
            ],
            board: [{ label: 'height', value: '4', tone: 'pink' }],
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
        'A tiny recursive function: an empty spot is 0, otherwise ask both kids and report 1 + the taller.',
      ],
      note: 'The calls finish bottom-up, exactly like the green tags appeared.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc getHeight(root *TreeNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\tl := getHeight(root.Left)\n\tr := getHeight(root.Right)\n\tif l > r {\n\t\treturn l + 1\n\t}\n\treturn r + 1\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'empty spot…',
            tone: 'yellow',
            role: 'guard',
            why: 'Every bottom birdhouse has empty spots under it; they are where the asking stops.',
          },
          {
            match: 'return 0',
            note: '…has height 0',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing there means nothing to count, so a bottom birdhouse comes out as 1 + 0 = 1.',
          },
          {
            match: 'l := getHeight(root.Left)',
            note: 'ask the left kid (4 says 2)',
            tone: 'green',
            role: 'recurse',
            why: "A birdhouse can't know its height until its kids report theirs.",
          },
          {
            match: 'r := getHeight(root.Right)',
            note: 'ask the right kid (5 says 1)',
            tone: 'green',
            role: 'recurse',
            why: 'Both sides are needed, because the longest climb could go either way.',
          },
          {
            match: 'if l > r {',
            note: 'which kid is taller?',
            tone: 'orange',
            role: 'compare',
            why: 'The longest climb from here goes down the taller side.',
          },
          {
            match: 'return l + 1',
            note: 'left is taller: 2 + 1 = 3',
            tone: 'orange',
            role: 'result',
            why: "The +1 counts this birdhouse itself on top of the taller kid's climb.",
          },
          {
            match: 'return r + 1',
            note: 'right taller, or a tie',
            tone: 'orange',
            role: 'result',
            why: 'Birdhouse 3 hears 0 and 1 and reports 2; on a tie either side gives the same number.',
          },
        ],
        cost: {
          time: 'every birdhouse visited once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
