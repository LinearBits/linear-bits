import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-16-detonate-the-maximum-bombs/bfs-detonation-spreadPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
