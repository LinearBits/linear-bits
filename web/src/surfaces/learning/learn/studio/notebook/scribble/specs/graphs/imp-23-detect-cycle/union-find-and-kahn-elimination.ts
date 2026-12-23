import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-23-detect-cycle/union-find-and-kahn-eliminationPart2';
import { slides } from '../_parts/imp-23-detect-cycle/union-find-and-kahn-eliminationShared';

/*
 * Same mazes as the main explainer.
 * Undirected: adj [[1] [0 2 3] [1 3] [2 1 4] [3]] → true. Union-find trace (traced):
 *   0–1 join (1 → 0, size 2) · 1–0 skip · 1–2 join (2 → 0, size 3) · 1–3 join (3 → 0, size 4)
 *   · 2–1 skip · 2–3: find(2) = find(3) = 0 → true. Corridor 3–4 is never checked.
 * Directed: adj [[1 2] [3] [3 4] [] [5] [2]] → true. In-counts [0 1 2 2 1 1], queue [0];
 *   peel 0 (1 → 0, 2 → 1), peel 1 (3 → 1); queue empty, 2 of 6 peeled → true.
 *   Rooms 2, 4, 5 are the loop; 3 is stuck only because loop room 2 slides into it.
 * Without 5 → 2 (traced): peel order 0, 1, 2, 3, 4, 5 → 6 of 6 → false.
 */

const triangle: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'A', x: 10, y: 85 },
    { id: 'B', x: 50, y: 15 },
    { id: 'C', x: 90, y: 85 },
  ],
  edges: [
    { from: 'A', to: 'B' },
    { from: 'A', to: 'C' },
    { from: 'B', to: 'C' },
  ],
};

/* Corridors, plus the captain arrows (child → captain), hidden until a frame draws them. */
const corridors: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 32, y: 50 },
    { id: '2', x: 60, y: 12 },
    { id: '3', x: 60, y: 88 },
    { id: '4', x: 90, y: 88 },
  ],
  edges: [
    { from: '1', to: '0', hidden: true, directed: true },
    { from: '2', to: '0', hidden: true, directed: true },
    { from: '3', to: '0', hidden: true, directed: true },
    { from: '0', to: '1' },
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '1' },
    { from: '3', to: '4' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-23-detect-cycle',
  solution: {
    approachId: 'union-find-and-kahn-elimination',
    label: 'Union-find and Kahn elimination',
    file: 'variants/union-find-and-kahn-elimination.go',
  },
  title: 'Detect Cycle by teams and peeling',
  kicker: 'Join rooms into teams, peel off rooms nobody slides into, and spot the loop',
  steps: [
    {
      id: 'story',
      label: 'The maze',
      title: 'Can you walk in a circle?',
      tone: 'teal',
      body: [
        'You hold the [[orange|map]] of a maze: rooms joined by corridors. Is there a **loop** — a way to walk round and end up where you started?',
        'There are two kinds of maze: one with [[blue|two-way corridors]], and one with [[purple|one-way slides]].',
      ],
      note: 'A loop is called a **cycle**. Answer true if there is one, false if not.',
      scene: {
        kind: 'story',
        headline: 'Does this maze have a loop?',
        props: [
          { icon: 'person', label: 'You', sub: 'map in hand', tone: 'orange' },
          { icon: 'map', label: 'A maze', sub: 'rooms + corridors', tone: 'blue' },
          { icon: 'flag', label: 'A loop?', sub: 'walk in a circle?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: join rooms into teams, then peel rooms away.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk with string, or never walk?',
      tone: 'pink',
      body: [
        'The main way walks deep into the maze with string: in a two-way maze a marked room that isn’t the way back is a loop, and in a one-way maze a slide onto your own string is a loop.',
        'This way never walks anywhere. Two-way: [[blue|join rooms into teams]], one corridor at a time. One-way: [[green|peel off rooms no slide lands in]], and see if any are left.',
      ],
      note: 'Both ways look at each corridor about once, so neither is really faster. This one needs no deep chain of calls.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a loop',
        cards: [
          {
            title: 'String walk',
            lines: ['walk deep (DFS)', 'two-way: not the way back', 'one-way: hit your string'],
            value: 'O(V + E)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Teams + peeling',
            lines: ['two-way: join teams', 'one-way: peel no-entry rooms', 'no walking at all'],
            value: '≈ O(V + E)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Same mazes, same answers. Here we follow teams and peeling.',
      },
    },
    {
      id: 'teams',
      label: 'Teams of rooms',
      title: 'Two-way: a corridor inside one team',
      tone: 'blue',
      body: [
        'Put every room in its own [[blue|team]]. Each corridor joins the teams at its two ends into one bigger team.',
        'But if both ends are **already** in the same team, there was already a way from one to the other. This corridor is a second way — together they make a [[red|loop]].',
      ],
      note: 'A tiny maze of three rooms. Colours show the teams.',
      scene: {
        ...triangle,
        headline: 'Already one team → loop',
        frames: [
          {
            hint: 'Three rooms, three teams: one colour each.',
            tones: { A: 'pink', B: 'blue', C: 'green' },
          },
          {
            hint: 'Corridor A–B: two different teams. Join them — B takes A’s colour.',
            tones: { A: 'pink', B: 'pink', C: 'green' },
            edges: [{ from: 'A', to: 'B', tone: 'pink' }],
          },
          {
            hint: 'Corridor A–C: different teams again. Join — now all three are one team.',
            tones: { A: 'pink', B: 'pink', C: 'pink' },
            edges: [
              { from: 'A', to: 'B', tone: 'pink' },
              { from: 'A', to: 'C', tone: 'pink' },
            ],
          },
          {
            hint: 'Corridor B–C: B and C are already one team (via A). This corridor closes a loop!',
            tones: { A: 'red', B: 'red', C: 'red' },
            edges: [
              { from: 'A', to: 'B', tone: 'red' },
              { from: 'A', to: 'C', tone: 'red' },
              { from: 'B', to: 'C', tone: 'red' },
            ],
            say: { text: 'same team already → loop', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-way',
      label: 'Two-way corridors',
      title: 'Two-way: join teams, corridor by corridor',
      tone: 'blue',
      body: [
        'Go room by room through each room’s corridor list. Every corridor is listed in **both** of its rooms, so it is only handled from its smaller-numbered end.',
        'Ask both rooms for their [[purple|captain]]. Different captains: the smaller team’s captain points to the bigger one’s. Same captain: [[red|loop]].',
      ],
      note: 'Purple arrows point to the captain. The tag on a captain is its team size.',
      scene: {
        ...corridors,
        headline: 'Same captain at both ends → loop',
        frames: [
          {
            hint: 'Every room starts as its own team of 1, with itself as captain.',
            tags: { '0': '1', '1': '1', '2': '1', '3': '1', '4': '1' },
            board: [{ label: 'corridor', value: 'none yet', tone: 'blue' }],
          },
          {
            hint: 'Room 0, corridor 0–1: captains 0 and 1 differ. Join — 1 now points to captain 0.',
            nodes: { '0': 'current' },
            tones: { '0': 'blue', '1': 'blue' },
            tags: { '0': '2', '2': '1', '3': '1', '4': '1' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '1', to: '0', tone: 'purple' },
            ],
            board: [
              { label: 'corridor', value: '0–1', tone: 'blue' },
              { label: 'captains', value: '0 and 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Room 1, corridor 1–0: 0 is the smaller end, so room 0 already handled it. Skip.',
            nodes: { '1': 'current' },
            tones: { '0': 'blue', '1': 'blue' },
            tags: { '0': '2', '2': '1', '3': '1', '4': '1' },
            edges: [
              { from: '0', to: '1', tone: 'faint', style: 'dashed' },
              { from: '1', to: '0', tone: 'purple' },
            ],
            board: [{ label: 'corridor', value: '1–0: skip' }],
          },
          {
            hint: 'Room 1, corridor 1–2: captains 0 and 2 differ. 2 joins the bigger team.',
            nodes: { '1': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            tags: { '0': '3', '3': '1', '4': '1' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '1', to: '2', tone: 'blue' },
              { from: '1', to: '0', tone: 'purple' },
              { from: '2', to: '0', tone: 'purple' },
            ],
            board: [
              { label: 'corridor', value: '1–2', tone: 'blue' },
              { label: 'captains', value: '0 and 2', tone: 'purple' },
            ],
          },
          {
            hint: 'Room 1, corridor 1–3: captains 0 and 3 differ. 3 joins too — a team of 4.',
            nodes: { '1': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '0': '4', '4': '1' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '1', to: '2', tone: 'blue' },
              { from: '3', to: '1', tone: 'blue' },
              { from: '1', to: '0', tone: 'purple' },
              { from: '2', to: '0', tone: 'purple' },
              { from: '3', to: '0', tone: 'purple' },
            ],
            board: [
              { label: 'corridor', value: '1–3', tone: 'blue' },
              { label: 'captains', value: '0 and 3', tone: 'purple' },
            ],
          },
          {
            hint: 'Room 2, corridor 2–1: room 1 already handled it. Skip.',
            nodes: { '2': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '0': '4', '4': '1' },
            edges: [
              { from: '1', to: '2', tone: 'faint', style: 'dashed' },
              { from: '1', to: '0', tone: 'purple' },
              { from: '2', to: '0', tone: 'purple' },
              { from: '3', to: '0', tone: 'purple' },
            ],
            board: [{ label: 'corridor', value: '2–1: skip' }],
          },
          {
            hint: 'Room 2, corridor 2–3: both captains are 0. Already one team — this corridor is a loop!',
            nodes: { '2': 'current', '3': 'current' },
            tones: { '0': 'blue', '1': 'red', '2': 'red', '3': 'red' },
            tags: { '0': '4', '4': '1' },
            edges: [
              { from: '1', to: '2', tone: 'red' },
              { from: '2', to: '3', tone: 'red' },
              { from: '3', to: '1', tone: 'red' },
              { from: '1', to: '0', tone: 'purple' },
              { from: '2', to: '0', tone: 'purple' },
              { from: '3', to: '0', tone: 'purple' },
            ],
            board: [
              { label: 'corridor', value: '2–3', tone: 'red' },
              { label: 'captains', value: '0 and 0', tone: 'red' },
            ],
            say: { text: 'return true — corridor 3–4 is never checked', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'count-in',
      label: 'Slides in',
      title: 'One-way: count the slides in',
      tone: 'orange',
      body: [
        'Teams don’t work for one-way slides: in the diamond 0 → 1 → 3, 0 → 2 → 3 the slide 2 → 3 lands inside one team, yet there is no loop. So count how many slides [[orange|land in]] each room.',
        'A room with **no** slides in can never be on a loop — a loop would have to slide into it. So it is safe to [[green|peel it away]], and its own slides vanish with it.',
      ],
      note: 'Peeling a room can drop a neighbour’s count to 0. Then that one can be peeled too.',
      scene: {
        ...slides,
        headline: 'Tag = slides landing in the room',
        frames: [
          {
            hint: 'Count the arrowheads at each room. Room 2 and room 3 each have two.',
            tags: { '0': '0', '1': '1', '2': '2', '3': '2', '4': '1', '5': '1' },
          },
          {
            hint: 'Room 0 has 0 slides in: no loop can pass through it. It can be peeled.',
            nodes: { '0': 'current' },
            tones: { '0': 'green' },
            tags: { '0': '0', '1': '1', '2': '2', '3': '2', '4': '1', '5': '1' },
            say: { text: 'nothing slides into 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'peel',
      label: 'Peel the rooms',
      title: 'Peel rooms until you are stuck',
      tone: 'green',
      body: [
        'Every room with 0 slides in waits in a [[yellow|queue]]. Take the first, peel it off, and lower the count of each room it slides into. Any room that hits 0 joins the queue.',
        'When the queue runs dry, count the peeled rooms. If some rooms never came off, they are [[red|stuck]] — and something stuck means a loop.',
      ],
      note: 'Stuck rooms are on a loop or downstream of one: room 3 is not on the loop, but it waits for loop room 2.',
      scene: {
        ...slides,
        headline: 'Tag = slides still landing in the room',
        frames: [
          {
            hint: 'Queue every room with 0 slides in: only room 0.',
            nodes: { '0': 'frontier' },
            tags: { '0': '0', '1': '1', '2': '2', '3': '2', '4': '1', '5': '1' },
            strip: { label: 'queue', items: ['0'] },
            board: [{ label: 'peeled', value: '0 of 6', tone: 'green' }],
          },
          {
            hint: 'Peel 0. Slides 0 → 1 and 0 → 2 vanish: room 1 drops to 0 (queue it), room 2 to 1.',
            nodes: { '0': 'done', '1': 'frontier' },
            tags: { '1': '0', '2': '1', '3': '2', '4': '1', '5': '1' },
            edges: [
              { from: '0', to: '1', tone: 'faint', style: 'cross' },
              { from: '0', to: '2', tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'peeled', value: '1 of 6', tone: 'green' }],
          },
          {
            hint: 'Peel 1. Slide 1 → 3 vanishes: room 3 drops to 1. No new count hits 0.',
            hide: ['0'],
            nodes: { '1': 'done' },
            tags: { '2': '1', '3': '1', '4': '1', '5': '1' },
            edges: [{ from: '1', to: '3', tone: 'faint', style: 'cross' }],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'peeled', value: '2 of 6', tone: 'green' }],
          },
          {
            hint: 'The queue is empty. Rooms 2, 3, 4 and 5 are stuck: each still has a slide in.',
            hide: ['0', '1'],
            tones: { '2': 'orange', '3': 'orange', '4': 'orange', '5': 'orange' },
            tags: { '2': '1', '3': '1', '4': '1', '5': '1' },
            strip: { label: 'queue', items: [] },
            board: [{ label: 'peeled', value: '2 of 6', tone: 'orange' }],
          },
          {
            hint: 'Loop 2 → 4 → 5 → 2 never lets go. Room 3 waits on loop room 2, so it is stuck too.',
            hide: ['0', '1'],
            tones: { '2': 'red', '3': 'orange', '4': 'red', '5': 'red' },
            tags: { '2': '1', '3': '1', '4': '1', '5': '1' },
            edges: [
              { from: '2', to: '4', tone: 'red' },
              { from: '4', to: '5', tone: 'red' },
              { from: '5', to: '2', tone: 'red' },
              { from: '2', to: '3', tone: 'orange', style: 'dashed' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'peeled', value: '2 of 6', tone: 'red' }],
            say: { text: '2 peeled ≠ 6 rooms → return true', tone: 'red' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
