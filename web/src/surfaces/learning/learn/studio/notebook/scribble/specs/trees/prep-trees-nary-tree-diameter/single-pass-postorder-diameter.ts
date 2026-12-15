import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the n-ary tree 1 → (2), 2 → (3, 4, 5), 3 → (6), 4 → (7), 6 → (8); diameter 5
 * (the path 8 – 6 – 3 – 2 – 4 – 7), same as the main explainer.
 * Instrumented variant (candidate = height(child) + 1; bend = longest + secondLongest):
 *   8: no children → 0 + 0 = 0, diameter 0, returns 0
 *   6: child 8 → 1 → longest 1 · bend 1, diameter 1, returns 1
 *   3: child 6 → 2 → longest 2 · bend 2, diameter 2, returns 2
 *   2: child 3 → 3 → longest 3
 *     7: returns 0 · 4: child 7 → 1 · bend 1, diameter stays 2, returns 1
 *   2: child 4 → 2 → second 2
 *     5: no children → returns 0
 *   2: child 5 → 1 → no change · bend 3 + 2 = 5, diameter 5, returns 3
 *   1: child 2 → 4 → longest 4 · bend 4, diameter stays 5, returns 4
 *   getDiameter = 5. Calls: 8 (one per chamber). The main way: 8 getDiameter + 17 getHeight = 25;
 *   on a 1,000-chain 500,500 vs 1,000; on a 100,000-chain 5,000,050,000 vs 100,000.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 50, y: 27 },
    { id: '3', x: 22, y: 50 },
    { id: '4', x: 50, y: 50 },
    { id: '5', x: 78, y: 50 },
    { id: '6', x: 22, y: 73 },
    { id: '7', x: 50, y: 73 },
    { id: '8', x: 22, y: 96 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: '6' },
    { from: '4', to: '7' },
    { from: '6', to: '8' },
  ],
};

const BEST: NonNullable<GraphFrame['edges']> = [
  { from: '6', to: '8', tone: 'pink', style: 'bold' },
  { from: '3', to: '6', tone: 'pink', style: 'bold' },
  { from: '2', to: '3', tone: 'pink', style: 'bold' },
  { from: '2', to: '4', tone: 'pink', style: 'bold' },
  { from: '4', to: '7', tone: 'pink', style: 'bold' },
];

/** Finished calls green with the longest way down they handed up; waiting calls visited; the current call orange. */
function calls(
  handed: Record<string, string>,
  now: string | null,
  waiting: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of waiting) nodes[id] = 'visited';
  for (const id of Object.keys(handed)) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: handed };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-diameter',
  solution: {
    approachId: 'single-pass-postorder-diameter',
    label: 'Single-pass postorder diameter',
    file: 'variants/single-pass-postorder-diameter.go',
  },
  title: 'N-ary Diameter in one trip',
  kicker: 'Every chamber hands up one number and scores its own bend on the way',
  steps: [
    {
      id: 'story',
      label: 'The ant nest',
      title: 'The longest walk in an ant nest',
      tone: 'teal',
      body: [
        'An ant nest has 8 chambers joined by tunnels. Chamber 1 is at the top, and a chamber can have **any number** of tunnels leading down.',
        'An ant walks from one chamber to another, never using a tunnel twice. What is the most tunnels it can walk through? That is the nest’s [[pink|diameter]].',
      ],
      note: 'We count tunnels (edges). One chamber alone, or no nest, has diameter 0.',
      scene: {
        kind: 'story',
        headline: 'Tree 1 → 2 → (3, 4, 5), 3 → 6 → 8, 4 → 7',
        props: [
          { icon: 'mountain', label: 'Ant nest', sub: '8 chambers', tone: 'teal', badge: '8' },
          { icon: 'map', label: 'Tunnels', sub: 'many per chamber', tone: 'orange' },
          { icon: 'trophy', label: 'Longest walk', sub: 'count tunnels', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: one trip through the nest measures everything.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Recount heights, or one trip?',
      tone: 'pink',
      body: [
        'The main way asks getHeight about every child, at every chamber. Deep chambers get their heights counted [[red|again and again]].',
        'This way makes **one trip**: each chamber is asked once, hands its height up to its parent, and writes its best bend on a shared [[pink|scoreboard]] on the way.',
      ],
      note: 'This one is faster: O(n) time instead of O(n·h). Both keep calls as deep as the nest, O(h) memory.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the best bend',
        cards: [
          {
            title: 'Top-2 heights',
            lines: ['getHeight for each child', 'heights recounted per level', 'the main way'],
            value: 'O(n·h)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'One trip',
            lines: ['each chamber asked once', 'hand up the longest way', 'bend → scoreboard'],
            value: 'O(n)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the one trip.',
      },
    },
    {
      id: 'idea',
      label: 'One number up',
      title: 'Hand up one number, score the bend',
      tone: 'purple',
      body: [
        'Ask a chamber for one number: its **longest way down**, in tunnels. A child’s way down plus the tunnel to that child is a way down from the parent.',
        'While it holds those numbers, the chamber adds its [[purple|two longest]]: the best walk bending here. That goes on the scoreboard, diameter, if it beats what is there.',
      ],
      note: 'Here longest already counts the tunnel to the child, so the bend is longest + second, with no + 2.',
      scene: {
        ...tree,
        headline: 'What chamber 2 hears from its children',
        frames: [
          {
            hint: 'At 2, each child hands up its longest way down: 2 from 3, 1 from 4, 0 from 5.',
            nodes: { '2': 'current', '3': 'done', '4': 'done', '5': 'done' },
            tones: { '2': 'orange', '3': 'green', '4': 'green', '5': 'green' },
            tags: { '3': '↑2', '4': '↑1', '5': '↑0' },
          },
          {
            hint: 'Add the tunnel down to each child: 3, 2 and 1. The two longest are 3 and 2.',
            nodes: { '2': 'current', '3': 'done', '4': 'done', '5': 'dim' },
            tones: { '2': 'orange', '3': 'purple', '4': 'purple' },
            tags: { '3': '+1=3', '4': '+1=2', '5': '+1=1' },
            edges: [
              { from: '2', to: '3', tone: 'purple', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
            ],
            board: [{ label: 'bend at 2', value: '3 + 2 = 5', tone: 'pink' }],
          },
          {
            hint: '2 hands up only its longest, 3: a walk going up through 2 can use just one way down.',
            nodes: { '2': 'done', '1': 'current' },
            tones: { '2': 'green', '1': 'orange' },
            tags: { '2': '↑3' },
            edges: [{ from: '1', to: '2', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'bend at 2', value: '5', tone: 'pink' },
              { label: 'hands up', value: '3' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'The one trip',
      title: 'Children first, then the chamber',
      tone: 'green',
      body: [
        'height(1) starts the trip. A chamber can only finish after all its children have answered, so the calls dive to the bottom first: postorder.',
        'Tags show the longest way down each finished chamber [[green|handed up]]. The board shows the chamber’s two longest so far and the scoreboard.',
      ],
      note: 'Orange = the call working now, light green = waiting on its children, green = finished.',
      scene: {
        ...tree,
        headline: 'Tags ↑ = longest way down, handed up',
        frames: [
          {
            hint: 'Start at 1. Each call asks its children first, so the calls dive 1 → 2 → 3 → 6 → 8.',
            ...calls({}, '8', ['1', '2', '3', '6']),
            board: [{ label: 'diameter', value: '0' }],
          },
          {
            hint: '8 has no children: longest = second = 0. Bend 0 + 0 = 0. It hands up 0.',
            ...calls({ '8': '↑0' }, '8', ['1', '2', '3', '6']),
            board: [
              { label: '8: top two', value: '0, 0' },
              { label: 'bend', value: '0' },
              { label: 'diameter', value: '0' },
            ],
          },
          {
            hint: '6: child 8 gave 0, + 1 tunnel = 1. Bend 1 + 0 = 1 beats 0: diameter 1. Hands up 1.',
            ...calls({ '8': '↑0', '6': '↑1' }, '6', ['1', '2', '3']),
            board: [
              { label: '6: top two', value: '1, 0' },
              { label: 'bend', value: '1' },
              { label: 'diameter', value: '1' },
            ],
          },
          {
            hint: '3: child 6 gave 1, + 1 = 2. Bend 2 + 0 = 2: diameter 2. Hands up 2.',
            ...calls({ '8': '↑0', '6': '↑1', '3': '↑2' }, '3', ['1', '2']),
            board: [
              { label: '3: top two', value: '2, 0' },
              { label: 'bend', value: '2' },
              { label: 'diameter', value: '2' },
            ],
          },
          {
            hint: 'Back at 2: child 3 gave 2, + 1 = 3. That is 2’s longest so far. Next it asks 4.',
            ...calls({ '8': '↑0', '6': '↑1', '3': '↑2' }, '2', ['1']),
            edges: [{ from: '2', to: '3', tone: 'purple', style: 'bold' }],
            board: [
              { label: '2: top two', value: '3, 0' },
              { label: 'diameter', value: '2' },
            ],
          },
          {
            hint: '7 hands up 0. 4: child 7 gave 0, + 1 = 1. Bend 1 is under 2: diameter stays 2.',
            ...calls({ '8': '↑0', '6': '↑1', '3': '↑2', '7': '↑0', '4': '↑1' }, '4', ['1', '2']),
            board: [
              { label: '4: top two', value: '1, 0' },
              { label: 'bend', value: '1' },
              { label: 'diameter', value: '2' },
            ],
          },
          {
            hint: 'Back at 2: child 4 gave 1, + 1 = 2. Not above 3, but above 0: second = 2.',
            ...calls({ '8': '↑0', '6': '↑1', '3': '↑2', '7': '↑0', '4': '↑1' }, '2', ['1']),
            edges: [
              { from: '2', to: '3', tone: 'purple', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: '2: top two', value: '3, 2' },
              { label: 'diameter', value: '2' },
            ],
          },
          {
            hint: '5 has no children: it hands up 0. At 2: 0 + 1 = 1 beats neither 3 nor 2.',
            ...calls({ '8': '↑0', '6': '↑1', '3': '↑2', '7': '↑0', '4': '↑1', '5': '↑0' }, '5', [
              '1',
              '2',
            ]),
            board: [
              { label: '2: top two', value: '3, 2' },
              { label: 'diameter', value: '2' },
            ],
          },
          {
            hint: '2 is finished: bend 3 + 2 = 5 beats 2, so diameter = 5. 2 hands up 3.',
            ...calls(
              { '8': '↑0', '6': '↑1', '3': '↑2', '7': '↑0', '4': '↑1', '5': '↑0', '2': '↑3' },
              '2',
              ['1'],
            ),
            edges: BEST,
            board: [
              { label: '2: top two', value: '3, 2' },
              { label: 'bend', value: '3 + 2 = 5', tone: 'pink' },
              { label: 'diameter', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '1: child 2 gave 3, + 1 = 4. Bend 4 + 0 = 4 is less than 5: diameter stays 5.',
            ...calls(
              {
                '8': '↑0',
                '6': '↑1',
                '3': '↑2',
                '7': '↑0',
                '4': '↑1',
                '5': '↑0',
                '2': '↑3',
                '1': '↑4',
              },
              '1',
            ),
            board: [
              { label: '1: top two', value: '4, 0' },
              { label: 'bend', value: '4' },
              { label: 'diameter', value: '5', tone: 'pink' },
            ],
            say: { text: 'the best bend was at 2, scored on the way', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The diameter is 5',
      tone: 'pink',
      body: [
        'The longest walk is 8 → 6 → 3 → 2 → 4 → 7: [[pink|5]] tunnels, bending at chamber 2.',
        'The scoreboard got it when chamber 2 finished. Chamber 1’s own bend was only 4, and its returned 4 is simply thrown away.',
      ],
      note: 'getDiameter(root 1) → 5.',
      scene: {
        ...tree,
        headline: '8 – 6 – 3 – 2 – 4 – 7',
        frames: [
          {
            hint: 'Five pink tunnels: down 3’s branch to 8, and down 4’s branch to 7.',
            nodes: {
              '8': 'done',
              '6': 'done',
              '3': 'done',
              '2': 'done',
              '4': 'done',
              '7': 'done',
              '1': 'dim',
              '5': 'dim',
            },
            tones: { '8': 'pink', '6': 'pink', '3': 'pink', '2': 'pink', '4': 'pink', '7': 'pink' },
            edges: BEST,
            board: [
              { label: 'diameter', value: '5', tone: 'pink' },
              { label: 'calls', value: '8' },
            ],
            say: { text: 'longest walk: 5 tunnels', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Count the calls',
      title: 'One call per chamber',
      tone: 'orange',
      body: [
        'On our nest the one trip makes [[green|8]] calls, one per chamber. The main way makes 25: 8 getDiameter calls plus 17 getHeight calls that recount the same chambers.',
        'On a long chain of chambers the gap explodes: the main way grows like n × n.',
      ],
      note: 'A chain is the worst case for recounting: every chamber below gets counted once per chamber above it.',
      scene: {
        kind: 'growth',
        headline: 'Main way’s calls (one trip: one per chamber)',
        rows: [
          { left: 'our nest (8)', right: '25 calls (vs 8)' },
          { left: '1,000 chain', right: '500,500 calls' },
          { left: '100k chain', right: '~5 billion' },
        ],
        mood: 'worried',
        footer: 'One trip: 8, 1,000 and 100,000 calls. Memory O(h) for both.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One inner function, height, does everything. It collects each child’s way down plus one tunnel, keeps the two longest, scores their sum on diameter, and returns the longest.',
      ],
      note: 'height(root)’s own answer is not needed: the scoreboard diameter is the result.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc getDiameter(root *NaryNode) int {\n\tdiameter := 0\n\tvar height func(*NaryNode) int\n\theight = func(node *NaryNode) int {\n\t\tif node == nil {\n\t\t\treturn -1\n\t\t}\n\t\tlongest, secondLongest := 0, 0\n\t\tfor _, child := range node.Children {\n\t\t\tcandidate := height(child) + 1\n\t\t\tif candidate > longest {\n\t\t\t\tsecondLongest = longest\n\t\t\t\tlongest = candidate\n\t\t\t} else if candidate > secondLongest {\n\t\t\t\tsecondLongest = candidate\n\t\t\t}\n\t\t}\n\t\tif longest+secondLongest > diameter {\n\t\t\tdiameter = longest + secondLongest\n\t\t}\n\t\treturn longest\n\t}\n\theight(root)\n\treturn diameter\n}\n',
        notes: [
          {
            match: 'diameter := 0',
            note: 'the scoreboard: best bend so far',
            tone: 'pink',
            role: 'setup',
            why: 'One shared scoreboard lets a single trip score every bend, instead of recounting heights.',
          },
          {
            match: 'var height func(*NaryNode) int',
            note: 'name the trip',
            tone: 'blue',
            role: 'setup',
            why: 'Declaring height first lets the closure call itself.',
          },
          {
            match: 'height = func(node *NaryNode) int {',
            note: 'longest way down, in tunnels',
            tone: 'blue',
            role: 'recurse',
            why: 'Each chamber is asked once: 8 calls here, against 25 for the main way.',
          },
          {
            match: 'if node == nil {',
            note: 'no chamber at all?',
            tone: 'yellow',
            role: 'guard',
            why: 'Children are never nil, so only an empty nest reaches this.',
          },
          {
            match: 'return -1',
            note: 'only for an empty nest',
            tone: 'yellow',
            role: 'result',
            why: 'Its value is never used: diameter stays 0 for an empty nest.',
          },
          {
            match: 'longest, secondLongest := 0, 0',
            note: 'two longest ways down, start at 0',
            tone: 'purple',
            role: 'setup',
            why: 'A bend joins the two longest arms; a chamber with no children has 0 + 0.',
          },
          {
            match: 'for _, child := range node.Children {',
            note: 'ask every child once',
            tone: 'orange',
            role: 'loop',
            why: 'A chamber can have any number of tunnels down, so all of them are tried.',
          },
          {
            match: 'candidate := height(child) + 1',
            note: 'child’s way down + 1 tunnel',
            tone: 'orange',
            role: 'recurse',
            why: 'Children answer first (postorder), so each height is computed exactly once.',
          },
          {
            match: 'if candidate > longest {',
            note: 'a new longest arm?',
            tone: 'purple',
            role: 'compare',
            why: 'Only the top two arms can form a bend.',
          },
          {
            match: 'secondLongest = longest',
            note: 'new longest: old one drops to 2nd',
            tone: 'purple',
            role: 'update',
            why: 'The old best is still the second-best arm.',
          },
          {
            match: 'longest = candidate',
            note: 'the new longest',
            tone: 'purple',
            role: 'update',
            why: 'Chamber 2 gets 3 from chamber 3.',
          },
          {
            match: '} else if candidate > secondLongest {',
            note: 'or a new second longest',
            tone: 'teal',
            role: 'compare',
            why: 'Chamber 4’s 2 beats the second slot at chamber 2.',
          },
          {
            match: 'secondLongest = candidate',
            note: 'keep it as second',
            tone: 'teal',
            role: 'update',
            why: 'At chamber 2, chamber 4’s 2 lands here; chamber 5’s 1 later beats neither slot and changes nothing.',
          },
          {
            match: 'if longest+secondLongest > diameter {',
            note: 'bend here: 3 + 2 = 5 at chamber 2',
            tone: 'pink',
            role: 'compare',
            why: 'longest already counts the tunnel to each child, so the bend needs no + 2.',
          },
          {
            match: 'diameter = longest + secondLongest',
            note: 'a longer walk',
            tone: 'pink',
            role: 'update',
            why: 'The scoreboard climbs 1 → 2 → 5.',
          },
          {
            match: 'return longest',
            note: 'hand up only the longest way',
            tone: 'green',
            role: 'result',
            why: 'A walk going on to the parent can only bring one arm.',
          },
          {
            match: 'height(root)',
            note: 'one trip from the top',
            tone: 'blue',
            role: 'recurse',
            why: 'Its returned height (4) is thrown away; the trip is run for the scoreboard.',
          },
          {
            match: 'return diameter',
            note: 'the best bend anywhere: 5',
            tone: 'pink',
            role: 'result',
            why: '8 → 6 → 3 → 2 → 4 → 7, found in O(n).',
          },
        ],
        cost: {
          time: 'each chamber asked once → O(n)',
          space: 'calls as deep as the nest → O(h)',
        },
      },
    },
  ],
};

export default spec;
