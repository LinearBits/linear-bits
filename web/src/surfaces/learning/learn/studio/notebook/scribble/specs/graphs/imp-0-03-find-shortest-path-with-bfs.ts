import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 7 stations, lines 0-1 0-2 1-3 2-3 2-4 3-5 4-6 5-6, src 0, dest 5.
 * BFS: dist [0 1 1 2 2 3 3], pred [-1 0 0 1 2 3 4]; stops when 5 is taken.
 * Walk back 5 → 3 → 1 → 0, flip → [0, 1, 3, 5].
 */

const metro: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 30, y: 12 },
    { id: '2', x: 30, y: 88 },
    { id: '3', x: 56, y: 30 },
    { id: '4', x: 56, y: 90 },
    { id: '5', x: 84, y: 30 },
    { id: '6', x: 84, y: 90 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '3' },
    { from: '2', to: '4' },
    { from: '3', to: '5' },
    { from: '4', to: '6' },
    { from: '5', to: '6' },
  ],
};

const pred = [-1, 0, 0, 1, 2, 3, 4];

const spec: ScribbleSpec = {
  itemId: 'imp-0-03-find-shortest-path-with-bfs',
  title: 'How Shortest Path with BFS works',
  kicker: 'A metro map, the fewest stops to the skate park, and sticky notes',
  steps: [
    {
      id: 'story',
      label: 'The metro',
      title: 'Fewest stops to the skate park',
      tone: 'teal',
      body: [
        'You’re at [[teal|station 0]] and want to reach the [[pink|skate park at station 5]] with the fewest stops.',
        'Not just how many stops — you need the **actual list of stations** to ride through, from home to the park.',
      ],
      note: 'Every line between two stations counts as one stop. No route at all → nil.',
      scene: {
        kind: 'story',
        headline: 'Fewest stops — and which stops?',
        props: [
          { icon: 'house', label: 'Home', sub: 'station 0', tone: 'teal' },
          { icon: 'map', label: 'Metro map', sub: '7 stations', tone: 'orange', badge: '7' },
          { icon: 'ticket', label: 'Skate park', sub: 'station 5', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'We need the stations themselves, not just the count.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Stations and lines',
      tone: 'blue',
      body: [
        'Each station is a node, each line an edge. Every station keeps two numbers: **dist** (stops from home) and **pred** (the station we came from).',
        'At the start, nothing is known: both are −1 everywhere, except home is 0 stops away.',
      ],
      note: '−1 means “not reached yet” for dist, and “no note” for pred.',
      scene: {
        ...metro,
        headline: 'Only home knows its distance',
        frames: [
          {
            hint: 'Tags show dist: home is 0, the rest −1. Every pred note starts at −1 too.',
            nodes: { '0': 'current' },
            tones: { '0': 'teal' },
            tags: { '0': '0', '1': '-1', '2': '-1', '3': '-1', '4': '-1', '5': '-1', '6': '-1' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Wander or ripple',
      title: 'Wander, or ripple out?',
      tone: 'pink',
      body: [
        'Riding down any line you fancy might take you 0 → 2 → 4 → 6 → 5. That’s 4 stops, and you’d never know a 3-stop route exists.',
        'Instead, spread out like [[blue|ripples]]: stations 1 stop away first, then 2, then 3 — and leave a note on each station saying where you came from.',
      ],
      note: 'The first ripple to reach a station is the shortest way there.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to explore',
        cards: [
          {
            title: 'Wander and hope',
            lines: ['ride any line first', 'might find 0-2-4-6-5', '4 stops: one too many'],
            value: '?',
            tone: 'red',
            icon: 'car',
          },
          {
            title: 'Ripple + notes',
            lines: ['nearest stations first', 'note where you came from', 'follow notes back home'],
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
      label: 'Came-from notes',
      title: 'Leave a “came from” note',
      tone: 'orange',
      body: [
        'The moment a ripple first reaches a station, stick a [[orange|note]] on it: “I came from station v.” That is pred.',
        'At the end, stand at the goal and follow the notes back. Each note points one step closer to home.',
      ],
      note: 'A station only ever gets one note — from the first ripple to reach it.',
      scene: {
        ...metro,
        headline: '3 was first reached from 1',
        frames: [
          {
            hint: 'Station 3 was first reached from 1, so its note says ←1: “I came from 1.”',
            nodes: { '0': 'done', '1': 'done', '3': 'current' },
            tones: { '0': 'teal', '1': 'orange', '3': 'green' },
            tags: { '1': '←0', '3': '←1' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'green' },
            ],
            say: { text: 'pred[3] = 1', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'bfs',
      label: 'Ripple out',
      title: 'Ripple out with a queue',
      tone: 'green',
      body: [
        'Take the front station of the [[yellow|queue]]. For each line out of it, a station with no distance yet gets dist + 1, a note, and a place at the back of the queue.',
        'Colours show the ripples: [[orange|1 stop]], [[green|2 stops]], [[purple|3 stops]].',
      ],
      note: 'The search stops the moment the goal is **taken** from the queue.',
      scene: {
        ...metro,
        headline: 'Tags are the “came from” notes',
        frames: [
          {
            hint: 'Start: home (0) is 0 stops away and waits in the queue.',
            nodes: { '0': 'current' },
            tones: { '0': 'teal' },
            strip: { label: 'queue', items: ['0'] },
          },
          {
            hint: 'Take 0. Stations 1 and 2 are new: 1 stop away, notes ←0. Queue them.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            tones: { '0': 'teal', '1': 'orange', '2': 'orange' },
            tags: { '1': '←0', '2': '←0' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '2', tone: 'orange' },
            ],
            strip: { label: 'queue', items: ['1', '2'] },
          },
          {
            hint: 'Take 1. Station 0 is already reached; 3 is new: 2 stops, note ←1.',
            nodes: { '0': 'done', '1': 'current', '2': 'frontier', '3': 'frontier' },
            tones: { '0': 'teal', '1': 'orange', '2': 'orange', '3': 'green' },
            tags: { '1': '←0', '2': '←0', '3': '←1' },
            edges: [{ from: '1', to: '3', tone: 'green' }],
            strip: { label: 'queue', items: ['2', '3'] },
          },
          {
            hint: 'Take 2. 0 and 3 are already reached (3 keeps ←1). 4 is new: 2 stops, note ←2.',
            nodes: { '0': 'done', '1': 'done', '2': 'current', '3': 'frontier', '4': 'frontier' },
            tones: { '0': 'teal', '1': 'orange', '2': 'orange', '3': 'green', '4': 'green' },
            tags: { '1': '←0', '2': '←0', '3': '←1', '4': '←2' },
            edges: [
              { from: '2', to: '4', tone: 'green' },
              { from: '2', to: '3', tone: 'faint', style: 'dashed' },
            ],
            strip: { label: 'queue', items: ['3', '4'] },
          },
          {
            hint: 'Take 3. 1 and 2 are reached. 5 — the skate park — is new: 3 stops, note ←3.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'current',
              '4': 'frontier',
              '5': 'frontier',
            },
            tones: {
              '0': 'teal',
              '1': 'orange',
              '2': 'orange',
              '3': 'green',
              '4': 'green',
              '5': 'purple',
            },
            tags: { '1': '←0', '2': '←0', '3': '←1', '4': '←2', '5': '←3' },
            edges: [{ from: '3', to: '5', tone: 'purple' }],
            strip: { label: 'queue', items: ['4', '5'] },
          },
          {
            hint: 'Take 4. 2 is reached; 6 is new: 3 stops, note ←4.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'current',
              '5': 'frontier',
              '6': 'frontier',
            },
            tones: {
              '0': 'teal',
              '1': 'orange',
              '2': 'orange',
              '3': 'green',
              '4': 'green',
              '5': 'purple',
              '6': 'purple',
            },
            tags: { '1': '←0', '2': '←0', '3': '←1', '4': '←2', '5': '←3', '6': '←4' },
            edges: [{ from: '4', to: '6', tone: 'purple' }],
            strip: { label: 'queue', items: ['5', '6'] },
          },
          {
            hint: 'Take 5 — it’s the goal, so stop right here! Station 6 never gets its turn.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'current',
              '6': 'frontier',
            },
            tones: {
              '0': 'teal',
              '1': 'orange',
              '2': 'orange',
              '3': 'green',
              '4': 'green',
              '5': 'purple',
              '6': 'purple',
            },
            tags: { '1': '←0', '2': '←0', '3': '←1', '4': '←2', '5': '←3', '6': '←4' },
            strip: { label: 'queue', items: ['6'] },
            say: { text: 'dist[5] = 3 stops', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk-back',
      label: 'Follow the notes',
      title: 'Follow the notes back home',
      tone: 'purple',
      body: [
        'Here are all the notes as an array: box i holds pred[i], the station that i was reached from.',
        'Start at the goal and hop along the notes until one says −1 (home has no note). That gives the path **backwards** — so flip it.',
      ],
      note: 'The path is built goal-first because notes only point backwards.',
      scene: {
        kind: 'array',
        headline: 'Hop from the goal along the notes',
        rows: [
          { label: 'pred', values: pred },
          { label: 'path', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start at the goal: at = 5. Write 5 on the path. Its note: pred[5] = 3.',
            values: [pred, [5, '', '', '']],
            pointers: [{ row: 0, at: 5, label: 'at', tone: 'pink' }],
            marks: [
              { row: 0, from: 5, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'at = 3: write it. pred[3] = 1.',
            values: [pred, [5, 3, '', '']],
            pointers: [{ row: 0, at: 3, label: 'at', tone: 'pink' }],
            marks: [
              { row: 0, from: 3, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' },
            ],
            hops: [{ row: 0, from: 5, to: 3, tone: 'pink', label: 'pred' }],
          },
          {
            hint: 'at = 1: write it. pred[1] = 0.',
            values: [pred, [5, 3, 1, '']],
            pointers: [{ row: 0, at: 1, label: 'at', tone: 'pink' }],
            marks: [
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
            ],
            hops: [{ row: 0, from: 3, to: 1, tone: 'pink', label: 'pred' }],
          },
          {
            hint: 'at = 0: write it. pred[0] = −1 — no note, this is home. Stop.',
            values: [pred, [5, 3, 1, 0]],
            pointers: [{ row: 0, at: 0, label: 'at', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'purple', style: 'fill' },
            ],
            hops: [{ row: 0, from: 1, to: 0, tone: 'pink', label: 'pred' }],
          },
          {
            hint: 'The path is goal-first. Swap the ends inwards to flip it: 0, 1, 3, 5.',
            values: [pred, [0, 1, 3, 5]],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 0, to: 3, tone: 'purple', both: true },
              { row: 1, from: 1, to: 2, tone: 'purple', both: true },
            ],
            say: { text: 'home first, goal last', tone: 'pink' },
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
        'Ride [[pink|0 → 1 → 3 → 5]]: three stops, the fewest possible.',
        'Another 3-stop route, 0 → 2 → 3 → 5, exists too — but 3’s note says ←1, so BFS reports the one through 1.',
      ],
      note: 'Answer: [0, 1, 3, 5].',
      scene: {
        ...metro,
        headline: 'Home to the skate park in 3 stops',
        frames: [
          {
            hint: 'The notes ←3, ←1, ←0 trace the route back home.',
            nodes: { '0': 'done', '1': 'done', '3': 'done', '5': 'current' },
            tags: { '1': '←0', '3': '←1', '5': '←3' },
            edges: [
              { from: '0', to: '1', tone: 'pink' },
              { from: '1', to: '3', tone: 'pink' },
              { from: '3', to: '5', tone: 'pink' },
            ],
            board: [
              { label: 'path', value: '0 → 1 → 3 → 5', tone: 'pink' },
              { label: 'stops', value: '3', tone: 'pink' },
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
        'The code runs the ripple with dist and pred arrays, stops when the goal leaves the queue, then hops back along pred and flips the path.',
      ],
      note: 'Each station joins the queue at most once.',
      scene: {
        kind: 'code',
        code: 'func findShortestPathWithBfs(adj [][]int, src, dest int) []int {\n\tn := len(adj)\n\tdist := make([]int, n)\n\tpred := make([]int, n)\n\tfor i := range dist {\n\t\tdist[i] = -1\n\t\tpred[i] = -1\n\t}\n\tq := []int{src}\n\tdist[src] = 0\n\tfor len(q) > 0 {\n\t\tv := q[0]\n\t\tq = q[1:]\n\t\tif v == dest {\n\t\t\tbreak\n\t\t}\n\t\tfor _, nb := range adj[v] {\n\t\t\tif dist[nb] == -1 {\n\t\t\t\tdist[nb] = dist[v] + 1\n\t\t\t\tpred[nb] = v\n\t\t\t\tq = append(q, nb)\n\t\t\t}\n\t\t}\n\t}\n\tif dist[dest] == -1 {\n\t\treturn nil\n\t}\n\tvar path []int\n\tfor at := dest; at != -1; at = pred[at] {\n\t\tpath = append(path, at)\n\t}\n\tfor i, j := 0, len(path)-1; i < j; i, j = i+1, j-1 {\n\t\tpath[i], path[j] = path[j], path[i]\n\t}\n\treturn path\n}\n',
        notes: [
          {
            match: 'n := len(adj)',
            note: 'how many stations',
            tone: 'blue',
            role: 'setup',
            why: 'One dist and one pred slot per station.',
          },
          {
            match: 'dist := make([]int, n)',
            note: 'stops from home (−1 = not reached)',
            tone: 'green',
            role: 'setup',
            why: 'dist tells which stations a ripple has already reached, and how far they are.',
          },
          {
            match: 'pred := make([]int, n)',
            note: 'the “came from” notes',
            tone: 'orange',
            role: 'setup',
            why: 'pred is what turns a distance into an actual route you can ride.',
          },
          {
            match: 'for i := range dist {',
            note: 'nothing known yet',
            tone: 'blue',
            role: 'loop',
            why: 'Every station starts unreached and without a note.',
          },
          {
            match: 'dist[i] = -1',
            note: 'not reached',
            tone: 'green',
            role: 'store',
            why: '−1 marks a station no ripple has touched yet.',
          },
          {
            match: 'pred[i] = -1',
            note: 'no note yet',
            tone: 'orange',
            role: 'store',
            why: 'Home keeps this −1 forever, which is how the walk back knows where to stop.',
          },
          {
            match: 'q := []int{src}',
            note: 'the queue starts at home',
            tone: 'yellow',
            role: 'setup',
            why: 'The ripples spread out from station 0.',
          },
          {
            match: 'dist[src] = 0',
            note: 'home is 0 stops away',
            tone: 'teal',
            role: 'store',
            why: 'Home is level 0, and it is marked reached so no ripple comes back to it.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while stations wait in line',
            tone: 'yellow',
            role: 'loop',
            why: 'An empty queue means every reachable station has been seen.',
          },
          {
            match: 'v := q[0]',
            note: 'take the front of the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'First in, first out keeps the ripples in order: 1 stop, then 2, then 3.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the line',
            tone: 'yellow',
            role: 'pop',
            why: 'Each station is handled once.',
          },
          {
            match: 'if v == dest {',
            note: 'goal taken from the queue: stop early',
            tone: 'pink',
            role: 'compare',
            why: 'Station 5 has its final dist and note now, so the rest of the town does not matter.',
          },
          {
            match: 'break',
            note: 'stop the ripple',
            tone: 'pink',
            role: 'guard',
            why: 'Exploring 6 and beyond cannot give 5 a shorter route.',
          },
          {
            match: 'for _, nb := range adj[v] {',
            note: 'every line out of v',
            tone: 'green',
            role: 'loop',
            why: 'Stations next to v are one stop further than v.',
          },
          {
            match: 'if dist[nb] == -1 {',
            note: 'first ripple to reach it?',
            tone: 'green',
            role: 'compare',
            why: 'Only the first visit counts; that is why 3’s note says ←1, not ←2.',
          },
          {
            match: 'dist[nb] = dist[v] + 1',
            note: 'one more stop',
            tone: 'green',
            role: 'store',
            why: 'A neighbour of a 2-stop station is 3 stops away.',
          },
          {
            match: 'pred[nb] = v',
            note: 'stick the note: came from v',
            tone: 'orange',
            role: 'store',
            why: 'The note points one step closer to home, so following notes rebuilds the route.',
          },
          {
            match: 'q = append(q, nb)',
            note: 'join the back of the line',
            tone: 'yellow',
            role: 'push',
            why: 'It waits until the current ripple is done.',
          },
          {
            match: 'if dist[dest] == -1 {',
            note: 'goal never reached → nil',
            tone: 'red',
            role: 'guard',
            why: 'If no ripple reached the goal there is no route, so there are no notes to follow.',
          },
          {
            match: 'return nil',
            note: 'no route',
            tone: 'red',
            role: 'result',
            why: 'nil says no path exists.',
          },
          {
            match: 'var path []int',
            note: 'the route, backwards for now',
            tone: 'purple',
            role: 'setup',
            why: 'Notes point backwards, so the route is collected goal-first.',
          },
          {
            match: 'for at := dest; at != -1; at = pred[at] {',
            note: 'hop back along the notes',
            tone: 'purple',
            role: 'loop',
            why: '5 → 3 → 1 → 0, then home’s −1 note ends the walk.',
          },
          {
            match: 'path = append(path, at)',
            note: 'write down each station',
            tone: 'purple',
            role: 'push',
            why: 'Gives [5, 3, 1, 0], the right stations in reverse.',
          },
          {
            match: 'for i, j := 0, len(path)-1; i < j; i, j = i+1, j-1 {',
            note: 'two ends walk to the middle',
            tone: 'purple',
            role: 'loop',
            why: 'Swapping from both ends flips the list in place.',
          },
          {
            match: 'path[i], path[j] = path[j], path[i]',
            note: 'flip it: home first',
            tone: 'purple',
            role: 'move',
            why: 'The ride must start at home, so [5, 3, 1, 0] becomes [0, 1, 3, 5].',
          },
          {
            match: 'return path',
            note: 'the route: 0 → 1 → 3 → 5',
            tone: 'pink',
            role: 'result',
            why: 'Flipped, the list starts at home and follows the notes forward: three stops, the fewest possible.',
          },
        ],
        cost: {
          time: 'each station and line looked at once at most → O(V + E)',
          space: 'dist, pred, the queue and the path → O(V)',
        },
      },
    },
  ],
};

export default spec;
