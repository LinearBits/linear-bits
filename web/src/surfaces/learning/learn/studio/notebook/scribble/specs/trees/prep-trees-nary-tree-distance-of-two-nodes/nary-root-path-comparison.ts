import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): the n-ary tree 1 → (2, 3, 4), 2 → (5, 6), 4 → (7), 7 → (8);
 * a = 6, b = 8 → 5.
 * Instrumented variant (children left to right):
 *   path to 6: push 1 [1] · push 2 [1 2] · push 5 [1 2 5] · pop 5 [1 2] · push 6 [1 2 6] found
 *   path to 8: push 1 · push 2 · push 5 · pop 5 · push 6 · pop 6 · pop 2 [1] · push 3 · pop 3 [1]
 *              · push 4 [1 4] · push 7 [1 4 7] · push 8 [1 4 7 8] found
 *   compare: index 0 1 = 1 → shared 1 · index 1 2 ≠ 4 → stop
 *   return 3 + 4 − 2 × 1 = 5
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 20, y: 36 },
    { id: '3', x: 50, y: 36 },
    { id: '4', x: 80, y: 36 },
    { id: '5', x: 8, y: 68 },
    { id: '6', x: 32, y: 68 },
    { id: '7', x: 80, y: 68 },
    { id: '8', x: 80, y: 94 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '5' },
    { from: '2', to: '6' },
    { from: '4', to: '7' },
    { from: '7', to: '8' },
  ],
};

const PARENT: Record<string, string> = {
  '2': '1',
  '3': '1',
  '4': '1',
  '5': '2',
  '6': '2',
  '7': '4',
  '8': '7',
};

/**
 * One moment of the route search: rooms on the route in the friend's tone (the newest
 * one current), rooms tried and dropped dim, the route's ladders bold.
 */
function route(
  path: string[],
  dropped: string[],
  tone: 'blue' | 'purple',
  found = false,
): Pick<GraphFrame, 'nodes' | 'tones' | 'edges'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const edges: NonNullable<GraphFrame['edges']> = [];
  for (const id of dropped) nodes[id] = 'dim';
  path.forEach((id, i) => {
    nodes[id] = i === path.length - 1 ? (found ? 'done' : 'current') : 'visited';
    tones[id] = tone;
    const parent = PARENT[id];
    if (i > 0 && parent) edges.push({ from: parent, to: id, tone, style: 'bold' });
  });
  return { nodes, tones, edges };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-distance-of-two-nodes',
  solution: {
    approachId: 'nary-root-path-comparison',
    label: 'N-ary root-path comparison',
    file: 'variants/nary-root-path-comparison.go',
  },
  title: 'N-ary Tree Distance by route compare',
  kicker: 'Write the route from the top to each friend, then cross off the shared start',
  steps: [
    {
      id: 'story',
      label: 'The tree house',
      title: 'How many ladders from Ana to Ben?',
      tone: 'teal',
      body: [
        'A tree house has 8 rooms joined by ladders. Room 1 is on top, and a room can have **any number** of rooms below it, not just two.',
        'Ana sits in room [[blue|6]] and Ben in room [[purple|8]]. Every room has a different number. How many ladders must Ana climb to reach Ben?',
      ],
      note: 'We count ladders (edges), not rooms.',
      scene: {
        kind: 'story',
        headline: 'Tree 1 → (2, 3, 4), 2 → (5, 6), 4 → 7 → 8',
        props: [
          { icon: 'house', label: 'Tree house', sub: '8 rooms', tone: 'teal', badge: '8' },
          { icon: 'person', label: 'Ana in room 6', sub: 'that is a', tone: 'blue' },
          { icon: 'person', label: 'Ben in room 8', sub: 'that is b', tone: 'purple' },
        ],
        arrows: [{ from: 1, to: 2, label: '? ladders', tone: 'faint', dashed: true }],
        footer: 'This time: write down each friend’s route from the top.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Find the fork, or compare two routes?',
      tone: 'pink',
      body: [
        'The main way first finds the fork room (the lowest common ancestor), then counts levels down from it to each friend.',
        'This way [[pink|writes down the whole route]] from room 1 to Ana and from room 1 to Ben, then compares the two lists. Where they stop matching, the fork is already behind us.',
      ],
      note: 'Both ways look at each room a few times at most: O(n). This one holds two routes, each no longer than the tree is tall: O(h).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the ladders',
        cards: [
          {
            title: 'Fork + levels',
            lines: ['find the fork room', 'count levels down to each', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Route compare',
            lines: [
              'write both routes from top',
              'cross off the shared start',
              'count the rooms left',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the route compare.',
      },
    },
    {
      id: 'two-routes',
      label: 'Two routes',
      title: 'Both routes start at the top',
      tone: 'orange',
      body: [
        'Ana’s route from the top is [[blue|1, 2, 6]]. Ben’s is [[purple|1, 4, 7, 8]]. Every route starts in room 1.',
        'The rooms both routes share come first. The [[pink|last shared room]] is the fork. Everything after it is a ladder Ana or Ben must climb.',
      ],
      note: 'Each room after the fork on a route is reached by exactly one ladder.',
      scene: {
        ...tree,
        headline: 'Route to Ana and route to Ben',
        frames: [
          {
            hint: 'Ana’s route from the top: 1 → 2 → 6. Ben’s: 1 → 4 → 7 → 8.',
            nodes: {
              '1': 'current',
              '2': 'visited',
              '6': 'done',
              '4': 'visited',
              '7': 'visited',
              '8': 'done',
            },
            tones: {
              '1': 'pink',
              '2': 'blue',
              '6': 'blue',
              '4': 'purple',
              '7': 'purple',
              '8': 'purple',
            },
            edges: [
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '2', to: '6', tone: 'blue', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
              { from: '4', to: '7', tone: 'purple', style: 'bold' },
              { from: '7', to: '8', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'to Ana', value: '1 2 6', tone: 'blue' },
              { label: 'to Ben', value: '1 4 7 8', tone: 'purple' },
            ],
          },
          {
            hint: 'Only room 1 is on both. Drop it: 2 rooms left for Ana, 3 for Ben.',
            nodes: {
              '1': 'current',
              '2': 'visited',
              '6': 'done',
              '4': 'visited',
              '7': 'visited',
              '8': 'done',
              '3': 'dim',
              '5': 'dim',
            },
            tones: {
              '1': 'pink',
              '2': 'blue',
              '6': 'blue',
              '4': 'purple',
              '7': 'purple',
              '8': 'purple',
            },
            tags: { '1': 'both' },
            edges: [
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '2', to: '6', tone: 'blue', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
              { from: '4', to: '7', tone: 'purple', style: 'bold' },
              { from: '7', to: '8', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'shared', value: '1 room', tone: 'pink' },
              { label: 'left', value: '2 + 3' },
            ],
            say: { text: 'rooms left after the shared start = ladders', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'route-to-ana',
      label: 'Route to Ana',
      title: 'Search for Ana, writing the route',
      tone: 'blue',
      body: [
        'Start in room 1 and write it on the route. Then try each room below, left to right. Step into a room: write it. Not the friend and nothing below? [[red|Rub it out]] and step back.',
        'When the friend is found, the route on paper is exactly the way down from the top.',
      ],
      note: 'The strip is the route on paper: it only ever grows at the end or loses its last room.',
      scene: {
        ...tree,
        headline: 'Looking for Ana (room 6)',
        frames: [
          {
            hint: 'Step into room 1, the top. Write it. It is not Ana, so try the rooms below it.',
            ...route(['1'], [], 'blue'),
            strip: { label: 'route', items: ['1'] },
            board: [{ label: 'looking for', value: '6', tone: 'blue' }],
          },
          {
            hint: 'First room below 1 is room 2. Write it. Not Ana: try below 2.',
            ...route(['1', '2'], [], 'blue'),
            strip: { label: 'route', items: ['1', '2'] },
            board: [{ label: 'looking for', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Room 5: write it. Not Ana, and nothing below it.',
            ...route(['1', '2', '5'], [], 'blue'),
            strip: { label: 'route', items: ['1', '2', '5'] },
            board: [{ label: 'looking for', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Dead end: rub 5 off the route and step back up to room 2.',
            ...route(['1', '2'], ['5'], 'blue'),
            strip: { label: 'route', items: ['1', '2'] },
            board: [
              { label: 'looking for', value: '6', tone: 'blue' },
              { label: 'rubbed out', value: '5', tone: 'red' },
            ],
          },
          {
            hint: 'Next room below 2 is room 6. Write it. It is Ana! Stop: the route is 1, 2, 6.',
            ...route(['1', '2', '6'], ['5'], 'blue', true),
            strip: { label: 'route', items: ['1', '2', '6'] },
            board: [
              { label: 'found', value: 'Ana', tone: 'blue' },
              { label: 'route', value: '3 rooms', tone: 'blue' },
            ],
            say: { text: 'route to Ana: 1 → 2 → 6', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'route-to-ben',
      label: 'Route to Ben',
      title: 'Search for Ben the same way',
      tone: 'purple',
      body: [
        'A fresh route, the same search. This time rooms 2, 5, 6 and 3 all turn out to be [[red|dead ends]] and get rubbed out again.',
        'Then the search goes into room 4 and keeps going down until it reaches [[purple|Ben]].',
      ],
      note: 'Room 6 is Ana, but now we are looking for Ben, so 6 is just another dead end.',
      scene: {
        ...tree,
        headline: 'Looking for Ben (room 8)',
        frames: [
          {
            hint: 'New route. Step into room 1 and write it. Not Ben.',
            ...route(['1'], [], 'purple'),
            strip: { label: 'route', items: ['1'] },
            board: [{ label: 'looking for', value: '8', tone: 'purple' }],
          },
          {
            hint: 'Room 2 first: write it. Not Ben, so try below 2.',
            ...route(['1', '2'], [], 'purple'),
            strip: { label: 'route', items: ['1', '2'] },
            board: [{ label: 'looking for', value: '8', tone: 'purple' }],
          },
          {
            hint: 'Room 5: written, not Ben, nothing below. Rubbed out again.',
            ...route(['1', '2'], ['5'], 'purple'),
            strip: { label: 'route', items: ['1', '2'] },
            board: [
              { label: 'looking for', value: '8', tone: 'purple' },
              { label: 'rubbed out', value: '5', tone: 'red' },
            ],
          },
          {
            hint: 'Room 6: written, not Ben, nothing below. Rubbed out too.',
            ...route(['1', '2'], ['5', '6'], 'purple'),
            strip: { label: 'route', items: ['1', '2'] },
            board: [
              { label: 'looking for', value: '8', tone: 'purple' },
              { label: 'rubbed out', value: '6', tone: 'red' },
            ],
          },
          {
            hint: 'Every room below 2 failed. Rub out 2 and step back to room 1.',
            ...route(['1'], ['5', '6', '2'], 'purple'),
            strip: { label: 'route', items: ['1'] },
            board: [
              { label: 'looking for', value: '8', tone: 'purple' },
              { label: 'rubbed out', value: '2', tone: 'red' },
            ],
          },
          {
            hint: 'Room 3: written, not Ben, nothing below. Rubbed out.',
            ...route(['1'], ['5', '6', '2', '3'], 'purple'),
            strip: { label: 'route', items: ['1'] },
            board: [
              { label: 'looking for', value: '8', tone: 'purple' },
              { label: 'rubbed out', value: '3', tone: 'red' },
            ],
          },
          {
            hint: 'Room 4: write it. Not Ben, but it has a room below.',
            ...route(['1', '4'], ['5', '6', '2', '3'], 'purple'),
            strip: { label: 'route', items: ['1', '4'] },
            board: [{ label: 'looking for', value: '8', tone: 'purple' }],
          },
          {
            hint: 'Room 7: write it. Not Ben either. Go below 7.',
            ...route(['1', '4', '7'], ['5', '6', '2', '3'], 'purple'),
            strip: { label: 'route', items: ['1', '4', '7'] },
            board: [{ label: 'looking for', value: '8', tone: 'purple' }],
          },
          {
            hint: 'Room 8: write it. It is Ben! Stop: the route is 1, 4, 7, 8.',
            ...route(['1', '4', '7', '8'], ['5', '6', '2', '3'], 'purple', true),
            strip: { label: 'route', items: ['1', '4', '7', '8'] },
            board: [
              { label: 'found', value: 'Ben', tone: 'purple' },
              { label: 'route', value: '4 rooms', tone: 'purple' },
            ],
            say: { text: 'route to Ben: 1 → 4 → 7 → 8', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'compare',
      label: 'Compare routes',
      title: 'Cross off the shared start',
      tone: 'green',
      body: [
        'Lay the two routes side by side and read them together from the left. While both say the [[pink|same room]], count it as shared.',
        'At the first difference, stop. Then the ladders = (rooms in both routes) − 2 × shared.',
      ],
      note: 'Why 2 ×? The shared rooms sit on both routes, so they are taken away from each one.',
      scene: {
        kind: 'array',
        headline: 'firstPath and secondPath',
        rows: [
          { label: 'to Ana', values: [1, 2, 6] },
          { label: 'to Ben', values: [1, 4, 7, 8] },
        ],
        frames: [
          {
            hint: 'Two routes: 3 rooms to Ana, 4 rooms to Ben. shared starts at 0.',
            pointers: [
              { row: 0, at: 0, label: 'shared', tone: 'pink' },
              { row: 1, at: 0, label: 'shared', tone: 'pink' },
            ],
            board: [{ label: 'shared', value: '0' }],
          },
          {
            hint: 'Spot 0: room 1 and room 1. The same room, so shared becomes 1.',
            pointers: [
              { row: 0, at: 0, label: 'shared', tone: 'pink' },
              { row: 1, at: 0, label: 'shared', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'pink' }],
            board: [{ label: 'shared', value: '0 → 1', tone: 'pink' }],
          },
          {
            hint: 'Spot 1: room 2 and room 4. Different, so the shared start is over.',
            pointers: [
              { row: 0, at: 1, label: 'shared', tone: 'pink' },
              { row: 1, at: 1, label: 'shared', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'shared', value: '1' }],
            say: { text: '2 ≠ 4 → stop', tone: 'red' },
          },
          {
            hint: 'Cross off room 1 on both routes. 2 rooms left for Ana and 3 for Ben: 5 ladders.',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, to: 3, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'shared', value: '1' },
              { label: 'ladders', value: '3 + 4 − 2 × 1 = 5', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Ana to Ben: 5 ladders',
      tone: 'pink',
      body: [
        'After the shared room 1, Ana’s route has [[blue|2]] rooms left and Ben’s has [[purple|3]]. Each one is a ladder: [[pink|2 + 3 = 5]].',
        'Ana climbs up her own route to room 1, then down Ben’s route to him.',
      ],
      note: 'If Ana’s room were on Ben’s route, her whole route would be shared, and only Ben’s extra rooms would count.',
      scene: {
        ...tree,
        headline: '6 → 2 → 1 → 4 → 7 → 8',
        frames: [
          {
            hint: 'Two ladders up from Ana to room 1, three ladders down to Ben: 5 in all.',
            nodes: {
              '6': 'done',
              '2': 'done',
              '1': 'done',
              '4': 'done',
              '7': 'done',
              '8': 'done',
              '3': 'dim',
              '5': 'dim',
            },
            tones: {
              '6': 'blue',
              '2': 'blue',
              '1': 'pink',
              '4': 'purple',
              '7': 'purple',
              '8': 'purple',
            },
            edges: [
              { from: '2', to: '6', tone: 'blue', style: 'bold' },
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
              { from: '4', to: '7', tone: 'purple', style: 'bold' },
              { from: '7', to: '8', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'routes', value: '3 + 4 rooms' },
              { label: 'shared', value: '1 room', tone: 'pink' },
              { label: 'distance', value: '5', tone: 'pink' },
            ],
            say: { text: 'distance(6, 8) = 3 + 4 − 2 × 1 = 5', tone: 'pink' },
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
        'findNaryPath writes the route as it searches and rubs out dead ends. The main function runs it twice, counts the shared start, and does the subtraction.',
      ],
      note: 'The routes hold room pointers, so “same room” means the very same room, not just the same number.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc findDistanceOfTwoNodes(root *NaryNode, a *NaryNode, b *NaryNode) int {\n\tfirstPath := make([]*NaryNode, 0)\n\tsecondPath := make([]*NaryNode, 0)\n\tfindNaryPath(root, a, &firstPath)\n\tfindNaryPath(root, b, &secondPath)\n\tshared := 0\n\tfor shared < len(firstPath) && shared < len(secondPath) && firstPath[shared] == secondPath[shared] {\n\t\tshared++\n\t}\n\treturn len(firstPath) + len(secondPath) - 2*shared\n}\n\nfunc findNaryPath(root *NaryNode, target *NaryNode, path *[]*NaryNode) bool {\n\tif root == nil {\n\t\treturn false\n\t}\n\t*path = append(*path, root)\n\tif root == target {\n\t\treturn true\n\t}\n\tfor _, child := range root.Children {\n\t\tif findNaryPath(child, target, path) {\n\t\t\treturn true\n\t\t}\n\t}\n\t*path = (*path)[:len(*path)-1]\n\treturn false\n}\n',
        notes: [
          {
            match: 'firstPath := make([]*NaryNode, 0)',
            note: 'Ana’s route on paper, empty',
            tone: 'blue',
            role: 'setup',
            why: 'Writing whole routes replaces the main way’s fork search.',
          },
          {
            match: 'secondPath := make([]*NaryNode, 0)',
            note: 'Ben’s route on paper, empty',
            tone: 'purple',
            role: 'setup',
            why: 'Two routes of at most h rooms each: O(h) memory.',
          },
          {
            match: 'findNaryPath(root, a, &firstPath)',
            note: 'search for Ana: route 1, 2, 6',
            tone: 'blue',
            role: 'recurse',
            why: 'The list is passed by pointer so the search can grow and shrink it in place.',
          },
          {
            match: 'findNaryPath(root, b, &secondPath)',
            note: 'search for Ben: route 1, 4, 7, 8',
            tone: 'purple',
            role: 'recurse',
            why: 'A second search from the top; rooms 2, 5, 6, 3 are dead ends this time.',
          },
          {
            match: 'shared := 0',
            note: 'rooms both routes share',
            tone: 'pink',
            role: 'setup',
            why: 'Both routes start in room 1, so the shared part is a starting run.',
          },
          {
            match:
              'for shared < len(firstPath) && shared < len(secondPath) && firstPath[shared] == secondPath[shared] {',
            note: 'same room on both? one more shared',
            tone: 'pink',
            role: 'loop',
            why: 'The length checks stop it if one route is the start of the other.',
          },
          {
            match: 'shared++',
            note: 'count it',
            tone: 'pink',
            role: 'update',
            why: 'Only room 1 matches, so shared ends at 1.',
          },
          {
            match: 'return len(firstPath) + len(secondPath) - 2*shared',
            note: '3 + 4 − 2 × 1 = 5',
            tone: 'green',
            role: 'result',
            why: 'Each room after the fork is one ladder; shared rooms sit on both routes, so they go twice.',
          },
          {
            match: 'if root == nil {',
            note: 'no room here',
            tone: 'yellow',
            role: 'guard',
            why: 'Guards an empty tree; children in the list are never nil.',
          },
          {
            match: 'return false',
            note: 'not found',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing is written for an empty spot.',
          },
          {
            match: '*path = append(*path, root)',
            note: 'step in: write this room',
            tone: 'orange',
            role: 'push',
            why: 'Writing before searching below keeps the route running from the top to where we stand.',
          },
          {
            match: 'if root == target {',
            note: 'found the friend: keep the route',
            tone: 'green',
            role: 'compare',
            why: 'Compared as pointers: the very same room.',
          },
          {
            match: 'return true',
            note: 'route complete',
            tone: 'green',
            role: 'result',
            why: 'true makes every caller keep its room on the route.',
          },
          {
            match: 'for _, child := range root.Children {',
            note: 'every room below, left to right',
            tone: 'orange',
            role: 'loop',
            why: 'A room can have any number of rooms below, so each one is tried in turn.',
          },
          {
            match: 'if findNaryPath(child, target, path) {',
            note: 'try each room below, left to right',
            tone: 'orange',
            role: 'recurse',
            why: 'The first child that finds the friend ends the loop; later children are skipped.',
          },
          {
            match: 'return true',
            note: 'found below: keep me',
            tone: 'orange',
            role: 'result',
            why: 'This room is on the way to the friend.',
          },
          {
            match: '*path = (*path)[:len(*path)-1]',
            note: 'dead end: rub out this room',
            tone: 'red',
            role: 'pop',
            why: 'Nothing below here holds the friend, so this room is not on the route.',
          },
          {
            match: 'return false',
            note: 'tell the parent: not here',
            tone: 'red',
            role: 'result',
            why: 'The parent moves on to its next child.',
          },
        ],
        cost: {
          time: 'each search visits a room at most once → O(n)',
          space: 'two routes + the recursion, each ≤ height → O(h)',
        },
      },
    },
  ],
};

export default spec;
