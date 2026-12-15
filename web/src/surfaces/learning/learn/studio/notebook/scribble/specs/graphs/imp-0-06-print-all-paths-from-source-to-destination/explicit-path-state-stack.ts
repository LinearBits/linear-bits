import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (directed, the reference spec's mountain): adj 0: [1, 2], 1: [3, 4], 2: [3],
 * 3: [4, 0], 4: [], src 0, dest 4. Cards are named by their spots (013 = 0 → 1 → 3).
 * Pile (top last): [0] → pop 0, push 02 01 → pop 01, push 014 013 → pop 013, skip 0, push 0134
 * → pop 0134 = lodge (route 1) → pop 014 = lodge (route 2) → pop 02, push 023
 * → pop 023, skip 0, push 0234 → pop 0234 = lodge (route 3) → empty.
 * Routes in the order found: [0 1 3 4], [0 1 4], [0 2 3 4]. 8 cards made, at most 3 waiting.
 */

const resort: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '0', x: 50, y: 10 },
    { id: '1', x: 24, y: 42 },
    { id: '2', x: 76, y: 42 },
    { id: '3', x: 50, y: 72 },
    { id: '4', x: 24, y: 100 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '3' },
    { from: '3', to: '4' },
    { from: '3', to: '0' },
  ],
};

const names = { '0': 'top', '4': 'lodge' };

type Edge = NonNullable<GraphFrame['edges']>[number];
const ski = (from: string, to: string): Edge => ({ from, to, tone: 'orange' });
const next = (from: string, to: string): Edge => ({
  from,
  to,
  tone: 'orange',
  style: 'dashed',
});
const done = (from: string, to: string): Edge => ({ from, to, tone: 'pink' });
const lift: Edge = { from: '3', to: '0', tone: 'red', style: 'cross' };

const routes: NonNullable<GraphFrame['board']> = [
  { label: 'route 1', value: '0 1 3 4' },
  { label: 'route 2', value: '0 1 4' },
  { label: 'route 3', value: '0 2 3 4' },
];
const pick = (k: number): NonNullable<GraphFrame['board']> =>
  routes.map((chip, i) => (i === k ? { ...chip, tone: 'pink' } : chip));

const spec: ScribbleSpec = {
  itemId: 'imp-0-06-print-all-paths-from-source-to-destination',
  solution: {
    approachId: 'explicit-path-state-stack',
    label: 'Explicit path-state stack',
    file: 'variants/explicit-path-state-stack.go',
  },
  title: 'All Paths with a pile of route cards',
  kicker: 'Every half-skied route gets its own card and its own marks — nothing to undo',
  steps: [
    {
      id: 'story',
      label: 'The mountain',
      title: 'Every way down the mountain',
      tone: 'teal',
      body: [
        'Ski slopes only go [[orange|downhill]] — one way. There’s also a [[purple|lift]] that carries you from spot 3 back up to the top.',
        'List **every** route from the top (spot 0) to the lodge (spot 4) that never visits the same spot twice.',
      ],
      note: 'Without the “never twice” rule, the lift would give you infinitely many routes.',
      scene: {
        kind: 'story',
        headline: 'List every route from top to lodge',
        props: [
          { icon: 'mountain', label: 'Top', sub: 'spot 0', tone: 'teal' },
          { icon: 'map', label: 'Slopes + a lift', sub: 'follow the arrows', tone: 'orange' },
          { icon: 'house', label: 'Lodge', sub: 'spot 4', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: every half-done route gets its own card.',
      },
    },
    {
      id: 'map',
      label: 'The trail map',
      title: 'Slopes down, one lift up',
      tone: 'blue',
      body: [
        'Each spot is a node and each slope a one-way arrow. The lift 3 → 0 (purple) makes a loop: 0 → 1 → 3 → 0 …',
      ],
      note: 'Each spot’s arrows are tried in this list order, so routes are found in that order too.',
      scene: {
        ...resort,
        headline: 'Five spots, six slopes, one lift',
        frames: [
          {
            hint: 'Slopes — 0: 1, 2 · 1: 3, 4 · 2: 3 · 3: 4, then the lift to 0 · 4: none',
            tags: names,
            edges: [{ from: '3', to: '0', tone: 'purple', style: 'dashed' }],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Undo the marks, or copy them?',
      tone: 'pink',
      body: [
        'The main way skis **one** route at a time: mark a spot on the way down, explore, then pop it and wipe its mark on the way back up.',
        'This way writes every half-done route on its own [[yellow|card]], with [[green|its own marks]]. Taking a slope makes a new card — a copy — so nothing ever has to be wiped.',
      ],
      note: 'Same routes, no recursion, no undo. The price: every card is a full copy of a route and its marks, so memory grows with the cards waiting.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the marks right',
        cards: [
          {
            title: 'Mark, then wipe',
            lines: ['one shared route', 'wipe marks coming back', 'the main way'],
            value: 'undo',
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'Route cards',
            lines: ['a pile of route cards', 'each with its own marks', 'copy for every slope'],
            value: 'copy',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the pile of cards.',
      },
    },
    {
      id: 'idea',
      label: 'Own marks',
      title: 'Each card keeps its own marks',
      tone: 'orange',
      body: [
        'A card holds a route **and** which spots it has used. Card [[orange|013]] means 0 → 1 → 3, with 0, 1 and 3 marked.',
        'Card [[blue|02]] has its own marks: just 0 and 2. Spot 3 being used on card 013 can’t hide it from card 02.',
      ],
      note: 'Card names list their spots: 0134 means 0 → 1 → 3 → 4. The newest card sits on top of the pile.',
      scene: {
        ...resort,
        headline: 'Two cards, two sets of marks',
        frames: [
          {
            hint: 'Card 013 (orange) has 3 marked. Card 02 (blue) has only 0 and 2 marked.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: { '1': 'orange', '2': 'blue', '3': 'orange' },
            tags: names,
            edges: [
              ski('0', '1'),
              ski('1', '3'),
              { from: '0', to: '2', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue', style: 'dashed' },
            ],
            strip: { label: 'stack', items: ['02', '014', '013'] },
            say: { text: 'later, card 02 can still ski through 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Work the pile',
      title: 'Work through the pile',
      tone: 'green',
      body: [
        'Take the top card. Ends at the lodge? Save its route. Otherwise try its slopes **backwards** (so the first slope’s card lands on top) and make a new card for every spot not marked on this card.',
        'Orange = the card in hand. Dashed = new cards. Pink = a saved route.',
      ],
      note: 'Spot 3 is used by two routes — possible because card 02 never saw card 013’s marks.',
      scene: {
        ...resort,
        headline: 'The pile holds the half-done routes',
        frames: [
          {
            hint: 'The pile starts with one card: route 0, with only 0 marked.',
            nodes: { '0': 'current' },
            tags: names,
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'routes found', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Take card 0. Slopes backwards: 2 → new card 02, then 1 → card 01 on top.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            tags: names,
            edges: [next('0', '1'), next('0', '2')],
            strip: { label: 'stack', items: ['02', '01'] },
            board: [{ label: 'routes found', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Take card 01. Slopes backwards: 4 → card 014, then 3 → card 013 on top.',
            nodes: { '0': 'visited', '1': 'current', '3': 'frontier', '4': 'frontier' },
            tags: names,
            edges: [ski('0', '1'), next('1', '3'), next('1', '4')],
            strip: { label: 'stack', items: ['02', '014', '013'] },
            board: [
              { label: 'card', value: '0 → 1', tone: 'orange' },
              { label: 'routes found', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Take card 013. The lift → 0 is marked on this card: skip. 4 → card 0134.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current', '4': 'frontier' },
            tags: names,
            edges: [ski('0', '1'), ski('1', '3'), lift, next('3', '4')],
            strip: { label: 'stack', items: ['02', '014', '0134'] },
            board: [
              { label: 'card', value: '0 → 1 → 3', tone: 'orange' },
              { label: 'routes found', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Take card 0134: it ends at the lodge! Save route 1: 0 → 1 → 3 → 4.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'visited', '4': 'current' },
            tags: names,
            edges: [done('0', '1'), done('1', '3'), done('3', '4')],
            strip: { label: 'stack', items: ['02', '014'] },
            board: [
              { label: 'card', value: '0 → 1 → 3 → 4', tone: 'orange' },
              { label: 'routes found', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Take card 014: the lodge again! Save route 2: 0 → 1 → 4.',
            nodes: { '0': 'visited', '1': 'visited', '4': 'current' },
            tags: names,
            edges: [done('0', '1'), done('1', '4')],
            strip: { label: 'stack', items: ['02'] },
            board: [
              { label: 'card', value: '0 → 1 → 4', tone: 'orange' },
              { label: 'routes found', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Take card 02. Its marks are only 0 and 2, so 3 is free: new card 023.',
            nodes: { '0': 'visited', '2': 'current', '3': 'frontier' },
            tags: names,
            edges: [ski('0', '2'), next('2', '3')],
            strip: { label: 'stack', items: ['023'] },
            board: [
              { label: 'card', value: '0 → 2', tone: 'orange' },
              { label: 'routes found', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Take card 023. The lift → 0 is marked here too: skip. 4 → card 0234.',
            nodes: { '0': 'visited', '2': 'visited', '3': 'current', '4': 'frontier' },
            tags: names,
            edges: [ski('0', '2'), ski('2', '3'), lift, next('3', '4')],
            strip: { label: 'stack', items: ['0234'] },
            board: [
              { label: 'card', value: '0 → 2 → 3', tone: 'orange' },
              { label: 'routes found', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Take card 0234: the lodge! Save route 3. The pile is empty: done.',
            nodes: { '0': 'visited', '2': 'visited', '3': 'visited', '4': 'current' },
            tags: names,
            edges: [done('0', '2'), done('2', '3'), done('3', '4')],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'card', value: '0 → 2 → 3 → 4', tone: 'orange' },
              { label: 'routes found', value: '3', tone: 'pink' },
            ],
            say: { text: '3 routes, and not a single mark was wiped', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the three routes',
      tone: 'pink',
      body: [
        'In the order they were found: [[pink|0 → 1 → 3 → 4]], then [[pink|0 → 1 → 4]], then [[pink|0 → 2 → 3 → 4]] — the same order as the main way.',
        'Press play to see each one on the map.',
      ],
      note: 'Answer: three routes — 0 1 3 4, 0 1 4 and 0 2 3 4.',
      scene: {
        ...resort,
        headline: 'Three ways down',
        frames: [
          {
            hint: 'Route 1: top → 1 → 3 → lodge.',
            nodes: { '0': 'done', '1': 'done', '3': 'done', '4': 'done' },
            tags: names,
            edges: [done('0', '1'), done('1', '3'), done('3', '4')],
            board: pick(0),
          },
          {
            hint: 'Route 2: top → 1 → lodge. The shortest one.',
            nodes: { '0': 'done', '1': 'done', '4': 'done' },
            tags: names,
            edges: [done('0', '1'), done('1', '4')],
            board: pick(1),
          },
          {
            hint: 'Route 3: top → 2 → 3 → lodge.',
            nodes: { '0': 'done', '2': 'done', '3': 'done', '4': 'done' },
            tags: names,
            edges: [done('0', '2'), done('2', '3'), done('3', '4')],
            board: pick(2),
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What copies cost',
      title: 'Every slope taken is a copy',
      tone: 'purple',
      body: [
        'Each new card copies the whole route so far **and** all five marks. On our mountain that makes 8 cards in all, with at most 3 waiting on the pile at once.',
        'On a big mountain the pile can hold many long cards. That is the O(V · B) memory, where B counts the half-done routes.',
      ],
      note: 'The main way keeps just one route and one set of marks, and pays with an undo after every slope.',
      scene: {
        kind: 'cards',
        headline: 'The cards on our mountain',
        cards: [
          {
            title: 'Cards made',
            lines: ['1 starting card', '+ 7 copies'],
            value: '8',
            tone: 'orange',
            icon: 'cards',
          },
          {
            title: 'Most waiting',
            lines: ['on the pile', 'at the same time'],
            value: '3',
            tone: 'yellow',
            icon: 'box',
          },
          {
            title: 'One copy',
            lines: ['the route so far', '+ all 5 marks'],
            value: 'O(V)',
            tone: 'purple',
            icon: 'scroll',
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
        'A state is one card: its spot, its route and its marks. The loop takes the top card, saves it at the lodge, or copies it once for every unmarked slope.',
      ],
      note: 'Saved routes need no extra copy: every card’s route is already its own slice.',
      scene: {
        kind: 'code',
        code: 'func printAllPathsFromSourceToDestin(adj [][]int, src, dest int) [][]int {\n\ttype state struct {\n\t\tvertex  int\n\t\tpath    []int\n\t\tvisited []bool\n\t}\n\tvisited := make([]bool, len(adj))\n\tvisited[src] = true\n\tstack := []state{{vertex: src, path: []int{src}, visited: visited}}\n\tpaths := [][]int{}\n\tfor len(stack) > 0 {\n\t\tindex := len(stack) - 1\n\t\tcurrent := stack[index]\n\t\tstack = stack[:index]\n\t\tif current.vertex == dest {\n\t\t\tpaths = append(paths, current.path)\n\t\t\tcontinue\n\t\t}\n\t\tfor neighborIndex := len(adj[current.vertex]) - 1; neighborIndex >= 0; neighborIndex-- {\n\t\t\tneighbor := adj[current.vertex][neighborIndex]\n\t\t\tif current.visited[neighbor] {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tnextPath := append(append([]int(nil), current.path...), neighbor)\n\t\t\tnextVisited := append([]bool(nil), current.visited...)\n\t\t\tnextVisited[neighbor] = true\n\t\t\tstack = append(stack, state{vertex: neighbor, path: nextPath, visited: nextVisited})\n\t\t}\n\t}\n\treturn paths\n}\n',
        notes: [
          {
            match: 'type state struct {',
            note: 'one route card',
            tone: 'yellow',
            role: 'setup',
            why: 'A card holds everything one half-done route needs, so nothing has to be undone later.',
          },
          {
            match: 'path    []int',
            note: 'the route so far',
            tone: 'orange',
            role: 'setup',
            why: 'Each card owns its route, like 0 → 1 → 3 on card 013.',
          },
          {
            match: 'visited []bool',
            note: 'this card’s own marks',
            tone: 'green',
            role: 'setup',
            why: 'Spot 3 used on card 013 can’t hide it from card 02, because each card has its own marks.',
          },
          {
            match: 'visited := make([]bool, len(adj))',
            note: 'marks for the first card',
            tone: 'green',
            role: 'setup',
            why: 'The very first card starts with nothing used yet.',
          },
          {
            match: 'visited[src] = true',
            note: 'the top is used',
            tone: 'green',
            role: 'store',
            why: 'A route may not come back to spot 0, so the lift 3 → 0 is blocked.',
          },
          {
            match: 'stack := []state{{vertex: src, path: []int{src}, visited: visited}}',
            note: 'the pile starts with one card',
            tone: 'yellow',
            role: 'setup',
            why: 'Card 0 is the only half-done route at the start.',
          },
          {
            match: 'paths := [][]int{}',
            note: 'the saved routes',
            tone: 'pink',
            role: 'setup',
            why: 'Routes go here as cards reach the lodge.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'while cards are waiting',
            tone: 'yellow',
            role: 'loop',
            why: '8 cards are made in all; when the pile is empty every route is found.',
          },
          {
            match: 'index := len(stack) - 1',
            note: 'the top of the pile',
            tone: 'yellow',
            role: 'lookup',
            why: 'The newest card is worked first, so routes come out in the main way’s order.',
          },
          {
            match: 'current := stack[index]',
            note: 'take the top card',
            tone: 'yellow',
            role: 'pop',
            why: 'The card in hand: its spot, route and marks.',
          },
          {
            match: 'stack = stack[:index]',
            note: 'off the pile',
            tone: 'yellow',
            role: 'pop',
            why: 'Each card is worked exactly once.',
          },
          {
            match: 'if current.vertex == dest {',
            note: 'card ends at the lodge?',
            tone: 'pink',
            role: 'compare',
            why: 'Card 0134 is the first to reach spot 4.',
          },
          {
            match: 'paths = append(paths, current.path)',
            note: 'save its route',
            tone: 'pink',
            role: 'push',
            why: 'Safe to save without copying: no other card ever changes this card’s route.',
          },
          {
            match: 'continue',
            note: 'nothing past the lodge',
            tone: 'pink',
            role: 'guard',
            why: 'Spot 4 has no slopes out, and a route ends at the lodge anyway.',
          },
          {
            match:
              'for neighborIndex := len(adj[current.vertex]) - 1; neighborIndex >= 0; neighborIndex-- {',
            note: 'slopes backwards: first slope on top',
            tone: 'purple',
            role: 'loop',
            why: 'Pushing 02 then 01 puts 01 on top, so the first slope is still tried first.',
          },
          {
            match: 'neighbor := adj[current.vertex][neighborIndex]',
            note: 'the spot this slope reaches',
            tone: 'purple',
            role: 'lookup',
            why: 'Read from the back of the slope list.',
          },
          {
            match: 'if current.visited[neighbor] {',
            note: 'marked on this card? skip',
            tone: 'red',
            role: 'guard',
            why: 'On card 013 the lift leads to 0, already used, so no card is made for it.',
          },
          {
            match: 'continue',
            note: 'try the next slope',
            tone: 'red',
            role: 'guard',
            why: 'A route never visits the same spot twice.',
          },
          {
            match: 'nextPath := append(append([]int(nil), current.path...), neighbor)',
            note: 'new card: copy the route, add the spot',
            tone: 'orange',
            role: 'store',
            why: 'A fresh copy, so cards 013 and 014 don’t share one slice. That copy is this way’s memory cost.',
          },
          {
            match: 'nextVisited := append([]bool(nil), current.visited...)',
            note: 'copy this card’s marks…',
            tone: 'green',
            role: 'store',
            why: 'Copying marks instead of wiping them on the way back is what makes undo unnecessary.',
          },
          {
            match: 'nextVisited[neighbor] = true',
            note: '…and mark the new spot',
            tone: 'green',
            role: 'store',
            why: 'Only the new card sees this mark.',
          },
          {
            match:
              'stack = append(stack, state{vertex: neighbor, path: nextPath, visited: nextVisited})',
            note: 'put the new card on the pile',
            tone: 'yellow',
            role: 'push',
            why: 'At most 3 cards wait at once here; on a big mountain the pile can grow large.',
          },
          {
            match: 'return paths',
            note: 'all three routes',
            tone: 'pink',
            role: 'result',
            why: '[0 1 3 4], [0 1 4], [0 2 3 4], in the same order as the main way.',
          },
        ],
        cost: {
          time: 'every card made and checked → O(V · B)',
          space: 'waiting cards plus saved routes → O(V · B)',
        },
      },
    },
  ],
};

export default spec;
