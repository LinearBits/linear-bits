import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 6 campers, squabbles 0-1, 0-3, 1-2, 2-3, 4-5 → true
 * (adj [1 3] [0 2] [1 3] [0 2] [5] [4]; blue 0 2 4, orange 1 3 5).
 * Traced dive: paint(0, blue) → paint(1, orange) → paint(2, blue) →
 * paint(3, orange); 3 sees 0 and 2 blue, returns; back in 0, 3 is orange, fine.
 * Outer loop skips 1, 2, 3; paint(4, blue) → paint(5, orange) → true.
 * Add squabble 1-3 (adj[1] = [0 2 3], adj[3] = [0 1 2]): the same dive reaches
 * 3 through 0 → 1 → 2; 3 sees 0 blue, then 1 orange = its own colour → false,
 * passed back up through 2, 1 and 0.
 */

const nodes: GraphScene['nodes'] = [
  { id: '0', x: 12, y: 12 },
  { id: '1', x: 46, y: 12 },
  { id: '2', x: 46, y: 88 },
  { id: '3', x: 12, y: 88 },
  { id: '4', x: 84, y: 12 },
  { id: '5', x: 84, y: 88 },
];

const camp: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes,
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '3' },
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '4', to: '5' },
  ],
};

const camp2: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes,
  edges: [...camp.edges, { from: '1', to: '3' }],
};

const ring = { '0': 'blue', '1': 'orange', '2': 'blue', '3': 'orange' } as const;
const ringTags = { '0': '1', '1': '2', '2': '1', '3': '2' };
const all = { ...ring, '4': 'blue', '5': 'orange' } as const;
const allTags = { ...ringTags, '4': '1', '5': '2' };

const goCode =
  'func isBipartite(adj [][]int) bool {\n\tcolors := make([]int, len(adj))\n\tvar colorComponent func(int, int) bool\n\tcolorComponent = func(vertex, color int) bool {\n\t\tcolors[vertex] = color\n\t\tfor _, neighbor := range adj[vertex] {\n\t\t\tif colors[neighbor] == 0 {\n\t\t\t\tif !colorComponent(neighbor, 3-color) {\n\t\t\t\t\treturn false\n\t\t\t\t}\n\t\t\t} else if colors[neighbor] == color {\n\t\t\t\treturn false\n\t\t\t}\n\t\t}\n\t\treturn true\n\t}\n\tfor vertex := range adj {\n\t\tif colors[vertex] == 0 && !colorComponent(vertex, 1) {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n';

const spec: ScribbleSpec = {
  itemId: 'is-bipartite',
  solution: {
    approachId: 'dfs-two-coloring',
    label: 'DFS two-coloring',
    file: 'variants/dfs-two-coloring.go',
  },
  title: 'Is Graph Bipartite? by a deep dive',
  kicker: 'Paint one camper, then dive down the squabbles before looking back',
  steps: [
    {
      id: 'story',
      label: 'The camp',
      title: 'Two cabins, no squabbles',
      tone: 'teal',
      body: [
        'Six kids are at summer camp, and some pairs [[red|squabble]] all the time. There are two cabins: [[blue|blue]] and [[orange|orange]].',
        'Can you put every kid in a cabin so that **no squabbling pair shares a cabin**? Answer yes (true) or no (false).',
      ],
      note: 'A graph that can be split like this is called **bipartite**: two parts, every line crossing between them.',
      scene: {
        kind: 'story',
        headline: 'Split the kids so no squabblers share',
        props: [
          { icon: 'person', label: 'Six kids', sub: 'numbered 0–5', tone: 'teal' },
          { icon: 'bomb', label: 'Squabbles', sub: 'lines between kids', tone: 'red' },
          { icon: 'house', label: 'Two cabins', sub: 'blue and orange', tone: 'blue', badge: '2' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: paint by diving down one squabble chain.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A queue, or a deep dive?',
      tone: 'pink',
      body: [
        'The main way paints with a [[yellow|queue]]: all of a kid’s squabblers get painted before anyone further away.',
        'This way [[green|dives]]: paint a kid, jump straight to their first unpainted squabbler, paint them, jump again — and only back up when a kid has nobody left to paint.',
      ],
      note: 'Both look at every kid and every squabble once. The dive is a function calling itself, so a long chain of kids means a tall pile of calls.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to paint the camp',
        cards: [
          {
            title: 'Queue painting',
            lines: ['paint all squabblers first', 'a queue holds who is next', 'the main way'],
            value: 'O(V + E)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Deep dive',
            lines: [
              'paint, then dive to the next',
              'back up when nobody is left',
              'calls can pile V deep',
            ],
            value: 'O(V + E)',
            tone: 'green',
            icon: 'house',
            wins: true,
          },
        ],
        footer: 'Same speed. Here we follow the deep dive.',
      },
    },
    {
      id: 'idea',
      label: 'Paint, then dive',
      title: 'Paint, then dive deeper',
      tone: 'orange',
      body: [
        'Put kid 0 in [[blue|blue]]. Its first squabbler, kid 1, is forced into [[orange|orange]] — and **before** kid 0 looks at anyone else, we jump to kid 1 and carry on from there.',
        'Each jump is a new call of the same painting function, with the other colour. The [[purple|calls]] list shows the dive: the last kid is the one being painted.',
      ],
      note: 'The code writes blue as 1 and orange as 2, so “the other cabin” is just 3 − colour.',
      scene: {
        ...camp,
        headline: 'Go deep first, come back later',
        frames: [
          {
            hint: 'Kid 0 goes blue. Its first squabbler, kid 1, is forced to orange: dive into 1.',
            nodes: { '0': 'visited', '1': 'current' },
            tones: { '0': 'blue', '1': 'orange' },
            tags: { '0': '1', '1': '2' },
            edges: [{ from: '0', to: '1', tone: 'orange', style: 'bold' }],
            strip: { label: 'calls', items: ['0', '1'] },
            say: { text: '3 − 1 = 2: the other cabin', tone: 'orange' },
          },
          {
            hint: 'Kid 0 waits. The dive goes on from 1 to kid 2, then from 2 to kid 3.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: ring,
            tags: ringTags,
            edges: [
              { from: '0', to: '1', tone: 'orange', style: 'bold' },
              { from: '1', to: '2', tone: 'orange', style: 'bold' },
              { from: '2', to: '3', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'calls', items: ['0', '1', '2', '3'] },
            say: { text: 'four calls deep before 0 looks at 3', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Dive through the camp',
      title: 'Dive through the camp',
      tone: 'green',
      body: [
        'The outer loop finds a kid with no cabin and starts a dive. Each call paints its kid, then checks every squabble in order: [[orange|unpainted]]? Dive there. [[green|Other cabin]]? Fine. [[red|Same cabin]]? Stop with false.',
        'A call that has checked all its squabbles returns true, and its caller picks up where it left off.',
      ],
      note: 'paint(1, orange) means: put kid 1 in orange, then check all of kid 1’s squabbles.',
      scene: {
        ...camp,
        headline: 'Green line = squabble that crosses cabins',
        frames: [
          {
            hint: 'Outer loop: kid 0 has no cabin. Call paint(0, blue).',
            nodes: { '0': 'current' },
            tones: { '0': 'blue' },
            tags: { '0': '1' },
            strip: { label: 'calls', items: ['0'] },
          },
          {
            hint: '0’s first squabble is 1: no cabin. Dive: paint(1, orange).',
            nodes: { '0': 'visited', '1': 'current' },
            tones: { '0': 'blue', '1': 'orange' },
            tags: { '0': '1', '1': '2' },
            edges: [{ from: '0', to: '1', tone: 'green' }],
            strip: { label: 'calls', items: ['0', '1'] },
          },
          {
            hint: '1 sees 0 is blue — fine. Next, 2 has no cabin. Dive: paint(2, blue).',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue' },
            tags: { '0': '1', '1': '2', '2': '1' },
            edges: [
              { from: '1', to: '0', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
            ],
            strip: { label: 'calls', items: ['0', '1', '2'] },
          },
          {
            hint: '2 sees 1 is orange — fine. Next, 3 has no cabin. Dive: paint(3, orange).',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: ring,
            tags: ringTags,
            edges: [
              { from: '2', to: '1', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
            ],
            strip: { label: 'calls', items: ['0', '1', '2', '3'] },
          },
          {
            hint: '3 sees 0 and 2, both blue — fine. Nothing left: paint(3) returns true.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: ring,
            tags: ringTags,
            edges: [
              { from: '3', to: '0', tone: 'green' },
              { from: '3', to: '2', tone: 'green' },
            ],
            strip: { label: 'calls', items: ['0', '1', '2', '3'] },
            say: { text: 'paint(3) → true', tone: 'green' },
          },
          {
            hint: 'Back in 2, then in 1: no squabbles left to check, so both return true.',
            nodes: { '0': 'visited', '1': 'done', '2': 'done', '3': 'done' },
            tones: ring,
            tags: ringTags,
            strip: { label: 'calls', items: ['0'] },
          },
          {
            hint: 'Back in 0: its second squabble is 3 — orange. Fine. paint(0) returns true.',
            nodes: { '0': 'current', '1': 'done', '2': 'done', '3': 'done' },
            tones: ring,
            tags: ringTags,
            edges: [{ from: '0', to: '3', tone: 'green' }],
            strip: { label: 'calls', items: ['0'] },
          },
          {
            hint: 'Outer loop: 1, 2, 3 have cabins — skip. Kid 4 doesn’t: paint(4, blue).',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'current' },
            tones: { ...ring, '4': 'blue' },
            tags: { ...ringTags, '4': '1' },
            strip: { label: 'calls', items: ['4'] },
          },
          {
            hint: '4’s squabble is 5: no cabin. Dive: paint(5, orange). 5 sees 4 is blue — fine.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'visited',
              '5': 'current',
            },
            tones: all,
            tags: allTags,
            edges: [{ from: '4', to: '5', tone: 'green' }],
            strip: { label: 'calls', items: ['4', '5'] },
          },
          {
            hint: 'Both calls return true. Kid 5 has a cabin — skip. The loop is over: true.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: all,
            tags: allTags,
            strip: { label: 'calls', items: [] },
            say: { text: 'Every squabble crosses the cabins ✓', tone: 'green' },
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
        'Blue cabin: kids 0, 2, 4. Orange cabin: kids 1, 3, 5. Every line joins a blue kid to an orange kid, so the answer is [[pink|true]].',
      ],
      note: 'Answer: true — the same cabins the queue gave. Each kid was painted once, each squabble checked from both ends.',
      scene: {
        ...camp,
        headline: 'Every line joins blue to orange',
        frames: [
          {
            hint: 'Blue {0, 2, 4} and orange {1, 3, 5}: no line stays inside one cabin.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: all,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '3', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
              { from: '4', to: '5', tone: 'green' },
            ],
            board: [
              { label: 'blue', value: '0, 2, 4', tone: 'blue' },
              { label: 'orange', value: '1, 3, 5', tone: 'orange' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'clash',
      label: 'One more squabble',
      title: 'One more squabble: 1 and 3',
      tone: 'red',
      body: [
        'Next day, kids 1 and 3 start squabbling too. Run exactly the same dive again.',
        'Kid 1 dives on to kid 2 before it ever looks at kid 3. So the dive reaches kid 3 through 0 → 1 → 2 → 3, and kid 3 finds a squabbler in its **own** cabin: [[red|false]].',
      ],
      note: 'The false is passed back up through every waiting call. No need to finish painting: one clash is enough.',
      scene: {
        ...camp2,
        headline: 'Same camp, plus a squabble 1-3',
        frames: [
          {
            hint: 'Start again: paint(0, blue).',
            nodes: { '0': 'current' },
            tones: { '0': 'blue' },
            tags: { '0': '1' },
            edges: [{ from: '1', to: '3', tone: 'purple', style: 'dashed' }],
            strip: { label: 'calls', items: ['0'] },
          },
          {
            hint: 'Dive 0 → 1 (orange). 1 sees 0 is blue, then dives to 2 (blue). 1 hasn’t looked at 3 yet.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue' },
            tags: { '0': '1', '1': '2', '2': '1' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              { from: '1', to: '3', tone: 'purple', style: 'dashed' },
            ],
            strip: { label: 'calls', items: ['0', '1', '2'] },
          },
          {
            hint: '2 sees 1 is orange — fine. Then 3 has no cabin. Dive: paint(3, orange).',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: ring,
            tags: ringTags,
            edges: [
              { from: '2', to: '1', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
              { from: '1', to: '3', tone: 'purple', style: 'dashed' },
            ],
            strip: { label: 'calls', items: ['0', '1', '2', '3'] },
          },
          {
            hint: '3 sees 0 is blue — fine. Then 1: orange, the same cabin as 3! Return false.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: ring,
            tags: ringTags,
            edges: [
              { from: '3', to: '0', tone: 'green' },
              { from: '3', to: '1', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'calls', items: ['0', '1', '2', '3'] },
            say: { text: '1 and 3 are both orange → false', tone: 'red' },
          },
          {
            hint: 'The false goes back up: paint(2), paint(1), paint(0) all return false. Answer: false.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'visited' },
            tones: ring,
            tags: ringTags,
            edges: [{ from: '3', to: '1', tone: 'red', style: 'cross' }],
            strip: { label: 'calls', items: [] },
            board: [{ label: 'answer', value: 'false', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'odd-loops',
      label: 'Odd loops',
      title: 'Why the new squabble broke it',
      tone: 'purple',
      body: [
        'Walk round a loop of squabbles and the cabins must flip at every step: blue, orange, blue, orange…',
        'A loop of 4 kids flips back to blue exactly where it started. The dive found a loop of 3 (kids 1, 2, 3) — it lands on the wrong colour, a [[red|clash]].',
      ],
      note: 'A camp can be split exactly when it has no loop with an odd number of kids.',
      scene: {
        kind: 'cards',
        headline: 'Even loops close, odd loops clash',
        cards: [
          {
            title: 'Loop of 4',
            lines: [
              '0 → 1 → 2 → 3 → back to 0',
              'blue, orange, blue, orange',
              'closes up perfectly',
            ],
            value: 'true',
            tone: 'green',
            icon: 'house',
          },
          {
            title: 'Loop of 3',
            lines: ['1 → 2 → 3 → back to 1', 'orange, blue, orange?!', 'two orange kids squabble'],
            value: 'false',
            tone: 'red',
            icon: 'bomb',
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
        'colors is the cabin list (0 = none, 1 = blue, 2 = orange). colorComponent is the dive: it paints one kid and calls itself for each unpainted squabbler. The outer loop starts a new dive for each group.',
      ],
      note: 'A false anywhere deep in the dive is handed straight back up, so the whole answer becomes false.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'colors := make([]int, len(adj))',
            note: '0 = no cabin yet, 1 = blue, 2 = orange',
            tone: 'blue',
            role: 'setup',
            why: 'One number per kid doubles as “visited”: 0 means not painted yet.',
          },
          {
            match: 'var colorComponent func(int, int) bool',
            note: 'the painting dive',
            tone: 'purple',
            role: 'setup',
            why: 'Declared first so it can call itself.',
          },
          {
            match: 'colorComponent = func(vertex, color int) bool {',
            note: 'paint(kid, colour): one dive step',
            tone: 'purple',
            role: 'setup',
            why: 'Recursion keeps the path on the call stack: 0 → 1 → 2 → 3, with no queue.',
          },
          {
            match: 'colors[vertex] = color',
            note: 'put this kid in the cabin',
            tone: 'blue',
            role: 'store',
            why: 'Kid 0 blue, kid 1 orange, kid 2 blue, kid 3 orange.',
          },
          {
            match: 'for _, neighbor := range adj[vertex] {',
            note: 'check each squabble in order',
            tone: 'orange',
            role: 'loop',
            why: 'Kid 1 dives on to kid 2 before kid 0 ever looks at kid 3.',
          },
          {
            match: 'if colors[neighbor] == 0 {',
            note: 'no cabin yet…',
            tone: 'orange',
            role: 'compare',
            why: 'An unpainted squabbler is forced into the other cabin.',
          },
          {
            match: 'if !colorComponent(neighbor, 3-color) {',
            note: '…dive there with the other colour',
            tone: 'orange',
            role: 'recurse',
            why: '3 − 1 = 2 and 3 − 2 = 1: the colour flips at every jump.',
          },
          {
            match: 'return false',
            note: 'a clash deeper down: pass it up',
            tone: 'red',
            role: 'result',
            why: 'With squabble 1-3, false travels back up through 2, 1 and 0.',
          },
          {
            match: '} else if colors[neighbor] == color {',
            note: 'same cabin as me: impossible',
            tone: 'red',
            role: 'compare',
            why: 'Kid 3 finds kid 1 orange, its own colour: a loop of 3.',
          },
          {
            match: 'return false',
            note: 'clash: stop',
            tone: 'red',
            role: 'result',
            why: 'No cabin plan can work.',
          },
          {
            match: 'return true',
            note: 'all squabbles fine: this call is done',
            tone: 'green',
            role: 'result',
            why: 'Back up to the kid that dived here.',
          },
          {
            match: 'for vertex := range adj {',
            note: 'every kid, so no group is missed',
            tone: 'purple',
            role: 'loop',
            why: 'Kids 4 and 5 don’t squabble with the first group, so they need their own dive.',
          },
          {
            match: 'if colors[vertex] == 0 && !colorComponent(vertex, 1) {',
            note: 'no cabin? start a dive in blue',
            tone: 'blue',
            role: 'recurse',
            why: 'Kids 1, 2, 3 are already painted, so only 0 and 4 start dives.',
          },
          {
            match: 'return false',
            note: 'a clash anywhere: no',
            tone: 'red',
            role: 'result',
            why: 'One bad group spoils the whole camp.',
          },
          {
            match: 'return true',
            note: 'every squabble crosses the cabins',
            tone: 'pink',
            role: 'result',
            why: 'Blue 0, 2, 4 and orange 1, 3, 5: the same answer as the queue.',
          },
        ],
        cost: {
          time: 'every kid and every squabble once → O(V + E)',
          space: 'colours, plus up to V calls piled up → O(V)',
        },
      },
    },
  ],
};

export default spec;
