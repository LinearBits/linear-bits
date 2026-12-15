import type { GraphScene, GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: n = 5, roads [[0,1],[0,2],[0,3],[4,1],[4,2],[4,3],[1,2]] → 6.
   Degrees [3, 3, 3, 2, 3]. The winning pair (0, 4) has no road between them. */

const _ = '';

const street: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 52 },
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 50, y: 52 },
    { id: '3', x: 50, y: 98 },
    { id: '4', x: 94, y: 52 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '0', to: '3' },
    { from: '4', to: '1' },
    { from: '4', to: '2' },
    { from: '4', to: '3' },
    { from: '1', to: '2' },
  ],
};

const degrees = { '0': '3', '1': '3', '2': '3', '3': '2', '4': '3' };

const labels = ['0', '1', '2', '3', '4'];

/* The pair table: only cells with column > row are real pairs. */
const unused: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 0, tone: 'faint', style: 'fill' },
  { r: 1, c: 0, c2: 1, tone: 'faint', style: 'fill' },
  { r: 2, c: 0, c2: 2, tone: 'faint', style: 'fill' },
  { r: 3, c: 0, c2: 3, tone: 'faint', style: 'fill' },
  { r: 4, c: 0, c2: 4, tone: 'faint', style: 'fill' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-17-maximal-network-rank',
  title: 'How Maximal Network Rank works',
  kicker: 'Two friends, one street party, and strings of flags on every street',
  steps: [
    {
      id: 'story',
      label: 'The street party',
      title: 'Which two houses throw the party?',
      tone: 'teal',
      body: [
        'Two friends will host a street party together. Every street that touches **either** of their houses gets a string of [[orange|party flags]].',
        'A street that joins their two houses touches both — but it still gets only **one** string. Which pair of houses needs the most strings?',
      ],
      note: 'That count is the pair’s network rank. We want the biggest rank over all pairs.',
      scene: {
        kind: 'story',
        headline: 'Most flag strings for two hosts',
        props: [
          { icon: 'house', label: 'Host 1', sub: 'any house', tone: 'teal' },
          { icon: 'house', label: 'Host 2', sub: 'a different one', tone: 'blue' },
          { icon: 'flag', label: 'Flags', sub: 'streets touching', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A street between the two hosts counts once.',
      },
    },
    {
      id: 'map',
      label: 'The streets',
      title: 'Five houses, seven streets',
      tone: 'blue',
      body: [
        'Houses are nodes, streets are edges. Tag each house with how many streets touch it — its [[blue|degree]].',
        'Houses 0, 1, 2 and 4 each touch 3 streets; house 3 touches 2.',
      ],
      note: 'Degrees are counted once, in a single pass over the street list.',
      scene: {
        ...street,
        headline: 'Tag = streets touching the house',
        frames: [
          {
            hint: 'Degrees: 0 → 3, 1 → 3, 2 → 3, 3 → 2, 4 → 3.',
            tags: degrees,
          },
        ],
      },
    },
    {
      id: 'rank',
      label: 'Score one pair',
      title: 'Add the tags, fix the overlap',
      tone: 'orange',
      body: [
        'For a pair, add their two degrees. If a street joins them, it was counted **twice** (once from each end), so take [[orange|1 off]].',
        'rank = deg[a] + deg[b] − (1 if a–b is a street).',
      ],
      note: 'No need to look at the streets again — the tags and one yes/no question are enough.',
      scene: {
        ...street,
        headline: 'Blue: host 1 · green: host 2',
        frames: [
          {
            hint: 'Pair (0, 1): 3 streets + 3 streets, but street 0–1 was counted twice: 3 + 3 − 1 = 5.',
            nodes: { '0': 'current', '1': 'current' },
            tones: { '0': 'blue', '1': 'green' },
            tags: degrees,
            edges: [
              { from: '0', to: '2', tone: 'blue' },
              { from: '0', to: '3', tone: 'blue' },
              { from: '1', to: '2', tone: 'green' },
              { from: '4', to: '1', tone: 'green' },
              { from: '0', to: '1', tone: 'orange' },
            ],
            board: [{ label: 'rank', value: '3 + 3 − 1 = 5', tone: 'orange' }],
          },
          {
            hint: 'Pair (0, 4): no street joins them, so nothing is counted twice: 3 + 3 = 6.',
            nodes: { '0': 'current', '4': 'current' },
            tones: { '0': 'blue', '4': 'green' },
            tags: degrees,
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '0', to: '2', tone: 'blue' },
              { from: '0', to: '3', tone: 'blue' },
              { from: '4', to: '1', tone: 'green' },
              { from: '4', to: '2', tone: 'green' },
              { from: '4', to: '3', tone: 'green' },
            ],
            board: [{ label: 'rank', value: '3 + 3 = 6', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Recount or reuse',
      title: 'Recount the streets every time?',
      tone: 'pink',
      body: [
        'Obvious way: for every pair, walk the whole street list and count the streets touching either house. That’s every pair × every street.',
        'Better: count each house’s streets **once**, and keep a set of streets so “is a–b a street?” is an instant yes/no.',
      ],
      note: 'With 1,000 houses and 5,000 streets: about 2.5 billion checks vs 500,000.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to score the pairs',
        cards: [
          {
            title: 'Recount',
            lines: ['for each pair…', '…walk all the streets', 'pairs × streets'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Tags + a set',
            lines: ['degrees counted once', 'shared street? one lookup', 'each pair is instant'],
            value: 'fast',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'table',
      label: 'Every pair',
      title: 'Score every pair, keep the best',
      tone: 'green',
      body: [
        'The code tries every pair with i < j, row by row: (0, 1), (0, 2), … (3, 4). Each box below is a pair’s rank. Grey boxes are not pairs.',
        'The best so far only changes when a rank is **strictly** bigger.',
      ],
      note: '5 houses give 4 + 3 + 2 + 1 = 10 pairs.',
      scene: {
        kind: 'grid',
        headline: 'Row i, column j: rank of pair (i, j)',
        rowLabels: labels,
        colLabels: labels,
        cells: [
          [_, 5, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
        ],
        frames: [
          {
            hint: '(0, 1): 3 + 3 − 1 = 5. First pair, so best = 5.',
            marks: [...unused, { r: 0, c: 1, tone: 'green', style: 'ring' }],
            board: [{ label: 'best', value: '5', tone: 'pink' }],
          },
          {
            hint: '(0, 2): a street joins them: 3 + 3 − 1 = 5. Not bigger than 5.',
            values: [
              [_, 5, 5, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: [...unused, { r: 0, c: 2, tone: 'green', style: 'ring' }],
            board: [{ label: 'best', value: '5', tone: 'pink' }],
          },
          {
            hint: '(0, 3): 3 + 2 − 1 = 4.',
            values: [
              [_, 5, 5, 4, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: [...unused, { r: 0, c: 3, tone: 'green', style: 'ring' }],
            board: [{ label: 'best', value: '5', tone: 'pink' }],
          },
          {
            hint: '(0, 4): no street between them: 3 + 3 = 6. New best!',
            values: [
              [_, 5, 5, 4, 6],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: [
              ...unused,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'best', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Row 1: (1, 2) = 3 + 3 − 1 = 5. (1, 3) = 3 + 2 = 5. (1, 4) = 3 + 3 − 1 = 5.',
            values: [
              [_, 5, 5, 4, 6],
              [_, _, 5, 5, 5],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: [
              ...unused,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, c2: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'best', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Row 2: (2, 3) = 3 + 2 = 5, (2, 4) = 3 + 3 − 1 = 5.',
            values: [
              [_, 5, 5, 4, 6],
              [_, _, 5, 5, 5],
              [_, _, _, 5, 5],
              [_, _, _, _, _],
              [_, _, _, _, _],
            ],
            marks: [
              ...unused,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 2, c: 3, c2: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'best', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Row 3: (3, 4) = 2 + 3 − 1 = 4. All 10 pairs done; the best stays 6.',
            values: [
              [_, 5, 5, 4, 6],
              [_, _, 5, 5, 5],
              [_, _, _, 5, 5],
              [_, _, _, _, 4],
              [_, _, _, _, _],
            ],
            marks: [
              ...unused,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
              { r: 3, c: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'best', value: '6', tone: 'pink' }],
            say: { text: 'Only one pair scores 6: houses 0 and 4.', tone: 'pink' },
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
        'Houses 0 and 4 win with [[pink|6 flag strings]]: every one of the 6 streets touching them is different.',
        'Notice they are not even neighbours — that is exactly why nothing was counted twice.',
      ],
      note: 'Answer: 6. Only street 1–2 touches neither host.',
      scene: {
        ...street,
        headline: 'Hosts 0 and 4: six streets',
        frames: [
          {
            hint: 'Six flagged streets touch house 0 or house 4. Street 1–2 touches neither.',
            nodes: { '0': 'current', '4': 'current' },
            tones: { '0': 'pink', '4': 'pink' },
            tags: degrees,
            edges: [
              { from: '0', to: '1', tone: 'pink' },
              { from: '0', to: '2', tone: 'pink' },
              { from: '0', to: '3', tone: 'pink' },
              { from: '4', to: '1', tone: 'pink' },
              { from: '4', to: '2', tone: 'pink' },
              { from: '4', to: '3', tone: 'pink' },
              { from: '1', to: '2', tone: 'faint', style: 'dashed' },
            ],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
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
        'One pass over the streets fills the tags and the street set. Then two loops visit every pair once, using the formula you just played.',
      ],
      note: 'Streets are stored smaller-number-first, so 4–1 and 1–4 are the same key.',
      scene: {
        kind: 'code',
        code: 'func maximalNetworkRank(n int, roads [][]int) int {\n\tdeg := make([]int, n)\n\tedges := map[[2]int]bool{}\n\tfor _, r := range roads {\n\t\tu, v := r[0], r[1]\n\t\tdeg[u]++\n\t\tdeg[v]++\n\t\tif u > v {\n\t\t\tu, v = v, u\n\t\t}\n\t\tedges[[2]int{u, v}] = true\n\t}\n\tres := 0\n\tfor i := 0; i < n; i++ {\n\t\tfor j := i + 1; j < n; j++ {\n\t\t\trank := deg[i] + deg[j]\n\t\t\tif edges[[2]int{i, j}] {\n\t\t\t\trank--\n\t\t\t}\n\t\t\tif rank > res {\n\t\t\t\tres = rank\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'deg := make([]int, n)',
            note: 'street count at each house',
            tone: 'blue',
            role: 'setup',
            why: 'Counting each house’s streets once replaces rescanning the street list for every pair.',
          },
          {
            match: 'edges := map[[2]int]bool{}',
            note: 'the set of streets',
            tone: 'purple',
            role: 'setup',
            why: 'Makes “is a–b a street?” an instant yes or no.',
          },
          {
            match: 'for _, r := range roads {',
            note: 'read every street once',
            tone: 'blue',
            role: 'loop',
            why: 'One pass fills both the tags and the street set.',
          },
          {
            match: 'u, v := r[0], r[1]',
            note: 'the street’s two houses',
            tone: 'blue',
            role: 'setup',
            why: 'Each street touches exactly these two houses.',
          },
          {
            match: 'deg[u]++',
            note: 'one more street at u…',
            tone: 'blue',
            role: 'update',
            why: 'House 0 ends with 3 streets.',
          },
          {
            match: 'deg[v]++',
            note: '…and one more at v',
            tone: 'blue',
            role: 'update',
            why: 'A street counts for both of its ends.',
          },
          {
            match: 'if u > v {',
            note: 'bigger number first?',
            tone: 'purple',
            role: 'compare',
            why: 'Streets come either way round, like 4–1; the set needs one fixed spelling.',
          },
          {
            match: 'u, v = v, u',
            note: 'smaller number first: 4–1 → 1–4',
            tone: 'purple',
            role: 'move',
            why: 'Now 4–1 and 1–4 become the same key, so the later lookup finds it.',
          },
          {
            match: 'edges[[2]int{u, v}] = true',
            note: 'remember this street',
            tone: 'purple',
            role: 'store',
            why: 'Used later to spot a street joining the two party houses.',
          },
          {
            match: 'res := 0',
            note: 'best rank so far',
            tone: 'pink',
            role: 'setup',
            why: 'Every pair’s rank is compared against this.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'first house of the pair',
            tone: 'green',
            role: 'loop',
            why: 'Together with j > i, every pair is tried exactly once.',
          },
          {
            match: 'for j := i + 1; j < n; j++ {',
            note: 'every pair once, with i < j',
            tone: 'green',
            role: 'loop',
            why: 'Starting at i + 1 skips (i, i) and repeats like (4, 0).',
          },
          {
            match: 'rank := deg[i] + deg[j]',
            note: 'streets at i + streets at j',
            tone: 'orange',
            role: 'setup',
            why: 'For (0, 4) that is 3 + 3 = 6.',
          },
          {
            match: 'if edges[[2]int{i, j}] {',
            note: 'a street joins the pair?',
            tone: 'orange',
            role: 'lookup',
            why: 'i < j matches how keys were stored, smaller first.',
          },
          {
            match: 'rank--',
            note: 'it was counted twice: take 1 off',
            tone: 'orange',
            role: 'update',
            why: 'A street between the two houses gets only one string of flags.',
          },
          {
            match: 'if rank > res {',
            note: 'best pair so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Strictly bigger, so the first best pair found keeps the title.',
          },
          {
            match: 'res = rank',
            note: 'remember the new best',
            tone: 'pink',
            role: 'update',
            why: 'Reaches 6 at pair (0, 4).',
          },
          {
            match: 'return res',
            note: 'the most flag strings',
            tone: 'pink',
            role: 'result',
            why: '6, from houses 0 and 4.',
          },
        ],
        cost: {
          time: 'every pair once → O(n²), plus one pass over streets',
          space: 'degrees + the street set → O(n + E)',
        },
      },
    },
  ],
};

export default spec;
