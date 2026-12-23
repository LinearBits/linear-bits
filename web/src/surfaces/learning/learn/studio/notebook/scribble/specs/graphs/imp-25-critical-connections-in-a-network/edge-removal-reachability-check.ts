import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-25-critical-connections-in-a-network/edge-removal-reachability-checkPart2';
import {
  all,
  islands,
} from '../_parts/imp-25-critical-connections-in-a-network/edge-removal-reachability-checkShared';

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
    ...stepsPart2,
  ],
};

export default spec;
