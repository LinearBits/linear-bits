import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (directed): adj 0: [1, 2], 1: [3, 4], 2: [3], 3: [4, 0], 4: [], src 0, dest 4.
 * Routes in the order found: [0 1 3 4], [0 1 4], [0 2 3 4].
 * (A visited mark that is never wiped would find only [0 1 3 4].)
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
const done = (from: string, to: string): Edge => ({ from, to, tone: 'pink' });

const routes: NonNullable<GraphFrame['board']> = [
  { label: 'route 1', value: '0 1 3 4' },
  { label: 'route 2', value: '0 1 4' },
  { label: 'route 3', value: '0 2 3 4' },
];
const pick = (k: number): NonNullable<GraphFrame['board']> =>
  routes.map((chip, i) => (i === k ? { ...chip, tone: 'pink' } : chip));

const spec: ScribbleSpec = {
  itemId: 'imp-0-06-print-all-paths-from-source-to-destination',
  title: 'How All Paths works',
  kicker: 'A ski mountain, one sneaky lift, and every way down to the lodge',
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
        footer: 'No spot twice in the same route.',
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
      note: 'The search tries each spot’s arrows in this list order, so routes are found in that order too.',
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
      id: 'many-routes',
      label: 'Routes multiply',
      title: 'Routes multiply fast',
      tone: 'pink',
      body: [
        'Picture a taller mountain where every level has two spots, each with slopes to both spots on the next level. Every level **doubles** the routes.',
        'If you must list every route, you must walk every route — there’s no shortcut. That’s why this problem is slow by nature.',
      ],
      note: 'Our small mountain has just 3 routes.',
      scene: {
        kind: 'growth',
        headline: 'Two choices on every level',
        rows: [
          { left: '5 levels', right: '32 routes' },
          { left: '10 levels', right: '1,024 routes' },
          { left: '20 levels', right: '1,048,576 routes' },
        ],
        mood: 'worried',
        footer: 'Listing all routes is big work whatever you do.',
      },
    },
    {
      id: 'trap',
      label: 'The marking trap',
      title: 'Normal “visited” marks miss routes',
      tone: 'red',
      body: [
        'Usual searches mark a spot visited **forever**. Here that breaks. After route 0 → 1 → 3 → 4, spots 3 and 4 stay marked. So 0 → 1 → 4 and 0 → 2 → 3 → 4 get skipped.',
        'The fix: a mark only means “on the route I’m skiing **right now**”. Wipe it when you come back up.',
      ],
      note: 'Checked: permanent marks find only 1 route here; wiping finds all 3.',
      scene: {
        kind: 'cards',
        headline: 'Marks must come off again',
        cards: [
          {
            title: 'Mark forever',
            lines: ['normal visited marks', '1, 3, 4 stay marked', 'finds only 0-1-3-4'],
            value: '1 of 3',
            tone: 'red',
            icon: 'lock',
          },
          {
            title: 'Mark, then wipe',
            lines: ['mark spots on this route', 'wipe them on the way back', 'finds every route'],
            value: '3 of 3',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Push, explore, pop',
      title: 'The route is a stack',
      tone: 'orange',
      body: [
        'Keep the route so far on a [[yellow|stack]] — a pile where the newest spot sits on top. Skiing down a slope: push the spot and mark it. Coming back up: pop it and wipe the mark.',
        'This is **backtracking**: try a choice, explore everything after it, then undo it and try the next choice.',
      ],
      note: 'Reaching the lodge? Save a **copy** of the route — the stack keeps changing.',
      scene: {
        ...resort,
        headline: 'Push on the way down, pop on the way up',
        frames: [
          {
            hint: 'Skiing 0 → 1 → 3: each spot is pushed on the route and marked.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current' },
            tags: names,
            edges: [ski('0', '1'), ski('1', '3')],
            strip: { label: 'stack', items: ['0', '1', '3'] },
          },
          {
            hint: 'Back up from 3: pop it and wipe its mark, so another route may use 3 later.',
            nodes: { '0': 'visited', '1': 'current' },
            tags: names,
            edges: [ski('0', '1'), { from: '1', to: '3', tone: 'faint', style: 'dashed' }],
            strip: { label: 'stack', items: ['0', '1'] },
            say: { text: 'marks cover only the route you’re on', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Ski every route',
      title: 'Ski every route',
      tone: 'green',
      body: [
        'Start at the top with route [0]. At each spot, try its slopes **in order**. Skip any spot already on the route. At the lodge, save a copy.',
        'Orange = the route so far. Pink = a finished route.',
      ],
      note: 'Spot 3 is used by two routes — possible only because its mark was wiped.',
      scene: {
        ...resort,
        headline: 'The stack is the route so far',
        frames: [
          {
            hint: 'Start at the top: route = [0], and 0 is marked.',
            nodes: { '0': 'current' },
            tags: names,
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'routes found', value: '0', tone: 'pink' }],
          },
          {
            hint: '0’s first slope → 1: not marked. Mark it, push it. Route 0, 1.',
            nodes: { '0': 'visited', '1': 'current' },
            tags: names,
            edges: [ski('0', '1')],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'routes found', value: '0', tone: 'pink' }],
          },
          {
            hint: '1’s first slope → 3: mark, push. Route 0, 1, 3.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current' },
            tags: names,
            edges: [ski('0', '1'), ski('1', '3')],
            strip: { label: 'stack', items: ['0', '1', '3'] },
            board: [{ label: 'routes found', value: '0', tone: 'pink' }],
          },
          {
            hint: '3’s first slope → 4: the lodge! Save a copy — route 1: 0 → 1 → 3 → 4.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'visited', '4': 'current' },
            tags: names,
            edges: [done('0', '1'), done('1', '3'), done('3', '4')],
            strip: { label: 'stack', items: ['0', '1', '3', '4'] },
            board: [{ label: 'routes found', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Pop 4, wipe it. 3’s lift → 0: marked, it’s on this route. Skip!',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current' },
            tags: names,
            edges: [
              ski('0', '1'),
              ski('1', '3'),
              { from: '3', to: '0', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3'] },
            board: [{ label: 'routes found', value: '1', tone: 'pink' }],
          },
          {
            hint: '3 has no slopes left: pop 3 and wipe its mark. Back at 1.',
            nodes: { '0': 'visited', '1': 'current' },
            tags: names,
            edges: [ski('0', '1')],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'routes found', value: '1', tone: 'pink' }],
          },
          {
            hint: '1’s next slope → 4: the lodge again! Save route 2: 0 → 1 → 4.',
            nodes: { '0': 'visited', '1': 'visited', '4': 'current' },
            tags: names,
            edges: [done('0', '1'), done('1', '4')],
            strip: { label: 'stack', items: ['0', '1', '4'] },
            board: [{ label: 'routes found', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Pop 4. 1 has no slopes left: pop 1 and wipe it. Back at the top.',
            nodes: { '0': 'current' },
            tags: names,
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'routes found', value: '2', tone: 'pink' }],
          },
          {
            hint: '0’s next slope → 2: mark, push. Route 0, 2.',
            nodes: { '0': 'visited', '2': 'current' },
            tags: names,
            edges: [ski('0', '2')],
            strip: { label: 'stack', items: ['0', '2'] },
            board: [{ label: 'routes found', value: '2', tone: 'pink' }],
          },
          {
            hint: '2’s slope → 3. 3 isn’t marked — we wiped it earlier! Mark, push. Route 0, 2, 3.',
            nodes: { '0': 'visited', '2': 'visited', '3': 'current' },
            tags: names,
            edges: [ski('0', '2'), ski('2', '3')],
            strip: { label: 'stack', items: ['0', '2', '3'] },
            board: [{ label: 'routes found', value: '2', tone: 'pink' }],
          },
          {
            hint: '3 → 4: the lodge! Save route 3: 0 → 2 → 3 → 4.',
            nodes: { '0': 'visited', '2': 'visited', '3': 'visited', '4': 'current' },
            tags: names,
            edges: [done('0', '2'), done('2', '3'), done('3', '4')],
            strip: { label: 'stack', items: ['0', '2', '3', '4'] },
            board: [{ label: 'routes found', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Pop 4. The lift → 0 is marked: skip. Pop 3, pop 2 — back at the top. Done!',
            nodes: { '0': 'current' },
            tags: names,
            edges: [{ from: '3', to: '0', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'routes found', value: '3', tone: 'pink' }],
            say: { text: '3 routes from the top to the lodge', tone: 'pink' },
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
        'In the order they were found: [[pink|0 → 1 → 3 → 4]], then [[pink|0 → 1 → 4]], then [[pink|0 → 2 → 3 → 4]].',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'path is the route stack, visited holds the marks, and btPrintPaths is one spot of the ski run: push, explore, pop, wipe.',
      ],
      note: 'The marks guarantee no route visits a spot twice — so the lift can’t loop forever.',
      scene: {
        kind: 'code',
        code: 'func printAllPathsFromSourceToDestin(adj [][]int, src, dest int) [][]int {\n\tres := [][]int{}\n\tpath := []int{src}\n\tvisited := make([]bool, len(adj))\n\tvisited[src] = true\n\tbtPrintPaths(adj, src, dest, visited, &path, &res)\n\treturn res\n}\n\nfunc btPrintPaths(adj [][]int, v, dest int, visited []bool, path *[]int, res *[][]int) {\n\tif v == dest {\n\t\tcp := append([]int(nil), *path...)\n\t\t*res = append(*res, cp)\n\t\treturn\n\t}\n\tfor _, nb := range adj[v] {\n\t\tif !visited[nb] {\n\t\t\tvisited[nb] = true\n\t\t\t*path = append(*path, nb)\n\t\t\tbtPrintPaths(adj, nb, dest, visited, path, res)\n\t\t\t*path = (*path)[:len(*path)-1]\n\t\t\tvisited[nb] = false\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'res := [][]int{}',
            note: 'the finished routes',
            tone: 'pink',
            role: 'setup',
            why: 'Every route that reaches the lodge is saved here, in the order found.',
          },
          {
            match: 'path := []int{src}',
            note: 'the route so far starts at the top',
            tone: 'yellow',
            role: 'setup',
            why: 'path is the stack: the newest spot sits at the end.',
          },
          {
            match: 'visited := make([]bool, len(adj))',
            note: 'marks for spots on this route',
            tone: 'orange',
            role: 'setup',
            why: 'A mark means “on the route right now”, not “seen ever”, so it gets wiped on the way back.',
          },
          {
            match: 'visited[src] = true',
            note: 'the top is on the route',
            tone: 'orange',
            role: 'store',
            why: 'Marking 0 stops the lift 3 → 0 from looping back to the top.',
          },
          {
            match: 'btPrintPaths(adj, src, dest, visited, &path, &res)',
            note: 'ski every route from the top',
            tone: 'green',
            role: 'recurse',
            why: 'One call from spot 0 tries every slope, and every slope after it.',
          },
          {
            match: 'return res',
            note: 'all three routes',
            tone: 'pink',
            role: 'result',
            why: '[0 1 3 4], [0 1 4], [0 2 3 4], in the order the runs found them.',
          },
          {
            match: 'if v == dest {',
            note: 'at the lodge?',
            tone: 'pink',
            role: 'compare',
            why: 'Reaching spot 4 finishes a route; nothing after the lodge belongs on it.',
          },
          {
            match: 'cp := append([]int(nil), *path...)',
            note: 'save a copy — path keeps changing',
            tone: 'pink',
            role: 'setup',
            why: 'path is popped and reused right after, so saving it directly would let later runs overwrite it.',
          },
          {
            match: '*res = append(*res, cp)',
            note: 'add it to the routes',
            tone: 'pink',
            role: 'push',
            why: 'Each finished route is stored once, the moment the lodge is reached.',
          },
          {
            match: 'return',
            note: 'back up from the lodge',
            tone: 'pink',
            role: 'guard',
            why: 'Spot 4 has no slopes anyway, and the route must end at the lodge.',
          },
          {
            match: 'for _, nb := range adj[v] {',
            note: 'try each slope in order',
            tone: 'green',
            role: 'loop',
            why: 'Trying slopes in order is why 0 → 1 → 3 → 4 is found before 0 → 1 → 4.',
          },
          {
            match: 'if !visited[nb] {',
            note: 'skip spots already on this route',
            tone: 'red',
            role: 'compare',
            why: 'Skipping marked spots stops 3 → 0 from looping; wiped marks let 3 be used again via 2.',
          },
          {
            match: 'visited[nb] = true',
            note: 'ski down: mark it…',
            tone: 'orange',
            role: 'store',
            why: 'While we explore below nb, no route may come back through it.',
          },
          {
            match: '*path = append(*path, nb)',
            note: '…and push it',
            tone: 'orange',
            role: 'push',
            why: 'The route grows by one spot on the stack.',
          },
          {
            match: 'btPrintPaths(adj, nb, dest, visited, path, res)',
            note: 'explore everything from there',
            tone: 'green',
            role: 'recurse',
            why: 'This finds every route that continues through nb before trying the next slope.',
          },
          {
            match: '*path = (*path)[:len(*path)-1]',
            note: 'back up: pop it…',
            tone: 'purple',
            role: 'pop',
            why: 'Undoing the push puts the route back the way it was before this slope.',
          },
          {
            match: 'visited[nb] = false',
            note: '…and wipe its mark',
            tone: 'purple',
            role: 'store',
            why: 'Without this wipe, 0 → 1 → 4 and 0 → 2 → 3 → 4 would be skipped.',
          },
        ],
        cost: {
          time: 'every route may be skied → up to O(V!) in the worst case',
          space: 'route, marks and calls → O(V), plus the routes saved',
        },
      },
    },
  ],
};

export default spec;
