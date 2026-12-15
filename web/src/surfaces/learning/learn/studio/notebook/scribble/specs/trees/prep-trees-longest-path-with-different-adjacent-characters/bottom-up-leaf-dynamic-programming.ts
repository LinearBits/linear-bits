import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: parent = [-1, 0, 0, 0, 1, 1, 4], s = "abacabc" → 5 (same as the main explainer).
 * (Node 0 'a' has kids 1 'b', 2 'a', 3 'c'; node 1 has kids 4 'a', 5 'b'; node 4 has kid 6 'c'.
 *  Node ids below are letter + index: a0, b1, a2, c3, a4, b5, c6.)
 * Instrumented variant:
 *   children [[1 2 3] [4 5] [] [] [6] [] []], pending [3 2 0 0 1 0 0], queue [a2 c3 b5 c6]
 *   pop a2: through 1, answer 1, down 1 · a = a0's a: dropped · pending a0 = 2
 *   pop c3: through 1, down 1 · a0 first 1, second 0 · pending a0 = 1
 *   pop b5: through 1, down 1 · b = b1's b: dropped · pending b1 = 1
 *   pop c6: through 1, down 1 · a4 first 1 · pending a4 = 0 → queue += a4
 *   pop a4: through 1+0+1 = 2, answer 2, down 2 · b1 first 2 · pending b1 = 0 → queue += b1
 *   pop b1: through 2+0+1 = 3, answer 3, down 3 · a0: 3 > 1 → second 1, first 3 · queue += a0
 *   pop a0: through 3+1+1 = 5, answer 5, down 4 · node 0 → continue
 *   answer 5 (path c6 – a4 – b1 – a0 – c3). Served order: a2 c3 b5 c6 a4 b1 a0.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'a0', x: 50, y: 6 },
    { id: 'b1', x: 22, y: 36 },
    { id: 'a2', x: 50, y: 36 },
    { id: 'c3', x: 78, y: 36 },
    { id: 'a4', x: 10, y: 66 },
    { id: 'b5', x: 34, y: 66 },
    { id: 'c6', x: 10, y: 94 },
  ],
  edges: [
    { from: 'a0', to: 'b1' },
    { from: 'a0', to: 'a2' },
    { from: 'a0', to: 'c3' },
    { from: 'b1', to: 'a4' },
    { from: 'b1', to: 'b5' },
    { from: 'a4', to: 'c6' },
  ],
};

type Mark = NonNullable<GraphFrame['edges']>[number];
const keep = (from: string, to: string): Mark => ({ from, to, tone: 'green', style: 'bold' });
const cut = (from: string, to: string): Mark => ({ from, to, tone: 'red', style: 'cross' });

/** Served beads done (tag = chain offered up), beads waiting in the queue dashed, the bead served now orange. */
function serve(
  offered: Record<string, string>,
  now: string | null,
  queued: string[],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of queued) nodes[id] = 'frontier';
  for (const id of Object.keys(offered)) nodes[id] = 'done';
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: offered };
}

const queue = (...items: string[]) => ({ label: 'queue', items });

const spec: ScribbleSpec = {
  itemId: 'prep-trees-longest-path-with-different-adjacent-characters',
  solution: {
    approachId: 'bottom-up-leaf-dynamic-programming',
    label: 'Bottom-up leaf dynamic programming',
    file: 'variants/bottom-up-leaf-dynamic-programming.go',
  },
  title: 'Different-Letter Path from the leaves up',
  kicker: 'Start at the bottom beads and climb: a bead is scored once all its kids are done',
  steps: [
    {
      id: 'story',
      label: 'Bead tree',
      title: 'The longest string of beads',
      tone: 'teal',
      body: [
        'Seven beads hang on a tree, each with a letter. Bead 0 is at the top; parent[i] says which bead hangs above bead i.',
        'Thread a path along the branches (up and down, no bead twice) so that **no two neighbours** share a letter. How many beads can the longest path hold?',
      ],
      note: 'parent = [-1, 0, 0, 0, 1, 1, 4], s = "abacabc". Each node is drawn as its letter and number.',
      scene: {
        kind: 'story',
        headline: 'Beads a0 b1 a2 c3 a4 b5 c6',
        props: [
          { icon: 'tree', label: 'Bead tree', sub: '7 beads', tone: 'teal', badge: '7' },
          { icon: 'chain', label: 'A path', sub: 'neighbours differ', tone: 'orange' },
          { icon: 'trophy', label: 'Longest one', sub: 'count the beads', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'thread', tone: 'faint' },
          { from: 1, to: 2, label: 'measure', tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at the bottom beads and work upwards.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive down, or climb up from the leaves?',
      tone: 'pink',
      body: [
        'The main way dives from the top with a function that calls itself: each bead waits for dfs on its kids, keeps the two best chains, and hands one up.',
        'This way does the same sums **bottom-up, with no recursion**. Count each bead’s unfinished kids. Leaves go in a [[orange|queue]]; a parent joins only when its last kid is done.',
      ],
      note: 'Same O(n) time and memory, same best-two rule. Nothing calls itself, so a very tall tree needs no deep pile of calls.',
      scene: {
        kind: 'cards',
        headline: 'Two orders for the same sums',
        cards: [
          {
            title: 'DFS, top two',
            lines: ['dfs(kid) before the parent', 'keep the two best chains', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Leaves first',
            lines: [
              'count each bead’s kids',
              'leaves start in a queue',
              'kids done → parent joins',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the leaves-first queue.',
      },
    },
    {
      id: 'ready',
      label: 'When is a bead ready?',
      title: 'A bead waits for all its kids',
      tone: 'orange',
      body: [
        'A bead’s best two chains come from its kids, so it can only be scored once **every** kid is done. Tag p = pending: how many kids it still waits for.',
        'Leaves wait for nobody (p = 0), so they start in the queue. Each served kid lowers its parent’s p; at [[orange|p = 0]] the parent joins the queue.',
      ],
      note: 'The main way also finishes kids before parents, just in another order. Only the bookkeeping changes.',
      scene: {
        ...tree,
        headline: 'Tags p = kids not finished yet',
        frames: [
          {
            hint: 'Start: a0 waits on 3 kids, b1 on 2, a4 on 1. The four leaves wait on none.',
            nodes: { a2: 'frontier', c3: 'frontier', b5: 'frontier', c6: 'frontier' },
            tags: { a0: 'p=3', b1: 'p=2', a4: 'p=1', a2: 'p=0', c3: 'p=0', b5: 'p=0', c6: 'p=0' },
            strip: queue('a2', 'c3', 'b5', 'c6'),
          },
          {
            hint: 'After the four leaves are served: a0 and b1 still wait on 1 kid; a4 hit 0 and joined.',
            nodes: { a2: 'done', c3: 'done', b5: 'done', c6: 'done', a4: 'frontier' },
            tones: { a4: 'orange' },
            tags: { a0: 'p=1', b1: 'p=1', a4: 'p=0' },
            strip: queue('a4'),
            say: { text: 'p = 0 → join the queue', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Serve the queue',
      title: 'Score each bead, offer it upwards',
      tone: 'green',
      body: [
        'Pop a bead. Score the path that tops out at it: [[pink|first + second + 1]]. Then offer its chain, first + 1, to its parent, but only if their letters differ. The parent keeps its best two offers.',
      ],
      note: 'Tags ↑ = the chain a served bead offers up. first and second are the parent’s two best offers so far.',
      scene: {
        ...tree,
        headline: 'Tags ↑ = chain offered to the parent',
        frames: [
          {
            hint: 'Start: the four leaves wait in the queue. Every first and second is 0; answer is 1.',
            ...serve({}, null, ['a2', 'c3', 'b5', 'c6']),
            strip: queue('a2', 'c3', 'b5', 'c6'),
            board: [{ label: 'answer', value: '1' }],
          },
          {
            hint: 'Pop a2: no kids, so through a2 = 0 + 0 + 1 = 1. a0 is also a: a2’s chain is dropped.',
            ...serve({ a2: '↑1' }, 'a2', ['c3', 'b5', 'c6']),
            edges: [cut('a0', 'a2')],
            strip: queue('c3', 'b5', 'c6'),
            board: [
              { label: 'through a2', value: '1' },
              { label: 'a0 waits on', value: '2 kids' },
              { label: 'answer', value: '1' },
            ],
          },
          {
            hint: 'Pop c3: through 1. c ≠ a, so a0 keeps c3’s chain: a0’s first is now 1.',
            ...serve({ a2: '↑1', c3: '↑1' }, 'c3', ['b5', 'c6']),
            edges: [cut('a0', 'a2'), keep('a0', 'c3')],
            strip: queue('b5', 'c6'),
            board: [
              { label: 'a0 1st, 2nd', value: '1, 0' },
              { label: 'a0 waits on', value: '1 kid' },
              { label: 'answer', value: '1' },
            ],
          },
          {
            hint: 'Pop b5: through 1. b5 and b1 are both b: dropped. b1 still waits on 1 kid.',
            ...serve({ a2: '↑1', c3: '↑1', b5: '↑1' }, 'b5', ['c6']),
            edges: [cut('a0', 'a2'), keep('a0', 'c3'), cut('b1', 'b5')],
            strip: queue('c6'),
            board: [
              { label: 'b1 1st, 2nd', value: '0, 0' },
              { label: 'b1 waits on', value: '1 kid' },
              { label: 'answer', value: '1' },
            ],
          },
          {
            hint: 'Pop c6: through 1. a4 keeps its chain (c ≠ a). a4 waits on nobody now: it joins.',
            ...serve({ a2: '↑1', c3: '↑1', b5: '↑1', c6: '↑1' }, 'c6', ['a4']),
            edges: [cut('a0', 'a2'), keep('a0', 'c3'), cut('b1', 'b5'), keep('a4', 'c6')],
            strip: queue('a4'),
            board: [
              { label: 'a4 1st, 2nd', value: '1, 0' },
              { label: 'a4 waits on', value: '0: queued' },
              { label: 'answer', value: '1' },
            ],
          },
          {
            hint: 'Pop a4: through 1 + 0 + 1 = 2. It offers 2 to b1 (a ≠ b), and b1 joins the queue.',
            ...serve({ a2: '↑1', c3: '↑1', b5: '↑1', c6: '↑1', a4: '↑2' }, 'a4', ['b1']),
            edges: [
              cut('a0', 'a2'),
              keep('a0', 'c3'),
              cut('b1', 'b5'),
              keep('a4', 'c6'),
              keep('b1', 'a4'),
            ],
            strip: queue('b1'),
            board: [
              { label: 'through a4', value: '1 + 0 + 1 = 2' },
              { label: 'b1 1st, 2nd', value: '2, 0' },
              { label: 'answer', value: '2' },
            ],
          },
          {
            hint: 'Pop b1: through 2 + 0 + 1 = 3. It offers 3 to a0: 3 beats a0’s first, 1.',
            ...serve({ a2: '↑1', c3: '↑1', b5: '↑1', c6: '↑1', a4: '↑2', b1: '↑3' }, 'b1', ['a0']),
            edges: [
              cut('a0', 'a2'),
              keep('a0', 'c3'),
              cut('b1', 'b5'),
              keep('a4', 'c6'),
              keep('b1', 'a4'),
              keep('a0', 'b1'),
            ],
            strip: queue('a0'),
            board: [
              { label: 'through b1', value: '2 + 0 + 1 = 3' },
              { label: 'a0 1st, 2nd', value: '3, 1' },
              { label: 'answer', value: '3' },
            ],
            say: { text: 'a0’s old first, 1, slides to second', tone: 'blue' },
          },
          {
            hint: 'Pop a0: through 3 + 1 + 1 = 5, beating 3. a0 is the top bead: nothing to offer up.',
            ...serve({ a2: '↑1', c3: '↑1', b5: '↑1', c6: '↑1', a4: '↑2', b1: '↑3' }, 'a0', []),
            edges: [keep('a0', 'b1'), keep('b1', 'a4'), keep('a4', 'c6'), keep('a0', 'c3')],
            strip: queue(),
            board: [
              { label: 'through a0', value: '3 + 1 + 1 = 5', tone: 'pink' },
              { label: 'answer', value: '5', tone: 'pink' },
            ],
            say: { text: 'two best different-letter chains + me', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Kids before parents',
      title: 'The queue serves kids before parents',
      tone: 'purple',
      body: [
        'Line up the beads in the order they were served: a2, c3, b5, c6, then a4, b1, a0.',
        'The first four were leaves. Each later bead joined [[purple|right after its last kid]] was served, so its best two were final by the time its turn came.',
      ],
      note: 'head walks this list once from left to right: 7 beads, 7 turns.',
      scene: {
        kind: 'array',
        headline: 'Beads in the order they were served',
        rows: [{ label: 'queue', values: ['a2', 'c3', 'b5', 'c6', 'a4', 'b1', 'a0'] }],
        frames: [
          {
            hint: 'The four leaves were in the queue from the start.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'bracket' }],
            board: [{ label: 'at the start', value: '4 leaves' }],
          },
          {
            hint: 'c6 brought in a4, a4 brought in b1, and b1 brought in a0: each one’s last kid.',
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 4, to: 6, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { from: 3, to: 4, tone: 'orange' },
              { from: 4, to: 5, tone: 'orange' },
              { from: 5, to: 6, tone: 'orange' },
            ],
            board: [{ label: 'joined later', value: 'a4, b1, a0' }],
          },
          {
            hint: 'Every bead is served after all of its kids, and the top bead a0 comes last.',
            marks: [{ from: 0, to: 6, tone: 'green', style: 'done' }],
            board: [{ label: 'turns', value: '7' }],
            say: { text: 'kids always before parents', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five beads, no neighbours alike',
      tone: 'pink',
      body: [
        'The longest path is c6 – a4 – b1 – a0 – c3: [[pink|5]] beads. Read its letters: c, a, b, a, c. No two neighbours match.',
        'It was scored when a0, the last bead in the queue, was served: first 3 (from b1) + second 1 (from c3) + a0 itself.',
      ],
      note: 'longestPath([-1, 0, 0, 0, 1, 1, 4], "abacabc") → 5.',
      scene: {
        kind: 'array',
        headline: 'The winning path, end to end',
        rows: [
          { label: 'letter', values: ['c', 'a', 'b', 'a', 'c'] },
          { label: 'bead', values: [6, 4, 1, 0, 3] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Left part is b1’s chain of 3, then the top a0, then c3’s chain of 1.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 3, tone: 'orange', style: 'ring' },
              { row: 0, from: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'beads', value: '5', tone: 'pink' },
              { label: 'top', value: 'a0' },
            ],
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
        'Build kid lists and pending counts, queue the leaves, then serve the queue front to back. Each bead scores its own path, offers first + 1 to a parent with a different letter, and lowers the parent’s count.',
      ],
      note: 'head moves along the queue instead of removing items, so the slice is never copied.',
      scene: {
        kind: 'code',
        code: 'func longestPath(parent []int, s string) int {\n\tn := len(parent)\n\tchildren := make([][]int, n)\n\tpending := make([]int, n)\n\tfor node := 1; node < n; node++ {\n\t\tparentNode := parent[node]\n\t\tchildren[parentNode] = append(children[parentNode], node)\n\t}\n\tfor node := range children {\n\t\tpending[node] = len(children[node])\n\t}\n\tqueue := make([]int, 0, n)\n\tfor node := 0; node < n; node++ {\n\t\tif pending[node] == 0 {\n\t\t\tqueue = append(queue, node)\n\t\t}\n\t}\n\tdown := make([]int, n)\n\tfirst := make([]int, n)\n\tsecond := make([]int, n)\n\tfor node := range down {\n\t\tdown[node] = 1\n\t}\n\tanswer := 1\n\tfor head := 0; head < len(queue); head++ {\n\t\tnode := queue[head]\n\t\tif first[node]+second[node]+1 > answer {\n\t\t\tanswer = first[node] + second[node] + 1\n\t\t}\n\t\tdown[node] = first[node] + 1\n\t\tif node == 0 {\n\t\t\tcontinue\n\t\t}\n\t\tparentNode := parent[node]\n\t\tif s[node] != s[parentNode] {\n\t\t\tcandidate := down[node]\n\t\t\tif candidate > first[parentNode] {\n\t\t\t\tsecond[parentNode] = first[parentNode]\n\t\t\t\tfirst[parentNode] = candidate\n\t\t\t} else if candidate > second[parentNode] {\n\t\t\t\tsecond[parentNode] = candidate\n\t\t\t}\n\t\t}\n\t\tpending[parentNode]--\n\t\tif pending[parentNode] == 0 {\n\t\t\tqueue = append(queue, parentNode)\n\t\t}\n\t}\n\treturn answer\n}\n',
        notes: [
          {
            match: 'n := len(parent)',
            note: '7 beads',
            tone: 'teal',
            role: 'setup',
            why: 'Every array below has one slot per bead.',
          },
          {
            match: 'children := make([][]int, n)',
            note: 'a kid list for every bead',
            tone: 'teal',
            role: 'setup',
            why: 'The input only points up; bottom-up scoring needs to know each bead’s kids too.',
          },
          {
            match: 'pending := make([]int, n)',
            note: 'kids still to finish, per bead',
            tone: 'purple',
            role: 'setup',
            why: 'This count replaces recursion: a bead is scored only when it reaches 0.',
          },
          {
            match: 'for node := 1; node < n; node++ {',
            note: 'every bead but the top',
            tone: 'teal',
            role: 'loop',
            why: 'Bead 0 has no parent (−1), so the loop starts at 1.',
          },
          {
            match: 'parentNode := parent[node]',
            note: 'who hangs above me',
            tone: 'teal',
            role: 'lookup',
            why: 'parent[4] = 1, so bead 4 is a kid of bead 1.',
          },
          {
            match: 'children[parentNode] = append(children[parentNode], node)',
            note: 'parent list → kid lists',
            tone: 'teal',
            role: 'push',
            why: 'Flipping the arrows once gives a0 the kids 1, 2, 3.',
          },
          {
            match: 'for node := range children {',
            note: 'for every bead',
            tone: 'purple',
            role: 'loop',
            why: 'Each bead’s waiting count starts at its number of kids.',
          },
          {
            match: 'pending[node] = len(children[node])',
            note: 'p = kids still to finish',
            tone: 'purple',
            role: 'store',
            why: 'a0 starts at p = 3 and joins the queue only after all three kids are served.',
          },
          {
            match: 'queue := make([]int, 0, n)',
            note: 'the ready line',
            tone: 'green',
            role: 'setup',
            why: 'Every bead joins exactly once, so room for n is enough.',
          },
          {
            match: 'for node := 0; node < n; node++ {',
            note: 'look for leaves',
            tone: 'green',
            role: 'loop',
            why: 'Leaves wait for nobody, so they can be scored first.',
          },
          {
            match: 'if pending[node] == 0 {',
            note: 'no kids: a leaf starts in the queue',
            tone: 'green',
            role: 'compare',
            why: 'a2, c3, b5, c6 have no kids.',
          },
          {
            match: 'queue = append(queue, node)',
            note: 'leaf joins the line',
            tone: 'green',
            role: 'push',
            why: 'The queue starts as [a2 c3 b5 c6].',
          },
          {
            match: 'down := make([]int, n)',
            note: 'chain each bead offers up',
            tone: 'orange',
            role: 'setup',
            why: 'The longest good chain going down from a bead, counted in beads.',
          },
          {
            match: 'first := make([]int, n)',
            note: 'best offer from a kid',
            tone: 'blue',
            role: 'setup',
            why: 'A path topping out at a bead can use its two best kid chains, so two are kept.',
          },
          {
            match: 'second := make([]int, n)',
            note: 'second best offer',
            tone: 'purple',
            role: 'setup',
            why: 'Together with first it gives the bend: first + second + 1.',
          },
          {
            match: 'for node := range down {',
            note: 'every bead…',
            tone: 'orange',
            role: 'loop',
            why: 'Each bead starts as a chain of just itself.',
          },
          {
            match: 'down[node] = 1',
            note: '…is a chain of 1 to start',
            tone: 'orange',
            role: 'store',
            why: 'A bead on its own is a valid one-bead path.',
          },
          {
            match: 'answer := 1',
            note: 'best path so far: 1 bead',
            tone: 'pink',
            role: 'setup',
            why: 'Any tree has at least one bead, which is a path by itself.',
          },
          {
            match: 'for head := 0; head < len(queue); head++ {',
            note: 'serve the queue front to back',
            tone: 'blue',
            role: 'loop',
            why: 'Parents join only after their last kid, so head always meets kids before parents.',
          },
          {
            match: 'node := queue[head]',
            note: 'the bead being scored',
            tone: 'blue',
            role: 'lookup',
            why: 'Its first and second are final: all its kids have been served.',
          },
          {
            match: 'if first[node]+second[node]+1 > answer {',
            note: 'path topping out here: 3 + 1 + 1',
            tone: 'pink',
            role: 'compare',
            why: 'The best path through this bead joins its two best kid chains with itself.',
          },
          {
            match: 'answer = first[node] + second[node] + 1',
            note: 'a longer path',
            tone: 'pink',
            role: 'update',
            why: 'answer climbs 1 → 2 → 3 → 5, reaching 5 at a0.',
          },
          {
            match: 'down[node] = first[node] + 1',
            note: 'chain offered up: best kid + me',
            tone: 'orange',
            role: 'store',
            why: 'Going on to the parent, a path can only bring one arm: the best one.',
          },
          {
            match: 'if node == 0 {',
            note: 'the top bead has no parent',
            tone: 'yellow',
            role: 'guard',
            why: 'parent[0] is −1, so there is nobody to offer the chain to.',
          },
          {
            match: 'continue',
            note: 'done with the top',
            tone: 'yellow',
            role: 'guard',
            why: 'a0 is the last bead served; the loop then ends.',
          },
          {
            match: 'parentNode := parent[node]',
            note: 'the bead above me',
            tone: 'teal',
            role: 'lookup',
            why: 'This is who receives the offer and the countdown.',
          },
          {
            match: 'if s[node] != s[parentNode] {',
            note: 'letters differ: offer it (same letter: cut)',
            tone: 'red',
            role: 'compare',
            why: 'a2 under a0 shares a letter, so its chain can’t join a0’s path.',
          },
          {
            match: 'candidate := down[node]',
            note: 'the chain on offer',
            tone: 'orange',
            role: 'setup',
            why: 'b1 offers 3 beads to a0.',
          },
          {
            match: 'if candidate > first[parentNode] {',
            note: 'better than the parent’s best?',
            tone: 'blue',
            role: 'compare',
            why: 'Only the two best offers matter for the bend.',
          },
          {
            match: 'second[parentNode] = first[parentNode]',
            note: 'new best: old best slides to second',
            tone: 'blue',
            role: 'update',
            why: 'c3’s 1 moves to a0’s second when b1 offers 3.',
          },
          {
            match: 'first[parentNode] = candidate',
            note: 'the new best offer',
            tone: 'blue',
            role: 'update',
            why: 'a0’s first becomes 3.',
          },
          {
            match: '} else if candidate > second[parentNode] {',
            note: 'or it is the new second best',
            tone: 'purple',
            role: 'compare',
            why: 'Beating only second still improves the bend.',
          },
          {
            match: 'second[parentNode] = candidate',
            note: 'keep it as second',
            tone: 'purple',
            role: 'update',
            why: 'The weakest offer is forgotten; two are all a bend can use.',
          },
          {
            match: 'pending[parentNode]--',
            note: 'one fewer kid to wait for',
            tone: 'teal',
            role: 'update',
            why: 'Counted even when the letters match: the kid is finished either way.',
          },
          {
            match: 'if pending[parentNode] == 0 {',
            note: 'was that the last kid?',
            tone: 'green',
            role: 'compare',
            why: 'Only then are the parent’s best two final.',
          },
          {
            match: 'queue = append(queue, parentNode)',
            note: 'p = 0: the parent joins the queue',
            tone: 'green',
            role: 'push',
            why: 'a4, b1, a0 join in turn, each right after its last kid.',
          },
          {
            match: 'return answer',
            note: 'longest path: 5 beads',
            tone: 'pink',
            role: 'result',
            why: 'c6 – a4 – b1 – a0 – c3, scored with no recursion at all.',
          },
        ],
        cost: {
          time: 'each bead joins and leaves the queue once → O(n)',
          space: 'kid lists, counts, queue, three arrays → O(n)',
        },
      },
    },
  ],
};

export default spec;
