import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-trees-longest-path-with-different-adjacent-characters/bottom-up-leaf-dynamic-programmingPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
