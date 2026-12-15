import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4] with parent pointers,
 * p = node 6, q = node 4 → node 5.
 * Instrumented catalog solution (a, b after each loop turn):
 *   start (6, 4)
 *   1: (5, 2)
 *   2: (3, 5)
 *   3: (nil, 3)
 *   4: (4, nil)    a jumped from nil to q; b went 3 → nil
 *   5: (2, 6)      b jumped from nil to p
 *   6: (5, 5)      a == b → return 5
 *   Moves: a = 3 up to nil + 1 jump + 2 up = 6; b = 4 + 1 + 1 = 6.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '3', x: 50, y: 5 },
    { id: 'nil', x: 90, y: 5 },
    { id: '5', x: 26, y: 32 },
    { id: '1', x: 74, y: 32 },
    { id: '6', x: 12, y: 60 },
    { id: '2', x: 38, y: 60 },
    { id: '0', x: 62, y: 60 },
    { id: '8', x: 88, y: 60 },
    { id: '7', x: 28, y: 90 },
    { id: '4', x: 50, y: 90 },
  ],
  edges: [
    { from: '5', to: '3' },
    { from: '1', to: '3' },
    { from: '6', to: '5' },
    { from: '2', to: '5' },
    { from: '0', to: '1' },
    { from: '8', to: '1' },
    { from: '7', to: '2' },
    { from: '4', to: '2' },
  ],
};

/** Where a (blue) and b (purple) stand; the spots each has walked through are visited. */
function stand(
  a: string,
  b: string,
  walked: string[],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of walked) nodes[id] = 'visited';
  if (a === b) {
    nodes[a] = 'current';
    tones[a] = 'pink';
    tags[a] = 'a = b';
  } else {
    nodes[a] = 'current';
    tones[a] = 'blue';
    tags[a] = 'a';
    nodes[b] = 'current';
    tones[b] = 'purple';
    tags[b] = 'b';
  }
  return { nodes, tones, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
  title: 'How LCA with Parent Pointers works',
  kicker: 'Two climbers who can only see the branch above them: where do their climbs meet?',
  steps: [
    {
      id: 'story',
      label: 'Two climbers',
      title: 'Climb up until the routes meet',
      tone: 'teal',
      body: [
        'Two climbers sit in a tree: Ana on branch [[blue|6]], Ben on branch [[purple|4]]. Nobody hands us the top of the tree. Each branch only knows its **parent**, the branch just above it.',
        'Find the lowest branch that is on both climbers’ way to the top: their lowest common ancestor.',
      ],
      note: 'A branch counts as its own ancestor, so the answer could be 6 or 4 itself.',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 5, 1, 6, 2, 0, 8, -, -, 7, 4]',
        props: [
          { icon: 'person', label: 'Ana at 6', sub: 'that is p', tone: 'blue' },
          { icon: 'tree', label: 'Parent arrows', sub: 'only point up', tone: 'teal' },
          { icon: 'person', label: 'Ben at 4', sub: 'that is q', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'climbs', tone: 'faint' },
          { from: 2, to: 1, label: 'climbs', tone: 'faint' },
        ],
        footer: 'Above the top branch 3 there is nothing: nil.',
      },
    },
    {
      id: 'notebook',
      label: 'Write it down?',
      title: 'Remember Ana’s whole climb?',
      tone: 'pink',
      body: [
        'Easy way: Ana climbs to the top and writes every branch in a notebook: 6, 5, 3. Then Ben climbs until he hits a branch in the notebook: 4, 2, **5**.',
        'It works, but the notebook can be as tall as the tree. Can two climbers find the meeting branch with [[green|no notebook]] at all?',
      ],
      note: 'The trick below uses just two pointers, no matter how tall the tree is.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find where the climbs meet',
        cards: [
          {
            title: 'Notebook',
            lines: ['Ana writes 6, 5, 3', 'Ben climbs 4, 2, 5: in it!', 'memory: one whole climb'],
            value: 'O(h) space',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Swap routes',
            lines: [
              'both climb one step a turn',
              'at the top, jump to the',
              'other’s start: they meet',
            ],
            value: 'O(1) space',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Same answer, nothing to remember.',
      },
    },
    {
      id: 'swap-idea',
      label: 'Swap routes',
      title: 'Walk your climb, then the other one',
      tone: 'orange',
      body: [
        'Ben starts lower, so his climb is longer. If each climber walks their **own** climb and then the **other’s**, both walk the exact same distance.',
        'After the shared part, both routes are the same branches to the top. So the two climbers land on the [[pink|meeting branch]] at the same moment.',
      ],
      note: 'In the code, running off the top is one step (to nil), and jumping to the other start is the next step.',
      scene: {
        ...tree,
        headline: 'Ana’s climb blue, Ben’s climb purple',
        frames: [
          {
            hint: 'Ana: 6 → 5 → 3. Ben: 4 → 2 → 5 → 3. The climbs join at 5.',
            nodes: { '6': 'done', '4': 'done', '2': 'done', '5': 'current', '3': 'visited' },
            tones: { '6': 'blue', '4': 'purple', '2': 'purple', '5': 'pink' },
            edges: [
              { from: '6', to: '5', tone: 'blue', style: 'bold' },
              { from: '4', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '5', tone: 'purple', style: 'bold' },
              { from: '5', to: '3', tone: 'faint', style: 'bold' },
            ],
            tags: { '5': 'meet', '6': 'p', '4': 'q' },
            say: { text: 'own climb + other’s climb = same length', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Step by step',
      title: 'One step each, every turn',
      tone: 'green',
      body: [
        'Each turn: a moves up to its parent, or, if it stands on nil, jumps to q. b does the same, jumping to p. Stop as soon as a and b stand on the same branch.',
      ],
      note: 'Blue tag a = Ana’s pointer, purple tag b = Ben’s pointer, light green = branches already walked.',
      scene: {
        ...tree,
        headline: 'Tags a and b = where each pointer stands',
        frames: [
          {
            hint: 'Start: a = p = 6, b = q = 4. Different branches, so keep going.',
            ...stand('6', '4', []),
            board: [
              { label: 'turn', value: '0' },
              { label: 'a, b', value: '6, 4' },
            ],
          },
          {
            hint: 'Both step up: a goes 6 → 5, b goes 4 → 2.',
            ...stand('5', '2', ['6', '4']),
            edges: [
              { from: '6', to: '5', tone: 'blue', style: 'bold' },
              { from: '4', to: '2', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'turn', value: '1' },
              { label: 'a, b', value: '5, 2' },
            ],
          },
          {
            hint: 'a goes 5 → 3, the top. b goes 2 → 5. b is on 5, where a was a moment ago.',
            ...stand('3', '5', ['6', '4', '2']),
            edges: [
              { from: '5', to: '3', tone: 'blue', style: 'bold' },
              { from: '2', to: '5', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'turn', value: '2' },
              { label: 'a, b', value: '3, 5' },
            ],
          },
          {
            hint: 'a steps above the top onto nil. b goes 5 → 3.',
            ...stand('nil', '3', ['6', '4', '2', '5']),
            edges: [{ from: '5', to: '3', tone: 'purple', style: 'bold' }],
            board: [
              { label: 'turn', value: '3' },
              { label: 'a, b', value: 'nil, 3' },
            ],
          },
          {
            hint: 'a was on nil, so it jumps to Ben’s start, 4. b steps above the top onto nil.',
            ...stand('4', 'nil', ['6', '2', '5', '3']),
            board: [
              { label: 'turn', value: '4' },
              { label: 'a, b', value: '4, nil' },
              { label: 'a jumped', value: 'nil → q', tone: 'blue' },
            ],
          },
          {
            hint: 'a goes 4 → 2. b was on nil, so it jumps to Ana’s start, 6.',
            ...stand('2', '6', ['4', '5', '3']),
            edges: [{ from: '4', to: '2', tone: 'blue', style: 'bold' }],
            board: [
              { label: 'turn', value: '5' },
              { label: 'a, b', value: '2, 6' },
              { label: 'b jumped', value: 'nil → p', tone: 'purple' },
            ],
          },
          {
            hint: 'a goes 2 → 5 and b goes 6 → 5. Same branch: a == b, stop. The answer is 5!',
            ...stand('5', '5', ['4', '2', '6', '3']),
            edges: [
              { from: '2', to: '5', tone: 'blue', style: 'bold' },
              { from: '6', to: '5', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'turn', value: '6' },
              { label: 'a, b', value: '5, 5', tone: 'pink' },
              { label: 'answer', value: '5', tone: 'pink' },
            ],
            say: { text: 'same distance walked → same branch', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Both pointers land on 5',
      tone: 'pink',
      body: [
        'Line up where a and b stood after each turn. They differ for six columns and match only at the end, on [[pink|5]].',
        'Branch 5 is the lowest one on both climbs, so lowestCommonAncestor(6, 4) returns 5.',
      ],
      note: 'Column 0 is the start; columns 1–6 are the six turns of the loop.',
      scene: {
        kind: 'array',
        headline: 'Where each pointer stood, turn by turn',
        rows: [
          { label: 'a', values: [6, 5, 3, 'nil', 4, 2, 5] },
          { label: 'b', values: [4, 2, 5, 3, 'nil', 6, 5] },
        ],
        frames: [
          {
            hint: 'a jumps to q after its nil (turn 4); b jumps to p after its nil (turn 5).',
            marks: [
              { row: 0, from: 3, tone: 'faint', style: 'fill' },
              { row: 1, from: 4, tone: 'faint', style: 'fill' },
              { row: 0, from: 6, tone: 'pink', style: 'ring' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            links: [{ from: [0, 6], to: [1, 6], tone: 'pink', label: 'a == b' }],
            board: [
              { label: 'turns', value: '6' },
              { label: 'LCA', value: '5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'why-equal',
      label: 'Why they meet',
      title: 'Both walk exactly six moves',
      tone: 'purple',
      body: [
        'Count the moves. a: three up to nil (6 → 5 → 3 → nil), one jump to 4, two up to 5. b: four up to nil, one jump to 6, one up to 5.',
        'Both walked [[pink|6]] moves. Swapping routes evens out the head start, so the first branch they share is where they meet.',
      ],
      note: 'If they were never on the same climb, both would reach nil together and the loop would stop on nil. In one tree that cannot happen.',
      scene: {
        kind: 'cards',
        headline: 'Moves until the pointers meet',
        cards: [
          {
            title: 'a (from 6)',
            lines: ['up to nil: 3', 'jump to q: 1', 'up to 5: 2'],
            value: '6',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'b (from 4)',
            lines: ['up to nil: 4', 'jump to p: 1', 'up to 5: 1'],
            value: '6',
            tone: 'purple',
            icon: 'person',
          },
        ],
        footer: 'Equal totals: they arrive at 5 on the same turn.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Two pointers, one loop. Each turn both move: up to the parent, or from nil over to the other start. When they stand on the same node, that node is the answer.',
      ],
      note: 'This is the same trick as finding where two linked lists join.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal    int\n\tLeft   *Node\n\tRight  *Node\n\tParent *Node\n}\n\nfunc lowestCommonAncestor(p *Node, q *Node) *Node {\n\ta, b := p, q\n\tfor a != b {\n\t\tif a == nil {\n\t\t\ta = q\n\t\t} else {\n\t\t\ta = a.Parent\n\t\t}\n\t\tif b == nil {\n\t\t\tb = p\n\t\t} else {\n\t\t\tb = b.Parent\n\t\t}\n\t}\n\treturn a\n}\n',
        notes: [
          {
            match: 'a, b := p, q',
            note: 'Ana at 6, Ben at 4',
            tone: 'orange',
            role: 'setup',
            why: 'Two climbers and no notebook: two pointers are all the memory used.',
          },
          {
            match: 'for a != b {',
            note: 'keep stepping until they meet',
            tone: 'green',
            role: 'loop',
            why: 'After swapping routes both have walked the same distance, so they land on the meeting branch together.',
          },
          {
            match: 'if a == nil {',
            note: 'a ran off the top?',
            tone: 'blue',
            role: 'branch',
            why: "Climbing past the top means a's own route is done.",
          },
          {
            match: 'a = q',
            note: 'a ran off the top: jump to Ben’s start',
            tone: 'blue',
            role: 'move',
            why: "Walking Ben's route next makes a's total exactly as long as b's.",
          },
          {
            match: 'a = a.Parent',
            note: 'otherwise climb one branch',
            tone: 'blue',
            role: 'move',
            why: 'Each branch only knows its parent, so climbing is the only way to move.',
          },
          {
            match: 'if b == nil {',
            note: 'b ran off the top?',
            tone: 'purple',
            role: 'branch',
            why: "Ben's longer climb ends one turn later than Ana's.",
          },
          {
            match: 'b = p',
            note: 'b ran off the top: jump to Ana’s start',
            tone: 'purple',
            role: 'move',
            why: "Ben then walks Ana's route, evening out his head start.",
          },
          {
            match: 'b = b.Parent',
            note: 'b climbs one branch',
            tone: 'purple',
            role: 'move',
            why: 'One step per turn, same as a, so the distances stay matched.',
          },
          {
            match: 'return a',
            note: 'they met on 5',
            tone: 'pink',
            role: 'result',
            why: 'The first branch both stand on is the lowest one on both climbs.',
          },
        ],
        cost: {
          time: 'each pointer walks at most two climbs → O(h)',
          space: 'just two pointers → O(1)',
        },
      },
    },
  ],
};

export default spec;
