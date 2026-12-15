import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 5 knots, fuses 0-1 (5), 0-2 (1), 1-2 (2), 1-3 (1), 2-3 (5), 3-4 (3),
 * adjacency in that input order, src = 0 → dist [0, 3, 1, 4, 7].
 * Pop order (traced): 0@0, 2@1, 1@3, 3@4, 1@5 stale, 3@6 stale, 4@7.
 */

const fuses: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 36, y: 12 },
    { id: '2', x: 36, y: 88 },
    { id: '3', x: 66, y: 50 },
    { id: '4', x: 94, y: 50 },
  ],
  edges: [
    { from: '0', to: '1', weight: 5 },
    { from: '0', to: '2', weight: 1 },
    { from: '1', to: '2', weight: 2 },
    { from: '1', to: '3', weight: 1 },
    { from: '2', to: '3', weight: 5 },
    { from: '3', to: '4', weight: 3 },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'dijkstra',
  title: 'How Dijkstra’s algorithm works',
  kicker: 'Five firecrackers, a web of fuses, and a pile of sticky notes',
  steps: [
    {
      id: 'story',
      label: 'The fuses',
      title: 'When does each one pop?',
      tone: 'teal',
      body: [
        'Five [[orange|firecrackers]] sit on knots joined by fuses. Each fuse burns for a number of seconds, written on it.',
        'You light [[teal|knot 0]] at second 0. Fire runs down every fuse at once. When does the fire **first** reach each knot?',
      ],
      note: 'The first time fire reaches a knot = the shortest path to it.',
      scene: {
        kind: 'story',
        headline: 'Light knot 0. When does each knot catch?',
        props: [
          { icon: 'bomb', label: 'Spark', sub: 'knot 0 at 0 s', tone: 'teal' },
          { icon: 'clock', label: 'Fuses', sub: 'burn 1 to 5 s', tone: 'orange' },
          { icon: 'bomb', label: 'Other knots', sub: 'when do they pop?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Fuses burn both ways. Lengths are never negative.',
      },
    },
    {
      id: 'fewest-fuses',
      label: 'Fewest fuses?',
      title: 'Fewest fuses is not fastest',
      tone: 'pink',
      body: [
        'Plain BFS (breadth-first search) spreads one fuse at a time, so it counts fuses. Here that fails: the direct fuse to knot 1 burns for [[red|5 s]].',
        'Going round through knot 2 uses **two** fuses, but they burn for 1 + 2 = [[green|3 s]]. More fuses, less time.',
      ],
      note: 'Long fuses can lose to a chain of short ones, so we must track time, not hops.',
      scene: {
        ...fuses,
        headline: 'Two ways to reach knot 1',
        frames: [
          {
            hint: 'Direct: one fuse, 5 seconds.',
            nodes: { '0': 'current', '1': 'frontier' },
            edges: [{ from: '0', to: '1', tone: 'red' }],
            tags: { '1': '5 s' },
          },
          {
            hint: 'Round through knot 2: two fuses, 1 + 2 = 3 seconds. Faster!',
            nodes: { '0': 'current', '2': 'visited', '1': 'frontier' },
            edges: [
              { from: '0', to: '2', tone: 'green' },
              { from: '2', to: '1', tone: 'green' },
            ],
            tags: { '2': '1 s', '1': '3 s' },
            say: { text: 'more fuses, less time', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Guess or follow fire',
      title: 'Try every route, or follow the fire?',
      tone: 'orange',
      body: [
        'You could list every route to every knot and add up the times. On a big web that list explodes.',
        'Better: act like the fire. Fire reaches knots **in time order**, so handle the knot that catches [[orange|earliest]] next, and never look back.',
      ],
      note: 'Once a knot is the earliest one waiting, nothing can reach it sooner: every other route is already later.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the times',
        cards: [
          {
            title: 'Every route',
            lines: ['add up each route', 'routes multiply fast', 'way too much work'],
            value: 'slow',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Follow the fire',
            lines: ['earliest knot first', 'update its neighbours', 'each knot settled once'],
            value: 'Dijkstra',
            tone: 'orange',
            icon: 'clock',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'notes',
      label: 'The note pile',
      title: 'A pile of sticky notes',
      tone: 'yellow',
      body: [
        'Keep a [[yellow|pile of notes]]. Each note says a knot and a time: **2@1** means “knot 2 could catch at second 1”.',
        'The pile is a **min-heap**: it always hands you the note with the smallest time, fast. Every knot also keeps its best time so far.',
      ],
      note: 'Unknown times start at ∞ (infinity) — “not reached yet”.',
      scene: {
        ...fuses,
        headline: 'Start: only knot 0 has a time',
        frames: [
          {
            hint: 'Knot 0 has time 0. Everyone else is ∞. The pile holds one note: 0@0.',
            nodes: { '0': 'current' },
            tags: { '0': '0', '1': '∞', '2': '∞', '3': '∞', '4': '∞' },
            strip: { label: 'heap', items: ['0@0'] },
          },
        ],
      },
    },
    {
      id: 'burn',
      label: 'Burn in time order',
      title: 'Take the earliest note, every time',
      tone: 'green',
      body: [
        'Take the earliest note. For each fuse out of that knot, work out **its time + the fuse**. If that beats the time on the other end, write it down and add a note.',
        'Press play and watch the fire spread.',
      ],
      note: 'A knot’s time can drop more than once before it is taken from the pile.',
      scene: {
        ...fuses,
        headline: 'Earliest note first',
        frames: [
          {
            hint: 'Start: knot 0 at 0 s is the only note.',
            nodes: { '0': 'current' },
            tags: { '0': '0', '1': '∞', '2': '∞', '3': '∞', '4': '∞' },
            strip: { label: 'heap', items: ['0@0'] },
          },
          {
            hint: 'Take 0@0. Knot 1: 0 + 5 = 5. Knot 2: 0 + 1 = 1. Both beat ∞ — add notes.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            tags: { '0': '0', '1': '5', '2': '1', '3': '∞', '4': '∞' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '2', tone: 'orange' },
            ],
            strip: { label: 'heap', items: ['2@1', '1@5'] },
          },
          {
            hint: 'Take 2@1. Knot 1: 1 + 2 = 3 beats 5! Knot 3: 1 + 5 = 6. Knot 0: 2, no help.',
            nodes: { '0': 'done', '2': 'current', '1': 'frontier', '3': 'frontier' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '6', '4': '∞' },
            edges: [
              { from: '2', to: '1', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
            ],
            strip: { label: 'heap', items: ['1@3', '1@5', '3@6'] },
          },
          {
            hint: 'Take 1@3. Knot 3: 3 + 1 = 4 beats 6! Knots 0 and 2 already have better times.',
            nodes: { '0': 'done', '2': 'done', '1': 'current', '3': 'frontier' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '∞' },
            edges: [{ from: '1', to: '3', tone: 'green' }],
            strip: { label: 'heap', items: ['3@4', '1@5', '3@6'] },
          },
          {
            hint: 'Take 3@4. Knot 4: 4 + 3 = 7. Knots 1 and 2 can’t be beaten from here.',
            nodes: { '0': 'done', '2': 'done', '1': 'done', '3': 'current', '4': 'frontier' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '7' },
            edges: [{ from: '3', to: '4', tone: 'purple' }],
            strip: { label: 'heap', items: ['1@5', '3@6', '4@7'] },
          },
          {
            hint: 'Take 1@5. But knot 1 already caught at 3 — this note is stale. Throw it away.',
            nodes: { '0': 'done', '2': 'done', '1': 'done', '3': 'done', '4': 'frontier' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '7' },
            strip: { label: 'heap', items: ['3@6', '4@7'] },
            say: { text: '5 > 3: old news, skip it', tone: 'red' },
          },
          {
            hint: 'Take 3@6. Knot 3 caught at 4 — stale too. Throw it away.',
            nodes: { '0': 'done', '2': 'done', '1': 'done', '3': 'done', '4': 'frontier' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '7' },
            strip: { label: 'heap', items: ['4@7'] },
            say: { text: '6 > 4: old news, skip it', tone: 'red' },
          },
          {
            hint: 'Take 4@7. Back to knot 3 would be 10 — worse than 4. The pile is empty: done!',
            nodes: { '0': 'done', '2': 'done', '1': 'done', '3': 'done', '4': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '7' },
            strip: { label: 'heap', items: [] },
          },
        ],
      },
    },
    {
      id: 'stale',
      label: 'Stale notes',
      title: 'Why some notes are thrown away',
      tone: 'red',
      body: [
        'We never rub a note out of the pile — that would be slow. When a time improves we just add a **new** note.',
        'So old notes like 1@5 hang around. When one comes out, compare it with the knot’s best time: if it is bigger, it is [[red|stale]] — skip it.',
      ],
      note: 'Adding a note is quick; finding and deleting an old one is not. Skipping later is the cheap trick.',
      scene: {
        kind: 'cards',
        headline: 'Knot 1 got two notes',
        cards: [
          {
            title: 'Note 1@5',
            lines: ['added from knot 0', 'popped after 1@3', 'skipped as stale'],
            value: '5 s',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Note 1@3',
            lines: ['added from knot 2', 'popped first', 'knot 1’s real time'],
            value: '3 s',
            tone: 'green',
            icon: 'bomb',
            wins: true,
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
        'Each knot’s final tag is its fastest time from knot 0: [[pink|0, 3, 1, 4, 7]].',
        'The fuses that set those times form a tree: 0 → 2 → 1 → 3 → 4. The fire really travels that way.',
      ],
      note: 'Answer: dist = [0, 3, 1, 4, 7]',
      scene: {
        ...fuses,
        headline: 'Fastest times from knot 0',
        frames: [
          {
            hint: 'Knots 0, 1, 2, 3, 4 catch at 0, 3, 1, 4, 7 seconds.',
            nodes: { '0': 'current', '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '7' },
            edges: [
              { from: '0', to: '2', tone: 'pink' },
              { from: '2', to: '1', tone: 'pink' },
              { from: '1', to: '3', tone: 'pink' },
              { from: '3', to: '4', tone: 'pink' },
            ],
            board: [{ label: 'dist', value: '[0 3 1 4 7]', tone: 'pink' }],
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
        'The note pile is Go’s container/heap, sorted by time. The main loop is exactly the fire you just played: take the earliest note, skip it if stale, try every fuse.',
      ],
      note: 'Each fuse can add at most one note per end, and each pile step costs about log V.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype WEdge struct {\n\tNext   int\n\tWeight int\n}\n\n// distItem is one heap entry: a tentative distance for a node.\ntype distItem struct {\n\tdist, node int\n}\n\ntype distHeap []distItem\n\nfunc (h distHeap) Len() int            { return len(h) }\nfunc (h distHeap) Less(i, j int) bool  { return h[i].dist < h[j].dist }\nfunc (h distHeap) Swap(i, j int)       { h[i], h[j] = h[j], h[i] }\nfunc (h *distHeap) Push(x interface{}) { *h = append(*h, x.(distItem)) }\nfunc (h *distHeap) Pop() interface{} {\n\told := *h\n\titem := old[len(old)-1]\n\t*h = old[:len(old)-1]\n\treturn item\n}\n\nfunc findShortestPathWithDijkstras(adj [][]WEdge, src int) []int {\n\tdist := make([]int, len(adj))\n\tfor i := range dist {\n\t\tdist[i] = int(^uint(0) >> 1)\n\t}\n\tdist[src] = 0\n\th := &distHeap{{0, src}}\n\tfor h.Len() > 0 {\n\t\tcur := heap.Pop(h).(distItem)\n\t\tif cur.dist > dist[cur.node] {\n\t\t\tcontinue // stale entry: a shorter distance was already found\n\t\t}\n\t\tfor _, e := range adj[cur.node] {\n\t\t\tif nd := cur.dist + e.Weight; nd < dist[e.Next] {\n\t\t\t\tdist[e.Next] = nd\n\t\t\t\theap.Push(h, distItem{nd, e.Next})\n\t\t\t}\n\t\t}\n\t}\n\treturn dist\n}\n',
        notes: [
          {
            match: 'type distItem struct {',
            note: 'a sticky note: a time and a knot',
            tone: 'yellow',
            role: 'setup',
            why: 'A note pairs a knot with a time it could catch, like 2@1; the pile orders notes by that time.',
          },
          {
            match: 'func (h distHeap) Less(i, j int) bool  { return h[i].dist < h[j].dist }',
            note: 'smallest time comes out first',
            tone: 'yellow',
            role: 'compare',
            why: 'Comparing by time makes container/heap a min-heap, so Pop always gives the earliest note.',
          },
          {
            match: 'old := *h',
            note: 'look at the whole pile',
            tone: 'yellow',
            role: 'setup',
            why: 'container/heap has already moved the smallest note to the end; Pop just takes it off there.',
          },
          {
            match: 'item := old[len(old)-1]',
            note: 'the last slot holds the earliest note',
            tone: 'yellow',
            role: 'lookup',
            why: 'heap.Pop swaps the top note into the last slot before calling this, so the end is the answer.',
          },
          {
            match: '*h = old[:len(old)-1]',
            note: 'the pile gets one shorter',
            tone: 'yellow',
            role: 'pop',
            why: 'Cutting the last slot removes the note so it is never handed out twice.',
          },
          {
            match: 'return item',
            note: 'hand the note back',
            tone: 'yellow',
            role: 'result',
            why: 'heap.Pop passes this note back to the main loop as cur.',
          },
          {
            match: 'dist := make([]int, len(adj))',
            note: 'each knot’s best time so far',
            tone: 'teal',
            role: 'setup',
            why: 'Every knot keeps its best time; that tag is exactly the answer at the end.',
          },
          {
            match: 'for i := range dist {',
            note: 'start every knot at ∞',
            tone: 'purple',
            role: 'loop',
            why: 'Before the fire spreads no knot is reached, so every tag must start bigger than any real time.',
          },
          {
            match: 'dist[i] = int(^uint(0) >> 1)',
            note: 'not reached yet: ∞',
            tone: 'purple',
            role: 'store',
            why: 'The biggest int stands in for ∞, so the first real time to any knot always beats it.',
          },
          {
            match: 'dist[src] = 0',
            note: 'the spark: knot src at 0 s',
            tone: 'teal',
            role: 'store',
            why: 'Knot 0 is lit at second 0, the only time we know for sure at the start.',
          },
          {
            match: 'h := &distHeap{{0, src}}',
            note: 'the pile starts with one note',
            tone: 'yellow',
            role: 'setup',
            why: 'The first note, 0@0, starts the fire; all other notes come from fuses later.',
          },
          {
            match: 'for h.Len() > 0 {',
            note: 'while notes are left',
            tone: 'orange',
            role: 'loop',
            why: 'When the pile is empty every reachable knot has its final time.',
          },
          {
            match: 'cur := heap.Pop(h).(distItem)',
            note: 'take the earliest note',
            tone: 'orange',
            role: 'pop',
            why: 'Fire reaches knots in time order, so the earliest note is always safe to finalise: 0@0, 2@1, 1@3…',
          },
          {
            match: 'if cur.dist > dist[cur.node] {',
            note: 'stale note? a faster fire came first',
            tone: 'red',
            role: 'compare',
            why: '1@5 comes out after knot 1 already got 3, so its time is old news.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'red',
            role: 'guard',
            why: 'Skipping stale notes is cheaper than digging them out of the pile when a time improves.',
          },
          {
            match: 'for _, e := range adj[cur.node] {',
            note: 'try every fuse out of this knot',
            tone: 'green',
            role: 'loop',
            why: 'Fire runs down every fuse at once, so each neighbour might catch sooner through this knot.',
          },
          {
            match: 'if nd := cur.dist + e.Weight; nd < dist[e.Next] {',
            note: 'my time + this fuse. Better?',
            tone: 'green',
            role: 'compare',
            why: 'Via knot 2, knot 1 catches at 1 + 2 = 3, beating the direct 5 s fuse.',
          },
          {
            match: 'dist[e.Next] = nd',
            note: 'yes: write the new time',
            tone: 'green',
            role: 'store',
            why: 'Keeping only the best time means later, slower routes are rejected right here.',
          },
          {
            match: 'heap.Push(h, distItem{nd, e.Next})',
            note: 'and add a new note to the pile',
            tone: 'yellow',
            role: 'push',
            why: 'The new time needs its own note so the pile hands that knot out at the right moment.',
          },
          {
            match: 'return dist',
            note: 'every knot’s fastest time',
            tone: 'pink',
            role: 'result',
            why: 'Every tag is final once the pile empties: 0, 3, 1, 4, 7.',
          },
        ],
        cost: {
          time: 'every note in or out costs log V → O((V + E) log V)',
          space: 'times + fuse lists + the pile → O(V + E)',
        },
      },
    },
  ],
};

export default spec;
