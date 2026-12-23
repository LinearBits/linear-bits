import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/union-find/prim-cut-scanPart2';

/*
 * Example: n = 5, edges [0,1,4] [0,2,1] [1,2,2] [1,3,5] [2,3,8] [3,4,3] [2,4,6]
 * → mst [0,2,1] [1,2,2] [3,4,3] [1,3,5], total 11.
 * Traced scans from island 0 (each reads all 7 quotes):
 *   {0}: crossing 0-1(4) 0-2(1) → build 0-2
 *   {0,2}: 0-1(4) 1-2(2) 2-3(8) 2-4(6) → build 1-2
 *   {0,1,2}: 1-3(5) 2-3(8) 2-4(6) → build 1-3
 *   {0,1,2,3}: 3-4(3) 2-4(6) → build 3-4
 *   {all}: nothing crosses → stop; starts 1..4 already joined.
 * Report: stable sort by price, keep the ticked ones → 0-2, 1-2, 3-4, 1-3.
 */

const sea: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 36, y: 10 },
    { id: '2', x: 36, y: 90 },
    { id: '3', x: 70, y: 12 },
    { id: '4', x: 94, y: 70 },
  ],
  edges: [
    { from: '0', to: '1', weight: 4 },
    { from: '0', to: '2', weight: 1 },
    { from: '1', to: '2', weight: 2 },
    { from: '1', to: '3', weight: 5 },
    { from: '2', to: '3', weight: 8 },
    { from: '3', to: '4', weight: 3 },
    { from: '2', to: '4', weight: 6 },
  ],
};

type Mark = NonNullable<GraphFrame['edges']>[number];

const built = (from: string, to: string): Mark => ({ from, to, tone: 'green', style: 'bold' });

const crossing = (from: string, to: string): Mark => ({ from, to, tone: 'orange' });

const inside = (from: string, to: string): Mark => ({ from, to, tone: 'faint', style: 'cross' });

const spec: ScribbleSpec = {
  itemId: 'union-find',
  solution: {
    approachId: 'prim-cut-scan',
    label: 'Prim cut scan',
    file: 'variants/prim-cut-scan.go',
  },
  title: 'Cheapest bridges by growing one group',
  kicker: 'Five islands, seven bridge quotes, and one group that grows a bridge at a time',
  steps: [
    {
      id: 'story',
      label: 'The islands',
      title: 'Connect every island, cheaply',
      tone: 'teal',
      body: [
        'Five [[teal|islands]] want to be joined by bridges. Builders have quoted a price for seven possible bridges.',
        'Pick bridges so you can walk from any island to any other, and the [[pink|total price]] is as small as possible.',
      ],
      note: 'This cheapest “everyone connected” set is called a minimum spanning tree.',
      scene: {
        kind: 'story',
        headline: 'Join all five islands for the least coins',
        props: [
          { icon: 'island', label: 'Five islands', sub: 'numbered 0 to 4', tone: 'teal' },
          { icon: 'coin', label: 'Bridge quotes', sub: '7 prices', tone: 'orange' },
          { icon: 'trophy', label: 'Cheapest set', sub: 'all connected', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: grow one group, cheapest bridge out each time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort them all, or grow a group?',
      tone: 'pink',
      body: [
        'The main way sorts every quote by price and builds cheapest first, with [[purple|captains]] to spot bridges that would close a loop.',
        'This way grows [[blue|one group]] from island 0. Each round it reads every quote, finds the cheapest bridge from the group to an island outside it, and builds that. It is the idea behind **Prim’s algorithm**.',
      ],
      note: 'The Go function is still called kruskal, but inside there is no sort-first and no captains: it is a Prim-style scan.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick the bridges',
        cards: [
          {
            title: 'Cheapest first',
            lines: ['sort all quotes by price', 'captains spot loops', 'the main way'],
            value: 'O(E log E)',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'Grow a group',
            lines: [
              'start at island 0',
              'cheapest bridge leaving it',
              'rescan all quotes each time',
            ],
            value: 'O(V · E)',
            tone: 'green',
            icon: 'island',
            wins: true,
          },
        ],
        footer: 'No captains needed — but every pick rescans every quote.',
      },
    },
    {
      id: 'the-line',
      label: 'Cross the line',
      title: 'Only bridges that cross the line',
      tone: 'orange',
      body: [
        'Draw a line around the [[blue|group]]. A bridge with **both** ends inside would only close a loop. A bridge with both ends outside can’t be reached yet. The useful ones [[orange|cross the line]]: one end in, one end out.',
        'The cheapest crossing bridge is always safe to build: the islands must be joined across that line somehow, and no crossing is cheaper.',
      ],
      note: 'In the code, inForest says which side of the line each island is on. Same side → skip the bridge.',
      scene: {
        ...sea,
        headline: 'Say islands 0, 1 and 2 are joined',
        frames: [
          {
            hint: '0-1 is inside the group and 3-4 is outside: skip both. The orange ones cross.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              inside('0', '1'),
              { from: '3', to: '4', tone: 'faint', style: 'dashed' },
              crossing('1', '3'),
              crossing('2', '3'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'inside', value: 'skip', tone: 'red' },
              { label: 'outside', value: 'skip', tone: 'red' },
              { label: 'crossing', value: 'cheapest wins', tone: 'orange' },
            ],
            say: { text: 'cheapest crossing: 1-3 for 5', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'grow',
      label: 'Grow the group',
      title: 'Scan, build, grow — until nothing crosses',
      tone: 'green',
      body: [
        'Start with island 0 alone. Each round, read [[orange|all seven quotes]], keep the cheapest one that crosses the line, build it, and pull its far island into the group.',
        'When a scan finds no crossing bridge, the group is done.',
      ],
      note: 'Orange = crosses the line this round. Green = built. A crossed-out bridge has both ends inside now.',
      scene: {
        ...sea,
        headline: 'Blue islands are in the group',
        frames: [
          {
            hint: 'Start at island 0: it joins the group. Nothing is built yet.',
            nodes: { '0': 'current' },
            tones: { '0': 'blue' },
            board: [
              { label: 'scan', value: '—', tone: 'purple' },
              { label: 'total', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan all 7 quotes. Only 0-1 (4) and 0-2 (1) cross the line.',
            tones: { '0': 'blue' },
            edges: [crossing('0', '1'), crossing('0', '2')],
            board: [
              { label: 'scan', value: '1', tone: 'purple' },
              { label: 'quotes read', value: '7', tone: 'teal' },
              { label: 'total', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '0-2 for 1 is the cheapest crossing bridge: build it. Island 2 joins.',
            nodes: { '2': 'current' },
            tones: { '0': 'blue', '2': 'blue' },
            edges: [built('0', '2')],
            board: [
              { label: 'scan', value: '1', tone: 'purple' },
              { label: 'quotes read', value: '7', tone: 'teal' },
              { label: 'total', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan again: 0-1 (4), 1-2 (2), 2-3 (8) and 2-4 (6) cross.',
            tones: { '0': 'blue', '2': 'blue' },
            edges: [
              built('0', '2'),
              crossing('0', '1'),
              crossing('1', '2'),
              crossing('2', '3'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'scan', value: '2', tone: 'purple' },
              { label: 'quotes read', value: '14', tone: 'teal' },
              { label: 'total', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: '1-2 for 2 is the cheapest: build it. Island 1 joins.',
            nodes: { '1': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            edges: [built('0', '2'), built('1', '2')],
            board: [
              { label: 'scan', value: '2', tone: 'purple' },
              { label: 'quotes read', value: '14', tone: 'teal' },
              { label: 'total', value: '1 + 2 = 3', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan again: 1-3 (5), 2-3 (8) and 2-4 (6) cross. 0-1 is inside now: skipped.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              inside('0', '1'),
              crossing('1', '3'),
              crossing('2', '3'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'scan', value: '3', tone: 'purple' },
              { label: 'quotes read', value: '21', tone: 'teal' },
              { label: 'total', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: '1-3 for 5 is the cheapest: build it. Island 3 joins.',
            nodes: { '3': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue' },
            edges: [built('0', '2'), built('1', '2'), inside('0', '1'), built('1', '3')],
            board: [
              { label: 'scan', value: '3', tone: 'purple' },
              { label: 'quotes read', value: '21', tone: 'teal' },
              { label: 'total', value: '3 + 5 = 8', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan again: 3-4 (3) and 2-4 (6) cross. 2-3 is inside now: skipped.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              built('1', '3'),
              inside('0', '1'),
              inside('2', '3'),
              crossing('3', '4'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'scan', value: '4', tone: 'purple' },
              { label: 'quotes read', value: '28', tone: 'teal' },
              { label: 'total', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: '3-4 for 3 is the cheapest: build it. Island 4 joins — every island is in.',
            nodes: { '4': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              built('1', '3'),
              built('3', '4'),
              inside('0', '1'),
              inside('2', '3'),
            ],
            board: [
              { label: 'scan', value: '4', tone: 'purple' },
              { label: 'quotes read', value: '28', tone: 'teal' },
              { label: 'total', value: '8 + 3 = 11', tone: 'pink' },
            ],
          },
          {
            hint: 'One more scan: no quote crosses. Stop. Islands 1 to 4 are in, so no new start.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              built('1', '3'),
              built('3', '4'),
              inside('0', '1'),
              inside('2', '3'),
              inside('2', '4'),
            ],
            board: [
              { label: 'scan', value: '5', tone: 'purple' },
              { label: 'quotes read', value: '35', tone: 'teal' },
              { label: 'total', value: '11', tone: 'pink' },
            ],
            say: { text: 'one group, 4 bridges, 5 scans', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
