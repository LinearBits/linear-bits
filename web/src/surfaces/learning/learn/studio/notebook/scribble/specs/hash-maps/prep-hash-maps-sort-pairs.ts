import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: {Nice: Pisa, Oslo: Bern, Pisa: Rome, Bern: Nice}
 *   → [Oslo-Bern, Bern-Nice, Nice-Pisa, Pisa-Rome].
 * Trace from the catalog solution (instrumented):
 *   dest = {Pisa, Bern, Rome, Nice}.
 *   key check (Python, slip order): Nice is a destination → no; Oslo is not → start = Oslo.
 *   walk: Oslo → Bern, Bern → Nice, Nice → Pisa, Pisa → Rome; Rome is not a key → stop.
 * Go ranges over the map in random order, so the start search may try 1 to 4 keys
 * (six Go runs took 4, 3, 2, 2, 3, 2 checks), but it always lands on Oslo and the
 * route is always the same.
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
    { from: 'Nice', to: 'Pisa' },
    { from: 'Oslo', to: 'Bern' },
    { from: 'Pisa', to: 'Rome' },
    { from: 'Bern', to: 'Nice' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-sort-pairs',
  title: 'How Sort Pairs works',
  kicker: 'Four train tickets dropped on the floor, and one town nobody travels to',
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
        footer: 'Each ticket’s to-town is the next ticket’s from-town.',
      },
    },
    {
      id: 'chain',
      label: 'Draw the tickets',
      title: 'Every ticket is an arrow',
      tone: 'blue',
      body: [
        'Draw each town as a dot and each ticket as an arrow from its from-town to its to-town.',
        'The arrows join into one path. The trip must begin at the town where **no arrow arrives**: you started there, you did not travel there.',
      ],
      scene: {
        ...map,
        headline: 'Four tickets, five towns',
        frames: [
          {
            hint: 'Four arrows. Every town but one has an arrow coming in.',
          },
          {
            hint: 'Oslo has an arrow going out but none coming in. That is where the trip starts.',
            nodes: { Oslo: 'current' },
            tags: { Oslo: 'start' },
            say: { text: 'no arrow arrives at Oslo', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Guess the start?',
      title: 'Try every start, or spot the first town?',
      tone: 'pink',
      body: [
        'One way: pretend each ticket is the first one, follow the chain, and see if it uses all four. Wrong guesses waste whole walks.',
        'Better: list every **to-town** once. The from-town that is [[green|not on that list]] is the start. One more walk and you are done.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the first ticket',
        cards: [
          {
            title: 'Guess and check',
            lines: ['start from each ticket', 'follow the chain', 'did it use all four?'],
            value: 'slow',
            tone: 'red',
            icon: 'dice',
          },
          {
            title: 'To-town list',
            lines: ['note every to-town', 'start = a from-town', 'missing from the list'],
            value: 'fast',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'find-start',
      label: 'Find the start',
      title: 'Which from-town is never a to-town?',
      tone: 'orange',
      body: [
        'First, tick every to-town into a set called [[orange|dest]]: Pisa, Bern, Rome, Nice.',
        'Then check the from-towns one by one. Nice is in dest, so somebody travelled **to** Nice: not the start. Oslo is not in dest: [[green|start]]!',
      ],
      note: 'Go looks at map keys in a random order, so it may check Oslo first or last. It always ends up at Oslo.',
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
            hint: 'Every to-town goes into the dest set: Pisa, Bern, Rome, Nice.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'dest', value: 'Pisa Bern Rome Nice', tone: 'orange' }],
          },
          {
            hint: 'Say Nice is checked first (Go may pick any order). It is in dest: not the start.',
            pointers: [{ row: 0, at: 0, label: 'k', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'orange', style: 'fill' },
              { row: 0, from: 0, tone: 'red', style: 'cross' },
            ],
            links: [{ from: [0, 0], to: [1, 3], tone: 'red', label: 'in dest' }],
            board: [{ label: 'dest', value: 'Pisa Bern Rome Nice', tone: 'orange' }],
          },
          {
            hint: 'Check Oslo: not in dest. Nobody travels to Oslo, so the trip starts here. Stop.',
            pointers: [{ row: 0, at: 1, label: 'k', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'orange', style: 'fill' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'dest', value: 'Pisa Bern Rome Nice', tone: 'orange' },
              { label: 'start', value: 'Oslo', tone: 'green' },
            ],
            say: { text: 'this time Pisa and Bern are never checked: break!', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Follow the tickets',
      title: 'Hop from town to town',
      tone: 'green',
      body: [
        'Stand in [[green|Oslo]]. Look up Oslo in the ticket map: it says Bern. Write down “Oslo-Bern” and move to Bern.',
        'Keep looking up where you stand. When the town has **no ticket** leaving it, the trip is over.',
      ],
      note: 'Each look-up in a map is instant, so the walk costs one step per ticket.',
      scene: {
        ...map,
        headline: 'cur hops along the tickets',
        frames: [
          {
            hint: 'cur = Oslo. Nothing written yet.',
            nodes: { Oslo: 'current' },
            tags: { Oslo: 'cur' },
            strip: { label: 'trip', items: ['Oslo'] },
          },
          {
            hint: 'Oslo’s ticket goes to Bern. Write Oslo-Bern, move to Bern.',
            nodes: { Oslo: 'visited', Bern: 'current' },
            tags: { Bern: 'cur' },
            edges: [{ from: 'Oslo', to: 'Bern', tone: 'green', style: 'bold' }],
            strip: { label: 'trip', items: ['Oslo', 'Bern'] },
            board: [{ label: 'wrote', value: 'Oslo-Bern', tone: 'green' }],
          },
          {
            hint: 'Bern’s ticket goes to Nice. Write Bern-Nice, move to Nice.',
            nodes: { Oslo: 'visited', Bern: 'visited', Nice: 'current' },
            tags: { Nice: 'cur' },
            edges: [
              { from: 'Oslo', to: 'Bern', tone: 'green' },
              { from: 'Bern', to: 'Nice', tone: 'green', style: 'bold' },
            ],
            strip: { label: 'trip', items: ['Oslo', 'Bern', 'Nice'] },
            board: [{ label: 'wrote', value: 'Bern-Nice', tone: 'green' }],
          },
          {
            hint: 'Nice’s ticket goes to Pisa. Write Nice-Pisa, move to Pisa.',
            nodes: { Oslo: 'visited', Bern: 'visited', Nice: 'visited', Pisa: 'current' },
            tags: { Pisa: 'cur' },
            edges: [
              { from: 'Oslo', to: 'Bern', tone: 'green' },
              { from: 'Bern', to: 'Nice', tone: 'green' },
              { from: 'Nice', to: 'Pisa', tone: 'green', style: 'bold' },
            ],
            strip: { label: 'trip', items: ['Oslo', 'Bern', 'Nice', 'Pisa'] },
            board: [{ label: 'wrote', value: 'Nice-Pisa', tone: 'green' }],
          },
          {
            hint: 'Pisa’s ticket goes to Rome. Write Pisa-Rome, move to Rome.',
            nodes: {
              Oslo: 'visited',
              Bern: 'visited',
              Nice: 'visited',
              Pisa: 'visited',
              Rome: 'current',
            },
            tags: { Rome: 'cur' },
            edges: [
              { from: 'Oslo', to: 'Bern', tone: 'green' },
              { from: 'Bern', to: 'Nice', tone: 'green' },
              { from: 'Nice', to: 'Pisa', tone: 'green' },
              { from: 'Pisa', to: 'Rome', tone: 'green', style: 'bold' },
            ],
            strip: { label: 'trip', items: ['Oslo', 'Bern', 'Nice', 'Pisa', 'Rome'] },
            board: [{ label: 'wrote', value: 'Pisa-Rome', tone: 'green' }],
          },
          {
            hint: 'No ticket leaves Rome: the look-up finds nothing. The trip is over.',
            nodes: { Oslo: 'done', Bern: 'done', Nice: 'done', Pisa: 'done', Rome: 'done' },
            tags: { Rome: 'end' },
            edges: [
              { from: 'Oslo', to: 'Bern', tone: 'green' },
              { from: 'Bern', to: 'Nice', tone: 'green' },
              { from: 'Nice', to: 'Pisa', tone: 'green' },
              { from: 'Pisa', to: 'Rome', tone: 'green' },
            ],
            strip: { label: 'trip', items: ['Oslo', 'Bern', 'Nice', 'Pisa', 'Rome'] },
            board: [{ label: 'pairs', value: '4', tone: 'green' }],
            say: { text: 'Rome is not a key: ok is false → break', tone: 'green' },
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
        'Each pair ends where the next one begins, and all four tickets are used.',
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
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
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
        'dest is the list of to-towns. The second loop finds the from-town missing from it. The last loop is cur hopping along the tickets until no ticket leaves.',
      ],
      note: 'The break in the start search means Go stops at the first key that is not a destination.',
      scene: {
        kind: 'code',
        code: 'func sortPairs(inputMap map[string]string) []string {\n\tdest := make(map[string]bool, len(inputMap))\n\tfor _, v := range inputMap {\n\t\tdest[v] = true\n\t}\n\tvar start string\n\tfor k := range inputMap {\n\t\tif !dest[k] {\n\t\t\tstart = k\n\t\t\tbreak\n\t\t}\n\t}\n\tvar route []string\n\tcur := start\n\tfor {\n\t\tnext, ok := inputMap[cur]\n\t\tif !ok {\n\t\t\tbreak\n\t\t}\n\t\troute = append(route, cur+"-"+next)\n\t\tcur = next\n\t}\n\treturn route\n}\n',
        notes: [
          {
            match: 'dest := make(map[string]bool, len(inputMap))',
            note: 'the dest set: every to-town',
            tone: 'orange',
            role: 'setup',
            why: 'A set answers "does any ticket arrive here?" instantly, which is how the start is spotted.',
          },
          {
            match: 'for _, v := range inputMap',
            note: 'look at every ticket',
            tone: 'orange',
            role: 'loop',
            why: 'Only the to-towns are needed here, so the from-towns are ignored.',
          },
          {
            match: 'dest[v] = true',
            note: 'tick every to-town',
            tone: 'orange',
            role: 'store',
            why: 'After this, Pisa, Bern, Rome and Nice are ticked; Oslo is not.',
          },
          {
            match: 'var start string',
            note: 'the first town, not found yet',
            tone: 'green',
            role: 'setup',
            why: 'The trip can only be walked forward from its very first town.',
          },
          {
            match: 'for k := range inputMap',
            note: 'check from-towns, in random order',
            tone: 'orange',
            role: 'loop',
            why: 'Go hands map keys back in any order, but exactly one from-town is never ticked, so order does not matter.',
          },
          {
            match: 'if !dest[k]',
            note: 'nobody travels here: the start',
            tone: 'green',
            role: 'compare',
            why: 'Every town but the first has an arrow coming in; Oslo has none.',
          },
          {
            match: 'start = k',
            note: 'remember Oslo',
            tone: 'green',
            role: 'store',
            why: 'This is where the walk begins.',
          },
          {
            match: 'break',
            note: 'found it: stop looking',
            tone: 'green',
            role: 'guard',
            why: 'There is only one start, so the rest of the from-towns need no check.',
          },
          {
            match: 'var route []string',
            note: 'the trip, empty',
            tone: 'pink',
            role: 'setup',
            why: 'Each hop adds one "from-to" pair here, in trip order.',
          },
          {
            match: 'cur := start',
            note: 'cur stands on Oslo',
            tone: 'green',
            role: 'setup',
            why: 'The walk follows tickets from the start, one town at a time.',
          },
          {
            match: 'next, ok := inputMap[cur]',
            note: 'look up the ticket leaving cur',
            tone: 'blue',
            role: 'lookup',
            why: 'The map is from-town → to-town, so one lookup gives the next town: Oslo → Bern.',
          },
          {
            match: 'if !ok',
            note: 'no ticket leaves: trip over',
            tone: 'red',
            role: 'compare',
            why: 'Rome is the last town: nobody leaves it, so the lookup finds nothing.',
          },
          {
            match: 'break',
            note: 'stop at Rome',
            tone: 'red',
            role: 'guard',
            why: 'All four tickets have been written, so the walk ends.',
          },
          {
            match: 'route = append(route, cur+"-"+next)',
            note: 'write down “from-to”',
            tone: 'pink',
            role: 'push',
            why: 'Each hop is one ticket: Oslo-Bern, Bern-Nice, Nice-Pisa, Pisa-Rome.',
          },
          {
            match: 'cur = next',
            note: 'hop to the next town',
            tone: 'green',
            role: 'move',
            why: 'The to-town of this ticket is the from-town of the next one.',
          },
          {
            match: 'return route',
            note: 'the tickets in trip order',
            tone: 'pink',
            role: 'result',
            why: 'Four pairs, five towns, one pass.',
          },
          {
            match: 'for {',
            note: 'hop until no ticket leaves',
            tone: 'blue',
            role: 'loop',
            why: 'The trip length is not known up front, so the walk runs until a lookup fails — at Rome, after four hops.',
          },
        ],
        cost: {
          time: 'build dest, find start, walk: each one pass → O(n)',
          space: 'the dest set and the route → O(n)',
        },
      },
    },
  ],
};

export default spec;
