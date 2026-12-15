import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: bombs [[2,7,5],[0,4,1],[0,0,4],[2,0,3],[5,2,4]] → 4 (same as the main way).
 * Arrows (traced): 0→[1], 1→[], 2→[1,3], 3→[2], 4→[3].
 * BFS per start (pop order, the line after each pop):
 *   start 0: pop 0 → [1], pop 1 → []                         reached 2, best 2
 *   start 1: pop 1 → []                                       reached 1, best 2
 *   start 2: pop 2 → [1,3], pop 1 → [3], pop 3 (2 lit) → []   reached 3, best 3
 *   start 3: pop 3 → [2], pop 2 (3 lit) → [1], pop 1 → []    reached 3, best 3
 *   start 4: pop 4 → [3], pop 3 → [2], pop 2 (3 lit) → [1], pop 1 → []  reached 4, best 4
 * Nodes are the bomb coordinates scaled by 8: node = (30 + 8x, 92 − 8y).
 */

const field: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '0', x: 46, y: 36 },
    { id: '1', x: 30, y: 60 },
    { id: '2', x: 30, y: 92 },
    { id: '3', x: 46, y: 92 },
    { id: '4', x: 70, y: 76 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '2', to: '1' },
    { from: '2', to: '3' },
    { from: '3', to: '2' },
    { from: '4', to: '3' },
  ],
};

const radii = { '0': 'r 5', '1': 'r 1', '2': 'r 4', '3': 'r 3', '4': 'r 4' };

/* Blast circles in node units: radius × 8, the same scale as the positions. */
const blast = { '0': 40, '1': 8, '2': 32, '3': 24, '4': 32 } as const;

const spec: ScribbleSpec = {
  itemId: 'imp-16-detonate-the-maximum-bombs',
  solution: {
    approachId: 'bfs-detonation-spread',
    label: 'BFS detonation spread',
    file: 'variants/bfs-spread.go',
  },
  title: 'Detonate Bombs in waves (BFS)',
  kicker: 'Five fireworks, one match, and a waiting line for the bursts',
  steps: [
    {
      id: 'story',
      label: 'The fireworks',
      title: 'One match, biggest show',
      tone: 'teal',
      body: [
        'Five [[orange|fireworks]] stand on a field. When one bursts, it lights every firework whose centre is within its **blast radius** — and those burst too.',
        'You may light exactly [[teal|one]] by hand. Which one sets off the most fireworks in total?',
      ],
      note: 'Each firework is [x, y, r]: where it stands and how far its blast reaches.',
      scene: {
        kind: 'story',
        headline: 'Light one, count every burst',
        props: [
          { icon: 'rocket', label: 'Five fireworks', sub: '[x, y, radius]', tone: 'orange' },
          { icon: 'bulb', label: 'One match', sub: 'light just one', tone: 'teal' },
          { icon: 'trophy', label: 'Biggest show', sub: 'most bursts', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time the bursts spread in waves, like ripples.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive down a chain, or spread in waves?',
      tone: 'pink',
      body: [
        'The main way lights a starter and dives **depth-first** (DFS): follow one arrow all the way down its chain, then come back for the next.',
        'This way spreads in [[yellow|waves]] (BFS): a waiting line where the front firework bursts and every new firework it lights joins the back.',
        'Both try every starter and every arrow, so the cost is the same: about n³ steps and n² arrows in memory.',
      ],
      note: 'Same arrows, same totals — only the order of the bursts changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to follow the bursts',
        cards: [
          {
            title: 'Dive (DFS)',
            lines: ['follow one chain', 'all the way down', 'then come back up'],
            value: 'O(n³)',
            tone: 'blue',
            icon: 'rocket',
          },
          {
            title: 'Waves (BFS)',
            lines: ['a waiting line', 'the front one bursts', 'new ones join the back'],
            value: 'O(n³)',
            tone: 'green',
            icon: 'bomb',
            wins: true,
          },
        ],
        footer: 'Here we follow the waves.',
      },
    },
    {
      id: 'arrows',
      label: 'Who lights whom',
      title: 'Draw an arrow for every blast',
      tone: 'blue',
      body: [
        'Same first job as the main way. A [[blue|dashed ring]] shows how far a blast reaches. Draw an arrow i → j when j’s centre is inside i’s ring: is **dx² + dy² ≤ r²**?',
        'Arrows can be [[orange|one-way]]: a big blast can reach a small firework that could never reach it back.',
      ],
      note: 'Squares of whole numbers stay whole numbers — no square roots, no rounding.',
      scene: {
        ...field,
        headline: 'Arrow i → j: i’s blast reaches j',
        frames: [
          {
            hint: 'Tags are blast radii. Five arrows: 0→1, 2→1, 2→3, 3→2, 4→3.',
            tags: radii,
          },
          {
            hint: '0 (2, 7) to 1 (0, 4): 4 + 9 = 13 ≤ 25, so 0 → 1. Back: 13 > 1’s r² of 1. One-way!',
            tags: radii,
            halos: { '0': blast['0'], '1': blast['1'] },
            nodes: { '0': 'current', '1': 'frontier' },
            edges: [{ from: '0', to: '1', tone: 'green' }],
          },
          {
            hint: '2 (0, 0) to 1 (0, 4): 0 + 16 = 16 and 2’s r² = 16. Exactly on the edge counts!',
            tags: radii,
            halos: { '2': blast['2'] },
            nodes: { '2': 'current', '1': 'frontier' },
            edges: [{ from: '2', to: '1', tone: 'green' }],
          },
          {
            hint: '2 and 3 are only 2 apart: 4 fits 2’s r² = 16 and 3’s r² = 9. Arrows both ways!',
            tags: radii,
            halos: { '2': blast['2'], '3': blast['3'] },
            nodes: { '2': 'current', '3': 'current' },
            edges: [
              { from: '2', to: '3', tone: 'green' },
              { from: '3', to: '2', tone: 'green' },
            ],
          },
          {
            hint: '4 (5, 2) to 3 (2, 0): 9 + 4 = 13 ≤ 16, so 4 → 3. No ring reaches 4 back.',
            tags: radii,
            halos: { '4': blast['4'] },
            nodes: { '4': 'current', '3': 'frontier' },
            edges: [{ from: '4', to: '3', tone: 'green' }],
            say: { text: 'Arrow lists: 0→1 · 2→1, 3 · 3→2 · 4→3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'waiting-line',
      label: 'The waiting line',
      title: 'Burst the front, line up the rest',
      tone: 'yellow',
      body: [
        'Light 2 by hand and put it in a [[yellow|waiting line]] (a queue). Then repeat: the **front** firework bursts and is counted, and every unlit firework it reaches is marked lit and joins the **back**.',
        'Here 2 lights two fireworks at once, so the line holds two — that is one wave.',
      ],
      note: 'A firework is marked lit the moment it **joins** the line, so it can never join twice.',
      scene: {
        ...field,
        headline: 'Starting at 2',
        frames: [
          {
            hint: 'Light 2 by hand: mark it lit and put it in the line. Nothing has burst yet.',
            nodes: { '2': 'frontier' },
            tones: { '2': 'orange' },
            strip: { label: 'queue', items: ['2'] },
            board: [{ label: 'reached', value: '0', tone: 'orange' }],
          },
          {
            hint: '2 leaves the front and bursts: count 1. It reaches 1 and 3, both unlit: they join.',
            nodes: { '2': 'current', '1': 'frontier', '3': 'frontier' },
            tones: { '2': 'orange', '1': 'orange', '3': 'orange' },
            halos: { '2': blast['2'] },
            edges: [
              { from: '2', to: '1', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
            ],
            strip: { label: 'queue', items: ['1', '3'] },
            board: [{ label: 'reached', value: '1', tone: 'orange' }],
          },
          {
            hint: '1 is at the front: it bursts, count 2. Its tiny ring reaches nobody.',
            nodes: { '2': 'done', '1': 'current', '3': 'frontier' },
            tones: { '2': 'orange', '1': 'orange', '3': 'orange' },
            halos: { '1': blast['1'] },
            strip: { label: 'queue', items: ['3'] },
            board: [{ label: 'reached', value: '2', tone: 'orange' }],
          },
          {
            hint: '3 bursts: count 3. Its arrow points back at 2 — already lit, so skip it.',
            nodes: { '2': 'done', '1': 'done', '3': 'current' },
            tones: { '2': 'orange', '1': 'orange', '3': 'orange' },
            halos: { '3': blast['3'] },
            edges: [{ from: '3', to: '2', tone: 'faint', style: 'cross' }],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'reached', value: '3', tone: 'orange' }],
          },
          {
            hint: 'The line is empty, so the show is over: lighting 2 gives 3 bursts.',
            nodes: { '2': 'done', '1': 'done', '3': 'done', '0': 'dim', '4': 'dim' },
            tones: { '2': 'orange', '1': 'orange', '3': 'orange' },
            strip: { label: 'queue', items: [] },
            board: [{ label: 'reached', value: '3', tone: 'orange' }],
            say: { text: 'Starting at 2: three bursts. 0 and 4 stay dark.', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'from-four',
      label: 'Start at 4',
      title: 'The longest chain starts at 4',
      tone: 'orange',
      body: [
        'Light 4 instead. Every burst reaches just **one** new firework, so the waiting line never holds more than one: the waves are a single file.',
        'At firework 2 the arrow back to 3 is skipped — 3 was lit long ago.',
      ],
      note: 'The tag on each firework is its place in the burst order.',
      scene: {
        ...field,
        headline: 'Starting at 4',
        frames: [
          {
            hint: 'Light 4 by hand: it is lit and waits in the line.',
            nodes: { '4': 'frontier' },
            tones: { '4': 'orange' },
            strip: { label: 'queue', items: ['4'] },
            board: [{ label: 'reached', value: '0', tone: 'orange' }],
          },
          {
            hint: '4 bursts, count 1. It reaches 3: unlit, so 3 is lit and joins the line.',
            nodes: { '4': 'current', '3': 'frontier' },
            tones: { '4': 'orange', '3': 'orange' },
            tags: { '4': '#1' },
            halos: { '4': blast['4'] },
            edges: [{ from: '4', to: '3', tone: 'orange' }],
            strip: { label: 'queue', items: ['3'] },
            board: [{ label: 'reached', value: '1', tone: 'orange' }],
          },
          {
            hint: '3 bursts, count 2. It reaches 2: unlit, so 2 joins the line.',
            nodes: { '4': 'done', '3': 'current', '2': 'frontier' },
            tones: { '4': 'orange', '3': 'orange', '2': 'orange' },
            tags: { '4': '#1', '3': '#2' },
            halos: { '3': blast['3'] },
            edges: [
              { from: '4', to: '3', tone: 'orange' },
              { from: '3', to: '2', tone: 'orange' },
            ],
            strip: { label: 'queue', items: ['2'] },
            board: [{ label: 'reached', value: '2', tone: 'orange' }],
          },
          {
            hint: '2 bursts, count 3. It reaches 1 (unlit: joins) and 3 (already lit: skip).',
            nodes: { '4': 'done', '3': 'done', '2': 'current', '1': 'frontier' },
            tones: { '4': 'orange', '3': 'orange', '2': 'orange', '1': 'orange' },
            tags: { '4': '#1', '3': '#2', '2': '#3' },
            halos: { '2': blast['2'] },
            edges: [
              { from: '4', to: '3', tone: 'orange' },
              { from: '3', to: '2', tone: 'orange' },
              { from: '2', to: '1', tone: 'orange' },
              { from: '2', to: '3', tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'reached', value: '3', tone: 'orange' }],
          },
          {
            hint: '1 bursts, count 4. It reaches nobody, and the line is empty. Total: 4.',
            nodes: { '4': 'done', '3': 'done', '2': 'done', '1': 'done', '0': 'dim' },
            tones: { '4': 'orange', '3': 'orange', '2': 'orange', '1': 'orange' },
            tags: { '4': '#1', '3': '#2', '2': '#3', '1': '#4' },
            halos: { '1': blast['1'] },
            edges: [
              { from: '4', to: '3', tone: 'orange' },
              { from: '3', to: '2', tone: 'orange' },
              { from: '2', to: '1', tone: 'orange' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'reached', value: '4', tone: 'orange' }],
            say: { text: 'Starting at 4: four bursts. 0 stays dark.', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'every-start',
      label: 'Every starter',
      title: 'Try every starter, keep the best',
      tone: 'green',
      body: [
        'The code lights firework 0, then 1, then 2… each time on a **fresh** field with an empty line, and keeps the [[green|best total]] it has seen.',
        'The list under the boxes is the order the fireworks burst in for that starter.',
      ],
      note: 'The best only changes when a total is strictly bigger.',
      scene: {
        kind: 'array',
        headline: 'Bursts for each starter',
        rows: [
          { label: 'starter', values: [0, 1, 2, 3, 4] },
          { label: 'bursts', values: ['', '', '', '', ''] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Five starters to try. Each one gets a fresh field: nothing lit.',
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Start 0: 0 bursts and lights 1, then 1 bursts. Total 2. Best = 2.',
            values: [
              [0, 1, 2, 3, 4],
              [2, '', '', '', ''],
            ],
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'ring' }],
            strip: { label: 'order', items: ['0', '1'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Start 1: its blast reaches nobody. Total 1. Best stays 2.',
            values: [
              [0, 1, 2, 3, 4],
              [2, 1, '', '', ''],
            ],
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'ring' }],
            strip: { label: 'order', items: ['1'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Start 2: 2, then the wave 1 and 3. Total 3. Best = 3.',
            values: [
              [0, 1, 2, 3, 4],
              [2, 1, 3, '', ''],
            ],
            marks: [{ row: 0, from: 2, tone: 'blue', style: 'ring' }],
            strip: { label: 'order', items: ['2', '1', '3'] },
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Start 3: 3, 2, then 1. Total 3 — not bigger than 3, so best stays 3.',
            values: [
              [0, 1, 2, 3, 4],
              [2, 1, 3, 3, ''],
            ],
            marks: [{ row: 0, from: 3, tone: 'blue', style: 'ring' }],
            strip: { label: 'order', items: ['3', '2', '1'] },
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Start 4: 4, 3, 2, 1. Total 4. New best = 4.',
            values: [
              [0, 1, 2, 3, 4],
              [2, 1, 3, 3, 4],
            ],
            marks: [
              { row: 0, from: 4, tone: 'blue', style: 'ring' },
              { row: 1, from: 4, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'order', items: ['4', '3', '2', '1'] },
            board: [{ label: 'best', value: '4', tone: 'pink' }],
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
        'The totals for starters 0 to 4 were 2, 1, 3, 3, 4. The biggest show is [[pink|4 fireworks]], lit from firework 4.',
        'The main way’s deep dive finds exactly the same totals — waves or dives, the same fireworks get lit.',
      ],
      note: 'Answer: 4. No arrow points into 0, so only lighting 0 by hand can ever burst it.',
      scene: {
        ...field,
        headline: 'Light 4: four bursts',
        frames: [
          {
            hint: 'Totals per starter: 2, 1, 3, 3, 4. The best is 4.',
            nodes: { '0': 'dim' },
            tones: { '4': 'pink', '3': 'pink', '2': 'pink', '1': 'pink' },
            tags: { '0': '2', '1': '1', '2': '3', '3': '3', '4': '4' },
            edges: [
              { from: '4', to: '3', tone: 'pink' },
              { from: '3', to: '2', tone: 'pink' },
              { from: '2', to: '1', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '4', tone: 'pink' }],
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
        'A double loop draws every arrow with the squared-distance test. Then, for each starter, a fresh lit list and a waiting line: pop the front, count it, line up its unlit targets.',
      ],
      note: 'queue[1:] drops the front of the line; append adds to the back.',
      scene: {
        kind: 'code',
        code: 'func maximumDetonation(bombs [][]int) int {\n\tn := len(bombs)\n\tadjacency := make([][]int, n)\n\tfor from := 0; from < n; from++ {\n\t\tfor to := 0; to < n; to++ {\n\t\t\tif from == to {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\txDelta := int64(bombs[from][0] - bombs[to][0])\n\t\t\tyDelta := int64(bombs[from][1] - bombs[to][1])\n\t\t\tradius := int64(bombs[from][2])\n\t\t\tif xDelta*xDelta+yDelta*yDelta <= radius*radius {\n\t\t\t\tadjacency[from] = append(adjacency[from], to)\n\t\t\t}\n\t\t}\n\t}\n\tmaximum := 0\n\tfor start := 0; start < n; start++ {\n\t\tvisited := make([]bool, n)\n\t\tvisited[start] = true\n\t\tqueue := []int{start}\n\t\treached := 0\n\t\tfor len(queue) > 0 {\n\t\t\tcurrent := queue[0]\n\t\t\tqueue = queue[1:]\n\t\t\treached++\n\t\t\tfor _, neighbor := range adjacency[current] {\n\t\t\t\tif !visited[neighbor] {\n\t\t\t\t\tvisited[neighbor] = true\n\t\t\t\t\tqueue = append(queue, neighbor)\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tif reached > maximum {\n\t\t\tmaximum = reached\n\t\t}\n\t}\n\treturn maximum\n}\n',
        notes: [
          {
            match: 'n := len(bombs)',
            note: 'five fireworks',
            tone: 'blue',
            role: 'setup',
            why: 'Each firework is [x, y, radius].',
          },
          {
            match: 'adjacency := make([][]int, n)',
            note: 'arrows out of each firework',
            tone: 'blue',
            role: 'setup',
            why: 'Built once, then reused by every starter’s waves.',
          },
          {
            match: 'for from := 0; from < n; from++ {',
            note: 'every firework that bursts…',
            tone: 'blue',
            role: 'loop',
            why: 'Every pair is checked both ways, because arrows can be one-way.',
          },
          {
            match: 'for to := 0; to < n; to++ {',
            note: '…against every other one',
            tone: 'blue',
            role: 'loop',
            why: 'n × n checks: 25 here.',
          },
          {
            match: 'if from == to {',
            note: 'itself? skip',
            tone: 'blue',
            role: 'guard',
            why: 'A firework doesn’t need an arrow to itself.',
          },
          {
            match: 'continue',
            note: 'next target',
            tone: 'blue',
            role: 'guard',
            why: 'Skips the self-pair.',
          },
          {
            match: 'xDelta := int64(bombs[from][0] - bombs[to][0])',
            note: 'int64: huge coordinates can’t overflow',
            tone: 'blue',
            role: 'setup',
            why: 'Squares of big gaps can pass the int32 limit, so the maths runs in int64.',
          },
          {
            match: 'yDelta := int64(bombs[from][1] - bombs[to][1])',
            note: 'the up-down gap',
            tone: 'blue',
            role: 'setup',
            why: 'Squared next, so its sign doesn’t matter.',
          },
          {
            match: 'radius := int64(bombs[from][2])',
            note: 'the burster’s blast radius',
            tone: 'blue',
            role: 'setup',
            why: 'Only the burster’s radius counts: that is why arrows can be one-way.',
          },
          {
            match: 'if xDelta*xDelta+yDelta*yDelta <= radius*radius {',
            note: 'inside the blast? (squared: no √)',
            tone: 'blue',
            role: 'compare',
            why: 'Comparing squares avoids slow, inexact square roots.',
          },
          {
            match: 'adjacency[from] = append(adjacency[from], to)',
            note: 'arrow from → to',
            tone: 'blue',
            role: 'push',
            why: '2 gets arrows to 1 and 3; 1 gets none.',
          },
          {
            match: 'maximum := 0',
            note: 'best show so far',
            tone: 'pink',
            role: 'setup',
            why: 'Any starter lights at least itself, so this is beaten right away.',
          },
          {
            match: 'for start := 0; start < n; start++ {',
            note: 'try every starter',
            tone: 'green',
            role: 'loop',
            why: 'There is no shortcut: each starter gets its own run of waves.',
          },
          {
            match: 'visited := make([]bool, n)',
            note: 'fresh field: nothing lit',
            tone: 'green',
            role: 'setup',
            why: 'Each starter is a separate show, so nothing carries over.',
          },
          {
            match: 'visited[start] = true',
            note: 'light the starter by hand',
            tone: 'orange',
            role: 'store',
            why: 'Marked when it joins the line, so it is never lined up twice.',
          },
          {
            match: 'queue := []int{start}',
            note: 'the line starts with the starter',
            tone: 'yellow',
            role: 'setup',
            why: 'A waiting line instead of the main way’s deep dive: waves, not chains.',
          },
          {
            match: 'reached := 0',
            note: 'bursts counted so far',
            tone: 'orange',
            role: 'setup',
            why: 'Counted as each firework leaves the line.',
          },
          {
            match: 'for len(queue) > 0 {',
            note: 'while fireworks wait in line',
            tone: 'yellow',
            role: 'loop',
            why: 'From 4 the line never holds more than one: a single file.',
          },
          {
            match: 'current := queue[0]',
            note: 'the front of the line bursts…',
            tone: 'yellow',
            role: 'pop',
            why: 'Front first, so near fireworks burst before far ones.',
          },
          {
            match: 'queue = queue[1:]',
            note: '…and leaves the line',
            tone: 'yellow',
            role: 'pop',
            why: 'Each firework bursts exactly once.',
          },
          {
            match: 'reached++',
            note: 'count this burst',
            tone: 'orange',
            role: 'update',
            why: 'From 2: 2, then 1, then 3, a total of 3.',
          },
          {
            match: 'for _, neighbor := range adjacency[current] {',
            note: 'every firework in its blast',
            tone: 'orange',
            role: 'loop',
            why: 'Follow every arrow out of the burster.',
          },
          {
            match: 'if !visited[neighbor] {',
            note: 'unlit target? light it now',
            tone: 'orange',
            role: 'guard',
            why: 'At 2 the arrow back to 3 is skipped: 3 was lit long ago.',
          },
          {
            match: 'visited[neighbor] = true',
            note: 'mark it lit',
            tone: 'orange',
            role: 'store',
            why: 'Marking on joining keeps it out of the line twice.',
          },
          {
            match: 'queue = append(queue, neighbor)',
            note: 'and send it to the back of the line',
            tone: 'yellow',
            role: 'push',
            why: 'It bursts in the next wave.',
          },
          {
            match: 'if reached > maximum {',
            note: 'best show so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Totals for starters 0–4 are 2, 1, 3, 3, 4.',
          },
          {
            match: 'maximum = reached',
            note: 'a new best',
            tone: 'pink',
            role: 'update',
            why: 'Starter 4 sets it to 4.',
          },
          {
            match: 'return maximum',
            note: '4 fireworks',
            tone: 'pink',
            role: 'result',
            why: 'The same totals as the deep dive: waves or dives light the same fireworks.',
          },
        ],
        cost: {
          time: 'n starters × up to n² arrows each → O(n³)',
          space: 'the arrow lists can hold n² arrows → O(n²)',
        },
      },
    },
  ],
};

export default spec;
