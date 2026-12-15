import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): {Nice: Pisa, Oslo: Bern, Pisa: Rome, Bern: Nice}
 *   → [Oslo-Bern, Bern-Nice, Nice-Pisa, Pisa-Rome].
 * Trace of the reverse-link variant (instrumented Go, three runs):
 *   reverse = {Pisa: Nice, Bern: Oslo, Rome: Pisa, Nice: Bern}.
 *   end search ranges over the map's to-towns in random order (runs checked
 *   Pisa, Bern, Rome / Bern, Rome / Pisa, Bern, Rome); only Rome is not a key → end = Rome.
 *   walk back: Rome ← Pisa, Pisa ← Nice, Nice ← Bern, Bern ← Oslo; Oslo not in reverse → stop.
 *   reversedRoute = [Pisa-Rome, Nice-Pisa, Bern-Nice, Oslo-Bern];
 *   swap 0↔3 → [Oslo-Bern, Nice-Pisa, Bern-Nice, Pisa-Rome]; swap 1↔2 → trip order.
 */

const from = ['Nice', 'Oslo', 'Pisa', 'Bern'];
const to = ['Pisa', 'Bern', 'Rome', 'Nice'];

const map: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'Oslo', x: 10, y: 50 },
    { id: 'Bern', x: 45, y: 12 },
    { id: 'Nice', x: 86, y: 40 },
    { id: 'Pisa', x: 50, y: 88 },
    { id: 'Rome', x: 90, y: 88 },
  ],
  edges: [
    { from: 'Nice', to: 'Pisa', hidden: true },
    { from: 'Oslo', to: 'Bern', hidden: true },
    { from: 'Pisa', to: 'Rome', hidden: true },
    { from: 'Bern', to: 'Nice', hidden: true },
    { from: 'Pisa', to: 'Nice', hidden: true },
    { from: 'Bern', to: 'Oslo', hidden: true },
    { from: 'Rome', to: 'Pisa', hidden: true },
    { from: 'Nice', to: 'Bern', hidden: true },
  ],
};

/** The walk back only ever draws the flipped tickets. */
const backMap: Omit<GraphScene, 'frames' | 'headline'> = {
  ...map,
  edges: map.edges.slice(4),
};

const forward = [
  { from: 'Nice', to: 'Pisa', tone: 'blue' },
  { from: 'Oslo', to: 'Bern', tone: 'blue' },
  { from: 'Pisa', to: 'Rome', tone: 'blue' },
  { from: 'Bern', to: 'Nice', tone: 'blue' },
] as const;
const flipped = [
  { from: 'Pisa', to: 'Nice', tone: 'orange' },
  { from: 'Bern', to: 'Oslo', tone: 'orange' },
  { from: 'Rome', to: 'Pisa', tone: 'orange' },
  { from: 'Nice', to: 'Bern', tone: 'orange' },
] as const;

type Mark = NonNullable<GraphFrame['edges']>[number];
const back: [string, string][] = [
  ['Rome', 'Pisa'],
  ['Pisa', 'Nice'],
  ['Nice', 'Bern'],
  ['Bern', 'Oslo'],
];
/** The flipped tickets after n steps back: walked green (the last one bold), the rest dashed. */
const trail = (n: number): Mark[] =>
  back.map(([a, b], i): Mark => {
    if (i < n - 1) return { from: a, to: b, tone: 'green' };
    if (i === n - 1) return { from: a, to: b, tone: 'green', style: 'bold' };
    return { from: a, to: b, tone: 'orange', style: 'dashed' };
  });

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-sort-pairs',
  solution: {
    approachId: 'reverse-link-reconstruction',
    label: 'Reverse-link reconstruction',
    file: 'variants/reverse-link-reconstruction.go',
  },
  title: 'Sort Pairs by walking backwards',
  kicker: 'Flip every ticket, start at the last town, and walk the trip in reverse',
  steps: [
    {
      id: 'story',
      label: 'Dropped tickets',
      title: 'Put the tickets back in trip order',
      tone: 'teal',
      body: [
        'You took one long train trip, using four tickets. You dropped them and now they are all mixed up: Nice → Pisa, Oslo → Bern, Pisa → Rome, Bern → Nice.',
        'The tickets make **one** chain with no branches and no loops. Put them back in the order you travelled, as “from-to” pairs.',
      ],
      note: 'The tickets come as a map: from-town → to-town. A map has no order.',
      scene: {
        kind: 'story',
        headline: 'Which ticket came first?',
        props: [
          { icon: 'ticket', label: 'Nice → Pisa', tone: 'blue' },
          { icon: 'ticket', label: 'Oslo → Bern', tone: 'orange' },
          { icon: 'ticket', label: 'Pisa → Rome', tone: 'purple' },
          { icon: 'ticket', label: 'Bern → Nice', tone: 'green' },
        ],
        footer: 'This time: find the last town and walk the trip backwards.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Find the first town, or the last?',
      tone: 'pink',
      body: [
        'The main way lists every to-town, finds the from-town missing from that list (the start), and follows the tickets **forwards**.',
        'This way [[orange|flips every ticket]] so each town points back to where you came from, finds the town no ticket leaves (the end), walks **backwards**, and turns the list around at the end.',
      ],
      note: 'Same speed, O(n). It costs an extra flipped map and one final reversal of the list.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to rebuild the trip',
        cards: [
          {
            title: 'From the start',
            lines: ['tick every to-town', 'start: never a to-town', 'follow tickets forwards'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'From the end',
            lines: ['flip every ticket', 'end: no ticket leaves', 'walk back, then reverse'],
            value: 'O(n)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the trip from the end.',
      },
    },
    {
      id: 'key-idea',
      label: 'Flip the arrows',
      title: 'Flipped tickets point back home',
      tone: 'purple',
      body: [
        'Draw each ticket as an arrow from its from-town to its to-town. Now [[orange|flip]] every arrow: each town points to the town you were in just before.',
        'The trip **ends** at the town where no ticket leaves. From there, the flipped arrows lead all the way back to the start.',
      ],
      note: 'A chain has one end and one start, so both ways find exactly one.',
      scene: {
        ...map,
        headline: 'Four tickets, flipped',
        frames: [
          {
            hint: 'Each ticket is an arrow forwards: from-town → to-town.',
            edges: [...forward],
          },
          {
            hint: 'Flip every arrow: now each town points back to where you came from.',
            edges: [...flipped],
          },
          {
            hint: 'No ticket leaves Rome, so the trip ends there. The flipped arrows lead back from Rome.',
            nodes: { Rome: 'current' },
            tags: { Rome: 'end' },
            edges: [...flipped],
            say: { text: 'start at the end, walk back home', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'flip-book',
      label: 'The flip book',
      title: 'File every ticket under its to-town',
      tone: 'orange',
      body: [
        'Walk the tickets once. For each one, write **reverse[to] = from**: under the to-town, note the town it came from.',
        'Now asking “who came to Rome?” is one quick look-up.',
      ],
      note: 'Go reads the map in a random order, but every run fills the same four entries.',
      scene: {
        kind: 'array',
        headline: 'reverse: to-town → came from',
        showIndex: false,
        rows: [
          { label: 'to-town', values: to },
          { label: 'came from', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Four to-towns, nothing filed under them yet.',
          },
          {
            hint: 'Nice → Pisa: file Nice under Pisa. Oslo → Bern: file Oslo under Bern.',
            values: [to, ['Nice', 'Oslo', '', '']],
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Pisa → Rome: file Pisa under Rome. Bern → Nice: file Bern under Nice.',
            values: [to, from],
            marks: [{ row: 1, from: 2, to: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'entries', value: '4', tone: 'orange' }],
            say: { text: 'Oslo is never a to-town: no entry', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'find-end',
      label: 'Find the end',
      title: 'Which to-town has no ticket leaving?',
      tone: 'blue',
      body: [
        'Check the to-towns one by one: does a ticket **leave** this town too? Pisa: yes, Pisa → Rome. Bern: yes, Bern → Nice.',
        'Rome: no ticket leaves Rome. The trip [[green|ends]] there. Stop looking.',
      ],
      note: 'Go may check the to-towns in any order. This run tried Pisa, Bern, Rome; any order lands on Rome.',
      scene: {
        kind: 'array',
        headline: 'The tickets as two rows',
        showIndex: false,
        rows: [
          { label: 'from', values: from },
          { label: 'to', values: to },
        ],
        frames: [
          {
            hint: 'Four tickets, one per column: from-town on top, to-town below.',
          },
          {
            hint: 'Pisa: a ticket leaves Pisa (Pisa → Rome). The trip goes on, so not the end.',
            pointers: [{ row: 1, at: 0, label: 'to', tone: 'blue' }],
            links: [{ from: [1, 0], to: [0, 2], tone: 'red', label: 'leaves' }],
            marks: [{ row: 1, from: 0, tone: 'red', style: 'cross' }],
          },
          {
            hint: 'Bern: a ticket leaves Bern too (Bern → Nice). Not the end.',
            pointers: [{ row: 1, at: 1, label: 'to', tone: 'blue' }],
            links: [{ from: [1, 1], to: [0, 3], tone: 'red', label: 'leaves' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'red', style: 'cross' },
            ],
          },
          {
            hint: 'Rome: no from-town says Rome, so no ticket leaves it. end = Rome. Break.',
            pointers: [{ row: 1, at: 2, label: 'to', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'end', value: 'Rome', tone: 'green' }],
            say: { text: 'Nice is never checked this time', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'walk-back',
      label: 'Walk backwards',
      title: 'Hop back from Rome to the start',
      tone: 'green',
      body: [
        'Stand in [[green|Rome]]. The flip book says you came from Pisa. Write down “Pisa-Rome” and step back to Pisa.',
        'Keep asking “who came here?”. When the flip book has **no entry** for your town, you are back at the start.',
      ],
      note: 'The pairs are written last ticket first, so the list comes out backwards.',
      scene: {
        ...backMap,
        headline: 'current steps back along flipped tickets',
        frames: [
          {
            hint: 'current = Rome, the end. Nothing written yet.',
            nodes: { Rome: 'current' },
            tags: { Rome: 'cur' },
            edges: trail(0),
            strip: { label: 'walked', items: ['Rome'] },
          },
          {
            hint: 'reverse[Rome] = Pisa. Write Pisa-Rome, step back to Pisa.',
            nodes: { Rome: 'visited', Pisa: 'current' },
            tags: { Pisa: 'cur' },
            edges: trail(1),
            strip: { label: 'walked', items: ['Rome', 'Pisa'] },
            board: [{ label: 'wrote', value: 'Pisa-Rome', tone: 'green' }],
          },
          {
            hint: 'reverse[Pisa] = Nice. Write Nice-Pisa, step back to Nice.',
            nodes: { Rome: 'visited', Pisa: 'visited', Nice: 'current' },
            tags: { Nice: 'cur' },
            edges: trail(2),
            strip: { label: 'walked', items: ['Rome', 'Pisa', 'Nice'] },
            board: [{ label: 'wrote', value: 'Nice-Pisa', tone: 'green' }],
          },
          {
            hint: 'reverse[Nice] = Bern. Write Bern-Nice, step back to Bern.',
            nodes: { Rome: 'visited', Pisa: 'visited', Nice: 'visited', Bern: 'current' },
            tags: { Bern: 'cur' },
            edges: trail(3),
            strip: { label: 'walked', items: ['Rome', 'Pisa', 'Nice', 'Bern'] },
            board: [{ label: 'wrote', value: 'Bern-Nice', tone: 'green' }],
          },
          {
            hint: 'reverse[Bern] = Oslo. Write Oslo-Bern, step back to Oslo.',
            nodes: {
              Rome: 'visited',
              Pisa: 'visited',
              Nice: 'visited',
              Bern: 'visited',
              Oslo: 'current',
            },
            tags: { Oslo: 'cur' },
            edges: trail(4),
            strip: { label: 'walked', items: ['Rome', 'Pisa', 'Nice', 'Bern', 'Oslo'] },
            board: [{ label: 'wrote', value: 'Oslo-Bern', tone: 'green' }],
          },
          {
            hint: 'reverse has no entry for Oslo: nobody travelled to Oslo. Stop. Four pairs written.',
            nodes: { Rome: 'done', Pisa: 'done', Nice: 'done', Bern: 'done', Oslo: 'done' },
            tags: { Oslo: 'start' },
            edges: trail(5),
            strip: { label: 'walked', items: ['Rome', 'Pisa', 'Nice', 'Bern', 'Oslo'] },
            board: [{ label: 'pairs', value: '4, last one first', tone: 'green' }],
            say: { text: 'exists is false → break', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'turn-around',
      label: 'Turn it around',
      title: 'Swap the ends, walking inwards',
      tone: 'orange',
      body: [
        'The pairs came out [[red|backwards]]: Pisa-Rome first, Oslo-Bern last. Fix it by swapping the first and last pair, then the next two in, until the fingers meet.',
        'Four pairs need just two swaps.',
      ],
      note: 'Each column is one pair: from-town on top, to-town below. A swap moves the whole column.',
      scene: {
        kind: 'array',
        headline: 'reversedRoute, one pair per column',
        rows: [
          { label: 'from', values: ['Pisa', 'Nice', 'Bern', 'Oslo'], showIndex: false },
          { label: 'to', values: ['Rome', 'Pisa', 'Nice', 'Bern'] },
        ],
        frames: [
          {
            hint: 'As written: Pisa-Rome, Nice-Pisa, Bern-Nice, Oslo-Bern. Last ticket first.',
            pointers: [
              { row: 1, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 3, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap the two ends: Oslo-Bern to the front, Pisa-Rome to the back.',
            values: [
              ['Oslo', 'Nice', 'Bern', 'Pisa'],
              ['Bern', 'Pisa', 'Nice', 'Rome'],
            ],
            pointers: [
              { row: 1, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [
              { row: 0, from: 0, to: 3, tone: 'orange', both: true },
              { row: 1, from: 0, to: 3, tone: 'orange', both: true },
            ],
          },
          {
            hint: 'Step both fingers in and swap again: Bern-Nice and Nice-Pisa trade places.',
            values: [
              ['Oslo', 'Bern', 'Nice', 'Pisa'],
              ['Bern', 'Nice', 'Pisa', 'Rome'],
            ],
            pointers: [
              { row: 1, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'right', tone: 'orange' },
            ],
            hops: [
              { row: 0, from: 1, to: 2, tone: 'orange', both: true },
              { row: 1, from: 1, to: 2, tone: 'orange', both: true },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'left = 2 has passed right = 1, so the loop stops. The pairs run in trip order.',
            pointers: [
              { row: 1, at: 2, label: 'left', tone: 'blue' },
              { row: 1, at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            say: { text: 'each to-town = the next from-town ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The tickets in trip order',
      tone: 'pink',
      body: [
        'The four pairs, in the order you travelled: [[pink|Oslo-Bern, Bern-Nice, Nice-Pisa, Pisa-Rome]].',
        'Walking back from Rome and turning the list around gives exactly the route the main way walks forwards from Oslo.',
      ],
      note: 'Answer: ["Oslo-Bern", "Bern-Nice", "Nice-Pisa", "Pisa-Rome"].',
      scene: {
        kind: 'array',
        headline: 'The trip, town by town',
        showIndex: false,
        rows: [{ label: 'trip', values: ['Oslo', 'Bern', 'Nice', 'Pisa', 'Rome'] }],
        frames: [
          {
            hint: 'Five towns, four hops. Each hop is one “from-to” pair.',
            hops: [
              { from: 0, to: 1, tone: 'pink', label: '1' },
              { from: 1, to: 2, tone: 'pink', label: '2' },
              { from: 2, to: 3, tone: 'pink', label: '3' },
              { from: 3, to: 4, tone: 'pink', label: '4' },
            ],
            marks: [{ from: 4, tone: 'green', style: 'ring' }],
            board: [{ label: 'pairs', value: '4', tone: 'pink' }],
            say: { text: 'Oslo-Bern, Bern-Nice, Nice-Pisa, Pisa-Rome', tone: 'pink' },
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
        'reverse is the flip book. The second loop finds the to-town no ticket leaves. The third walks back with current, writing pairs, and the last loop swaps the ends inwards.',
      ],
      note: 'The break in the end search stops at the first to-town that is not also a from-town.',
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc sortPairs(inputMap map[string]string) []string {\n\treverse := make(map[string]string, len(inputMap))\n\tfor from, to := range inputMap {\n\t\treverse[to] = from\n\t}\n\tend := ""\n\tfor _, to := range inputMap {\n\t\tif _, continues := inputMap[to]; !continues {\n\t\t\tend = to\n\t\t\tbreak\n\t\t}\n\t}\n\treversedRoute := make([]string, 0, len(inputMap))\n\tfor current := end; ; {\n\t\tprevious, exists := reverse[current]\n\t\tif !exists {\n\t\t\tbreak\n\t\t}\n\t\treversedRoute = append(reversedRoute, previous+"-"+current)\n\t\tcurrent = previous\n\t}\n\tfor left, right := 0, len(reversedRoute)-1; left < right; left, right = left+1, right-1 {\n\t\treversedRoute[left], reversedRoute[right] = reversedRoute[right], reversedRoute[left]\n\t}\n\treturn reversedRoute\n}',
        notes: [
          {
            match: 'reverse := make(map[string]string, len(inputMap))',
            note: 'the flipped tickets',
            tone: 'orange',
            role: 'setup',
            why: 'This method finds the END, then walks backwards, so it needs to know who came to each town.',
          },
          {
            match: 'for from, to := range inputMap {',
            note: 'each ticket once',
            tone: 'blue',
            role: 'loop',
            why: 'One pass flips every ticket.',
          },
          {
            match: 'reverse[to] = from',
            note: 'flip each ticket: to → from',
            tone: 'orange',
            role: 'store',
            why: 'reverse[Rome] = Pisa: the town you arrived from.',
          },
          {
            match: 'end := ""',
            note: 'the last town, not found yet',
            tone: 'green',
            role: 'setup',
            why: 'The trip ends at the only town no ticket leaves from.',
          },
          {
            match: 'for _, to := range inputMap {',
            note: 'check to-towns, in random order',
            tone: 'blue',
            role: 'loop',
            why: 'The end must be some ticket’s to-town, so only those are checked.',
          },
          {
            match: 'if _, continues := inputMap[to]; !continues {',
            note: 'no ticket leaves: the trip’s end',
            tone: 'green',
            role: 'lookup',
            why: 'Pisa, Bern and Nice all have a ticket out; Rome does not, so Rome is the end.',
          },
          {
            match: 'end = to',
            note: 'remember the end town',
            tone: 'green',
            role: 'update',
            why: 'The backwards walk starts from Rome.',
          },
          {
            match: 'break',
            note: 'stop looking',
            tone: 'green',
            role: 'guard',
            why: 'A trip has one end, so the search can stop as soon as it is found.',
          },
          {
            match: 'reversedRoute := make([]string, 0, len(inputMap))',
            note: 'the route, written backwards',
            tone: 'purple',
            role: 'setup',
            why: 'One pair per ticket, collected from the end back to the start.',
          },
          {
            match: 'for current := end; ; {',
            note: 'walk back from the end',
            tone: 'purple',
            role: 'loop',
            why: 'Following the flipped tickets visits every town once, back to the start.',
          },
          {
            match: 'previous, exists := reverse[current]',
            note: 'who came to this town?',
            tone: 'orange',
            role: 'lookup',
            why: 'reverse[Rome] = Pisa, so the last ticket was Pisa-Rome.',
          },
          {
            match: 'if !exists {',
            note: 'nobody: back at the start',
            tone: 'red',
            role: 'guard',
            why: 'Nothing arrives at Oslo, so Oslo is where the trip began.',
          },
          {
            match: 'break',
            note: 'stop walking',
            tone: 'red',
            role: 'guard',
            why: 'Every ticket has been written once.',
          },
          {
            match: 'reversedRoute = append(reversedRoute',
            note: 'write the pair, last ticket first',
            tone: 'purple',
            role: 'push',
            why: 'Walking back writes Pisa-Rome first and Oslo-Bern last — reversed.',
          },
          {
            match: 'current = previous',
            note: 'step back one town',
            tone: 'orange',
            role: 'move',
            why: 'Rome → Pisa → Nice → Bern → Oslo.',
          },
          {
            match: 'for left, right := 0, len(reversedRoute)-1',
            note: 'fingers at both ends',
            tone: 'blue',
            role: 'loop',
            why: 'The extra cost of walking backwards: the list must be flipped at the end.',
          },
          {
            match: 'reversedRoute[left], reversedRoute[right] =',
            note: 'swap the ends: undo the backwards order',
            tone: 'blue',
            role: 'move',
            why: 'Two swaps turn the list into trip order: Oslo-Bern, Bern-Nice, Nice-Pisa, Pisa-Rome.',
          },
          {
            match: 'return reversedRoute',
            note: 'the tickets in trip order',
            tone: 'pink',
            role: 'result',
            why: 'After the flip it matches the main way: Oslo-Bern, Bern-Nice, Nice-Pisa, Pisa-Rome.',
          },
        ],
        cost: {
          time: 'flip, find the end, walk back, swap: each one pass → O(n)',
          space: 'the flipped map and the route → O(n)',
        },
      },
    },
  ],
};

export default spec;
