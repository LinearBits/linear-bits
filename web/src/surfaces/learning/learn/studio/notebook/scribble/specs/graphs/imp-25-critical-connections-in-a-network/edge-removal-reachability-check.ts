import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): n = 7,
 * connections #0 [0,1] #1 [1,2] #2 [2,0] #3 [1,3] #4 [3,4] #5 [4,5] #6 [5,3] #7 [5,6]
 * → [[1,3],[5,6]] (list order: #3 before #7).
 * Traced searches (close bridge #k, stack search from its first island):
 *   #0 from 0: pops 0 2 1 3 5 6 4 → all 7 reached, 1 reached → safe
 *   #3 from 1: pops 1 2 0 → reached {0,1,2}, 3 never → critical
 *   #7 from 5: pops 5 3 1 2 0 4 → reached {0..5}, 6 never → critical
 *   every other bridge: all 7 islands reached → safe
 */

const islands: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 15 },
    { id: '1', x: 30, y: 50 },
    { id: '2', x: 6, y: 85 },
    { id: '3', x: 54, y: 50 },
    { id: '4', x: 74, y: 12 },
    { id: '5', x: 74, y: 88 },
    { id: '6', x: 96, y: 60 },
  ],
  edges: [
    { from: '0', to: '1', weight: '#0' },
    { from: '1', to: '2', weight: '#1' },
    { from: '2', to: '0', weight: '#2' },
    { from: '1', to: '3', weight: '#3' },
    { from: '3', to: '4', weight: '#4' },
    { from: '4', to: '5', weight: '#5' },
    { from: '5', to: '3', weight: '#6' },
    { from: '5', to: '6', weight: '#7' },
  ],
};

const all = {
  '0': 'green',
  '1': 'green',
  '2': 'green',
  '3': 'green',
  '4': 'green',
  '5': 'green',
  '6': 'green',
} as const;

const spec: ScribbleSpec = {
  itemId: 'imp-25-critical-connections-in-a-network',
  solution: {
    approachId: 'edge-removal-reachability-check',
    label: 'Edge-removal reachability check',
    file: 'variants/edge-removal-reachability-check.go',
  },
  title: 'Critical bridges by knocking each out',
  kicker: 'Close one bridge, try to get across another way, and repeat for every bridge',
  steps: [
    {
      id: 'story',
      label: 'The islands',
      title: 'Which bridges must never fall?',
      tone: 'teal',
      body: [
        'Seven [[teal|islands]] are linked by eight bridges, and right now you can get from any island to any other.',
        'A bridge is [[red|critical]] if, when it collapses, some islands can no longer reach the others. Find every critical bridge.',
      ],
      note: 'In the code the islands are servers and the bridges are network cables.',
      scene: {
        kind: 'story',
        headline: 'Find the bridges nobody can lose',
        props: [
          { icon: 'island', label: 'Seven islands', sub: 'numbered 0 to 6', tone: 'teal' },
          { icon: 'map', label: 'Eight bridges', sub: 'all two-way', tone: 'blue' },
          { icon: 'magnifier', label: 'Critical ones', sub: 'losing one splits', tone: 'red' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: close each bridge and look for a way round.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One stamped walk, or a test per bridge?',
      tone: 'pink',
      body: [
        'The main way is Tarjan’s trick: **one** deep walk that gives every island an arrival stamp (disc) and a lowest stamp it can get back to (low). A bridge u–v is critical when low[v] > disc[u].',
        'This way is the plain test: [[red|close one bridge]], search the map from one end, and see if the [[pink|other end]] is still reachable. Then reopen it and do the next bridge.',
      ],
      note: 'Simpler to trust — but it searches the whole map once per bridge, so it is much slower on big maps.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find critical bridges',
        cards: [
          {
            title: 'One stamped walk',
            lines: ['walk deep (DFS) once', 'stamp disc and low', 'low[v] > disc[u]: critical'],
            value: 'O(V + E)',
            tone: 'purple',
            icon: 'book',
          },
          {
            title: 'Knock out each',
            lines: ['close one bridge', 'search from one end', 'other end lost: critical'],
            value: 'O(E·(V+E))',
            tone: 'red',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the knock-out test — slow, but easy to check.',
      },
    },
    {
      id: 'the-test',
      label: 'The test',
      title: 'Close a bridge, then try to cross',
      tone: 'orange',
      body: [
        'Give every bridge a number, **#0 to #7**, in the order of the list. The search skips only the bridge with the closed number — so two bridges between the same islands would still count as two.',
        'Close a bridge u–v, start on island u, and visit everything you can reach. If v is never reached, nothing else connects them: the bridge is [[red|critical]].',
      ],
      note: '“Reached” is all that matters — not how short the route is.',
      scene: {
        ...islands,
        headline: 'Bridge numbers are written on them',
        frames: [
          {
            hint: 'Bridges #0 to #7, numbered in the order the list gives them.',
          },
          {
            hint: 'Close #3, the bridge 1–3. Start on island 1: can we still get to island 3?',
            nodes: { '1': 'current' },
            tones: { '3': 'pink' },
            edges: [{ from: '1', to: '3', tone: 'red', style: 'cross' }],
            say: { text: 'closed bridge: 1–3 — is 3 still reachable?', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'close-0',
      label: 'Close bridge #0',
      title: 'Close #0: is island 1 still reachable?',
      tone: 'green',
      body: [
        'Close bridge #0 (0–1) and start on island 0. The [[yellow|stack]] holds marked islands still to look around from; take the top one, and push every unmarked neighbour you can reach without the closed bridge.',
        'Island 1, shaded [[pink|pink]], is the **far end**. Dashed rings are islands waiting on the stack; watch the search find island 1 the long way round.',
      ],
      note: 'The code doesn’t stop when the far end is marked: it keeps going until the stack is empty.',
      scene: {
        ...islands,
        headline: 'Closed: #0 (0–1). Far end: 1',
        frames: [
          {
            hint: 'Start on island 0: mark it and put it on the stack.',
            nodes: { '0': 'frontier' },
            tones: { '1': 'pink' },
            edges: [{ from: '0', to: '1', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: 'Take 0. Bridge #0 to 1 is closed — skip it. Bridge #2 leads to 2: mark it, push it.',
            nodes: { '0': 'current', '2': 'frontier' },
            tones: { '1': 'pink' },
            edges: [
              { from: '0', to: '1', tone: 'red', style: 'cross' },
              { from: '2', to: '0', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['2'] },
          },
          {
            hint: 'Take 2. Bridge #1 leads to 1: mark it, push it. The far end is reached the long way!',
            nodes: { '0': 'visited', '2': 'current', '1': 'frontier' },
            tones: { '1': 'pink' },
            edges: [
              { from: '0', to: '1', tone: 'red', style: 'cross' },
              { from: '1', to: '2', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['1'] },
            say: { text: '0 → 2 → 1: a way round', tone: 'green' },
          },
          {
            hint: 'Take 1. The bridge to 0 is closed and 2 is marked; bridge #3 leads to 3: push it.',
            nodes: { '0': 'visited', '2': 'visited', '1': 'current', '3': 'frontier' },
            tones: { '1': 'pink' },
            edges: [
              { from: '0', to: '1', tone: 'red', style: 'cross' },
              { from: '1', to: '3', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['3'] },
          },
          {
            hint: 'Take 3. Push 4, then 5. The newest, 5, is on top.',
            nodes: {
              '0': 'visited',
              '2': 'visited',
              '1': 'visited',
              '3': 'current',
              '4': 'frontier',
              '5': 'frontier',
            },
            tones: { '1': 'pink' },
            edges: [
              { from: '0', to: '1', tone: 'red', style: 'cross' },
              { from: '3', to: '4', tone: 'green' },
              { from: '5', to: '3', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['4', '5'] },
          },
          {
            hint: 'Take 5. 4 and 3 are marked; bridge #7 leads to 6: push it.',
            nodes: {
              '0': 'visited',
              '2': 'visited',
              '1': 'visited',
              '3': 'visited',
              '4': 'frontier',
              '5': 'current',
              '6': 'frontier',
            },
            tones: { '1': 'pink' },
            edges: [
              { from: '0', to: '1', tone: 'red', style: 'cross' },
              { from: '5', to: '6', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['4', '6'] },
          },
          {
            hint: 'Take 6, then 4: nothing new around either. The stack is empty.',
            nodes: {
              '0': 'visited',
              '2': 'visited',
              '1': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
              '6': 'visited',
            },
            tones: { '1': 'pink' },
            edges: [{ from: '0', to: '1', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'Island 1 was reached, so closing #0 cuts nobody off. Bridge 0–1 is safe.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tones: all,
            edges: [{ from: '0', to: '1', tone: 'faint', style: 'dashed' }],
            board: [
              { label: 'reached', value: 'all 7', tone: 'green' },
              { label: '#0 (0–1)', value: 'safe', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'close-3',
      label: 'Close bridge #3',
      title: 'Close #3: is island 3 still reachable?',
      tone: 'red',
      body: [
        'Now close bridge #3 (1–3) and start on island 1. The far end this time is island [[pink|3]].',
        'The search runs out after just three islands. Island 3 was never marked, so 1–3 is [[red|critical]].',
      ],
      note: 'A short search here — but the code would happily flood every island it can reach.',
      scene: {
        ...islands,
        headline: 'Closed: #3 (1–3). Far end: 3',
        frames: [
          {
            hint: 'Start on island 1: mark it and put it on the stack.',
            nodes: { '1': 'frontier' },
            tones: { '3': 'pink' },
            edges: [{ from: '1', to: '3', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['1'] },
          },
          {
            hint: 'Take 1. Push 0 (bridge #0) and 2 (bridge #1). Bridge #3 is closed — skip it.',
            nodes: { '1': 'current', '0': 'frontier', '2': 'frontier' },
            tones: { '3': 'pink' },
            edges: [
              { from: '1', to: '3', tone: 'red', style: 'cross' },
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['0', '2'] },
          },
          {
            hint: 'Take 2. Its neighbours 1 and 0 are both marked already. Nothing new.',
            nodes: { '1': 'visited', '0': 'frontier', '2': 'current' },
            tones: { '3': 'pink' },
            edges: [{ from: '1', to: '3', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: 'Take 0. Nothing new either. The stack is empty after only 3 islands.',
            nodes: { '1': 'visited', '0': 'current', '2': 'visited' },
            tones: { '3': 'pink' },
            edges: [{ from: '1', to: '3', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'Island 3 was never reached: islands 3–6 are cut off. Bridge 1–3 is critical!',
            nodes: { '0': 'done', '1': 'done', '2': 'done' },
            tones: {
              '0': 'green',
              '1': 'green',
              '2': 'green',
              '3': 'orange',
              '4': 'orange',
              '5': 'orange',
              '6': 'orange',
            },
            edges: [{ from: '1', to: '3', tone: 'red' }],
            board: [
              { label: 'reached', value: '0, 1, 2', tone: 'green' },
              { label: '#3 (1–3)', value: 'critical', tone: 'red' },
            ],
            say: { text: 'add [1, 3] to the answer', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'every-bridge',
      label: 'Every bridge',
      title: 'Repeat for all eight bridges',
      tone: 'purple',
      body: [
        'The outer loop closes each bridge in list order and runs a fresh search. [[green|Green]] islands were reached from the start end; [[orange|orange]] ones were not.',
        'Only two searches lose their far end: #3 (1–3) and #7 (5–6).',
      ],
      note: 'Eight bridges → eight full searches. That repeat is the price of this way.',
      scene: {
        ...islands,
        headline: 'One search per closed bridge',
        frames: [
          {
            hint: 'Close #0 (0–1), search from 0: all 7 islands reached, 1 too. Safe.',
            nodes: { '0': 'current' },
            tones: all,
            edges: [{ from: '0', to: '1', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#0 (0–1)', tone: 'red' },
              { label: 'bridges', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Close #1 (1–2), search from 1: all 7 reached, 2 by going round 0. Safe.',
            nodes: { '1': 'current' },
            tones: all,
            edges: [{ from: '1', to: '2', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#1 (1–2)', tone: 'red' },
              { label: 'bridges', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Close #2 (2–0), search from 2: all 7 reached, 0 by going round 1. Safe.',
            nodes: { '2': 'current' },
            tones: all,
            edges: [{ from: '2', to: '0', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#2 (2–0)', tone: 'red' },
              { label: 'bridges', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Close #3 (1–3), search from 1: only 0, 1, 2 reached. 3 is lost — critical!',
            nodes: { '1': 'current' },
            tones: {
              '0': 'green',
              '1': 'green',
              '2': 'green',
              '3': 'orange',
              '4': 'orange',
              '5': 'orange',
              '6': 'orange',
            },
            edges: [{ from: '1', to: '3', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#3 (1–3)', tone: 'red' },
              { label: 'bridges', value: '[1,3]', tone: 'pink' },
            ],
          },
          {
            hint: 'Close #4 (3–4), search from 3: all 7 reached, 4 by going round 5. Safe.',
            nodes: { '3': 'current' },
            tones: all,
            edges: [{ from: '3', to: '4', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#4 (3–4)', tone: 'red' },
              { label: 'bridges', value: '[1,3]', tone: 'pink' },
            ],
          },
          {
            hint: 'Close #5 (4–5), search from 4: all 7 reached, 5 by going round 3. Safe.',
            nodes: { '4': 'current' },
            tones: all,
            edges: [{ from: '4', to: '5', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#5 (4–5)', tone: 'red' },
              { label: 'bridges', value: '[1,3]', tone: 'pink' },
            ],
          },
          {
            hint: 'Close #6 (5–3), search from 5: all 7 reached, 3 by going round 4. Safe.',
            nodes: { '5': 'current' },
            tones: all,
            edges: [{ from: '5', to: '3', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#6 (5–3)', tone: 'red' },
              { label: 'bridges', value: '[1,3]', tone: 'pink' },
            ],
          },
          {
            hint: 'Close #7 (5–6), search from 5: islands 0 to 5 reached, but never 6. Critical!',
            nodes: { '5': 'current' },
            tones: {
              '0': 'green',
              '1': 'green',
              '2': 'green',
              '3': 'green',
              '4': 'green',
              '5': 'green',
              '6': 'orange',
            },
            edges: [{ from: '5', to: '6', tone: 'red', style: 'cross' }],
            board: [
              { label: 'closed', value: '#7 (5–6)', tone: 'red' },
              { label: 'bridges', value: '[1,3] [5,6]', tone: 'pink' },
            ],
            say: { text: '8 bridges, 8 searches, 2 critical', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The critical bridges are [[pink|1–3 and 5–6]]. This way finds them in list order, so it returns [1, 3] first, then [5, 6].',
        'The stamped walk returned the same two bridges the other way round. Any order is accepted.',
      ],
      note: 'Answer: [1, 3] and [5, 6].',
      scene: {
        ...islands,
        headline: 'Two bridges nobody can lose',
        frames: [
          {
            hint: 'Lose 1–3 and the right loop floats away. Lose 5–6 and island 6 is alone.',
            tones: {
              '0': 'blue',
              '1': 'blue',
              '2': 'blue',
              '3': 'orange',
              '4': 'orange',
              '5': 'orange',
              '6': 'purple',
            },
            edges: [
              { from: '1', to: '3', tone: 'pink' },
              { from: '5', to: '6', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '[1,3] [5,6]', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How slow?',
      title: 'A whole search for every bridge',
      tone: 'orange',
      body: [
        'Each search can visit every island and every bridge, and there is one search per bridge. A map twice as big takes about **four times** the work.',
        'The stamped walk does all of it in a single search.',
      ],
      note: 'Fine for a small map — painful for a network with thousands of cables.',
      scene: {
        kind: 'growth',
        headline: 'Searches the knock-out way needs',
        rows: [
          { left: '8 bridges', right: '8 full searches' },
          { left: '1,000 bridges', right: '1,000 full searches' },
          { left: '100,000', right: '100,000 searches' },
        ],
        mood: 'worried',
        footer: 'The stamped walk: one search, however many bridges.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Each neighbour remembers which numbered bridge leads to it. The outer loop closes one bridge at a time, and the stack search floods out from its first island.',
      ],
      note: 'An island is marked when it is pushed, so it goes on the stack only once per search.',
      scene: {
        kind: 'code',
        code: 'type indexedNeighbor struct {\n\tnode int\n\tedge int\n}\n\nfunc criticalConnections(n int, connections [][]int) [][]int {\n\tadjacency := make([][]indexedNeighbor, n)\n\tfor index, connection := range connections {\n\t\tleft, right := connection[0], connection[1]\n\t\tadjacency[left] = append(adjacency[left], indexedNeighbor{node: right, edge: index})\n\t\tadjacency[right] = append(adjacency[right], indexedNeighbor{node: left, edge: index})\n\t}\n\tbridges := make([][]int, 0)\n\tfor excluded, connection := range connections {\n\t\tvisited := make([]bool, n)\n\t\tstack := []int{connection[0]}\n\t\tvisited[connection[0]] = true\n\t\tfor len(stack) > 0 {\n\t\t\tnode := stack[len(stack)-1]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tfor _, neighbor := range adjacency[node] {\n\t\t\t\tif neighbor.edge == excluded || visited[neighbor.node] {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tvisited[neighbor.node] = true\n\t\t\t\tstack = append(stack, neighbor.node)\n\t\t\t}\n\t\t}\n\t\tif !visited[connection[1]] {\n\t\t\tbridges = append(bridges, []int{connection[0], connection[1]})\n\t\t}\n\t}\n\treturn bridges\n}\n',
        notes: [
          {
            match: 'type indexedNeighbor struct {',
            note: 'a neighbour plus the bridge’s number',
            tone: 'purple',
            role: 'setup',
            why: 'The number lets a search skip exactly one bridge, even if two bridges join the same islands.',
          },
          {
            match: 'adjacency := make([][]indexedNeighbor, n)',
            note: 'each island’s bridges',
            tone: 'blue',
            role: 'setup',
            why: 'Built once and reused by every search.',
          },
          {
            match: 'for index, connection := range connections {',
            note: 'number the bridges in list order',
            tone: 'purple',
            role: 'loop',
            why: 'Bridges #0 to #7.',
          },
          {
            match: 'left, right := connection[0], connection[1]',
            note: 'the bridge’s two islands',
            tone: 'blue',
            role: 'setup',
            why: 'Bridges go both ways.',
          },
          {
            match:
              'adjacency[left] = append(adjacency[left], indexedNeighbor{node: right, edge: index})',
            note: 'bridges work both ways',
            tone: 'blue',
            role: 'push',
            why: 'Stored on both islands with the same number.',
          },
          {
            match:
              'adjacency[right] = append(adjacency[right], indexedNeighbor{node: left, edge: index})',
            note: 'and back the other way',
            tone: 'blue',
            role: 'push',
            why: 'So a closed bridge is closed from either side.',
          },
          {
            match: 'bridges := make([][]int, 0)',
            note: 'the critical bridges',
            tone: 'pink',
            role: 'setup',
            why: 'Filled in list order.',
          },
          {
            match: 'for excluded, connection := range connections {',
            note: 'close one bridge at a time',
            tone: 'red',
            role: 'loop',
            why: 'No stamps or low links: just test every bridge. That’s one full search per bridge.',
          },
          {
            match: 'visited := make([]bool, n)',
            note: 'fresh marks for this test',
            tone: 'green',
            role: 'setup',
            why: 'Each test is separate, so nothing carries over.',
          },
          {
            match: 'stack := []int{connection[0]}',
            note: 'start on one end of the closed bridge',
            tone: 'teal',
            role: 'setup',
            why: 'If the other end is still reachable, the bridge wasn’t needed.',
          },
          {
            match: 'visited[connection[0]] = true',
            note: 'mark the start',
            tone: 'green',
            role: 'store',
            why: 'Marked as it goes on the stack.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'while islands wait',
            tone: 'yellow',
            role: 'loop',
            why: 'An empty stack means everything reachable is marked.',
          },
          {
            match: 'node := stack[len(stack)-1]',
            note: 'take the top island off the stack',
            tone: 'yellow',
            role: 'pop',
            why: 'Any search order works: only “reached or not” matters.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'yellow',
            role: 'pop',
            why: 'Each island is looked around from once.',
          },
          {
            match: 'for _, neighbor := range adjacency[node] {',
            note: 'each bridge from this island',
            tone: 'blue',
            role: 'loop',
            why: 'Try to cross every bridge but the closed one.',
          },
          {
            match: 'if neighbor.edge == excluded || visited[neighbor.node] {',
            note: 'skip the closed bridge and marked islands',
            tone: 'red',
            role: 'guard',
            why: 'The bridge number, not the islands, decides what is closed.',
          },
          {
            match: 'continue',
            note: 'try the next bridge',
            tone: 'red',
            role: 'guard',
            why: 'Can’t cross, or no need to.',
          },
          {
            match: 'visited[neighbor.node] = true',
            note: 'mark it as it goes on the stack',
            tone: 'green',
            role: 'store',
            why: 'Marking early keeps an island off the stack twice.',
          },
          {
            match: 'stack = append(stack, neighbor.node)',
            note: 'look around from it later',
            tone: 'yellow',
            role: 'push',
            why: 'Closing #0, the search still reaches all 7 islands.',
          },
          {
            match: 'if !visited[connection[1]] {',
            note: 'far end never reached: critical!',
            tone: 'pink',
            role: 'lookup',
            why: 'Closing #3 (1–3) reaches only 0, 1, 2, so island 3 is cut off.',
          },
          {
            match: 'bridges = append(bridges, []int{connection[0], connection[1]})',
            note: 'add the bridge to the answer',
            tone: 'pink',
            role: 'push',
            why: '[1, 3] goes in first, then [5, 6].',
          },
          {
            match: 'return bridges',
            note: '1–3 and 5–6',
            tone: 'pink',
            role: 'result',
            why: 'The same two bridges as Tarjan’s walk, but after 8 searches instead of 1.',
          },
        ],
        cost: {
          time: 'a full search per bridge → O(E·(V + E))',
          space: 'bridge lists, marks and the stack → O(V + E)',
        },
      },
    },
  ],
};

export default spec;
