import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (directed, the reference spec's level): adj 0: [1, 2], 1: [3], 2: [4],
 * 3: [0, 5], 4: [5], 5: [6], 6: [].
 * hasPath(0 → 6): visit 0 → visit 1 → visit 3 (portal 3→0 chalked, skip) → visit 5,
 *   whose portal is 6 = the treasure → true passes back up 3, 1, 0. Rooms 2 and 4 never visited.
 * hasPath(4 → 0): visit 4 → visit 5 → visit 6 (no portals) → false, false, false.
 */

const portals: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '0', x: 4, y: 50 },
    { id: '1', x: 28, y: 12 },
    { id: '2', x: 28, y: 88 },
    { id: '3', x: 54, y: 12 },
    { id: '4', x: 54, y: 88 },
    { id: '5', x: 78, y: 50 },
    { id: '6', x: 96, y: 50 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '3', to: '0' },
    { from: '3', to: '5' },
    { from: '4', to: '5' },
    { from: '5', to: '6' },
  ],
};

const goal = { '0': 'start', '6': 'goal' };
const back = { '4': 'start', '0': 'goal' };

const spec: ScribbleSpec = {
  itemId: 'imp-0-05-has-path-from-source-to-destination',
  solution: {
    approachId: 'recursive-dfs-reachability',
    label: 'Recursive DFS reachability',
    file: 'variants/recursive-dfs.go',
  },
  title: 'Has Path by diving deep',
  kicker: 'Dive through the portals one chain at a time, and back up at dead ends',
  steps: [
    {
      id: 'story',
      label: 'The portals',
      title: 'Can you reach the treasure?',
      tone: 'teal',
      body: [
        'In a game level, rooms are linked by [[purple|one-way portals]]: step in, and you pop out in another room — but you can’t come back the same way.',
        'You start in [[teal|room 0]]. Is there any chain of portals that gets you to the [[pink|treasure in room 6]]? Just yes or no.',
      ],
      note: 'Already standing in the treasure room? Then the answer is yes straight away.',
      scene: {
        kind: 'story',
        headline: 'Can you get from room 0 to the treasure?',
        props: [
          { icon: 'door', label: 'Start room', sub: 'room 0', tone: 'teal' },
          { icon: 'rocket', label: 'One-way portals', sub: 'no way back', tone: 'purple' },
          { icon: 'gem', label: 'Treasure', sub: 'room 6', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: dive through one portal chain at a time.',
      },
    },
    {
      id: 'map',
      label: 'The level',
      title: 'Rooms and arrows',
      tone: 'blue',
      body: [
        'Each room is a node and each portal is a one-way **arrow**. Room 3 has a portal leading **back** to room 0 — a loop!',
      ],
      note: 'Loops are why we need to remember which rooms we have already been to.',
      scene: {
        ...portals,
        headline: 'Seven rooms, eight portals',
        frames: [
          {
            hint: 'Portals — 0: 1, 2 · 1: 3 · 2: 4 · 3: 0, 5 · 4: 5 · 5: 6 · 6: none',
            tags: goal,
            edges: [{ from: '3', to: '0', tone: 'purple', style: 'dashed' }],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Flood out, or dive deep?',
      tone: 'pink',
      body: [
        'The main way floods outwards with a queue: every room one portal away, then two, then three.',
        'This way [[orange|dives]]: through the first portal, then the first portal from there, and so on. Only at a dead end does it back up and try the next portal. Both chalk rooms so loops can’t trap them.',
      ],
      note: 'Same answer, same O(V + E) work. The dive needs no queue, but each room it is inside is a nested call — up to V of them on a long chain.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search the level',
        cards: [
          {
            title: 'Flood + chalk',
            lines: ['near rooms first', 'rooms wait in a queue', 'the main way'],
            value: 'BFS',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Dive + chalk',
            lines: ['first portal, then deeper', 'dead end? back up', 'one call per room'],
            value: 'DFS',
            tone: 'orange',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the dive.',
      },
    },
    {
      id: 'idea',
      label: 'Chalk, then dive',
      title: 'Chalk the room, then dive',
      tone: 'orange',
      body: [
        'Stepping into a room, [[green|chalk it]] first. Then try its portals in order: the treasure behind one? Say true! A new room? **Dive into it** and wait for its answer.',
        'The rooms you are inside right now stack up like plates: the newest call sits on top.',
      ],
      note: 'A chalked room is never entered twice, so even the loop 0 → 1 → 3 → 0 can’t keep the dive going forever.',
      scene: {
        ...portals,
        headline: 'Inside rooms 0, 1 and 3',
        frames: [
          {
            hint: 'Deep inside 0 → 1 → 3, the portal back to 0 hits a chalked room: skip it.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current' },
            tags: goal,
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
              { from: '3', to: '0', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3'] },
            say: { text: 'chalked rooms are never entered twice', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Dive from room 0',
      title: 'Dive from room 0',
      tone: 'green',
      body: [
        'Room 0 isn’t the treasure, so call visit(0). Each new room is a new call on the [[yellow|stack]]; each portal is checked against the treasure **before** the chalk.',
      ],
      note: 'The treasure is spotted through a portal, so room 6 itself never gets a call.',
      scene: {
        ...portals,
        headline: 'The stack is the rooms you are inside',
        frames: [
          {
            hint: '0 isn’t the treasure, so start: visit(0) chalks room 0.',
            nodes: { '0': 'current' },
            tags: goal,
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: '0’s first portal → 1: not the treasure, not chalked → dive in. Chalk 1.',
            nodes: { '0': 'visited', '1': 'current' },
            tags: goal,
            edges: [{ from: '0', to: '1', tone: 'green' }],
            strip: { label: 'stack', items: ['0', '1'] },
          },
          {
            hint: '1’s portal → 3: not the treasure, new → dive in. Chalk 3.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current' },
            tags: goal,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3'] },
          },
          {
            hint: '3’s first portal → 0: not the treasure, and chalked. Skip it.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current' },
            tags: goal,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              { from: '3', to: '0', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3'] },
          },
          {
            hint: '3’s next portal → 5: not the treasure, new → dive in. Chalk 5.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'visited', '5': 'current' },
            tags: goal,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              { from: '3', to: '5', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3', '5'] },
          },
          {
            hint: '5’s portal leads to 6 — the treasure! visit(5) returns true.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'visited', '5': 'current' },
            tones: { '6': 'pink' },
            tags: goal,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              { from: '3', to: '5', tone: 'green' },
              { from: '5', to: '6', tone: 'pink' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3', '5'] },
          },
          {
            hint: 'true passes back up: visit(3), visit(1), visit(0) each return true at once.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'dim',
              '3': 'done',
              '4': 'dim',
              '5': 'done',
            },
            tones: { '6': 'pink' },
            tags: goal,
            edges: [
              { from: '0', to: '1', tone: 'pink' },
              { from: '1', to: '3', tone: 'pink' },
              { from: '3', to: '5', tone: 'pink' },
              { from: '5', to: '6', tone: 'pink' },
            ],
            strip: { label: 'stack', items: [] },
            say: { text: 'true — rooms 2 and 4 were never even entered', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'no-way',
      label: 'No way back',
      title: 'From room 4 back to room 0?',
      tone: 'red',
      body: [
        'New question: start in room 4. Can you reach room 0?',
        'The dive goes 4 → 5 → 6, and room 6 has no portals at all. Every call backs up with false, so the answer is [[red|false]].',
      ],
      note: 'One-way arrows matter: 3 → 0 exists, but nothing from 4’s side ever reaches 3.',
      scene: {
        ...portals,
        headline: 'Start in 4, look for 0',
        frames: [
          {
            hint: 'Room 4 isn’t room 0, so start: visit(4) chalks room 4.',
            nodes: { '4': 'current' },
            tags: back,
            strip: { label: 'stack', items: ['4'] },
          },
          {
            hint: '4’s portal → 5: not room 0, new → dive in. Chalk 5.',
            nodes: { '4': 'visited', '5': 'current' },
            tags: back,
            edges: [{ from: '4', to: '5', tone: 'green' }],
            strip: { label: 'stack', items: ['4', '5'] },
          },
          {
            hint: '5’s portal → 6: not room 0, new → dive in. Chalk 6.',
            nodes: { '4': 'visited', '5': 'visited', '6': 'current' },
            tags: back,
            edges: [
              { from: '4', to: '5', tone: 'green' },
              { from: '5', to: '6', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['4', '5', '6'] },
          },
          {
            hint: 'Room 6 has no portals: a dead end. visit(6) returns false; back up to 5.',
            nodes: { '4': 'visited', '5': 'current', '6': 'done' },
            tags: back,
            edges: [
              { from: '4', to: '5', tone: 'green' },
              { from: '5', to: '6', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['4', '5'] },
          },
          {
            hint: '5 has no more portals: false. Back in 4, no more portals either: false.',
            nodes: {
              '0': 'dim',
              '1': 'dim',
              '2': 'dim',
              '3': 'dim',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tags: back,
            strip: { label: 'stack', items: [] },
            say: { text: 'room 0 can’t be reached from room 4', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        'From room 0 the treasure is reachable: [[pink|true]]. The stack at that moment, 0 → 1 → 3 → 5, plus the last portal to 6, is a working route.',
        'From room 4, room 0 is not: [[red|false]]. Same answers as the flood — found by diving instead.',
      ],
      note: 'Answers: hasPath(0, 6) = true, hasPath(4, 0) = false.',
      scene: {
        ...portals,
        headline: 'One way in, no way back',
        frames: [
          {
            hint: 'The dive’s stack was the route: 0 → 1 → 3 → 5, then the portal to 6.',
            nodes: { '0': 'done', '1': 'done', '3': 'done', '5': 'done', '6': 'current' },
            tones: { '6': 'pink' },
            tags: goal,
            edges: [
              { from: '0', to: '1', tone: 'pink' },
              { from: '1', to: '3', tone: 'pink' },
              { from: '3', to: '5', tone: 'pink' },
              { from: '5', to: '6', tone: 'pink' },
            ],
            board: [
              { label: '0 to 6', value: 'true', tone: 'pink' },
              { label: '4 to 0', value: 'false', tone: 'red' },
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
        'visit is one room of the dive: chalk it, then check each portal — treasure first, then “new room? dive in”. A true from any call is passed straight back up.',
      ],
      note: 'The && means a chalked room is never called again.',
      scene: {
        kind: 'code',
        code: 'func hasPathFromSourceToDestina(adj [][]int, src, dest int) bool {\n\tif src == dest {\n\t\treturn true\n\t}\n\tvisited := make([]bool, len(adj))\n\tvar visit func(int) bool\n\tvisit = func(vertex int) bool {\n\t\tvisited[vertex] = true\n\t\tfor _, neighbor := range adj[vertex] {\n\t\t\tif neighbor == dest {\n\t\t\t\treturn true\n\t\t\t}\n\t\t\tif !visited[neighbor] && visit(neighbor) {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t\treturn false\n\t}\n\treturn visit(src)\n}\n',
        notes: [
          {
            match: 'if src == dest {',
            note: 'already in the treasure room → true',
            tone: 'pink',
            role: 'guard',
            why: 'The dive only checks portals, so the case of starting on the treasure is answered here.',
          },
          {
            match: 'return true',
            note: 'no portal needed',
            tone: 'pink',
            role: 'result',
            why: 'Zero portals is a perfectly good route.',
          },
          {
            match: 'visited := make([]bool, len(adj))',
            note: 'the chalk marks',
            tone: 'green',
            role: 'setup',
            why: 'Without chalk, the portal 3 → 0 would send the dive round the loop forever.',
          },
          {
            match: 'var visit func(int) bool',
            note: 'a helper that can call itself',
            tone: 'purple',
            role: 'setup',
            why: 'Declared first, so the helper can name itself inside its own body.',
          },
          {
            match: 'visit = func(vertex int) bool {',
            note: 'one call = standing in one room',
            tone: 'purple',
            role: 'setup',
            why: 'The call stack remembers the rooms we are inside, so no queue or stack slice is needed.',
          },
          {
            match: 'visited[vertex] = true',
            note: 'step in: chalk this room',
            tone: 'green',
            role: 'store',
            why: 'Chalk first, so a loop that leads back here is skipped.',
          },
          {
            match: 'for _, neighbor := range adj[vertex] {',
            note: 'try each portal in order',
            tone: 'orange',
            role: 'loop',
            why: 'Room 1’s only portal goes to 3, so the dive goes deeper right away.',
          },
          {
            match: 'if neighbor == dest {',
            note: 'portal to the treasure? true!',
            tone: 'pink',
            role: 'compare',
            why: 'Checked before the chalk, so the treasure is spotted one room early: from 5, its portal is 6.',
          },
          {
            match: 'return true',
            note: 'found it!',
            tone: 'pink',
            role: 'result',
            why: 'true passes straight back up 5, 3, 1, 0 without trying room 2.',
          },
          {
            match: 'if !visited[neighbor] && visit(neighbor) {',
            note: 'new room: dive in — did it find it?',
            tone: 'orange',
            role: 'recurse',
            why: 'At 3 the portal to 0 is chalked, so the dive takes 5 instead.',
          },
          {
            match: 'return true',
            note: 'the dive below found it',
            tone: 'pink',
            role: 'result',
            why: 'One yes is enough, so the rest of this room’s portals are skipped.',
          },
          {
            match: 'return false',
            note: 'dead end: back up with false',
            tone: 'red',
            role: 'result',
            why: 'From 4 the dive hits 6 with no portals, so false travels back up.',
          },
          {
            match: 'return visit(src)',
            note: 'start the dive in the start room',
            tone: 'teal',
            role: 'recurse',
            why: 'One dive from room 0 answers it: true. Rooms 2 and 4 are never visited.',
          },
        ],
        cost: {
          time: 'each room entered once, each portal tried once → O(V + E)',
          space: 'chalk marks plus up to V nested calls → O(V)',
        },
      },
    },
  ],
};

export default spec;
