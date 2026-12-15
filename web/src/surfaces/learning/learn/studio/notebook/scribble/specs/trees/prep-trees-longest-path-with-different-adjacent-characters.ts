import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: parent = [-1, 0, 0, 0, 1, 1, 4], s = "abacabc" → 5.
 * (Node 0 'a' has kids 1 'b', 2 'a', 3 'c'; node 1 has kids 4 'a', 5 'b'; node 4 has kid 6 'c'.
 *  Node ids below are letter + index: a0, b1, a2, c3, a4, b5, c6.)
 * Instrumented catalog solution (children in index order, post-order):
 *   c6: through 0+0+1 = 1, res 1, return 1
 *   a4: c6 gave 1, kept → max1 1; through 1+0+1 = 2, res 2, return 2
 *   b5: through 1, res 2, return 1
 *   b1: a4 gave 2, kept → max1 2; b5 gave 1, SAME letter dropped; through 2+0+1 = 3, res 3, return 3
 *   a0: b1 gave 3, kept → max1 3
 *   a2: through 1, res 3, return 1;  a0: a2 gave 1, SAME letter dropped
 *   c3: through 1, res 3, return 1;  a0: c3 gave 1, kept → max2 1
 *   a0: through 3+1+1 = 5, res 5, return 4
 *   answer 5 (path c6 – a4 – b1 – a0 – c3).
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

/** Finished nodes done (tag = chain handed up), the node being finished orange. */
function finish(
  handed: Record<string, string>,
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of Object.keys(handed)) nodes[id] = 'done';
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: handed };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-longest-path-with-different-adjacent-characters',
  title: 'How Longest Different-Letter Path works',
  kicker: 'Thread beads along a tree’s branches: two touching beads may never match',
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
        footer: 'We count beads (nodes), not branches.',
      },
    },
    {
      id: 'all-pairs',
      label: 'Try every pair?',
      title: 'Check every pair of end beads?',
      tone: 'pink',
      body: [
        'Any path is fixed by its two end beads. We could try every pair, walk the path between them, and check the letters.',
        'But the number of pairs grows like n × n, and each walk can be long. For a big tree that is [[red|billions]] of steps.',
      ],
      note: 'We want to look at each bead only once.',
      scene: {
        kind: 'growth',
        headline: 'Pairs of end beads',
        rows: [
          { left: '7 beads', right: '21 pairs' },
          { left: '1,000 beads', right: '499,500 pairs' },
          { left: '100,000', right: '~5 billion' },
        ],
        icon: 'chain',
        mood: 'dizzy',
        footer: '…and each pair still needs its own walk.',
      },
    },
    {
      id: 'top-bead',
      label: 'The top bead',
      title: 'Every path has a highest bead',
      tone: 'orange',
      body: [
        'Any path climbs up to one **highest bead**, then goes down. At that top, the path is two down-chains, through two different kids, plus the top bead itself.',
        'So each bead only needs its kids’ longest down-chains: path through me = [[orange|max1 + max2 + 1]], the two best chains plus me.',
      ],
      note: 'A bead hands up only its best chain, max1 + 1: a chain going up can use just one kid.',
      scene: {
        ...tree,
        headline: 'The best path tops out at a0',
        frames: [
          {
            hint: 'Path c6 – a4 – b1 – a0 – c3: chain of 3 from b1, chain of 1 from c3, plus a0.',
            nodes: {
              a0: 'current',
              b1: 'done',
              a4: 'done',
              c6: 'done',
              c3: 'done',
              a2: 'dim',
              b5: 'dim',
            },
            tones: { a0: 'orange', b1: 'blue', a4: 'blue', c6: 'blue', c3: 'purple' },
            edges: [
              { from: 'a0', to: 'b1', tone: 'blue', style: 'bold' },
              { from: 'b1', to: 'a4', tone: 'blue', style: 'bold' },
              { from: 'a4', to: 'c6', tone: 'blue', style: 'bold' },
              { from: 'a0', to: 'c3', tone: 'purple', style: 'bold' },
            ],
            tags: { a0: 'top', b1: 'max1', c3: 'max2' },
            say: { text: '3 + 1 + 1 = 5 beads', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'cuts',
      label: 'Same letters cut',
      title: 'Matching letters break the chain',
      tone: 'red',
      body: [
        'A kid’s chain only joins its parent if their letters [[red|differ]]. b5 hangs under b1: both b, so b5’s chain is thrown away at b1.',
        'a2 hangs under a0: both a, thrown away too. The code checks s[child] != s[node] before using a kid’s chain.',
      ],
      note: 'A thrown-away kid still gets visited: paths inside its own branch can still win.',
      scene: {
        ...tree,
        headline: 'Red crosses = same letter, chain not used',
        frames: [
          {
            hint: 'b1 – b5 and a0 – a2 join equal letters. Every other branch joins different ones.',
            nodes: { b5: 'dim', a2: 'dim' },
            tones: { b1: 'red', b5: 'red', a0: 'red', a2: 'red' },
            edges: [
              cut('b1', 'b5'),
              cut('a0', 'a2'),
              keep('a0', 'b1'),
              keep('a0', 'c3'),
              keep('b1', 'a4'),
              keep('a4', 'c6'),
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Bottom-up walk',
      title: 'Kids first, then the parent',
      tone: 'green',
      body: [
        'dfs(a0) dives to the bottom first. Each bead waits for all its kids, keeps the two best chains from kids with a different letter, scores max1 + max2 + 1, and hands up max1 + 1.',
      ],
      note: 'Tags show the chain each finished bead hands up (↑). res is the best path score so far.',
      scene: {
        ...tree,
        headline: 'Tags ↑ = chain handed up to the parent',
        frames: [
          {
            hint: 'Start: dfs(a0) asks b1, b1 asks a4, a4 asks c6. Nothing is finished yet.',
            nodes: { a0: 'visited', b1: 'visited', a4: 'visited' },
            board: [{ label: 'res', value: '0' }],
          },
          {
            hint: 'c6 has no kids: max1 = max2 = 0. Path through c6: 0 + 0 + 1 = 1. Hands up 1.',
            ...finish({ c6: '↑1' }, 'c6'),
            board: [
              { label: 'max1, max2', value: '0, 0' },
              { label: 'through', value: '1' },
              { label: 'res', value: '1' },
            ],
          },
          {
            hint: 'a4: c6 gave 1, and c ≠ a, so keep it: max1 = 1. Through a4: 1 + 0 + 1 = 2. Hands up 2.',
            ...finish({ c6: '↑1', a4: '↑2' }, 'a4'),
            edges: [keep('a4', 'c6')],
            board: [
              { label: 'max1, max2', value: '1, 0' },
              { label: 'through', value: '2' },
              { label: 'res', value: '2' },
            ],
          },
          {
            hint: 'b5 has no kids: through 1, hands up 1. res stays 2.',
            ...finish({ c6: '↑1', a4: '↑2', b5: '↑1' }, 'b5'),
            board: [
              { label: 'max1, max2', value: '0, 0' },
              { label: 'through', value: '1' },
              { label: 'res', value: '2' },
            ],
          },
          {
            hint: 'b1: a4 gave 2, kept (a ≠ b). b5 gave 1, but b = b: dropped. Through 2 + 0 + 1 = 3.',
            ...finish({ c6: '↑1', a4: '↑2', b5: '↑1', b1: '↑3' }, 'b1'),
            edges: [keep('b1', 'a4'), keep('a4', 'c6'), cut('b1', 'b5')],
            board: [
              { label: 'max1, max2', value: '2, 0' },
              { label: 'through', value: '3' },
              { label: 'res', value: '3' },
            ],
          },
          {
            hint: 'Back at a0: b1 gave 3, kept (b ≠ a): max1 = 3. Next a0 asks a2, a leaf: it hands up 1.',
            ...finish({ c6: '↑1', a4: '↑2', b5: '↑1', b1: '↑3', a2: '↑1' }, 'a2'),
            edges: [keep('a0', 'b1')],
            board: [
              { label: 'a0 max1', value: '3' },
              { label: 'res', value: '3' },
            ],
          },
          {
            hint: 'a2 is a, like a0: dropped. Then c3, a leaf, hands up 1. c ≠ a, and 1 ≤ 3, so max2 = 1.',
            ...finish({ c6: '↑1', a4: '↑2', b5: '↑1', b1: '↑3', a2: '↑1', c3: '↑1' }, 'c3'),
            edges: [keep('a0', 'b1'), cut('a0', 'a2'), keep('a0', 'c3')],
            board: [
              { label: 'a0 max1', value: '3' },
              { label: 'a0 max2', value: '1' },
              { label: 'res', value: '3' },
            ],
          },
          {
            hint: 'a0 is finished: through a0 = 3 + 1 + 1 = 5. That beats 3, so res = 5.',
            ...finish(
              { c6: '↑1', a4: '↑2', b5: '↑1', b1: '↑3', a2: '↑1', c3: '↑1', a0: '↑4' },
              'a0',
            ),
            edges: [keep('a0', 'b1'), keep('b1', 'a4'), keep('a4', 'c6'), keep('a0', 'c3')],
            board: [
              { label: 'max1, max2', value: '3, 1' },
              { label: 'through', value: '5', tone: 'pink' },
              { label: 'res', value: '5', tone: 'pink' },
            ],
            say: { text: 'two best different-letter chains + me', tone: 'pink' },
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
        'a0’s own number ↑4 was handed to nobody: the top bead’s score is what counted.',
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
        'First turn parent[] into kid lists. Then one deep walk: each call returns its best chain down, and on the way it scores the path that tops out at this node.',
      ],
      note: 'Only the top two chains matter, so two variables replace sorting the kids.',
      scene: {
        kind: 'code',
        code: 'func longestPath(parent []int, s string) int {\n\tn := len(parent)\n\tadj := make([][]int, n)\n\tfor i := 1; i < n; i++ {\n\t\tadj[parent[i]] = append(adj[parent[i]], i)\n\t}\n\tres := 0\n\tvar dfs func(node int) int\n\tdfs = func(node int) int {\n\t\tmax1, max2 := 0, 0\n\t\tfor _, child := range adj[node] {\n\t\t\tchildLen := dfs(child)\n\t\t\tif s[child] != s[node] {\n\t\t\t\tif childLen > max1 {\n\t\t\t\t\tmax2 = max1\n\t\t\t\t\tmax1 = childLen\n\t\t\t\t} else if childLen > max2 {\n\t\t\t\t\tmax2 = childLen\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tif max1+max2+1 > res {\n\t\t\tres = max1 + max2 + 1\n\t\t}\n\t\treturn max1 + 1\n\t}\n\tdfs(0)\n\treturn res\n}\n',
        notes: [
          {
            match: 'n := len(parent)',
            note: '7 beads',
            tone: 'teal',
            role: 'setup',
            why: 'One slot per bead in the kid lists.',
          },
          {
            match: 'adj := make([][]int, n)',
            note: 'an empty kid list per bead',
            tone: 'teal',
            role: 'setup',
            why: 'parent[] only points up, but the walk needs to go down from each bead to its kids.',
          },
          {
            match: 'for i := 1; i < n; i++ {',
            note: 'every bead but the top',
            tone: 'teal',
            role: 'loop',
            why: 'Bead 0 is the top and has no parent, so start at 1.',
          },
          {
            match: 'adj[parent[i]] = append(adj[parent[i]], i)',
            note: 'parent list → kid lists',
            tone: 'teal',
            role: 'store',
            why: "Flip each up-pointer into a down-pointer: bead 1 joins bead 0's kid list.",
          },
          {
            match: 'res := 0',
            note: 'longest path so far',
            tone: 'pink',
            role: 'setup',
            why: 'The best path may top out at any bead, so it is kept outside the walk.',
          },
          {
            match: 'var dfs func(node int) int',
            note: 'name the walker first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node int) int {',
            note: 'longest down-chain from node',
            tone: 'green',
            role: 'recurse',
            why: 'Each bead reports its best chain down, and scores paths that top out at itself.',
          },
          {
            match: 'max1, max2 := 0, 0',
            note: 'two best kid chains',
            tone: 'blue',
            role: 'setup',
            why: "A path topping out here uses at most two kids' chains, so only the best two are kept.",
          },
          {
            match: 'for _, child := range adj[node] {',
            note: 'visit each kid',
            tone: 'green',
            role: 'loop',
            why: 'Every kid could offer a chain; a0 has three kids to hear from.',
          },
          {
            match: 'childLen := dfs(child)',
            note: 'finish the kid first (bottom-up)',
            tone: 'green',
            role: 'recurse',
            why: "A bead needs its kids' chain lengths before it can score itself.",
          },
          {
            match: 'if s[child] != s[node] {',
            note: 'letters differ? only then join',
            tone: 'red',
            role: 'compare',
            why: 'Neighbours must have different letters; b5 under b1 is dropped here.',
          },
          {
            match: 'if childLen > max1 {',
            note: 'beats the best chain?',
            tone: 'blue',
            role: 'compare',
            why: 'Keeping the top two needs to know where the new chain ranks.',
          },
          {
            match: 'max2 = max1',
            note: 'new best: old best slides to second',
            tone: 'blue',
            role: 'update',
            why: "The old best is still the second best, so it isn't thrown away.",
          },
          {
            match: 'max1 = childLen',
            note: 'the new best chain',
            tone: 'blue',
            role: 'update',
            why: "At a0, b1's chain of 3 becomes max1.",
          },
          {
            match: '} else if childLen > max2 {',
            note: 'or it is the new second best',
            tone: 'purple',
            role: 'compare',
            why: "A chain not good enough for first may still be the second arm: c3's 1 at a0.",
          },
          {
            match: 'max2 = childLen',
            note: 'new second best',
            tone: 'purple',
            role: 'update',
            why: 'a0 ends with max1 3 and max2 1.',
          },
          {
            match: 'if max1+max2+1 > res {',
            note: 'path topping out here: 3 + 1 + 1',
            tone: 'pink',
            role: 'compare',
            why: 'Two best chains plus this bead is the longest path whose highest bead is here.',
          },
          {
            match: 'res = max1 + max2 + 1',
            note: 'new longest path',
            tone: 'pink',
            role: 'update',
            why: 'a0 scores 5, the answer.',
          },
          {
            match: 'return max1 + 1',
            note: 'hand up one chain, plus me',
            tone: 'orange',
            role: 'result',
            why: 'A path continuing up to the parent can only bring one chain down, the longer one.',
          },
          {
            match: 'dfs(0)',
            note: 'start at the top bead',
            tone: 'green',
            role: 'recurse',
            why: 'One walk from the top visits every bead; its own returned chain is not needed.',
          },
          {
            match: 'return res',
            note: '5 beads: c6 a4 b1 a0 c3',
            tone: 'pink',
            role: 'result',
            why: 'The best score from any highest bead.',
          },
        ],
        cost: {
          time: 'every bead finished once → O(n)',
          space: 'kid lists + recursion depth → O(n)',
        },
      },
    },
  ],
};

export default spec;
