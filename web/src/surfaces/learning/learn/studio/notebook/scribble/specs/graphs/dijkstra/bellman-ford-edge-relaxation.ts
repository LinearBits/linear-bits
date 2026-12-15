import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 5 knots, fuses 0-1 (5), 0-2 (1), 1-2 (2), 1-3 (1), 2-3 (5), 3-4 (3),
 * adjacency in that input order, src = 0 → dist [0, 3, 1, 4, 7].
 * Passes (traced), knots checked 0, 1, 2, 3, 4 each pass:
 *   pass 1: 0 → 1 = 5, 0 → 2 = 1; 1 → 3 = 6; 2 → 1 = 3 (beats 5); 3 → 4 = 9 → [0 3 1 6 9]
 *   pass 2: 1 → 3 = 4 (beats 6); 3 → 4 = 7 (beats 9) → [0 3 1 4 7]
 *   pass 3: no change → stop (3 of the 4 allowed passes, 12 fuse checks each).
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

type Edges = NonNullable<GraphFrame['edges']>;
/** A check that beat the other end’s time. */
const better = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
/** A check that changed nothing. */
const noHelp = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'faint',
  style: 'dashed',
});

const lit = {
  '0': 'visited',
  '1': 'visited',
  '2': 'visited',
  '3': 'visited',
  '4': 'visited',
} as const;

const spec: ScribbleSpec = {
  itemId: 'dijkstra',
  solution: {
    approachId: 'bellman-ford-edge-relaxation',
    label: 'Bellman-Ford edge relaxation',
    file: 'variants/bellman-ford.go',
  },
  title: 'Shortest paths by Bellman-Ford passes',
  kicker: 'The same five firecrackers, checked fuse by fuse until no time improves',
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
        footer: 'This time: check every fuse, pass after pass.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Follow the fire, or check every fuse?',
      tone: 'pink',
      body: [
        'The main way follows the fire: it always handles the [[orange|earliest]] knot next, using a heap of sticky notes.',
        'This way does no picking at all. It walks through [[green|every fuse]], fixing any time it can beat, then does it all again — until one whole pass changes nothing. Simpler, but slower on a big web.',
      ],
      note: 'With V knots, V − 1 passes are always enough: a fastest route uses at most V − 1 fuses.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the times',
        cards: [
          {
            title: 'Follow the fire',
            lines: ['earliest knot first', 'a heap of sticky notes', 'the main way'],
            value: '(V+E) log V',
            tone: 'blue',
            icon: 'clock',
          },
          {
            title: 'Check every fuse',
            lines: ['no picking, no heap', 'every fuse, every pass', 'stop when nothing changes'],
            value: 'V × E',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'V = knots, E = fuses. Here we follow the fuse checks.',
      },
    },
    {
      id: 'relax',
      label: 'Relax a fuse',
      title: 'The one move: relax a fuse',
      tone: 'orange',
      body: [
        'The only move this method knows is **relaxing** a fuse. For a fuse from knot a to knot b: if a’s time + the fuse beats b’s time, write the smaller time on b.',
        'Nothing is ever settled for good: a time can still drop later, when a better route turns up.',
      ],
      note: 'Each fuse sits in both knots’ lists, so it gets checked from each end.',
      scene: {
        ...fuses,
        headline: 'Two checks from pass 1',
        frames: [
          {
            hint: 'Fuse 1 → 2: knot 1’s 5 s + 2 s = 7. Knot 2 already has 1, so nothing changes.',
            nodes: { '0': 'visited', '1': 'current', '2': 'visited' },
            tags: { '0': '0', '1': '5', '2': '1', '3': '∞', '4': '∞' },
            edges: [{ from: '1', to: '2', tone: 'red' }],
            board: [
              { label: 'try', value: '5 + 2 = 7', tone: 'red' },
              { label: 'knot 2 has', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Fuse 2 → 1: knot 2’s 1 s + 2 s = 3 beats knot 1’s 5. Knot 1 drops to 3.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current', '3': 'visited' },
            tags: { '0': '0', '1': '5→3', '2': '1', '3': '6', '4': '∞' },
            edges: [better('2', '1')],
            board: [
              { label: 'try', value: '1 + 2 = 3', tone: 'green' },
              { label: 'knot 1 had', value: '5', tone: 'blue' },
            ],
            say: { text: '3 < 5 → write 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'pass-1',
      label: 'Pass 1',
      title: 'Pass 1: every knot’s fuses',
      tone: 'green',
      body: [
        'A pass goes through the knots in number order — 0, 1, 2, 3, 4 — and relaxes every fuse in each knot’s list.',
        'A knot still at ∞ is skipped: fire hasn’t reached it, so its fuses can’t help anyone yet.',
      ],
      note: 'Green fuse: the check beat the old time. Dashed: it changed nothing.',
      scene: {
        ...fuses,
        headline: 'Pass 1, knot by knot',
        frames: [
          {
            hint: 'Start: knot 0 at 0 s, every other knot at ∞.',
            nodes: { '0': 'visited' },
            tags: { '0': '0', '1': '∞', '2': '∞', '3': '∞', '4': '∞' },
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Knot 0 (0 s): to 1 gives 0 + 5 = 5, to 2 gives 0 + 1 = 1. Both beat ∞.',
            nodes: { '0': 'current', '1': 'visited', '2': 'visited' },
            tags: { '0': '0', '1': '5', '2': '1', '3': '∞', '4': '∞' },
            edges: [better('0', '1'), better('0', '2')],
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Knot 1 (5 s): to 0 gives 10, to 2 gives 7 — no help. To 3 gives 5 + 1 = 6.',
            nodes: { '0': 'visited', '1': 'current', '2': 'visited', '3': 'visited' },
            tags: { '0': '0', '1': '5', '2': '1', '3': '6', '4': '∞' },
            edges: [noHelp('1', '0'), noHelp('1', '2'), better('1', '3')],
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Knot 2 (1 s): to 1 gives 1 + 2 = 3 — beats 5! To 3 gives 6, only a tie.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current', '3': 'visited' },
            tags: { '0': '0', '1': '5→3', '2': '1', '3': '6', '4': '∞' },
            edges: [noHelp('2', '0'), better('2', '1'), noHelp('2', '3')],
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Knot 3 (6 s): to 1 gives 7, to 2 gives 11 — no help. To 4 gives 6 + 3 = 9.',
            nodes: { ...lit, '3': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '6', '4': '9' },
            edges: [noHelp('3', '1'), noHelp('3', '2'), better('3', '4')],
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Knot 4 (9 s): back to 3 gives 12 — no help. Pass 1 changed times, so go again.',
            nodes: { ...lit, '4': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '6', '4': '9' },
            edges: [noHelp('4', '3')],
            board: [
              { label: 'pass', value: '1', tone: 'blue' },
              { label: 'changed', value: 'yes', tone: 'orange' },
            ],
            say: { text: 'times changed → another pass', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'pass-2',
      label: 'Pass 2 and 3',
      title: 'Pass 2 fixes two times',
      tone: 'blue',
      body: [
        'Knot 1 got faster late in pass 1 — after its own fuses were already checked. So pass 2 has news to spread: 1 → 3, and then 3 → 4.',
        'Pass 3 checks all 12 fuse ends again and finds nothing to fix. That quiet pass is how the code knows it is done.',
      ],
      note: 'The loop stops early: it could have run 4 passes (V − 1), but pass 3 changed nothing.',
      scene: {
        ...fuses,
        headline: 'Pass 2 starts from 0 3 1 6 9',
        frames: [
          {
            hint: 'Pass 2. Knot 0 (0 s): to 1 gives 5, to 2 gives 1 — neither beats 3 or 1.',
            nodes: { ...lit, '0': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '6', '4': '9' },
            edges: [noHelp('0', '1'), noHelp('0', '2')],
            board: [{ label: 'pass', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Knot 1 is 3 s now: to 3 gives 3 + 1 = 4, beating 6! To 0 and 2: no help.',
            nodes: { ...lit, '1': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '6→4', '4': '9' },
            edges: [noHelp('1', '0'), noHelp('1', '2'), better('1', '3')],
            board: [{ label: 'pass', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Knot 2 (1 s): to 0, 1 and 3 gives 2, 3 and 6 — none beats what they have.',
            nodes: { ...lit, '2': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '9' },
            edges: [noHelp('2', '0'), noHelp('2', '1'), noHelp('2', '3')],
            board: [{ label: 'pass', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Knot 3 is 4 s now: to 4 gives 4 + 3 = 7, beating 9!',
            nodes: { ...lit, '3': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '9→7' },
            edges: [noHelp('3', '1'), noHelp('3', '2'), better('3', '4')],
            board: [{ label: 'pass', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Knot 4 (7 s): back to 3 gives 10 — no help. Pass 2 changed two times.',
            nodes: { ...lit, '4': 'current' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '7' },
            edges: [noHelp('4', '3')],
            board: [
              { label: 'pass', value: '2', tone: 'blue' },
              { label: 'changed', value: 'yes', tone: 'orange' },
            ],
          },
          {
            hint: 'Pass 3: all 12 checks again, and not one time improves. changed stays false → stop.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
            tags: { '0': '0', '1': '3', '2': '1', '3': '4', '4': '7' },
            edges: [
              noHelp('0', '1'),
              noHelp('0', '2'),
              noHelp('1', '2'),
              noHelp('1', '3'),
              noHelp('2', '3'),
              noHelp('3', '4'),
            ],
            board: [
              { label: 'pass', value: '3', tone: 'blue' },
              { label: 'changed', value: 'no', tone: 'green' },
            ],
            say: { text: 'a quiet pass: every time is final', tone: 'green' },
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
        'Each knot’s final tag is its fastest time from knot 0: [[pink|0, 3, 1, 4, 7]] — the same as the main way.',
        'It took 3 passes of 12 fuse checks each. The fuses that set the times still form the tree 0 → 2 → 1 → 3 → 4.',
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
      id: 'cost',
      label: 'How many checks',
      title: 'Every fuse, every pass',
      tone: 'purple',
      body: [
        'Each pass checks every fuse from both ends. In the worst case the code needs V − 1 passes, so the work grows like **V × E**.',
        'Say a web has five times as many fuses as knots. With 1,000 knots that is up to 10 million checks, where Dijkstra’s heap needs about 100,000 steps.',
      ],
      note: 'The early stop often saves a lot: here pass 3 was quiet, so pass 4 never ran.',
      scene: {
        kind: 'growth',
        headline: 'Most fuse checks the passes can need',
        rows: [
          { left: '5 knots', right: '4 × 12 = 48 checks' },
          { left: '1,000 knots', right: '~10 million checks' },
          { left: '100,000 knots', right: '~100 billion' },
        ],
        mood: 'worried',
        footer: 'Fine for small webs; Dijkstra wins on big ones.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop is the passes. Inside, every knot in number order relaxes every fuse in its list, and changed remembers whether any time dropped.',
      ],
      note: 'No heap and no picking — just the same sweep, over and over.',
      scene: {
        kind: 'code',
        code: 'type WEdge struct {\n\tNext   int\n\tWeight int\n}\n\nfunc findShortestPathWithDijkstras(adj [][]WEdge, src int) []int {\n\tinfinity := int(^uint(0) >> 1)\n\tdistance := make([]int, len(adj))\n\tfor index := range distance {\n\t\tdistance[index] = infinity\n\t}\n\tdistance[src] = 0\n\tfor pass := 1; pass < len(adj); pass++ {\n\t\tchanged := false\n\t\tfor from, edges := range adj {\n\t\t\tif distance[from] == infinity {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfor _, edge := range edges {\n\t\t\t\tcandidate := distance[from] + edge.Weight\n\t\t\t\tif candidate < distance[edge.Next] {\n\t\t\t\t\tdistance[edge.Next] = candidate\n\t\t\t\t\tchanged = true\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tif !changed {\n\t\t\tbreak\n\t\t}\n\t}\n\treturn distance\n}\n',
        notes: [
          {
            match: 'infinity := int(^uint(0) >> 1)',
            note: 'not reached yet: ∞',
            tone: 'purple',
            role: 'setup',
            why: 'The largest int stands for “fire hasn’t got here”, so any real time beats it.',
          },
          {
            match: 'distance := make([]int, len(adj))',
            note: 'one time tag per knot',
            tone: 'purple',
            role: 'setup',
            why: 'One tag per knot that only ever gets smaller, pass after pass.',
          },
          {
            match: 'for index := range distance {',
            note: 'every knot starts at ∞',
            tone: 'purple',
            role: 'loop',
            why: 'Nothing is reached before the spark, so every tag starts unbeatable-high.',
          },
          {
            match: 'distance[index] = infinity',
            note: '∞ on every tag',
            tone: 'purple',
            role: 'store',
            why: 'With ∞ everywhere, the first route found to a knot always wins.',
          },
          {
            match: 'distance[src] = 0',
            note: 'the spark: knot src at 0 s',
            tone: 'teal',
            role: 'store',
            why: 'Knot 0 is lit at second 0; every other time grows out of this one.',
          },
          {
            match: 'for pass := 1; pass < len(adj); pass++ {',
            note: 'at most V − 1 passes',
            tone: 'blue',
            role: 'loop',
            why: 'A fastest route uses at most V − 1 fuses, and each pass fixes at least one more fuse of it.',
          },
          {
            match: 'changed := false',
            note: 'did this pass fix any time?',
            tone: 'orange',
            role: 'setup',
            why: 'No heap tells us when we are done, so we watch for a pass that fixes nothing.',
          },
          {
            match: 'for from, edges := range adj {',
            note: 'every knot, in number order',
            tone: 'blue',
            role: 'loop',
            why: 'No picking the earliest knot like Dijkstra: just 0, 1, 2, 3, 4, every pass.',
          },
          {
            match: 'if distance[from] == infinity {',
            note: 'still ∞: its fuses can’t help',
            tone: 'red',
            role: 'guard',
            why: 'Fire hasn’t reached this knot yet, so its fuses can’t carry a time anywhere.',
          },
          {
            match: 'continue',
            note: 'skip to the next knot',
            tone: 'red',
            role: 'guard',
            why: 'Adding a fuse to ∞ would overflow and help nobody.',
          },
          {
            match: 'for _, edge := range edges {',
            note: 'each fuse from this knot',
            tone: 'green',
            role: 'loop',
            why: 'Every fuse gets relaxed every pass: 12 fuse ends each time here.',
          },
          {
            match: 'candidate := distance[from] + edge.Weight',
            note: 'my time + this fuse',
            tone: 'green',
            role: 'update',
            why: 'In pass 1, 2 → 1 gives 1 + 2 = 3, faster than the 5 s fuse from 0.',
          },
          {
            match: 'if candidate < distance[edge.Next] {',
            note: 'beats the other end’s time?',
            tone: 'green',
            role: 'compare',
            why: 'Only a strictly faster time changes anything, so ties don’t count as news.',
          },
          {
            match: 'distance[edge.Next] = candidate',
            note: 'yes: write the smaller time',
            tone: 'green',
            role: 'store',
            why: 'Not final: knot 3 got 6 in pass 1 and dropped to 4 in pass 2.',
          },
          {
            match: 'changed = true',
            note: 'news to spread next pass',
            tone: 'orange',
            role: 'update',
            why: 'A time that just dropped may help its neighbours, so another pass is needed.',
          },
          {
            match: 'if !changed {',
            note: 'a quiet pass: every time is final',
            tone: 'pink',
            role: 'branch',
            why: 'Pass 3 fixed nothing, so no later pass could either: stop after 3, not 4.',
          },
          {
            match: 'break',
            note: 'stop early',
            tone: 'pink',
            role: 'guard',
            why: 'Saves the passes that are left; the times can’t drop any more.',
          },
          {
            match: 'return distance',
            note: 'fastest time to every knot',
            tone: 'pink',
            role: 'result',
            why: '[0, 3, 1, 4, 7], the same as Dijkstra, after 3 × 12 fuse checks instead of a heap.',
          },
        ],
        cost: {
          time: 'up to V − 1 passes over every fuse → O(V·E)',
          space: 'one time per knot → O(V)',
        },
      },
    },
  ],
};

export default spec;
