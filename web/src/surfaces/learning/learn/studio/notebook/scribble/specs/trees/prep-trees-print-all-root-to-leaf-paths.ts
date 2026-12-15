import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, 5, 6, 7] → [[1, 2, 5], [1, 3, 6], [1, 3, 7]].
 * (1 on top; 2 and 3 under it; 2 has only a right child 5; 6 and 7 under 3.)
 * Instrumented catalog solution:
 *   enter 1  path [1]
 *   enter 2  path [1 2]
 *     2's left is nil → return
 *   enter 5  path [1 2 5]  leaf → copy, out [[1 2 5]]
 *   leave 5  path [1 2];  leave 2  path [1]
 *   enter 3  path [1 3]
 *   enter 6  path [1 3 6]  leaf → copy, out [[1 2 5] [1 3 6]]
 *   leave 6  path [1 3]
 *   enter 7  path [1 3 7]  leaf → copy, out [[1 2 5] [1 3 6] [1 3 7]]
 *   leave 7, 3, 1  path []
 * Same code saving `path` without the copy (run in Go): [[1 3 7] [1 3 7] [1 3 7]].
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 26, y: 44 },
    { id: '3', x: 74, y: 44 },
    { id: '5', x: 38, y: 84 },
    { id: '6', x: 62, y: 84 },
    { id: '7', x: 88, y: 84 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '5' },
    { from: '3', to: '6' },
    { from: '3', to: '7' },
  ],
};

const EDGES: Record<string, [string, string]> = {
  '2': ['1', '2'],
  '3': ['1', '3'],
  '5': ['2', '5'],
  '6': ['3', '6'],
  '7': ['3', '7'],
};

/** Rooms on the current path yellow (the newest orange), saved dead ends green. */
function trail(
  path: string[],
  saved: string[],
  leaf = false,
): Pick<GraphFrame, 'nodes' | 'tones' | 'edges' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of saved) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  path.forEach((id, i) => {
    const last = i === path.length - 1;
    nodes[id] = last ? 'current' : 'visited';
    tones[id] = last ? (leaf ? 'green' : 'orange') : 'yellow';
  });
  const edges = path.flatMap((id) => {
    const edge = EDGES[id];
    return edge
      ? [{ from: edge[0], to: edge[1], tone: 'orange' as const, style: 'bold' as const }]
      : [];
  });
  return { nodes, tones, edges, strip: { label: 'path', items: path } };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-all-root-to-leaf-paths',
  title: 'How Root-to-Leaf Paths works',
  kicker: 'Explore a cave from the entrance and write down the route to every dead end',
  steps: [
    {
      id: 'story',
      label: 'Cave routes',
      title: 'Write every route to a dead end',
      tone: 'teal',
      body: [
        'A cave starts at room 1. Tunnels lead down to rooms 2 and 3. From 2 one tunnel goes on to 5; from 3, tunnels go to 6 and 7.',
        'A **dead end** is a room with no tunnels onward. For each dead end, write the route from the entrance, room by room. List the routes by their dead ends, [[teal|left to right]].',
      ],
      note: 'An empty cave has no routes at all: the answer is [].',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, -, 5, 6, 7]',
        props: [
          { icon: 'door', label: 'Entrance', sub: 'room 1', tone: 'teal' },
          { icon: 'map', label: 'Cave', sub: '6 rooms', tone: 'orange', badge: '6' },
          { icon: 'scroll', label: 'Routes', sub: 'one per dead end', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'walk in', tone: 'faint' },
          { from: 1, to: 2, label: 'write down', tone: 'faint', dashed: true },
        ],
        footer: 'Here: three dead ends, so three routes.',
      },
    },
    {
      id: 'leaves',
      label: 'Find the dead ends',
      title: 'Which rooms are dead ends?',
      tone: 'blue',
      body: [
        'A room is a dead end (a **leaf**) only when it has no left and no right tunnel. Rooms 5, 6 and 7 are leaves.',
        'Room 2 is [[red|not]] a leaf: it has no left tunnel, but it still has a right one to 5. Its empty left side just leads nowhere.',
      ],
      note: 'The code checks node.Left == nil && node.Right == nil: both sides empty.',
      scene: {
        ...tree,
        headline: 'Green = leaf (no tunnels onward)',
        frames: [
          {
            hint: 'Leaves: 5, 6, 7. Room 2 still has a tunnel to 5, so it is not a leaf.',
            nodes: { '5': 'done', '6': 'done', '7': 'done', '2': 'current' },
            tones: { '5': 'green', '6': 'green', '7': 'green', '2': 'red' },
            tags: { '2': '1 kid' },
          },
        ],
      },
    },
    {
      id: 'one-path',
      label: 'One shared notebook',
      title: 'Push on the way in, pop on the way out',
      tone: 'orange',
      body: [
        'Keep **one** list called path: the rooms from the entrance to where you stand. Entering a room pushes it on the end; leaving pops it off.',
        'Look what happens after dead end 6: pop 6, then push 7. Only the [[orange|last box]] changes, and path is the route to 7.',
      ],
      note: 'One list is reused for every route: no new list per room.',
      scene: {
        kind: 'array',
        headline: 'path, while standing in rooms 6 and 7',
        rows: [{ label: 'path', values: [1, 3, 6] }],
        frames: [
          {
            hint: 'Standing in 6: path is 1, 3, 6. A dead end, so this route is saved.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Leave 6: pop it. path is 1, 3 again, the route back to room 3.',
            values: [[1, 3, '']],
            marks: [{ from: 0, to: 1, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Enter 7: push it. path is 1, 3, 7, another dead end.',
            values: [[1, 3, 7]],
            marks: [
              { from: 0, to: 1, tone: 'yellow', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'same list, one box changed', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'copy',
      label: 'Save a copy',
      title: 'Photocopy the notebook at a dead end',
      tone: 'pink',
      body: [
        'Because path keeps changing, saving **path itself** saves a list that is still being written in. In Go, all three saved routes then share path’s boxes and all end up showing the last route.',
        'So at each dead end the code saves a [[green|copy]]: cp := append([]int(nil), path...).',
      ],
      note: 'We ran the code without the copy: it returned [ [1 3 7] [1 3 7] [1 3 7] ].',
      scene: {
        kind: 'cards',
        headline: 'What goes into out at a dead end?',
        cards: [
          {
            title: 'path itself',
            lines: [
              'saved list keeps changing',
              'later pushes overwrite it',
              'all routes look the same',
            ],
            value: '137 ×3',
            tone: 'red',
            icon: 'book',
          },
          {
            title: 'a copy of path',
            lines: ['frozen at the dead end', 'path is free to change', 'every route stays right'],
            value: '125 136 137',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Copying costs one box per room on the route.',
      },
    },
    {
      id: 'walk',
      label: 'Explore the cave',
      title: 'Walk in, save at dead ends, walk out',
      tone: 'green',
      body: [
        'Enter a room: push it. A dead end? Save a copy of path. Otherwise explore the **left** tunnel, then the **right**. Either way, pop the room before going back.',
      ],
      note: 'Orange line = the route in path right now. Green rooms = routes already saved.',
      scene: {
        ...tree,
        headline: 'The path strip is the route so far',
        frames: [
          {
            hint: 'Start outside the cave: path is empty, nothing saved.',
            ...trail([], []),
            board: [{ label: 'saved', value: '0' }],
          },
          {
            hint: 'Enter room 1: push it. It has tunnels, so explore left first.',
            ...trail(['1'], []),
            board: [{ label: 'saved', value: '0' }],
          },
          {
            hint: 'Enter room 2: push it. Its left tunnel is nil, so that call returns at once.',
            ...trail(['1', '2'], []),
            board: [
              { label: '2.Left', value: 'nil → return' },
              { label: 'saved', value: '0' },
            ],
          },
          {
            hint: 'Right tunnel: enter 5 and push it. A dead end: save a copy of 1, 2, 5.',
            ...trail(['1', '2', '5'], [], true),
            board: [
              { label: 'copy', value: '[1 2 5]', tone: 'green' },
              { label: 'saved', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Walk back out: pop 5, pop 2. path is just 1 again.',
            ...trail(['1'], ['5']),
            board: [{ label: 'saved', value: '1' }],
          },
          {
            hint: 'Right tunnel of 1: enter room 3, push it. It has tunnels, so go left.',
            ...trail(['1', '3'], ['5']),
            board: [{ label: 'saved', value: '1' }],
          },
          {
            hint: 'Enter 6, push it. A dead end: save a copy of 1, 3, 6.',
            ...trail(['1', '3', '6'], ['5'], true),
            board: [
              { label: 'copy', value: '[1 3 6]', tone: 'green' },
              { label: 'saved', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 6, enter 7, push it. A dead end: save a copy of 1, 3, 7.',
            ...trail(['1', '3', '7'], ['5', '6'], true),
            board: [
              { label: 'copy', value: '[1 3 7]', tone: 'green' },
              { label: 'saved', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 7, pop 3, pop 1. path is empty again and the walk is over.',
            ...trail([], ['5', '6', '7']),
            board: [{ label: 'saved', value: '3', tone: 'green' }],
            say: { text: 'every push got its pop', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three routes, left to right',
      tone: 'pink',
      body: [
        'out holds the routes [[pink|1, 2, 5]], [[pink|1, 3, 6]] and [[pink|1, 3, 7]], in the order the walk reached their dead ends: left to right.',
      ],
      note: 'printAllRootToLeafPaths([1, 2, 3, null, 5, 6, 7]) → [ [1, 2, 5], [1, 3, 6], [1, 3, 7] ].',
      scene: {
        kind: 'array',
        headline: 'out: one row per saved route',
        rows: [
          { label: 'route 1', values: [1, 2, 5] },
          { label: 'route 2', values: [1, 3, 6] },
          { label: 'route 3', values: [1, 3, 7] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Every route starts at 1 and ends at a dead end (green).',
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'green', style: 'done' },
              { row: 2, from: 2, tone: 'green', style: 'done' },
            ],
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
        'One deep walk shares a single path slice. Push on entry, copy at a leaf, and always trim the last value on the way out.',
      ],
      note: 'The pop runs after both branches, so it happens for leaves and inner rooms alike.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc printAllRootToLeafPaths(root *TreeNode) [][]int {\n\tout := [][]int{}\n\tpath := []int{}\n\tvar dfs func(*TreeNode)\n\tdfs = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tpath = append(path, node.Val)\n\t\tif node.Left == nil && node.Right == nil {\n\t\t\tcp := append([]int(nil), path...)\n\t\t\tout = append(out, cp)\n\t\t} else {\n\t\t\tdfs(node.Left)\n\t\t\tdfs(node.Right)\n\t\t}\n\t\tpath = path[:len(path)-1]\n\t}\n\tdfs(root)\n\treturn out\n}\n',
        notes: [
          {
            match: 'out := [][]int{}',
            note: 'the saved routes',
            tone: 'pink',
            role: 'setup',
            why: 'One route per dead end, in the order the walk reaches them.',
          },
          {
            match: 'path := []int{}',
            note: 'the one shared route list',
            tone: 'orange',
            role: 'setup',
            why: 'One list, pushed and popped, holds the route to wherever the walk stands.',
          },
          {
            match: 'var dfs func(*TreeNode)',
            note: 'name the walker first',
            tone: 'yellow',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode) {',
            note: 'explore from this room',
            tone: 'yellow',
            role: 'recurse',
            why: 'Each call enters a room, maybe saves a route, then leaves it.',
          },
          {
            match: 'if node == nil {',
            note: 'a tunnel to nowhere?',
            tone: 'yellow',
            role: 'guard',
            why: "Room 2's empty left side leads nowhere, and isn't a dead end.",
          },
          {
            match: 'return',
            note: 'go back',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing to push or save here.',
          },
          {
            match: 'path = append(path, node.Val)',
            note: 'enter a room: push it',
            tone: 'orange',
            role: 'push',
            why: 'The route now ends at this room.',
          },
          {
            match: 'if node.Left == nil && node.Right == nil {',
            note: 'no tunnels onward: a dead end',
            tone: 'green',
            role: 'compare',
            why: 'Only rooms with no tunnels at all end a route: 5, 6 and 7, not 2.',
          },
          {
            match: 'cp := append([]int(nil), path...)',
            note: 'photocopy the route…',
            tone: 'pink',
            role: 'setup',
            why: 'path keeps changing; without a copy all three saved routes would show 1, 3, 7.',
          },
          {
            match: 'out = append(out, cp)',
            note: '…and save the copy',
            tone: 'pink',
            role: 'push',
            why: 'The copy keeps this route safe from later pushes and pops.',
          },
          {
            match: 'dfs(node.Left)',
            note: 'left tunnel first…',
            tone: 'yellow',
            role: 'recurse',
            why: 'Going left first lists the routes left to right.',
          },
          {
            match: 'dfs(node.Right)',
            note: '…then the right',
            tone: 'yellow',
            role: 'recurse',
            why: 'Room 2 has only a right tunnel, to 5.',
          },
          {
            match: 'path = path[:len(path)-1]',
            note: 'leave the room: pop it',
            tone: 'purple',
            role: 'pop',
            why: 'Going back up, this room is no longer on the route; after 6, only the last box changes to 7.',
          },
          {
            match: 'dfs(root)',
            note: 'start at the entrance',
            tone: 'yellow',
            role: 'recurse',
            why: 'One walk from room 1 finds every dead end.',
          },
          {
            match: 'return out',
            note: '[1 2 5] [1 3 6] [1 3 7]',
            tone: 'pink',
            role: 'result',
            why: 'Every route to a dead end, left to right.',
          },
        ],
        cost: {
          time: 'visit every room, copy each route → O(n · h)',
          space: 'path and recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
