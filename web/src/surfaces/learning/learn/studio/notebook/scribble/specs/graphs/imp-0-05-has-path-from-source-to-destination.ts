import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (directed): adj 0: [1, 2], 1: [3], 2: [4], 3: [0, 5], 4: [5], 5: [6], 6: [].
 * hasPath(0 → 6) = true (spotted while taking 5). hasPath(4 → 0) = false.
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

const spec: ScribbleSpec = {
  itemId: 'imp-0-05-has-path-from-source-to-destination',
  title: 'How Has Path works',
  kicker: 'A game level, one-way portals, and a treasure room: can you get there?',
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
        footer: 'Portals only work one way: follow the arrows.',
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
            tags: { '0': 'start', '6': 'goal' },
            edges: [{ from: '3', to: '0', tone: 'purple', style: 'dashed' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Every route?',
      title: 'Try every route?',
      tone: 'pink',
      body: [
        'Listing every chain of portals sounds simple, but the loop 0 → 1 → 3 → 0 → 1 → … means some chains go on forever.',
        'Instead, flood outwards from the start, [[green|chalk]] each room the first time you see it, and never go into a chalked room again.',
      ],
      note: 'We don’t care which route — only whether one exists.',
      scene: {
        kind: 'cards',
        headline: 'Loops make routes go on forever',
        cards: [
          {
            title: 'Try every route',
            lines: ['list every portal chain', 'loops: 0 → 1 → 3 → 0 …', 'might never end'],
            value: '∞',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Flood + chalk',
            lines: ['spread out from the start', 'chalk every new room', 'stop at the treasure'],
            value: 'BFS',
            tone: 'blue',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Chalk stops loops',
      title: 'Chalk breaks the loop',
      tone: 'orange',
      body: [
        'When the flood reaches room 3, one portal leads back to room 0. Room 0 is already chalked, so we ignore that portal.',
        'Every room gets chalked at most once, so the flood **must** finish.',
      ],
      note: 'The code also checks “is this the treasure?” before the chalk — so it stops one step early.',
      scene: {
        ...portals,
        headline: 'Room 0 is chalked: skip that portal',
        frames: [
          {
            hint: 'Room 3’s portal back to 0 leads to a chalked room — ignore it, no loop.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'visited',
              '3': 'current',
              '4': 'visited',
            },
            tags: { '0': 'start', '6': 'goal' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
              { from: '3', to: '0', tone: 'red', style: 'cross' },
            ],
            say: { text: 'chalked rooms are never queued twice', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'flood',
      label: 'Flood from room 0',
      title: 'Flood out from room 0',
      tone: 'green',
      body: [
        'Chalk the start and put it in a [[yellow|queue]]. Take the front room and look through each of its portals: the treasure? Done — true! A new room? Chalk it and queue it.',
      ],
      note: 'The treasure is spotted while looking through a portal, before it ever joins the queue.',
      scene: {
        ...portals,
        headline: 'Front of the queue goes next',
        frames: [
          {
            hint: 'Room 0 isn’t the treasure, so search. Chalk 0 and queue it.',
            nodes: { '0': 'frontier' },
            tags: { '0': 'start', '6': 'goal' },
            strip: { label: 'queue', items: ['0'] },
          },
          {
            hint: 'Take 0. Portals to 1 and 2: not the treasure, not chalked → chalk, queue.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            tags: { '0': 'start', '6': 'goal' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '2', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['1', '2'] },
          },
          {
            hint: 'Take 1. Portal to 3: new → chalk, queue.',
            nodes: { '0': 'done', '1': 'current', '2': 'frontier', '3': 'frontier' },
            tags: { '0': 'start', '6': 'goal' },
            edges: [{ from: '1', to: '3', tone: 'green' }],
            strip: { label: 'queue', items: ['2', '3'] },
          },
          {
            hint: 'Take 2. Portal to 4: new → chalk, queue.',
            nodes: { '0': 'done', '1': 'done', '2': 'current', '3': 'frontier', '4': 'frontier' },
            tags: { '0': 'start', '6': 'goal' },
            edges: [{ from: '2', to: '4', tone: 'green' }],
            strip: { label: 'queue', items: ['3', '4'] },
          },
          {
            hint: 'Take 3. Portal back to 0: chalked — ignore it. Portal to 5: new → chalk, queue.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'current',
              '4': 'frontier',
              '5': 'frontier',
            },
            tags: { '0': 'start', '6': 'goal' },
            edges: [
              { from: '3', to: '0', tone: 'faint', style: 'dashed' },
              { from: '3', to: '5', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['4', '5'] },
          },
          {
            hint: 'Take 4. Its portal goes to 5 — already chalked. Nothing new.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'current',
              '5': 'frontier',
            },
            tags: { '0': 'start', '6': 'goal' },
            edges: [{ from: '4', to: '5', tone: 'faint', style: 'dashed' }],
            strip: { label: 'queue', items: ['5'] },
          },
          {
            hint: 'Take 5. Its portal leads to 6 — the treasure! Return true at once.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'current',
            },
            tones: { '6': 'pink' },
            tags: { '0': 'start', '6': 'goal' },
            edges: [{ from: '5', to: '6', tone: 'pink' }],
            strip: { label: 'queue', items: [] },
            say: { text: 'true — room 6 never even had to join the queue', tone: 'pink' },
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
        'Same flood. But from 4 the portals only lead forward, to 5 and then 6, and room 6 has no portals at all. The queue empties: [[red|false]].',
      ],
      note: 'One-way arrows matter: 3 → 0 exists, but nothing from 4’s side ever reaches 3.',
      scene: {
        ...portals,
        headline: 'Start in 4, look for 0',
        frames: [
          {
            hint: 'Room 4 isn’t room 0, so search. Chalk 4 and queue it.',
            nodes: { '4': 'frontier' },
            tags: { '4': 'start', '0': 'goal' },
            strip: { label: 'queue', items: ['4'] },
          },
          {
            hint: 'Take 4. Portal to 5: not room 0, new → chalk, queue.',
            nodes: { '4': 'current', '5': 'frontier' },
            tags: { '4': 'start', '0': 'goal' },
            edges: [{ from: '4', to: '5', tone: 'green' }],
            strip: { label: 'queue', items: ['5'] },
          },
          {
            hint: 'Take 5. Portal to 6: not room 0, new → chalk, queue.',
            nodes: { '4': 'done', '5': 'current', '6': 'frontier' },
            tags: { '4': 'start', '0': 'goal' },
            edges: [{ from: '5', to: '6', tone: 'green' }],
            strip: { label: 'queue', items: ['6'] },
          },
          {
            hint: 'Take 6. No portals out at all. The queue is empty: return false.',
            nodes: {
              '0': 'dim',
              '1': 'dim',
              '2': 'dim',
              '3': 'dim',
              '4': 'done',
              '5': 'done',
              '6': 'current',
            },
            tags: { '4': 'start', '0': 'goal' },
            strip: { label: 'queue', items: [] },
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
        'From room 0 the treasure is reachable: [[pink|true]] (the route 0 → 1 → 3 → 5 → 6 works).',
        'From room 4, room 0 is not: [[red|false]]. Either way, each room was chalked at most once.',
      ],
      note: 'Answers: hasPath(0, 6) = true, hasPath(4, 0) = false.',
      scene: {
        ...portals,
        headline: 'One way in, no way back',
        frames: [
          {
            hint: 'A route from 0 to 6 exists: 0 → 1 → 3 → 5 → 6.',
            nodes: { '0': 'done', '1': 'done', '3': 'done', '5': 'done', '6': 'current' },
            tones: { '6': 'pink' },
            tags: { '0': 'start', '6': 'goal' },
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
        'A plain BFS with one twist: every portal is checked against the treasure room **before** the chalk test, so the answer comes back as soon as it’s seen.',
      ],
      note: 'No route is stored — just yes or no.',
      scene: {
        kind: 'code',
        code: 'func hasPathFromSourceToDestina(adj [][]int, src, dest int) bool {\n\tif src == dest {\n\t\treturn true\n\t}\n\tvisited := make([]bool, len(adj))\n\tq := []int{src}\n\tvisited[src] = true\n\tfor len(q) > 0 {\n\t\tv := q[0]\n\t\tq = q[1:]\n\t\tfor _, nb := range adj[v] {\n\t\t\tif nb == dest {\n\t\t\t\treturn true\n\t\t\t}\n\t\t\tif !visited[nb] {\n\t\t\t\tvisited[nb] = true\n\t\t\t\tq = append(q, nb)\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'if src == dest {',
            note: 'already in the treasure room → true',
            tone: 'pink',
            role: 'guard',
            why: 'Standing on the treasure already counts as a path of zero portals.',
          },
          {
            match: 'return true',
            note: 'yes, no portals needed',
            tone: 'pink',
            role: 'result',
            why: 'No search is needed when start and goal are the same room.',
          },
          {
            match: 'visited := make([]bool, len(adj))',
            note: 'the chalk marks',
            tone: 'green',
            role: 'setup',
            why: 'The loop 0 → 1 → 3 → 0 would trap the flood without chalk.',
          },
          {
            match: 'q := []int{src}',
            note: 'the queue starts at the start room',
            tone: 'yellow',
            role: 'setup',
            why: 'The flood spreads out from room 0.',
          },
          {
            match: 'visited[src] = true',
            note: 'chalk the start',
            tone: 'green',
            role: 'store',
            why: 'Chalking room 0 makes room 3’s portal back to 0 get ignored.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while rooms wait in line',
            tone: 'yellow',
            role: 'loop',
            why: 'If the queue empties first, every reachable room was seen and none was the treasure.',
          },
          {
            match: 'v := q[0]',
            note: 'take the front of the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Rooms are handled in the order the flood found them.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the line',
            tone: 'yellow',
            role: 'pop',
            why: 'Each room is handled once.',
          },
          {
            match: 'for _, nb := range adj[v] {',
            note: 'look through each portal',
            tone: 'green',
            role: 'loop',
            why: 'Every portal out of v leads to a room one hop further.',
          },
          {
            match: 'if nb == dest {',
            note: 'portal to the treasure? true!',
            tone: 'pink',
            role: 'compare',
            why: 'Checked before the chalk test, so the answer comes the moment room 6 is spotted from 5.',
          },
          {
            match: 'return true',
            note: 'stop: the treasure is reachable',
            tone: 'pink',
            role: 'result',
            why: 'Yes-or-no only needs one route, so there is no reason to keep flooding.',
          },
          {
            match: 'if !visited[nb] {',
            note: 'new room: chalk it, queue it',
            tone: 'green',
            role: 'compare',
            why: 'A chalked room is already queued or done; skipping it is what makes the flood finish.',
          },
          {
            match: 'visited[nb] = true',
            note: 'chalk it',
            tone: 'green',
            role: 'store',
            why: 'Each room gets chalked at most once.',
          },
          {
            match: 'q = append(q, nb)',
            note: 'queue it',
            tone: 'yellow',
            role: 'push',
            why: 'Its own portals will be checked when it reaches the front.',
          },
          {
            match: 'return false',
            note: 'queue empty, never seen → false',
            tone: 'red',
            role: 'result',
            why: 'From room 4 only 5 and 6 are reachable; the flood ends without ever seeing room 0.',
          },
        ],
        cost: {
          time: 'each room and portal at most once → O(V + E)',
          space: 'chalk marks plus the queue → O(V)',
        },
      },
    },
  ],
};

export default spec;
