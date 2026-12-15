import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: bombs [[2,7,5],[0,4,1],[0,0,4],[2,0,3],[5,2,4]] → 4.
   Arrows: 0→1, 2→1, 2→3, 3→2, 4→3. Counts per start: [2, 1, 3, 3, 4].
   Nodes are the bomb coordinates scaled by 8 (x right, y up):
   node = (30 + 8x, 92 − 8y), so a halo of 8r is the true blast circle. */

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
  title: 'How Detonate the Maximum Bombs works',
  kicker: 'Five fireworks, one match, and a chain reaction that only goes one way',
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
        footer: 'A centre exactly on the edge of the blast still counts.',
      },
    },
    {
      id: 'arrows',
      label: 'Who lights whom',
      title: 'Draw an arrow for every blast',
      tone: 'blue',
      body: [
        'A [[blue|dashed ring]] shows how far a blast reaches. Draw an arrow i → j when j’s centre is inside i’s ring. Check it without square roots: is **dx² + dy² ≤ r²**?',
        'Arrows can be [[orange|one-way]]: a big blast can reach a small firework that could never reach it back.',
      ],
      note: 'Squares of whole numbers stay whole numbers — no rounding mistakes.',
      scene: {
        ...field,
        headline: 'Arrow i → j: i’s blast reaches j',
        frames: [
          {
            hint: 'Tags are blast radii. Five arrows: 0→1, 2→1, 2→3, 3→2, 4→3.',
            tags: radii,
          },
          {
            hint: '0 (2, 7) to 1 (0, 4): dx² + dy² = 4 + 9 = 13. 0’s r² = 25, so yes: 0 → 1.',
            tags: radii,
            halos: { '0': blast['0'] },
            nodes: { '0': 'current', '1': 'frontier' },
            edges: [{ from: '0', to: '1', tone: 'green' }],
          },
          {
            hint: 'Back the other way: 13 > 1’s r² of 1. No arrow 1 → 0. One-way!',
            tags: radii,
            halos: { '1': blast['1'] },
            nodes: { '1': 'current', '0': 'frontier' },
            edges: [{ from: '0', to: '1', tone: 'red', style: 'dashed' }],
            say: { text: 'A big blast reaches a small one, not back.', tone: 'orange' },
          },
          {
            hint: '2 (0, 0) to 1 (0, 4): 0 + 16 = 16 and 2’s r² = 16. Exactly on the edge counts!',
            tags: radii,
            halos: { '2': blast['2'] },
            nodes: { '2': 'current', '1': 'frontier' },
            edges: [{ from: '2', to: '1', tone: 'green' }],
          },
          {
            hint: '2 (0, 0) and 3 (2, 0): 4 + 0 = 4. That fits 2’s r² = 16 and 3’s r² = 9: both ways!',
            tags: radii,
            halos: { '2': blast['2'], '3': blast['3'] },
            nodes: { '2': 'current', '3': 'current' },
            edges: [
              { from: '2', to: '3', tone: 'green' },
              { from: '3', to: '2', tone: 'green' },
            ],
          },
          {
            hint: '4 (5, 2) to 3 (2, 0): 9 + 4 = 13 ≤ 16, so 4 → 3. But 13 > 3’s r² of 9: no way back.',
            tags: radii,
            halos: { '4': blast['4'], '3': blast['3'] },
            nodes: { '4': 'current', '3': 'frontier' },
            edges: [{ from: '4', to: '3', tone: 'green' }],
            say: { text: 'No ring reaches 4: only a match can light it.', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Biggest first?',
      title: 'Just light the biggest one?',
      tone: 'pink',
      body: [
        'Tempting: light firework 0, it has the biggest blast. But its blast only reaches 1, and 1 reaches nobody. Total: **2**.',
        'Size isn’t what matters — the **chain** is. So try every firework as the starter, follow its chain, and keep the best total.',
      ],
      note: 'With n fireworks that is n chains to follow. Each chain is a DFS.',
      scene: {
        kind: 'cards',
        headline: 'Pick the starter',
        cards: [
          {
            title: 'Biggest blast',
            lines: ['light 0 (radius 5)', 'it reaches only 1', '1 reaches nobody'],
            value: '2',
            tone: 'red',
            icon: 'rocket',
          },
          {
            title: 'Try every start',
            lines: ['light each one in turn', 'follow the whole chain', 'keep the best total'],
            value: '4',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'chain',
      label: 'Follow a chain',
      title: 'Follow the chain from 4',
      tone: 'orange',
      body: [
        'Light firework 4 and follow arrows depth-first (DFS): burst, then light each **unlit** neighbour and let it finish its own chain.',
        'Each burst reports back how many it set off, counting itself. Tags show those counts adding up on the way back.',
      ],
      note: 'The lit list stops a firework from being counted twice — 2 and 3 point at each other!',
      scene: {
        ...field,
        headline: 'Each tag = bursts in that part of the chain',
        frames: [
          {
            hint: 'Light 4 by hand. It bursts, and its ring covers just one centre: 3.',
            nodes: { '4': 'current' },
            tones: { '4': 'orange' },
            halos: { '4': blast['4'] },
          },
          {
            hint: '4’s arrow points at 3 — unlit, so 3 bursts. Its ring covers only 2.',
            nodes: { '4': 'visited', '3': 'current' },
            tones: { '4': 'orange', '3': 'orange' },
            halos: { '3': blast['3'] },
            edges: [{ from: '4', to: '3', tone: 'orange' }],
          },
          {
            hint: '3’s arrow points at 2 — unlit, so 2 bursts. Its ring covers 1 and 3.',
            nodes: { '4': 'visited', '3': 'visited', '2': 'current' },
            tones: { '4': 'orange', '3': 'orange', '2': 'orange' },
            halos: { '2': blast['2'] },
            edges: [
              { from: '4', to: '3', tone: 'orange' },
              { from: '3', to: '2', tone: 'orange' },
            ],
          },
          {
            hint: '2 lights 1. 1’s tiny ring covers nobody, so it reports 1. 3 is already lit: skip.',
            nodes: { '4': 'visited', '3': 'visited', '2': 'current', '1': 'done' },
            tones: { '4': 'orange', '3': 'orange', '2': 'orange', '1': 'orange' },
            halos: { '1': blast['1'] },
            tags: { '1': '1' },
            edges: [
              { from: '4', to: '3', tone: 'orange' },
              { from: '3', to: '2', tone: 'orange' },
              { from: '2', to: '1', tone: 'orange' },
              { from: '2', to: '3', tone: 'faint', style: 'cross' },
            ],
          },
          {
            hint: 'Counts come back up: 2 reports 1 + 1 = 2, 3 reports 1 + 2 = 3, 4 reports 1 + 3 = 4.',
            nodes: { '4': 'done', '3': 'done', '2': 'done', '1': 'done', '0': 'dim' },
            tones: { '4': 'orange', '3': 'orange', '2': 'orange', '1': 'orange' },
            tags: { '1': '1', '2': '2', '3': '3', '4': '4' },
            edges: [
              { from: '4', to: '3', tone: 'orange' },
              { from: '3', to: '2', tone: 'orange' },
              { from: '2', to: '1', tone: 'orange' },
            ],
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
        'The code lights firework 0, then 1, then 2… each time on a **fresh** field with nothing lit, and remembers the [[green|best total]] it has seen.',
      ],
      note: 'The best only changes when a total is strictly bigger.',
      scene: {
        ...field,
        headline: 'A fresh field for every starter',
        frames: [
          {
            hint: 'Start 0: 0 lights 1, and 1 lights nobody. Total 2. Best = 2.',
            halos: { '0': blast['0'] },
            nodes: { '0': 'current', '1': 'visited' },
            tones: { '0': 'green', '1': 'green' },
            edges: [{ from: '0', to: '1', tone: 'green' }],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'total', value: '2', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 1: its blast reaches nobody. Total 1. Best stays 2.',
            halos: { '1': blast['1'] },
            nodes: { '1': 'current' },
            tones: { '1': 'green' },
            board: [
              { label: 'start', value: '1', tone: 'blue' },
              { label: 'total', value: '1', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 2: lights 1 and 3 (3 points back at 2, already lit). Total 3. Best = 3.',
            halos: { '2': blast['2'] },
            nodes: { '2': 'current', '1': 'visited', '3': 'visited' },
            tones: { '2': 'green', '1': 'green', '3': 'green' },
            edges: [
              { from: '2', to: '1', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
            ],
            board: [
              { label: 'start', value: '2', tone: 'blue' },
              { label: 'total', value: '3', tone: 'green' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 3: 3 → 2 → 1. Total 3 — not bigger than 3, so best stays 3.',
            halos: { '3': blast['3'] },
            nodes: { '3': 'current', '2': 'visited', '1': 'visited' },
            tones: { '3': 'green', '2': 'green', '1': 'green' },
            edges: [
              { from: '3', to: '2', tone: 'green' },
              { from: '2', to: '1', tone: 'green' },
            ],
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'total', value: '3', tone: 'green' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 4: 4 → 3 → 2 → 1. Total 4. New best = 4.',
            halos: { '4': blast['4'] },
            nodes: { '4': 'current', '3': 'visited', '2': 'visited', '1': 'visited' },
            tones: { '4': 'green', '3': 'green', '2': 'green', '1': 'green' },
            edges: [
              { from: '4', to: '3', tone: 'green' },
              { from: '3', to: '2', tone: 'green' },
              { from: '2', to: '1', tone: 'green' },
            ],
            board: [
              { label: 'start', value: '4', tone: 'blue' },
              { label: 'total', value: '4', tone: 'green' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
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
        'Funny: the starter with the biggest blast (0) gave one of the smallest shows.',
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
        'First a double loop draws every arrow with the squared-distance test. Then one DFS per starter, each with a fresh “lit” list.',
      ],
      note: 'n starters, and each DFS may look at up to n² arrows.',
      scene: {
        kind: 'code',
        code: 'func maximumDetonation(bombs [][]int) int {\n\tn := len(bombs)\n\tadj := make([][]int, n)\n\tfor i := 0; i < n; i++ {\n\t\tfor j := 0; j < n; j++ {\n\t\t\tif i == j {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tdx := int64(bombs[i][0] - bombs[j][0])\n\t\t\tdy := int64(bombs[i][1] - bombs[j][1])\n\t\t\tr := int64(bombs[i][2])\n\t\t\tif dx*dx+dy*dy <= r*r {\n\t\t\t\tadj[i] = append(adj[i], j)\n\t\t\t}\n\t\t}\n\t}\n\tres := 0\n\tfor i := 0; i < n; i++ {\n\t\tvis := make([]bool, n)\n\t\tcnt := btDetonate(adj, vis, i)\n\t\tif cnt > res {\n\t\t\tres = cnt\n\t\t}\n\t}\n\treturn res\n}\n\nfunc btDetonate(adj [][]int, vis []bool, u int) int {\n\tvis[u] = true\n\tcnt := 1\n\tfor _, v := range adj[u] {\n\t\tif !vis[v] {\n\t\t\tcnt += btDetonate(adj, vis, v)\n\t\t}\n\t}\n\treturn cnt\n}\n',
        notes: [
          {
            match: 'n := len(bombs)',
            note: 'how many fireworks',
            tone: 'blue',
            role: 'setup',
            why: 'Five fireworks, five possible starters.',
          },
          {
            match: 'adj := make([][]int, n)',
            note: 'arrows out of each firework',
            tone: 'blue',
            role: 'setup',
            why: 'Arrows say which fireworks a blast lights, so a chain is just following arrows.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'each firework that bursts',
            tone: 'blue',
            role: 'loop',
            why: 'Every pair must be tested in both directions, since arrows can be one-way.',
          },
          {
            match: 'for j := 0; j < n; j++ {',
            note: 'each firework it might light',
            tone: 'blue',
            role: 'loop',
            why: 'Checks i’s blast against every other firework.',
          },
          {
            match: 'if i == j {',
            note: 'itself?',
            tone: 'blue',
            role: 'compare',
            why: 'A firework doesn’t need an arrow to itself.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'blue',
            role: 'guard',
            why: 'Moves on to the next j.',
          },
          {
            match: 'dx := int64(bombs[i][0] - bombs[j][0])',
            note: 'int64: huge coordinates can’t overflow',
            tone: 'blue',
            role: 'setup',
            why: 'Squaring big coordinates can blow past 32 bits, so the maths is done in int64.',
          },
          {
            match: 'dy := int64(bombs[i][1] - bombs[j][1])',
            note: 'up-down gap',
            tone: 'blue',
            role: 'setup',
            why: 'The second side of the distance triangle.',
          },
          {
            match: 'r := int64(bombs[i][2])',
            note: 'i’s blast radius',
            tone: 'blue',
            role: 'setup',
            why: 'Only i’s radius matters: arrow i → j depends on how far i’s blast reaches.',
          },
          {
            match: 'if dx*dx+dy*dy <= r*r {',
            note: 'inside the blast? (squared: no √)',
            tone: 'blue',
            role: 'compare',
            why: 'Comparing squares gives the same answer as distances, without slow, inexact square roots.',
          },
          {
            match: 'adj[i] = append(adj[i], j)',
            note: 'arrow i → j',
            tone: 'blue',
            role: 'push',
            why: 'Gives 0→1, 2→1, 2→3, 3→2, 4→3.',
          },
          {
            match: 'res := 0',
            note: 'best show so far',
            tone: 'green',
            role: 'setup',
            why: 'Every starter’s total is compared against this.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'try every starter',
            tone: 'green',
            role: 'loop',
            why: 'The biggest blast (0) only gives 2, so every starter must be tried.',
          },
          {
            match: 'vis := make([]bool, n)',
            note: 'fresh field: nothing lit',
            tone: 'green',
            role: 'setup',
            why: 'Each try starts with nothing lit, or earlier tries would hide fireworks.',
          },
          {
            match: 'cnt := btDetonate(adj, vis, i)',
            note: 'light starter i, count the chain',
            tone: 'orange',
            role: 'recurse',
            why: 'Totals come out 2, 1, 3, 3, 4 for starters 0 to 4.',
          },
          {
            match: 'if cnt > res {',
            note: 'best show so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Keeps only the biggest total.',
          },
          {
            match: 'res = cnt',
            note: 'remember the new best',
            tone: 'pink',
            role: 'update',
            why: 'Ends at 4, from firework 4.',
          },
          {
            match: 'return res',
            note: 'the biggest show',
            tone: 'pink',
            role: 'result',
            why: 'res only rose on a strictly bigger total, so it holds the biggest chain one match can start: 4.',
          },
          {
            match: 'vis[u] = true',
            note: 'u bursts: mark it lit',
            tone: 'orange',
            role: 'store',
            why: 'Marked before following arrows, so 2 → 3 → 2 can’t loop forever.',
          },
          {
            match: 'cnt := 1',
            note: 'count u itself',
            tone: 'orange',
            role: 'setup',
            why: 'Every burst counts the firework that burst.',
          },
          {
            match: 'for _, v := range adj[u] {',
            note: 'each firework u’s blast reaches',
            tone: 'orange',
            role: 'loop',
            why: 'Follow every arrow out of u.',
          },
          {
            match: 'if !vis[v] {',
            note: 'unlit neighbour? it bursts too',
            tone: 'orange',
            role: 'compare',
            why: 'A lit firework is already counted, so counting it again would inflate the total.',
          },
          {
            match: 'cnt += btDetonate(adj, vis, v)',
            note: 'add everything its chain lights',
            tone: 'orange',
            role: 'recurse',
            why: 'From 4: 3 lights 2, which lights 1, so 3 reports 3 back up.',
          },
          {
            match: 'return cnt',
            note: 'report the total back up',
            tone: 'orange',
            role: 'result',
            why: 'The caller adds this chain to its own count.',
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
