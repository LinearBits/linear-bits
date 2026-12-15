import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: scores [9,7,2,8,3,6], edges [[2,5],[0,1],[2,3],[0,2],[1,2],[3,4],[2,4]]
 * → 26 (B–A–C–D), same as the main way. Nodes 0–5 are drawn as stops A–F.
 * Neighbour lists (insertion order): A: B C · B: A C · C: F D A B E · D: C E · E: D C · F: C.
 * Traced, road by road (first → middleLeft → middleRight → fourth), inner tries running total:
 *   C–F: 4 tries, all skip (F's only neighbour is C)                       tries 4,  best −1
 *   A–B: 2 tries, all skip                                                 tries 6,  best −1
 *   C–D: F C D E 19, A C D E 22, B C D E 20 (E C D E skips)                tries 14, best 22
 *   A–C: B A C F 24, B A C D 26, B A C E 21 (B A C A, B A C B skip)        tries 19, best 26
 *   B–C: A B C F 24, A B C D 26, A B C E 21                                tries 24, best 26
 *   D–E: 2 tries, all skip                                                 tries 26, best 26
 *   C–E: F C E D 19, A C E D 22, B C E D 20                                tries 34, best 26
 */

const town: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'A', x: 20, y: 12 },
    { id: 'B', x: 12, y: 72 },
    { id: 'C', x: 50, y: 48 },
    { id: 'D', x: 82, y: 14 },
    { id: 'E', x: 90, y: 76 },
    { id: 'F', x: 50, y: 100 },
  ],
  edges: [
    { from: 'C', to: 'F' },
    { from: 'A', to: 'B' },
    { from: 'C', to: 'D' },
    { from: 'A', to: 'C' },
    { from: 'B', to: 'C' },
    { from: 'D', to: 'E' },
    { from: 'C', to: 'E' },
  ],
};

const scores = { A: '9', B: '7', C: '2', D: '8', E: '3', F: '6' };

const spec: ScribbleSpec = {
  itemId: 'imp-19-maximum-score-of-a-node-sequence',
  solution: {
    approachId: 'full-neighbor-path-enumeration',
    label: 'Full neighbor-path enumeration',
    file: 'variants/full-neighbor-path-enumeration.go',
  },
  title: 'Node Sequence by trying every neighbour',
  kicker: 'A four-stop city tour: pick a middle road, then try everyone at both ends',
  steps: [
    {
      id: 'story',
      label: 'The city tour',
      title: 'Plan the best four-stop tour',
      tone: 'teal',
      body: [
        'Your city has six sights, each with a [[orange|fun score]]. A tour visits **four different sights**, and each stop must be joined to the next by a road.',
        'What is the highest total score a tour can have? If no four-stop tour exists, the answer is [[red|−1]].',
      ],
      note: 'A tour is a sequence like a → u → v → b: four stops, three roads, no sight twice.',
      scene: {
        kind: 'story',
        headline: 'Four different stops, joined by roads',
        props: [
          { icon: 'map', label: 'Six sights', sub: 'each has a score', tone: 'orange' },
          { icon: 'car', label: 'Roads', sub: 'stop to next stop', tone: 'blue' },
          { icon: 'trophy', label: 'Best tour', sub: 'highest total', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: try every neighbour at both ends of a road.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A shortlist, or everyone?',
      tone: 'pink',
      body: [
        'Both ways use the same trick: every tour a → u → v → b has a [[orange|middle road]] u–v. Try each road as the middle and add one stop at each end.',
        'The main way first gives every sight a shortlist of its **3 best** neighbours, so each road needs at most 3 × 3 tries. This way skips the shortlist and tries [[green|every]] neighbour of u against every neighbour of v.',
        'Simpler code — but a busy crossroads makes it slow.',
      ],
      note: 'Δ (delta) is the most roads any one sight has.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill in the ends',
        cards: [
          {
            title: 'Top-3 lists',
            lines: ['road u–v as the middle', 'keep 3 best neighbours', 'at most 3 × 3 tries'],
            value: 'O(V + E)',
            tone: 'blue',
            icon: 'trophy',
          },
          {
            title: 'Every neighbour',
            lines: ['road u–v as the middle', 'every neighbour of u…', '…× every neighbour of v'],
            value: 'O(E·Δ²)',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
        footer: 'Here we follow the try-everyone way.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Six sights, seven roads',
      tone: 'blue',
      body: [
        'Sights A–F are nodes (0–5 in the code); tags are their scores. Each sight keeps a list of its neighbours, in the order the roads were read.',
        'C is a busy crossroads: its list has **five** sights, and this way will use all of them.',
      ],
      note: 'Just grabbing the four highest scores doesn’t work — they may not line up along roads.',
      scene: {
        ...town,
        headline: 'Tag = fun score',
        frames: [
          {
            hint: 'C’s neighbour list, in road order: F, D, A, B, E.',
            tags: scores,
            nodes: {
              C: 'current',
              F: 'frontier',
              D: 'frontier',
              A: 'frontier',
              B: 'frontier',
              E: 'frontier',
            },
            edges: [
              { from: 'C', to: 'F', tone: 'blue' },
              { from: 'C', to: 'D', tone: 'blue' },
              { from: 'A', to: 'C', tone: 'blue' },
              { from: 'B', to: 'C', tone: 'blue' },
              { from: 'C', to: 'E', tone: 'blue' },
            ],
            say: { text: 'A: B C · B: A C · C: F D A B E · D: C E · E: D C · F: C', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'try-table',
      label: 'The try table',
      title: 'Every neighbour × every neighbour',
      tone: 'orange',
      body: [
        'Take road C–D as the middle. Rows: who could stand [[green|before C]] (C’s list). Columns: who could stand [[purple|after D]] (D’s list). Every box is one try.',
        'A box is crossed when a stop would repeat: the other middle stop, or the same sight at both ends.',
      ],
      note: '5 rows × 2 columns = 10 boxes. Row D is skipped whole, so 8 real tries.',
      scene: {
        kind: 'grid',
        headline: 'Middle C–D: row = before C, column = after D',
        rowLabels: ['F', 'D', 'A', 'B', 'E'],
        colLabels: ['C', 'E'],
        cells: [
          ['', ''],
          ['', ''],
          ['', ''],
          ['', ''],
          ['', ''],
        ],
        frames: [
          {
            hint: 'Before C: F, D, A, B or E. After D: C or E. The roads before C–D found no tour.',
            board: [{ label: 'best', value: '−1', tone: 'pink' }],
          },
          {
            hint: 'Row F: after D, C is the middle again ✗. E works: F C D E = 6 + 2 + 8 + 3 = 19.',
            values: [
              ['✗', 19],
              ['', ''],
              ['', ''],
              ['', ''],
              ['', ''],
            ],
            marks: [{ r: 0, c: 1, tone: 'green', style: 'ring' }],
            board: [{ label: 'best', value: '19', tone: 'pink' }],
          },
          {
            hint: 'Row D: D is the other middle stop itself. The whole row is skipped.',
            values: [
              ['✗', 19],
              ['–', '–'],
              ['', ''],
              ['', ''],
              ['', ''],
            ],
            marks: [{ r: 1, c: 0, c2: 1, tone: 'faint', style: 'fill' }],
            board: [{ label: 'best', value: '19', tone: 'pink' }],
          },
          {
            hint: 'Row A: A C D E = 9 + 2 + 8 + 3 = 22. New best!',
            values: [
              ['✗', 19],
              ['–', '–'],
              ['✗', 22],
              ['', ''],
              ['', ''],
            ],
            marks: [
              { r: 1, c: 0, c2: 1, tone: 'faint', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'best', value: '22', tone: 'pink' }],
          },
          {
            hint: 'Row B: B C D E = 7 + 2 + 8 + 3 = 20. Less than 22.',
            values: [
              ['✗', 19],
              ['–', '–'],
              ['✗', 22],
              ['✗', 20],
              ['', ''],
            ],
            marks: [
              { r: 1, c: 0, c2: 1, tone: 'faint', style: 'fill' },
              { r: 3, c: 1, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'best', value: '22', tone: 'pink' }],
          },
          {
            hint: 'Row E: E C D C repeats C, and E C D E puts E at both ends. Both ✗.',
            values: [
              ['✗', 19],
              ['–', '–'],
              ['✗', 22],
              ['✗', 20],
              ['✗', '✗'],
            ],
            marks: [
              { r: 1, c: 0, c2: 1, tone: 'faint', style: 'fill' },
              { r: 4, c: 0, c2: 1, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'best', value: '22', tone: 'pink' }],
          },
          {
            hint: 'Road C–D done: 8 tries, 3 real tours. The best of them is A C D E = 22.',
            marks: [
              { r: 1, c: 0, c2: 1, tone: 'faint', style: 'fill' },
              { r: 2, c: 1, tone: 'pink', style: 'fill' },
              { r: 2, c: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'tries', value: '8', tone: 'orange' },
              { label: 'best', value: '22', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'roads',
      label: 'Every road',
      title: 'Each road takes a turn in the middle',
      tone: 'green',
      body: [
        'Roads are tried in the order given. For each, fill its try table and keep the best total. The [[orange|tries]] chip counts every box looked at so far.',
      ],
      note: 'Some roads give no tour at all: their ends have nobody new to offer.',
      scene: {
        ...town,
        headline: 'Middle road in orange',
        frames: [
          {
            hint: 'C–F: before C could be D, A, B or E, but after F there is only C. 4 tries, no tour.',
            tags: scores,
            nodes: { C: 'current', F: 'current' },
            edges: [{ from: 'C', to: 'F', tone: 'orange' }],
            board: [
              { label: 'middle', value: 'C–F', tone: 'orange' },
              { label: 'tries', value: '4', tone: 'orange' },
              { label: 'best', value: '−1', tone: 'pink' },
            ],
          },
          {
            hint: 'A–B: before A only C fits. After B: A (middle) or C (used). 2 tries, no tour.',
            tags: scores,
            nodes: { A: 'current', B: 'current' },
            edges: [{ from: 'A', to: 'B', tone: 'orange' }],
            board: [
              { label: 'middle', value: 'A–B', tone: 'orange' },
              { label: 'tries', value: '6', tone: 'orange' },
              { label: 'best', value: '−1', tone: 'pink' },
            ],
          },
          {
            hint: 'C–D: the try table you just filled: 19, 22, 20. Best 22.',
            tags: scores,
            nodes: { A: 'visited', C: 'current', D: 'current', E: 'visited' },
            edges: [
              { from: 'A', to: 'C', tone: 'green' },
              { from: 'C', to: 'D', tone: 'orange' },
              { from: 'D', to: 'E', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'C–D', tone: 'orange' },
              { label: 'tour', value: 'A C D E = 22', tone: 'green' },
              { label: 'tries', value: '14', tone: 'orange' },
              { label: 'best', value: '22', tone: 'pink' },
            ],
          },
          {
            hint: 'A–C: before A only B. After C: F 24, D 26, E 21 (A and B repeat). New best 26!',
            tags: scores,
            nodes: { B: 'visited', A: 'current', C: 'current', D: 'visited' },
            edges: [
              { from: 'A', to: 'B', tone: 'green' },
              { from: 'A', to: 'C', tone: 'orange' },
              { from: 'C', to: 'D', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'A–C', tone: 'orange' },
              { label: 'tour', value: 'B A C D = 26', tone: 'green' },
              { label: 'tries', value: '19', tone: 'orange' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
          },
          {
            hint: 'B–C: before B only A. After C: F 24, D 26, E 21. 26 again — not bigger.',
            tags: scores,
            nodes: { A: 'visited', B: 'current', C: 'current', D: 'visited' },
            edges: [
              { from: 'A', to: 'B', tone: 'green' },
              { from: 'B', to: 'C', tone: 'orange' },
              { from: 'C', to: 'D', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'B–C', tone: 'orange' },
              { label: 'tour', value: 'A B C D = 26', tone: 'green' },
              { label: 'tries', value: '24', tone: 'orange' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
          },
          {
            hint: 'D–E: before D only C. After E: D (middle) or C (used). 2 tries, no tour.',
            tags: scores,
            nodes: { D: 'current', E: 'current' },
            edges: [{ from: 'D', to: 'E', tone: 'orange' }],
            board: [
              { label: 'middle', value: 'D–E', tone: 'orange' },
              { label: 'tries', value: '26', tone: 'orange' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
          },
          {
            hint: 'C–E: before C: F, D, A, B. After E: D or C. Tours 19, 22, 20 — under 26.',
            tags: scores,
            nodes: { A: 'visited', C: 'current', E: 'current', D: 'visited' },
            edges: [
              { from: 'A', to: 'C', tone: 'green' },
              { from: 'C', to: 'E', tone: 'orange' },
              { from: 'D', to: 'E', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'C–E', tone: 'orange' },
              { label: 'tour', value: 'A C E D = 22', tone: 'green' },
              { label: 'tries', value: '34', tone: 'orange' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
            say: { text: 'Every road tried: 34 tries, best tour 26.', tone: 'pink' },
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
        'The best tour is B → A → C → D (A → B → C → D ties it): 7 + 9 + 2 + 8 = [[pink|26]].',
        'Boring crossroads C is in it — it is the only way to link the high scorers together.',
      ],
      note: 'Answer: 26 — the same as the main way.',
      scene: {
        ...town,
        headline: 'B → A → C → D',
        frames: [
          {
            hint: '7 + 9 + 2 + 8 = 26 along roads B–A, A–C, C–D.',
            tags: scores,
            tones: { A: 'pink', B: 'pink', C: 'pink', D: 'pink' },
            nodes: { E: 'dim', F: 'dim' },
            edges: [
              { from: 'A', to: 'B', tone: 'pink' },
              { from: 'A', to: 'C', tone: 'pink' },
              { from: 'C', to: 'D', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '26', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Busy crossroads',
      title: 'When a crossroads gets busy',
      tone: 'red',
      body: [
        'One road’s try table has (neighbours of u) × (neighbours of v) boxes. On our little map that is tiny: 34 tries in all.',
        'But if two crossroads with 10,000 roads each are joined, that **one** road needs about [[red|100 million]] tries. The main way’s top-3 lists cap it at 9.',
      ],
      note: 'Worst case: E roads × Δ² tries each, Δ being the most roads at one sight.',
      scene: {
        kind: 'growth',
        headline: 'Tries for one middle road',
        rows: [
          { left: '3 roads each', right: '3 × 3 = 9 tries' },
          { left: '100 each', right: '10,000 tries' },
          { left: '10,000 each', right: '100 million tries' },
        ],
        mood: 'dizzy',
        footer: 'Top-3 lists: never more than 9 tries per road.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'First every road goes into both neighbour lists. Then every road takes a turn as the middle, and two nested loops fill its try table.',
      ],
      note: 'Each road is tried in one direction only — a tour backwards has the same score.',
      scene: {
        kind: 'code',
        code: 'func maximumScore(scores []int, edges [][]int) int {\n\tadjacency := make([][]int, len(scores))\n\tfor _, edge := range edges {\n\t\tleft, right := edge[0], edge[1]\n\t\tadjacency[left] = append(adjacency[left], right)\n\t\tadjacency[right] = append(adjacency[right], left)\n\t}\n\tbest := -1\n\tfor _, edge := range edges {\n\t\tmiddleLeft, middleRight := edge[0], edge[1]\n\t\tfor _, first := range adjacency[middleLeft] {\n\t\t\tif first == middleRight {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfor _, fourth := range adjacency[middleRight] {\n\t\t\t\tif fourth == middleLeft || fourth == first {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tscore := scores[first] + scores[middleLeft] + scores[middleRight] + scores[fourth]\n\t\t\t\tif score > best {\n\t\t\t\t\tbest = score\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'adjacency := make([][]int, len(scores))',
            note: 'each sight’s neighbour list',
            tone: 'blue',
            role: 'setup',
            why: 'Full lists, with no top-3 shortlist: every neighbour will be tried.',
          },
          {
            match: 'for _, edge := range edges {',
            note: 'read every road once',
            tone: 'blue',
            role: 'loop',
            why: 'Seven roads build the lists.',
          },
          {
            match: 'left, right := edge[0], edge[1]',
            note: 'the road’s two sights',
            tone: 'blue',
            role: 'setup',
            why: 'Roads go both ways.',
          },
          {
            match: 'adjacency[left] = append(adjacency[left], right)',
            note: 'neighbour lists, both directions',
            tone: 'blue',
            role: 'push',
            why: 'C ends up with five neighbours: F D A B E.',
          },
          {
            match: 'adjacency[right] = append(adjacency[right], left)',
            note: 'and back the other way',
            tone: 'blue',
            role: 'push',
            why: 'So either end of a road knows the other.',
          },
          {
            match: 'best := -1',
            note: 'no tour found yet',
            tone: 'red',
            role: 'setup',
            why: '−1 is also the answer if no four-stop tour exists.',
          },
          {
            match: 'for _, edge := range edges {',
            note: 'each road takes a turn in the middle',
            tone: 'orange',
            role: 'loop',
            why: 'Every tour a → u → v → b has a middle road u–v, so this covers them all.',
          },
          {
            match: 'middleLeft, middleRight := edge[0], edge[1]',
            note: 'this road is the middle',
            tone: 'orange',
            role: 'setup',
            why: 'Road A–C: A is u, C is v.',
          },
          {
            match: 'for _, first := range adjacency[middleLeft] {',
            note: 'every stop before the middle (rows)',
            tone: 'green',
            role: 'loop',
            why: 'All of u’s neighbours, not just the best 3: simple, but big lists cost more.',
          },
          {
            match: 'if first == middleRight {',
            note: 'not the other middle stop',
            tone: 'red',
            role: 'guard',
            why: 'Going u → v → u would repeat a stop.',
          },
          {
            match: 'continue',
            note: 'try the next first stop',
            tone: 'red',
            role: 'guard',
            why: 'That row of the try table is crossed out.',
          },
          {
            match: 'for _, fourth := range adjacency[middleRight] {',
            note: 'every stop after the middle (columns)',
            tone: 'purple',
            role: 'loop',
            why: 'Rows × columns: road C–D has 5 × 2 = 10 boxes, but row D is skipped whole, so 8 real tries.',
          },
          {
            match: 'if fourth == middleLeft || fourth == first {',
            note: 'all four stops must differ',
            tone: 'red',
            role: 'guard',
            why: 'B A C B would visit B twice, so it is skipped.',
          },
          {
            match: 'continue',
            note: 'try the next fourth stop',
            tone: 'red',
            role: 'guard',
            why: 'That box is crossed.',
          },
          {
            match:
              'score := scores[first] + scores[middleLeft] + scores[middleRight] + scores[fourth]',
            note: 'score first → u → v → fourth',
            tone: 'orange',
            role: 'update',
            why: 'B A C D: 7 + 9 + 2 + 8 = 26.',
          },
          {
            match: 'if score > best {',
            note: 'best tour so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Best climbs to 22 on road C–D, then 26 on road A–C.',
          },
          {
            match: 'best = score',
            note: 'a new best',
            tone: 'pink',
            role: 'update',
            why: 'Nothing beats 26 later; A B C D only ties it.',
          },
          {
            match: 'return best',
            note: '26: B → A → C → D',
            tone: 'pink',
            role: 'result',
            why: '34 tries here; on busy crossroads the full lists could need millions.',
          },
        ],
        cost: {
          time: 'each road: every neighbour pair → O(E·Δ²) worst case',
          space: 'the neighbour lists → O(N + E)',
        },
      },
    },
  ],
};

export default spec;
