import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 6 campers, squabbles 0-1, 0-3, 1-2, 2-3, 4-5 → true
 * (blue 0 2 4, orange 1 3 5). Add squabble 1-3 → false.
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

const spec: ScribbleSpec = {
  itemId: 'is-bipartite',
  title: 'How Is Graph Bipartite? works',
  kicker: 'Six campers, a few squabbles, and two cabins: blue and orange',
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
        footer: 'true if a split exists, false if it doesn’t.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Draw the squabbles',
      tone: 'blue',
      body: [
        'Each kid is a **node** and each squabble is an **edge** (a line). Kids 0, 1, 2, 3 squabble in a ring; kids 4 and 5 are a little group of their own.',
      ],
      note: 'Nobody has a cabin yet. The code writes that as colour 0.',
      scene: {
        ...camp,
        headline: 'Five squabbles between six kids',
        frames: [
          {
            hint: 'A ring of four kids (0-1-2-3) and a separate pair (4-5).',
            tags: { '0': '0', '1': '0', '2': '0', '3': '0', '4': '0', '5': '0' },
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Try every split?',
      title: 'Try every split?',
      tone: 'pink',
      body: [
        'Every kid can go in either cabin, so there are 2 × 2 × 2 … splits. Six kids already give 64 of them.',
        'Each extra kid **doubles** the count. A big camp would take forever to check one split at a time.',
      ],
      note: '50 kids → about a quadrillion splits.',
      scene: {
        kind: 'growth',
        headline: 'Splits to check',
        icon: 'person',
        rows: [
          { left: '6 kids', right: '64 splits' },
          { left: '20 kids', right: '1,048,576 splits' },
          { left: '50 kids', right: '~1 quadrillion' },
        ],
        mood: 'dizzy',
        footer: 'We need a way that never has to guess.',
      },
    },
    {
      id: 'idea',
      label: 'No choice needed',
      title: 'One choice forces the rest',
      tone: 'orange',
      body: [
        'Put any kid in [[blue|blue]]. Everyone who squabbles with them now has **no choice**: they must be [[orange|orange]]. Their enemies must be blue again, and so on.',
        'So we never guess. We just follow the squabbles and paint.',
      ],
      note: 'The code writes blue as 1 and orange as 2, so “the other cabin” is just 3 − colour.',
      scene: {
        ...camp,
        headline: '0 is blue, so 1 and 3 must be orange',
        frames: [
          {
            hint: 'Kid 0 goes blue. Kids 1 and 3 squabble with 0, so they are forced to orange.',
            nodes: { '0': 'current' },
            tones: { '0': 'blue', '1': 'orange', '3': 'orange' },
            tags: { '0': '1', '1': '2', '3': '2' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '3', tone: 'orange' },
            ],
            say: { text: '3 − 1 = 2: the other cabin', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'paint',
      label: 'Paint with a queue',
      title: 'Paint the camp with a queue',
      tone: 'green',
      body: [
        'Keep a [[yellow|queue]] of painted kids waiting their turn. Take the front kid and look at each squabble: an unpainted kid gets the **other** cabin and joins the queue.',
        'A squabbler already in the other cabin is fine. One in the **same** cabin means it can’t be done.',
      ],
      note: 'When the queue runs dry, the outer loop looks for any kid still without a cabin — a new group.',
      scene: {
        ...camp,
        headline: 'Green line = squabble that crosses cabins',
        frames: [
          {
            hint: 'Kid 0 has no cabin yet: put 0 in blue (colour 1) and queue it.',
            nodes: { '0': 'current' },
            tones: { '0': 'blue' },
            tags: { '0': '1' },
            strip: { label: 'queue', items: ['0'] },
          },
          {
            hint: 'Take 0. Kids 1 and 3 have no cabin: both go orange (3 − 1 = 2).',
            nodes: { '0': 'current', '1': 'frontier', '3': 'frontier' },
            tones: { '0': 'blue', '1': 'orange', '3': 'orange' },
            tags: { '0': '1', '1': '2', '3': '2' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '3', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['1', '3'] },
          },
          {
            hint: 'Take 1. Kid 0 is blue, 1 is orange — fine. Kid 2 has no cabin: blue (3 − 2 = 1).',
            nodes: { '0': 'done', '1': 'current', '3': 'frontier', '2': 'frontier' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue', '3': 'orange' },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2' },
            edges: [
              { from: '1', to: '0', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['3', '2'] },
          },
          {
            hint: 'Take 3. Its squabblers 0 and 2 are both blue, and 3 is orange — fine.',
            nodes: { '0': 'done', '1': 'done', '3': 'current', '2': 'frontier' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue', '3': 'orange' },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2' },
            edges: [
              { from: '3', to: '0', tone: 'green' },
              { from: '3', to: '2', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['2'] },
          },
          {
            hint: 'Take 2. Kids 1 and 3 are orange, 2 is blue — fine. The queue is empty.',
            nodes: { '0': 'done', '1': 'done', '3': 'done', '2': 'current' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue', '3': 'orange' },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2' },
            edges: [
              { from: '2', to: '1', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
            ],
            strip: { label: 'queue', items: [] },
          },
          {
            hint: 'Outer loop: kids 1, 2, 3 have cabins, skip. Kid 4 doesn’t: blue, queue it.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'current' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue', '3': 'orange', '4': 'blue' },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2', '4': '1' },
            strip: { label: 'queue', items: ['4'] },
          },
          {
            hint: 'Take 4. Kid 5 has no cabin: orange.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'current',
              '5': 'frontier',
            },
            tones: {
              '0': 'blue',
              '1': 'orange',
              '2': 'blue',
              '3': 'orange',
              '4': 'blue',
              '5': 'orange',
            },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2', '4': '1', '5': '2' },
            edges: [{ from: '4', to: '5', tone: 'green' }],
            strip: { label: 'queue', items: ['5'] },
          },
          {
            hint: 'Take 5. Kid 4 is blue — fine. Queue empty, every kid has a cabin: return true.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'current',
            },
            tones: {
              '0': 'blue',
              '1': 'orange',
              '2': 'blue',
              '3': 'orange',
              '4': 'blue',
              '5': 'orange',
            },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2', '4': '1', '5': '2' },
            edges: [{ from: '5', to: '4', tone: 'green' }],
            strip: { label: 'queue', items: [] },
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
      note: 'Answer: true. Each kid was painted once, each squabble checked from both ends.',
      scene: {
        ...camp,
        headline: 'Every line joins blue to orange',
        frames: [
          {
            hint: 'Blue {0, 2, 4} and orange {1, 3, 5}: no line stays inside one cabin.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: {
              '0': 'blue',
              '1': 'orange',
              '2': 'blue',
              '3': 'orange',
              '4': 'blue',
              '5': 'orange',
            },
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
        'Next day, kids 1 and 3 start squabbling too. Run exactly the same painting again.',
        'This time kid 1 finds a squabbler in its **own** cabin — and the code stops with [[red|false]] on the spot.',
      ],
      note: 'No need to finish painting: one clash is enough to say no.',
      scene: {
        ...camp2,
        headline: 'Same camp, plus a squabble 1-3',
        frames: [
          {
            hint: 'Start again: kid 0 goes blue and waits in the queue.',
            nodes: { '0': 'current' },
            tones: { '0': 'blue' },
            tags: { '0': '1' },
            edges: [{ from: '1', to: '3', tone: 'purple', style: 'dashed' }],
            strip: { label: 'queue', items: ['0'] },
          },
          {
            hint: 'Take 0. Kids 1 and 3 have no cabin: both go orange, just like before.',
            nodes: { '0': 'current', '1': 'frontier', '3': 'frontier' },
            tones: { '0': 'blue', '1': 'orange', '3': 'orange' },
            tags: { '0': '1', '1': '2', '3': '2' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '3', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['1', '3'] },
          },
          {
            hint: 'Take 1. Kid 0 is blue — fine. Kid 2 has no cabin: blue.',
            nodes: { '0': 'done', '1': 'current', '3': 'frontier', '2': 'frontier' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue', '3': 'orange' },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2' },
            edges: [
              { from: '1', to: '0', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['3', '2'] },
          },
          {
            hint: 'Kid 1’s last squabble is with 3 — and 3 is orange too! Same cabin: return false.',
            nodes: { '0': 'done', '1': 'current', '3': 'frontier', '2': 'frontier' },
            tones: { '0': 'blue', '1': 'orange', '2': 'blue', '3': 'orange' },
            tags: { '0': '1', '1': '2', '2': '1', '3': '2' },
            edges: [{ from: '1', to: '3', tone: 'red', style: 'cross' }],
            strip: { label: 'queue', items: ['3', '2'] },
            say: { text: '1 and 3 are both orange → false', tone: 'red' },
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
        'A loop of 4 kids flips back to blue exactly where it started. A loop of 3 (kids 0, 1, 3) lands on the wrong colour — a [[red|clash]].',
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
            lines: ['0 → 1 → 3 → back to 0', 'blue, orange, orange?!', 'two orange kids squabble'],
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
        'The cabins are a colour array (0 = none, 1 = blue, 2 = orange). The outer loop starts a new painting for each group; the queue does the painting.',
      ],
      note: 'Each kid joins the queue once and each squabble is looked at from both ends.',
      scene: {
        kind: 'code',
        code: 'func isBipartite(adj [][]int) bool {\n\tcolor := make([]int, len(adj))\n\tfor i := range adj {\n\t\tif color[i] != 0 {\n\t\t\tcontinue\n\t\t}\n\t\tq := []int{i}\n\t\tcolor[i] = 1\n\t\tfor len(q) > 0 {\n\t\t\tv := q[0]\n\t\t\tq = q[1:]\n\t\t\tfor _, nb := range adj[v] {\n\t\t\t\tif color[nb] == 0 {\n\t\t\t\t\tcolor[nb] = 3 - color[v]\n\t\t\t\t\tq = append(q, nb)\n\t\t\t\t} else if color[nb] == color[v] {\n\t\t\t\t\treturn false\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'color := make([]int, len(adj))',
            note: '0 = no cabin yet, 1 = blue, 2 = orange',
            tone: 'blue',
            role: 'setup',
            why: 'One number per kid records both “painted yet?” and which cabin.',
          },
          {
            match: 'for i := range adj {',
            note: 'every kid, so no group is missed',
            tone: 'purple',
            role: 'loop',
            why: 'Kids 4 and 5 never squabble with the ring, so their group needs its own painting.',
          },
          {
            match: 'if color[i] != 0 {',
            note: 'already in a cabin? skip',
            tone: 'purple',
            role: 'compare',
            why: 'A painted kid belongs to a group that was already checked.',
          },
          {
            match: 'continue',
            note: 'on to the next kid',
            tone: 'purple',
            role: 'guard',
            why: 'Repainting would only redo work.',
          },
          {
            match: 'q := []int{i}',
            note: 'a queue for this group',
            tone: 'yellow',
            role: 'setup',
            why: 'Painted kids wait here for their squabbles to be checked.',
          },
          {
            match: 'color[i] = 1',
            note: 'a new group starts in blue',
            tone: 'blue',
            role: 'store',
            why: 'The first kid’s cabin is a free choice; everything else is forced.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while painted kids wait',
            tone: 'yellow',
            role: 'loop',
            why: 'An empty queue means the whole group is painted.',
          },
          {
            match: 'v := q[0]',
            note: 'take the front of the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'First in, first out spreads the paint ring by ring.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each kid is checked once.',
          },
          {
            match: 'for _, nb := range adj[v] {',
            note: 'each squabble of this kid',
            tone: 'orange',
            role: 'loop',
            why: 'Every squabbler must end up in the other cabin.',
          },
          {
            match: 'if color[nb] == 0 {',
            note: 'squabbler with no cabin yet…',
            tone: 'orange',
            role: 'compare',
            why: 'No choice to make: the cabin is forced by v’s.',
          },
          {
            match: 'color[nb] = 3 - color[v]',
            note: '…gets the other one: 3 − 1 = 2, 3 − 2 = 1',
            tone: 'orange',
            role: 'store',
            why: 'Flipping 1 ↔ 2 with one subtraction.',
          },
          {
            match: 'q = append(q, nb)',
            note: 'join the queue',
            tone: 'yellow',
            role: 'push',
            why: 'Its own squabblers get forced next.',
          },
          {
            match: '} else if color[nb] == color[v] {',
            note: 'same cabin as me: impossible',
            tone: 'red',
            role: 'compare',
            why: 'With squabble 1-3, kids 1 and 3 are both orange: the 0-1-3 loop is odd.',
          },
          {
            match: 'return false',
            note: 'stop: it can’t be done',
            tone: 'red',
            role: 'result',
            why: 'One clash is enough; painting more can’t fix it.',
          },
          {
            match: 'return true',
            note: 'every squabble crosses the cabins',
            tone: 'pink',
            role: 'result',
            why: 'Blue 0, 2, 4 and orange 1, 3, 5: no clash anywhere.',
          },
        ],
        cost: {
          time: 'every kid and every squabble once → O(V + E)',
          space: 'one colour per kid, plus the queue → O(V)',
        },
      },
    },
  ],
};

export default spec;
