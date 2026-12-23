import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-0-04-graph-traversal/iterative-frontier-traversalsPart2';

/*
 * Example: adj 0: [1, 2], 1: [0, 3, 4], 2: [0, 5], 3: [1], 4: [1, 5], 5: [2, 4], start 0
 * (the reference spec's castle).
 * DFS with a pile (top last), doors pushed backwards, chalk on pop:
 *   pop 0 push 2 1 → [2 1] · pop 1 push 4 3 → [2 4 3] · pop 3 → [2 4] · pop 4 push 5 → [2 5]
 *   · pop 5 push 2 → [2 2] · pop 2 → [2] · pop 2 (chalked, skip) → [] → order [0 1 3 4 5 2].
 * BFS by rings: [0] → next [1 2] → next [3 4] then [3 4 5] → next [] → order [0 1 2 3 4 5].
 */

const castle: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 36, y: 14 },
    { id: '2', x: 36, y: 86 },
    { id: '3', x: 94, y: 14 },
    { id: '4', x: 66, y: 50 },
    { id: '5', x: 94, y: 86 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '5' },
    { from: '4', to: '5' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-0-04-graph-traversal',
  solution: {
    approachId: 'iterative-frontier-traversals',
    label: 'Iterative frontier traversals',
    file: 'variants/iterative-frontier-traversals.go',
  },
  title: 'Graph Traversal with a pile and rings',
  kicker: 'No recursion this time: Dash keeps a pile of rooms, Scout a list per ring',
  steps: [
    {
      id: 'story',
      label: 'The castle',
      title: 'Two explorers, one castle',
      tone: 'teal',
      body: [
        'A castle has six rooms joined by doors. Two explorers start at the gate, [[teal|room 0]], and each must write down every room they can reach, once.',
        '[[orange|Dash]] always rushes through the next new door. [[blue|Scout]] checks every room next door before going further. Same castle, different lists!',
      ],
      note: 'Dash is depth-first search (DFS). Scout is breadth-first search (BFS).',
      scene: {
        kind: 'story',
        headline: 'Two explorers, one castle',
        props: [
          { icon: 'door', label: 'Castle', sub: '6 rooms, 6 doors', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'Dash', sub: 'always goes deeper', tone: 'orange' },
          { icon: 'robot', label: 'Scout', sub: 'near rooms first', tone: 'blue' },
        ],
        footer: 'This time: Dash keeps a pile, Scout a list per ring.',
      },
    },
    {
      id: 'map',
      label: 'The rooms',
      title: 'Rooms, doors, and door order',
      tone: 'blue',
      body: [
        'Each room is a node, each door an edge. Every room keeps its doors in a list, and both explorers try the doors **in that order**.',
      ],
      note: 'Order matters: a different door order can give a different list.',
      scene: {
        ...castle,
        headline: 'Six rooms, six doors',
        frames: [
          {
            hint: 'Doors in list order — 0: 1, 2 · 1: 0, 3, 4 · 2: 0, 5 · 3: 1 · 4: 1, 5 · 5: 2, 4',
            nodes: { '0': 'current' },
            tones: { '0': 'teal' },
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Calls and a queue, or a pile and rings?',
      tone: 'pink',
      body: [
        'The main way lets Dash **call himself** for every new door — the computer keeps track of the rooms he is inside — and gives Scout one long queue.',
        'This way, Dash carries his own [[yellow|pile]] of rooms to visit, and Scout works through one [[blue|ring]] list at a time, filling the next ring as she goes.',
      ],
      note: 'Same two lists, same O(V + E) time, and no deep recursion. The price: Dash’s pile can hold a room twice — up to one entry per door, O(V + E).',
      scene: {
        kind: 'cards',
        headline: 'Same explorers, different notebooks',
        cards: [
          {
            title: 'Calls + queue',
            lines: ['Dash: one call per room', 'Scout: one long queue', 'the main way'],
            value: 'O(V + E)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Pile + rings',
            lines: ['Dash: a pile of rooms', 'Scout: one list per ring', 'no recursion at all'],
            value: 'O(V + E)',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
        footer: 'Here we follow the pile and the rings.',
      },
    },
    {
      id: 'idea',
      label: 'Push backwards',
      title: 'Push the doors backwards',
      tone: 'orange',
      body: [
        'A pile hands back the **last** thing put on it. To try a room’s doors in list order, Dash pushes them [[orange|backwards]]: last door first, so the first door ends on top.',
        'He only pushes rooms that are not chalked yet, and chalks a room when he takes it off the pile.',
      ],
      note: 'Here Dash has just taken room 1 off the pile; room 2 is still waiting underneath.',
      scene: {
        kind: 'array',
        headline: 'Room 1’s doors, pushed from the back',
        rows: [{ label: 'doors of 1', values: [0, 3, 4] }],
        frames: [
          {
            hint: 'Room 1’s doors in list order: 0, 3, 4. Dash wants to try 3 before 4.',
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: ['2'] },
          },
          {
            hint: 'Start from the back: door 4 leads to a new room, so 4 goes on the pile.',
            pointers: [{ at: 2, label: 'push', tone: 'orange' }],
            marks: [{ from: 2, tone: 'orange', style: 'fill' }],
            strip: { label: 'stack', items: ['2', '4'] },
          },
          {
            hint: 'Next, door 3: also new, so 3 goes on top of 4.',
            pointers: [{ at: 1, label: 'push', tone: 'orange' }],
            marks: [{ from: 1, to: 2, tone: 'orange', style: 'fill' }],
            strip: { label: 'stack', items: ['2', '4', '3'] },
          },
          {
            hint: 'Door 0 leads to a chalked room: skip it. 3 is on top — first door first.',
            pointers: [{ at: 0, label: 'skip', tone: 'red' }],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { from: 1, to: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['2', '4', '3'] },
            say: { text: 'top of the pile = the next room Dash enters', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dfs',
      label: 'Dash’s pile (DFS)',
      title: 'Dash works through his pile',
      tone: 'orange',
      body: [
        'Each turn Dash takes the top room off his [[yellow|pile]]. Not chalked yet? Chalk it, write it down, and push its new doors backwards.',
        'Already chalked? It was pushed twice — just throw it away.',
      ],
      note: 'Rooms on the pile but not yet entered are drawn as waiting.',
      scene: {
        ...castle,
        headline: 'Take the top room, push its doors',
        frames: [
          {
            hint: 'The pile starts with the gate, room 0.',
            nodes: { '0': 'frontier' },
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: 'Pop 0: chalk it, write 0. Push its doors backwards: 2, then 1.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            strip: { label: 'stack', items: ['2', '1'] },
            board: [{ label: 'order', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Pop 1: chalk, write 1. Push 4, then 3. Door 0 is chalked: skip.',
            nodes: {
              '0': 'visited',
              '1': 'current',
              '2': 'frontier',
              '3': 'frontier',
              '4': 'frontier',
            },
            edges: [{ from: '0', to: '1', tone: 'orange' }],
            strip: { label: 'stack', items: ['2', '4', '3'] },
            board: [{ label: 'order', value: '0 1', tone: 'orange' }],
          },
          {
            hint: 'Pop 3: chalk, write 3. Its only door goes to 1 — chalked. Nothing to push.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'frontier',
              '3': 'current',
              '4': 'frontier',
            },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['2', '4'] },
            board: [{ label: 'order', value: '0 1 3', tone: 'orange' }],
          },
          {
            hint: 'Pop 4: chalk, write 4. Push 5; door 1 is chalked.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'frontier',
              '3': 'visited',
              '4': 'current',
              '5': 'frontier',
            },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
              { from: '1', to: '4', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['2', '5'] },
            board: [{ label: 'order', value: '0 1 3 4', tone: 'orange' }],
          },
          {
            hint: 'Pop 5: chalk, write 5. Door 4 is chalked; room 2 isn’t yet, so push it — again!',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'frontier',
              '3': 'visited',
              '4': 'visited',
              '5': 'current',
            },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
              { from: '1', to: '4', tone: 'orange' },
              { from: '4', to: '5', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['2', '2'] },
            board: [{ label: 'order', value: '0 1 3 4 5', tone: 'orange' }],
          },
          {
            hint: 'Pop 2: chalk, write 2. Its doors to 0 and 5 are both chalked.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'current',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
            },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
              { from: '1', to: '4', tone: 'orange' },
              { from: '4', to: '5', tone: 'orange' },
              { from: '5', to: '2', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['2'] },
            board: [{ label: 'order', value: '0 1 3 4 5 2', tone: 'orange' }],
          },
          {
            hint: 'Pop the older 2: already chalked, so throw it away. The pile is empty: done.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
            },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
              { from: '1', to: '4', tone: 'orange' },
              { from: '4', to: '5', tone: 'orange' },
              { from: '5', to: '2', tone: 'orange' },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'order', value: '0 1 3 4 5 2', tone: 'orange' }],
            say: { text: 'the same list the calling Dash wrote', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'bfs',
      label: 'Scout’s rings (BFS)',
      title: 'Scout works ring by ring',
      tone: 'blue',
      body: [
        'Scout holds one [[blue|ring]] of rooms at a time. She writes each room down and chalks every new room behind its doors — adding it to the **next** ring.',
        'When the ring is finished, the next ring takes its place. An empty next ring means she is done.',
      ],
      note: 'Chalking on spotting means a room can never land in a ring twice.',
      scene: {
        ...castle,
        headline: 'The ring now, and the ring after',
        frames: [
          {
            hint: 'Scout chalks the gate. Ring 0 is just room 0.',
            nodes: { '0': 'frontier' },
            strip: { label: 'ring', items: ['0'] },
          },
          {
            hint: 'Take 0, write it. Doors to 1 and 2: new → chalk them, add to the next ring.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '0', to: '2', tone: 'blue' },
            ],
            strip: { label: 'ring', items: ['0'] },
            board: [
              { label: 'next ring', value: '1 2', tone: 'teal' },
              { label: 'order', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Ring 0 is finished. The next ring, 1 and 2, becomes the ring.',
            nodes: { '0': 'done', '1': 'frontier', '2': 'frontier' },
            strip: { label: 'ring', items: ['1', '2'] },
            board: [
              { label: 'next ring', value: 'empty', tone: 'teal' },
              { label: 'order', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Take 1, write it. 0 is chalked; 3 and 4 are new → chalk, add to the next ring.',
            nodes: {
              '0': 'done',
              '1': 'current',
              '2': 'frontier',
              '3': 'frontier',
              '4': 'frontier',
            },
            edges: [
              { from: '1', to: '3', tone: 'blue' },
              { from: '1', to: '4', tone: 'blue' },
            ],
            strip: { label: 'ring', items: ['1', '2'] },
            board: [
              { label: 'next ring', value: '3 4', tone: 'teal' },
              { label: 'order', value: '0 1', tone: 'blue' },
            ],
          },
          {
            hint: 'Take 2, write it. 0 is chalked; 5 is new → chalk, add to the next ring.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'current',
              '3': 'frontier',
              '4': 'frontier',
              '5': 'frontier',
            },
            edges: [{ from: '2', to: '5', tone: 'blue' }],
            strip: { label: 'ring', items: ['1', '2'] },
            board: [
              { label: 'next ring', value: '3 4 5', tone: 'teal' },
              { label: 'order', value: '0 1 2', tone: 'blue' },
            ],
          },
          {
            hint: 'Ring 1 is finished. Now the ring is 3, 4, 5.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'frontier',
              '4': 'frontier',
              '5': 'frontier',
            },
            strip: { label: 'ring', items: ['3', '4', '5'] },
            board: [
              { label: 'next ring', value: 'empty', tone: 'teal' },
              { label: 'order', value: '0 1 2', tone: 'blue' },
            ],
          },
          {
            hint: 'Take 3, 4, then 5 and write each. All their doors lead to chalked rooms.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
            },
            edges: [{ from: '4', to: '5', tone: 'faint', style: 'dashed' }],
            strip: { label: 'ring', items: ['3', '4', '5'] },
            board: [
              { label: 'next ring', value: 'empty', tone: 'teal' },
              { label: 'order', value: '0 1 2 3 4 5', tone: 'blue' },
            ],
            say: { text: 'the next ring is empty, so Scout stops', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the two lists',
      tone: 'pink',
      body: [
        'Dash (DFS): [[orange|0, 1, 3, 4, 5, 2]]. Scout (BFS): [[blue|0, 1, 2, 3, 4, 5]].',
        'Exactly the lists the main way writes — the pile and the rings only change **how** the explorers keep track, not where they go.',
      ],
      note: 'DFS: [0, 1, 3, 4, 5, 2]. BFS: [0, 1, 2, 3, 4, 5].',
      scene: {
        ...castle,
        headline: 'Same rooms, different order',
        frames: [
          {
            hint: 'Each tag: Dash’s turn (D) · Scout’s turn (B) for that room.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tags: {
              '0': 'D1·B1',
              '1': 'D2·B2',
              '2': 'D6·B3',
              '3': 'D3·B4',
              '4': 'D4·B5',
              '5': 'D5·B6',
            },
            board: [
              { label: 'DFS', value: '0 1 3 4 5 2', tone: 'orange' },
              { label: 'BFS', value: '0 1 2 3 4 5', tone: 'blue' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
