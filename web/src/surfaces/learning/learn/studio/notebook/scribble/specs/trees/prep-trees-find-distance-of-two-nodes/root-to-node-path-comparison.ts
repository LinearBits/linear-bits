import type { GraphFrame, GraphScene, ScribbleSpec, SpecTone } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p = 5, q = 0 → 3 (same as the reference).
 *   3 on top; 5 and 1 under it; 6, 2 under 5; 0, 8 under 1; 7, 4 under 2.
 * Instrumented Go (root-to-node-path-comparison.go):
 *   route to p: push 3 [3], push 5 [3 5] → found
 *   route to q: push 3 [3], push 5 [3 5], push 6 [3 5 6], pop 6 [3 5], push 2 [3 5 2],
 *               push 7 [3 5 2 7], pop 7, push 4 [3 5 2 4], pop 4, pop 2, pop 5 [3],
 *               push 1 [3 1], push 0 [3 1 0] → found
 *   compare: spot 0 both 3 → shared 1; spot 1: 5 vs 1 → stop
 *   2 + 3 − 2·1 = 3
 * Second case p = 5, q = 4: routes [3 5] and [3 5 2 4], shared 2 (P's route runs out) → 2 + 4 − 4 = 2.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 4 },
    { id: '5', x: 26, y: 32 },
    { id: '1', x: 74, y: 32 },
    { id: '6', x: 10, y: 62 },
    { id: '2', x: 38, y: 62 },
    { id: '0', x: 62, y: 62 },
    { id: '8', x: 90, y: 62 },
    { id: '7', x: 28, y: 94 },
    { id: '4', x: 48, y: 94 },
  ],
  edges: [
    { from: '3', to: '5' },
    { from: '3', to: '1' },
    { from: '5', to: '6' },
    { from: '5', to: '2' },
    { from: '1', to: '0' },
    { from: '1', to: '8' },
    { from: '2', to: '7' },
    { from: '2', to: '4' },
  ],
};

type Edge = NonNullable<GraphFrame['edges']>[number];
const bold = (from: string, to: string, tone: Edge['tone']): Edge => ({
  from,
  to,
  tone,
  style: 'bold',
});

/** The route so far (bold, its last room ringed) and the rooms already rubbed out (dim). */
function route(
  path: string[],
  rubbed: string[],
  tone: SpecTone,
): Pick<GraphFrame, 'nodes' | 'tones' | 'edges' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of rubbed) {
    nodes[id] = 'dim';
    tones[id] = 'red';
  }
  path.forEach((id, i) => {
    nodes[id] = i === path.length - 1 ? 'current' : 'visited';
    tones[id] = tone;
  });
  const edges = path.slice(1).map((id, i) => bold(path[i]!, id, tone));
  return { nodes, tones, edges, strip: { label: 'path', items: path } };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-find-distance-of-two-nodes',
  solution: {
    approachId: 'root-to-node-path-comparison',
    label: 'Root-to-node path comparison',
    file: 'variants/root-to-node-path-comparison.go',
  },
  title: 'Distance by comparing two routes',
  kicker: 'Write down each friend’s route from the top, then cut off the shared start',
  steps: [
    {
      id: 'story',
      label: 'Ladders apart',
      title: 'How many ladders between two rooms?',
      tone: 'teal',
      body: [
        'A treehouse of rooms joined by ladders. Room [[teal|3]] is on top. Friend P lives in room [[blue|5]], friend Q in room [[pink|0]].',
        'How many ladders does P climb to reach Q? Each ladder is one **edge**, and the path can only go along ladders.',
      ],
      note: 'Every room has a different number, so “room 5” means exactly one room. Here the answer is 3: 5 → 3 → 1 → 0.',
      scene: {
        kind: 'story',
        headline: 'Count the ladders from P to Q',
        props: [
          { icon: 'tree', label: 'Treehouse', sub: '9 rooms, ladders', tone: 'teal', badge: '9' },
          { icon: 'person', label: 'P in room 5', sub: 'starts here', tone: 'blue' },
          { icon: 'person', label: 'Q in room 0', sub: 'wants a visit', tone: 'pink' },
        ],
        arrows: [{ from: 1, to: 2, label: 'ladders?', tone: 'faint', dashed: true }],
        footer: 'This time: write down each friend’s route from the top.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Find the fork, or compare two routes?',
      tone: 'pink',
      body: [
        'The main way asks every side “did you see a friend?” to find the fork room (the LCA), then counts ladders down from that fork to each friend.',
        'This way writes down each friend’s **route from the top** as a list of rooms. Both routes start the same; where they [[orange|split]] is the fork. Still O(n) time, plus two route lists of at most h rooms each.',
      ],
      note: 'Same treehouse, same answer: 3 ladders.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to measure P to Q',
        cards: [
          {
            title: 'Fork + depths',
            lines: ['find the fork (LCA)', 'count down to P and Q', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Compare routes',
            lines: ['route from the top to P', 'route from the top to Q', 'drop the shared start'],
            value: 'O(n)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the two routes.',
      },
    },
    {
      id: 'two-routes',
      label: 'Two routes',
      title: 'Both routes start at the top',
      tone: 'orange',
      body: [
        'From the top, P’s route is 3, 5 and Q’s route is 3, 1, 0. They share the start [[orange|3]], then go different ways. The last shared room is the fork.',
        'Each room **after** the shared start is one more ladder away from the fork. P’s route has 1 such room, Q’s has 2.',
      ],
      note: 'Rooms after the split: 1 + 2 = 3 ladders.',
      scene: {
        ...tree,
        headline: 'Route to P in blue, route to Q in pink',
        frames: [
          {
            hint: 'Route to P: 3 → 5. Route to Q: 3 → 1 → 0.',
            nodes: { '3': 'visited', '5': 'current', '1': 'visited', '0': 'current' },
            tones: { '3': 'orange', '5': 'blue', '1': 'pink', '0': 'pink' },
            edges: [bold('3', '5', 'blue'), bold('3', '1', 'pink'), bold('1', '0', 'pink')],
            board: [
              { label: 'to P', value: '3, 5', tone: 'blue' },
              { label: 'to Q', value: '3, 1, 0', tone: 'pink' },
            ],
          },
          {
            hint: 'Both lists start with 3, then split. 1 room is left on P’s list, 2 on Q’s.',
            nodes: { '3': 'current', '5': 'done', '1': 'done', '0': 'done' },
            tones: { '3': 'orange', '5': 'blue', '1': 'pink', '0': 'pink' },
            tags: { '3': 'fork', '5': '+1', '1': '+1', '0': '+1' },
            edges: [bold('3', '5', 'blue'), bold('3', '1', 'pink'), bold('1', '0', 'pink')],
            board: [
              { label: 'shared', value: '3' },
              { label: 'left over', value: '1 + 2', tone: 'orange' },
            ],
            say: { text: 'each room after the split = one ladder', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'route-p',
      label: 'Route to P',
      title: 'Write the route to P',
      tone: 'blue',
      body: [
        'findNodePath walks down from the top, writing each room on the list as it enters it. Left side first.',
        'Room 5 is P, so the search stops at once: the list is the route.',
      ],
      note: 'The strip is the list, top room first.',
      scene: {
        ...tree,
        headline: 'Looking for P (room 5)',
        frames: [
          {
            hint: 'Enter 3 and write it down. Not P, so try its left side.',
            ...route(['3'], [], 'blue'),
            board: [{ label: 'looking for', value: 'P = 5', tone: 'blue' }],
          },
          {
            hint: 'Enter 5 and write it down. It is P! The route to P is 3, 5.',
            ...route(['3', '5'], [], 'blue'),
            board: [
              { label: 'looking for', value: 'P = 5', tone: 'blue' },
              { label: 'found', value: 'yes', tone: 'green' },
            ],
            say: { text: 'route to P: 3, 5', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'route-q',
      label: 'Route to Q',
      title: 'Route to Q, rubbing out dead ends',
      tone: 'purple',
      body: [
        'Same walk, looking for Q. When a room and everything below it hold no Q, it is [[red|rubbed off]] the end of the list on the way back.',
        'So the list always holds exactly the rooms from the top to where we stand.',
      ],
      note: 'Left side first, so all of 5’s side is searched before turning right.',
      scene: {
        ...tree,
        headline: 'Looking for Q (room 0)',
        frames: [
          {
            hint: 'Enter 3 and write it down. Not Q: try the left side.',
            ...route(['3'], [], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Enter 5, write it down. Not Q: try its left side.',
            ...route(['3', '5'], [], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Enter 6, write it down. Not Q, and nothing below it: a dead end.',
            ...route(['3', '5', '6'], [], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Rub 6 off the list. Back at 5, try its right side: enter 2.',
            ...route(['3', '5', '2'], ['6'], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Enter 7, write it down. Not Q, nothing below: another dead end.',
            ...route(['3', '5', '2', '7'], ['6'], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Rub 7 off and try 2’s right side: enter 4. Not Q, nothing below either.',
            ...route(['3', '5', '2', '4'], ['6', '7'], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Rub off 4, then 2, then 5: no Q anywhere on 5’s side. Only 3 is left.',
            ...route(['3'], ['6', '7', '4', '2', '5'], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Now 3’s right side: enter 1 and write it down. Not Q: try its left.',
            ...route(['3', '1'], ['6', '7', '4', '2', '5'], 'pink'),
            board: [{ label: 'looking for', value: 'Q = 0', tone: 'pink' }],
          },
          {
            hint: 'Enter 0, write it down. It is Q! The route to Q is 3, 1, 0.',
            ...route(['3', '1', '0'], ['6', '7', '4', '2', '5'], 'pink'),
            board: [
              { label: 'looking for', value: 'Q = 0', tone: 'pink' },
              { label: 'found', value: 'yes', tone: 'green' },
            ],
            say: { text: 'route to Q: 3, 1, 0', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'compare',
      label: 'Line them up',
      title: 'Count the rooms both routes share',
      tone: 'orange',
      body: [
        'Put the two lists side by side and walk along them from the top. Same room at the same spot? [[orange|shared]] goes up by one. The first difference ends the walk.',
      ],
      note: 'Rooms are compared as rooms (pointers), not just by their numbers.',
      scene: {
        kind: 'array',
        headline: 'The two routes, top room first',
        rows: [
          { label: 'to P', values: [3, 5] },
          { label: 'to Q', values: [3, 1, 0] },
        ],
        frames: [
          {
            hint: 'Start with shared = 0, at spot 0 of both lists.',
            pointers: [{ row: 1, at: 0, label: 'shared', tone: 'orange' }],
            board: [{ label: 'shared', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Spot 0: room 3 and room 3, the same room. shared = 1.',
            pointers: [{ row: 1, at: 1, label: 'shared', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green', label: 'same' }],
            board: [{ label: 'shared', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Spot 1: room 5 and room 1 differ. The routes split here, so stop.',
            pointers: [{ row: 1, at: 1, label: 'shared', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'shared', value: '1', tone: 'orange' },
              { label: 'fork', value: 'room 3' },
            ],
            say: { text: '5 ≠ 1 → the routes split', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Three ladders',
      title: 'P climbs 3 ladders to Q',
      tone: 'green',
      body: [
        'Both lists contain the shared room 3, so take it away [[orange|twice]]: 2 + 3 − 2 × 1 = 3. What is left is 5 on P’s side and 1, 0 on Q’s side: one ladder each.',
      ],
      note: 'findDistanceOfTwoNodes returns 3: 5 → 3 → 1 → 0.',
      scene: {
        ...tree,
        headline: '5 → 3 → 1 → 0',
        frames: [
          {
            hint: 'Up one ladder from 5 to the fork 3, then down two, 3 → 1 → 0.',
            nodes: { '3': 'current', '5': 'done', '1': 'visited', '0': 'done' },
            tones: { '3': 'orange', '5': 'blue', '1': 'pink', '0': 'pink' },
            tags: { '5': 'P', '3': 'fork', '0': 'Q' },
            edges: [bold('3', '5', 'green'), bold('3', '1', 'green'), bold('1', '0', 'green')],
            board: [
              { label: 'sum', value: '2 + 3 − 2 × 1' },
              { label: 'distance', value: '3', tone: 'green' },
            ],
            say: { text: '3 ladders from P to Q', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'one-above',
      label: 'P above Q',
      title: 'When one route is the start of the other',
      tone: 'yellow',
      body: [
        'Now Q lives in room [[pink|4]], under P. The routes are 3, 5 and 3, 5, 2, 4. All of P’s route is shared, so the walk stops when P’s list **runs out**.',
        'shared = 2, and 2 + 4 − 2 × 2 = 2 ladders: 5 → 2 → 4.',
      ],
      note: 'That is why the loop checks shared < len(firstPath) before comparing.',
      scene: {
        kind: 'array',
        headline: 'p = 5, q = 4',
        rows: [
          { label: 'to P', values: [3, 5] },
          { label: 'to Q', values: [3, 5, 2, 4] },
        ],
        frames: [
          {
            hint: 'Route to P: 3, 5. Route to Q: 3, 5, 2, 4.',
            pointers: [{ row: 0, at: 0, label: 'shared', tone: 'orange' }],
            board: [{ label: 'shared', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Spots 0 and 1 match: rooms 3 and 5. P’s list has no spot 2, so stop.',
            pointers: [{ row: 0, at: 2, label: 'shared', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'shared', value: '2', tone: 'orange' },
              { label: 'fork', value: 'room 5 = P' },
            ],
          },
          {
            hint: 'Left over: nothing on P’s side, 2 and 4 on Q’s side. 2 + 4 − 4 = 2.',
            pointers: [{ row: 0, at: 2, label: 'shared', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'pink', style: 'bracket' },
            ],
            board: [
              { label: 'shared', value: '2', tone: 'orange' },
              { label: 'distance', value: '2', tone: 'green' },
            ],
            say: { text: '0 + 2 = 2 ladders', tone: 'yellow' },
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
        'findNodePath writes the route into a list, rubbing out dead ends on the way back. The main function builds both routes, counts the shared start, and subtracts it twice.',
      ],
      note: 'root == target compares rooms by pointer, so the routes are lists of the very same rooms.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc findDistanceOfTwoNodes(root *TreeNode, p *TreeNode, q *TreeNode) int {\n\tfirstPath := make([]*TreeNode, 0)\n\tsecondPath := make([]*TreeNode, 0)\n\tfindNodePath(root, p, &firstPath)\n\tfindNodePath(root, q, &secondPath)\n\tshared := 0\n\tfor shared < len(firstPath) && shared < len(secondPath) && firstPath[shared] == secondPath[shared] {\n\t\tshared++\n\t}\n\treturn len(firstPath) + len(secondPath) - 2*shared\n}\n\nfunc findNodePath(root *TreeNode, target *TreeNode, path *[]*TreeNode) bool {\n\tif root == nil {\n\t\treturn false\n\t}\n\t*path = append(*path, root)\n\tif root == target {\n\t\treturn true\n\t}\n\tif findNodePath(root.Left, target, path) || findNodePath(root.Right, target, path) {\n\t\treturn true\n\t}\n\t*path = (*path)[:len(*path)-1]\n\treturn false\n}\n',
        notes: [
          {
            match: 'firstPath := make([]*TreeNode, 0)',
            note: 'P’s route list, empty',
            tone: 'blue',
            role: 'setup',
            why: 'Writing the whole route down replaces the main way’s “did you see a friend?” answers.',
          },
          {
            match: 'secondPath := make([]*TreeNode, 0)',
            note: 'Q’s route list, empty',
            tone: 'pink',
            role: 'setup',
            why: 'A second list costs up to h more rooms of memory, the price of comparing routes.',
          },
          {
            match: 'findNodePath(root, p, &firstPath)',
            note: 'route to P: 3, 5',
            tone: 'blue',
            role: 'recurse',
            why: 'The list is passed by pointer so the helper can grow and shrink it in place.',
          },
          {
            match: 'findNodePath(root, q, &secondPath)',
            note: 'route to Q: 3, 1, 0',
            tone: 'pink',
            role: 'recurse',
            why: 'A second full search from the top; together still O(n) time.',
          },
          {
            match: 'shared := 0',
            note: 'rooms both routes share',
            tone: 'orange',
            role: 'setup',
            why: 'Both routes start at the top, so the shared part is always a starting run.',
          },
          {
            match:
              'for shared < len(firstPath) && shared < len(secondPath) && firstPath[shared] == secondPath[shared] {',
            note: 'same room at the same spot? shared++',
            tone: 'orange',
            role: 'loop',
            why: 'The length checks stop the walk when one route runs out, as when Q lives under P.',
          },
          {
            match: 'shared++',
            note: 'one more shared room',
            tone: 'orange',
            role: 'update',
            why: 'Here only room 3 matches, so shared ends at 1.',
          },
          {
            match: 'return len(firstPath) + len(secondPath) - 2*shared',
            note: '2 + 3 − 2 × 1 = 3 ladders',
            tone: 'green',
            role: 'result',
            why: 'Rooms after the fork are one ladder each; the shared start is in both lists, so it goes twice.',
          },
          {
            match: 'if root == nil {',
            note: 'no room here',
            tone: 'yellow',
            role: 'guard',
            why: 'Falling off the tree means the friend is not down this way.',
          },
          {
            match: 'return false',
            note: 'not found this way',
            tone: 'yellow',
            role: 'result',
            why: 'An empty spot never adds anything to the route.',
          },
          {
            match: '*path = append(*path, root)',
            note: 'write this room on the list',
            tone: 'purple',
            role: 'push',
            why: 'The room goes on before searching below, so the list always runs from the top to where we stand.',
          },
          {
            match: 'if root == target {',
            note: 'found the friend: stop',
            tone: 'pink',
            role: 'compare',
            why: 'Rooms are compared as pointers, so the route ends at exactly this room.',
          },
          {
            match: 'return true',
            note: 'the list is the route',
            tone: 'pink',
            role: 'result',
            why: 'Returning true keeps every room on the list as the calls unwind.',
          },
          {
            match:
              'if findNodePath(root.Left, target, path) || findNodePath(root.Right, target, path) {',
            note: 'left side first, then right',
            tone: 'teal',
            role: 'recurse',
            why: '|| skips the right side once the left one finds the friend.',
          },
          {
            match: 'return true',
            note: 'found below: keep me',
            tone: 'teal',
            role: 'result',
            why: 'This room is on the way to the friend, so it stays on the list.',
          },
          {
            match: '*path = (*path)[:len(*path)-1]',
            note: 'dead end: rub this room out',
            tone: 'red',
            role: 'pop',
            why: 'Nothing below here holds the friend, so this room is not part of the route: 6, 7, 4, 2, 5 go.',
          },
          {
            match: 'return false',
            note: 'tell the parent: not here',
            tone: 'red',
            role: 'result',
            why: 'The parent will try its other side next.',
          },
        ],
        cost: {
          time: 'two route searches, each up to n rooms → O(n)',
          space: 'each route holds at most h rooms → O(h)',
        },
      },
    },
  ],
};

export default spec;
