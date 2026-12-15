import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "aaba" → 4 (a, aa, aba, b).
 * Instrumented catalog solution:
 *   suffix aaba: new a, aa, aab, aaba
 *   suffix aba:  a reused; new ab, aba
 *   suffix ba:   new b, ba
 *   suffix a:    a reused; nothing new
 *   DFS (children in a, b order): a PAL 1 · aa PAL 2 · aab no · aaba no · ab no ·
 *   aba PAL 3 · b PAL 4 · ba no → 4.
 *   All 10 substrings: a aa aab aaba a ab aba b ba a; 6 palindrome pieces, 4 different.
 * Go ranges over a map, so its DFS order is random; the count is the same, and
 * the walk is drawn in a, b order.
 * Node ids are the path strings; each node is drawn with its last letter.
 */

const trie: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'root', x: 50, y: 4 },
    { id: 'a', x: 30, y: 28 },
    { id: 'b', x: 78, y: 28 },
    { id: 'aa', x: 14, y: 52 },
    { id: 'ab', x: 44, y: 52 },
    { id: 'ba', x: 78, y: 52 },
    { id: 'aab', x: 14, y: 76 },
    { id: 'aba', x: 44, y: 76 },
    { id: 'aaba', x: 14, y: 100 },
  ],
  edges: [
    { from: 'root', to: 'a' },
    { from: 'root', to: 'b' },
    { from: 'a', to: 'aa' },
    { from: 'a', to: 'ab' },
    { from: 'b', to: 'ba' },
    { from: 'aa', to: 'aab' },
    { from: 'ab', to: 'aba' },
    { from: 'aab', to: 'aaba' },
  ],
};

const ALL = ['a', 'b', 'aa', 'ab', 'ba', 'aab', 'aba', 'aaba'];
const DFS = ['a', 'aa', 'aab', 'aaba', 'ab', 'aba', 'b', 'ba'];
const MIRROR = new Set(['a', 'aa', 'aba', 'b']);

const letters = (shown: string[]) => Object.fromEntries(shown.map((id) => [id, id.slice(-1)]));

/** The trie with only `shown` letter nodes built; `fresh` ones shaded orange. */
function grow(
  shown: string[],
  fresh: string[],
): Pick<GraphFrame, 'hide' | 'labels' | 'tones' | 'nodes'> {
  const hide = ALL.filter((id) => !shown.includes(id));
  return {
    ...(hide.length ? { hide } : {}),
    labels: letters(shown),
    tones: Object.fromEntries(fresh.map((id) => [id, 'orange' as const])),
    nodes: Object.fromEntries(fresh.map((id) => [id, 'current' as const])),
  };
}

/** Bold edges from the root down to `id` (ids are path strings). */
function pathTo(id: string, tone: 'orange' | 'blue' | 'green') {
  const stops = ['root', ...Array.from({ length: id.length }, (_, i) => id.slice(0, i + 1))];
  return stops
    .slice(1)
    .map((to, i) => ({ from: stops[i] ?? 'root', to, tone, style: 'bold' as const }));
}

/** DFS frame k: nodes before k are settled (green if a mirror word), node k is current. */
function visit(k: number): Pick<GraphFrame, 'labels' | 'tones' | 'nodes' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  DFS.forEach((id, i) => {
    if (i < k) {
      nodes[id] = MIRROR.has(id) ? 'done' : 'dim';
      if (MIRROR.has(id)) tones[id] = 'green';
    }
  });
  const current = DFS[k];
  if (current) {
    nodes[current] = 'current';
    tones[current] = MIRROR.has(current) ? 'green' : 'red';
  }
  return {
    labels: letters(ALL),
    nodes,
    tones,
    tags: current ? { [current]: current } : {},
  };
}

const counted = (k: number) => DFS.slice(0, k + 1).filter((id) => MIRROR.has(id)).length;

const HINTS = [
  'Node a: the piece a. One letter reads the same both ways: count 1.',
  'Down to aa: first and last letters match. A new mirror word: count 2.',
  'Down to aab: a and b differ. Not a mirror word; the count stays 2.',
  'Down to aaba: the outer a’s match, but the inner a and b differ. No.',
  'Back up to a, then down to ab: a and b differ. No.',
  'Down to aba: a matches a, and b sits alone in the middle. Count 3.',
  'Back to the root, then b: one letter, a mirror word. Count 4.',
  'Down to ba: b and a differ. Every node is tested: the count is 4.',
];

const spec: ScribbleSpec = {
  itemId: 'prep-tries-find-distinct-palindromic-sub',
  title: 'How distinct palindromes are counted',
  kicker: 'Hunt mirror words inside a string, and count each different one only once',
  steps: [
    {
      id: 'story',
      label: 'Mirror words',
      title: 'How many different mirror words?',
      tone: 'teal',
      body: [
        'Leo has a bead string that spells [[teal|aaba]]. He cuts out pieces of neighbouring beads and keeps the ones that read the same forwards and backwards, like “aba”.',
        'Those mirror words are called **palindromes**. How many **different** ones can he find?',
      ],
      note: 'A piece is any run of neighbouring letters: “aab” is a piece, “aa a” with a gap is not.',
      scene: {
        kind: 'story',
        headline: 'Pieces of aaba that read the same both ways',
        props: [
          { icon: 'letters', label: 'Bead string', sub: 'a a b a', tone: 'teal', badge: '4' },
          { icon: 'magnifier', label: 'Mirror test', sub: 'same both ways?', tone: 'orange' },
          { icon: 'trophy', label: 'Different ones', sub: 'count each once', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut pieces', tone: 'faint' },
          { from: 1, to: 2, label: 'keep', tone: 'faint', dashed: true },
        ],
        footer: 'The same mirror word found twice still counts once.',
      },
    },
    {
      id: 'trap',
      label: 'The trap',
      title: 'Count every mirror piece?',
      tone: 'red',
      body: [
        'aaba has 10 pieces. Six of them are mirror words: [[red|a, aa, a, aba, b, a]]. But the letter a shows up three times!',
        'The question wants **different** strings, so all three a’s together count as one. The right answer keeps only a, aa, aba and b.',
      ],
      note: 'We need a way to put equal pieces in one place, so each different piece is looked at once.',
      scene: {
        kind: 'cards',
        headline: 'Mirror pieces in aaba',
        cards: [
          {
            title: 'Every piece',
            lines: ['a, aa, a, aba, b, a', 'the a is counted 3 times', 'too many'],
            value: '6',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Different only',
            lines: ['a, aa, aba, b', 'each string once', 'what is asked'],
            value: '4',
            tone: 'green',
            icon: 'gem',
            wins: true,
          },
        ],
        footer: 'Next: a tree that stores each different piece exactly once.',
      },
    },
    {
      id: 'suffixes',
      label: 'Every piece is a start',
      title: 'Every piece starts some tail',
      tone: 'orange',
      body: [
        'A **suffix** is a tail of the string: start somewhere and run to the end. aaba has four: [[orange|aaba, aba, ba, a]].',
        'Every piece is the beginning of some tail. “ab” starts the tail aba, “aab” starts the tail aaba. So if we store the starts of all tails, we have stored every piece.',
      ],
      note: 'Storing words so that shared starts share a path is exactly what a trie does.',
      scene: {
        kind: 'array',
        headline: 'The four tails of aaba',
        rows: [{ label: 's', values: ['a', 'a', 'b', 'a'] }],
        frames: [
          {
            hint: 'The string aaba, four letters, at spots 0 to 3.',
            board: [{ label: 'tails', value: '4' }],
          },
          {
            hint: 'The tail from spot 0 is aaba. Its starts: a, aa, aab, aaba.',
            pointers: [{ at: 0, label: 'start', tone: 'orange' }],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'tail', value: 'aaba', tone: 'orange' }],
          },
          {
            hint: 'The tail from spot 1 is aba. Its starts: a, ab, aba.',
            pointers: [{ at: 1, label: 'start', tone: 'orange' }],
            marks: [{ from: 1, to: 3, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'tail', value: 'aba', tone: 'orange' }],
          },
          {
            hint: 'The tail from spot 2 is ba. Its starts: b, ba.',
            pointers: [{ at: 2, label: 'start', tone: 'orange' }],
            marks: [{ from: 2, to: 3, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'tail', value: 'ba', tone: 'orange' }],
          },
          {
            hint: 'The tail from spot 3 is just a. 4 + 3 + 2 + 1 = 10 pieces in all.',
            pointers: [{ at: 3, label: 'start', tone: 'orange' }],
            marks: [{ from: 3, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'tail', value: 'a', tone: 'orange' },
              { label: 'pieces', value: '10' },
            ],
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the trie',
      title: 'Put every tail into a trie',
      tone: 'green',
      body: [
        'Insert each tail letter by letter. If the child for the next letter is missing, [[orange|make a new node]]; if it is there, just walk down it.',
        'Every node is one piece: read the letters from the root down to it.',
      ],
      note: 'Orange = nodes this tail had to build.',
      scene: {
        ...trie,
        headline: 'Insert aaba, aba, ba, a',
        frames: [
          {
            hint: 'Start with just the root: the empty piece.',
            ...grow([], []),
            nodes: { root: 'current' },
            board: [{ label: 'nodes', value: '0' }],
          },
          {
            hint: 'Tail aaba: nothing is there yet, so it builds a, aa, aab, aaba.',
            ...grow(['a', 'aa', 'aab', 'aaba'], ['a', 'aa', 'aab', 'aaba']),
            edges: pathTo('aaba', 'orange'),
            board: [
              { label: 'tail', value: 'aaba', tone: 'orange' },
              { label: 'new', value: '4', tone: 'orange' },
              { label: 'nodes', value: '4' },
            ],
          },
          {
            hint: 'Tail aba: a is already there. Then a has no b child: build ab and aba.',
            ...grow(['a', 'aa', 'aab', 'aaba', 'ab', 'aba'], ['ab', 'aba']),
            edges: pathTo('aba', 'orange'),
            board: [
              { label: 'tail', value: 'aba', tone: 'orange' },
              { label: 'new', value: '2', tone: 'orange' },
              { label: 'nodes', value: '6' },
            ],
          },
          {
            hint: 'Tail ba: the root has no b child yet. Build b and ba.',
            ...grow(ALL, ['b', 'ba']),
            edges: pathTo('ba', 'orange'),
            board: [
              { label: 'tail', value: 'ba', tone: 'orange' },
              { label: 'new', value: '2', tone: 'orange' },
              { label: 'nodes', value: '8' },
            ],
          },
          {
            hint: 'Tail a: the root already has an a child. Nothing new to build!',
            ...grow(ALL, []),
            nodes: { a: 'current' },
            tones: { a: 'green' },
            edges: pathTo('a', 'green'),
            board: [
              { label: 'tail', value: 'a', tone: 'orange' },
              { label: 'new', value: '0', tone: 'green' },
              { label: 'nodes', value: '8' },
            ],
            say: { text: '10 pieces, but only 8 nodes', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'one-node',
      label: 'One node, one piece',
      title: 'Equal pieces share one node',
      tone: 'purple',
      body: [
        'The three a’s in aaba all walk to the **same** node: root → a. Equal pieces always share one path, so they share one node.',
        'That is the trick: the trie has [[purple|one node per different piece]]. Test each node once, and nothing is counted twice.',
      ],
      note: '10 pieces went in, 8 nodes came out: a was stored 3 times as one node.',
      scene: {
        ...trie,
        headline: 'Where the three a pieces land',
        frames: [
          {
            hint: 'The a at spot 0, spot 1 and spot 3: each one is the path root → a.',
            labels: letters(ALL),
            nodes: { a: 'current' },
            tones: { a: 'purple' },
            tags: { a: '×3' },
            edges: [{ from: 'root', to: 'a', tone: 'purple', style: 'bold' }],
            board: [
              { label: 'pieces', value: '10' },
              { label: 'nodes', value: '8', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Visit every node',
      title: 'Visit every node, test its piece',
      tone: 'blue',
      body: [
        'Now walk the whole trie, carrying the piece spelled so far. At each node, run the mirror test: compare the first and last letters, then the next pair inwards.',
        'A mirror word we have not seen yet adds [[green|one]] to the count. Green = counted. Red = the piece being tested fails, and then it fades.',
      ],
      note: 'Go visits a node’s children in a random map order. The count comes out the same; we draw a before b.',
      scene: {
        ...trie,
        headline: 'Walk every path, count mirror words',
        frames: [
          {
            hint: 'Start at the root. Its piece is empty, and empty pieces are not counted.',
            labels: letters(ALL),
            nodes: { root: 'current' },
            board: [
              { label: 'piece', value: '(empty)' },
              { label: 'count', value: '0' },
            ],
          },
          ...DFS.map((id, k) => ({
            hint: HINTS[k] ?? id,
            ...visit(k),
            edges: pathTo(id, 'blue'),
            board: [
              { label: 'piece', value: id, tone: 'blue' as const },
              {
                label: 'mirror?',
                value: MIRROR.has(id) ? 'yes' : 'no',
                tone: MIRROR.has(id) ? ('green' as const) : ('red' as const),
              },
              { label: 'count', value: String(counted(k)) },
            ],
            ...(k === DFS.length - 1
              ? { say: { text: '8 nodes tested, 4 mirror words', tone: 'green' as const } }
              : {}),
          })),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four different mirror words',
      tone: 'pink',
      body: [
        'Of the 8 different pieces of aaba, four read the same both ways: [[green|a, aa, aba and b]].',
        'So the answer is **4**, even though Leo could cut out six mirror pieces.',
      ],
      note: 'findDistinctPalindromicSub("aaba") → 4.',
      scene: {
        kind: 'array',
        headline: 'The 8 different pieces of aaba',
        showIndex: false,
        rows: [{ label: 'piece', values: DFS }],
        frames: [
          {
            hint: 'Green pieces are mirror words; the crossed-out ones are not.',
            marks: DFS.map((id, i) =>
              MIRROR.has(id)
                ? { from: i, tone: 'green' as const, style: 'fill' as const }
                : { from: i, tone: 'red' as const, style: 'cross' as const },
            ),
            board: [{ label: 'answer', value: '4', tone: 'green' }],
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
        'buildSuffixTrie inserts every tail. findPaliSub walks the trie with the piece spelled so far, tests it, and adds one for each new mirror word.',
        'The seen map is a safety net: in a trie every node’s piece is already different.',
      ],
      note: 'A string of n letters has up to n·(n+1)/2 pieces, and each test reads its piece once.',
      scene: {
        kind: 'code',
        code: 'type SuffixTrieNode struct {\n\tchildren map[rune]*SuffixTrieNode\n}\n\nfunc newSuffixTrieNode() *SuffixTrieNode {\n\treturn &SuffixTrieNode{children: make(map[rune]*SuffixTrieNode)}\n}\n\nfunc buildSuffixTrie(s string) *SuffixTrieNode {\n\troot := newSuffixTrieNode()\n\tfor i := 0; i < len(s); i++ {\n\t\tnode := root\n\t\tfor j := i; j < len(s); j++ {\n\t\t\tch := rune(s[j])\n\t\t\tif node.children[ch] == nil {\n\t\t\t\tnode.children[ch] = newSuffixTrieNode()\n\t\t\t}\n\t\t\tnode = node.children[ch]\n\t\t}\n\t}\n\treturn root\n}\n\nfunc isPalindrome(s string) bool {\n\tfor i, j := 0, len(s)-1; i < j; i, j = i+1, j-1 {\n\t\tif s[i] != s[j] {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n\nfunc findPaliSub(node *SuffixTrieNode, s string, seen map[string]bool) int {\n\tif node == nil {\n\t\treturn 0\n\t}\n\tcount := 0\n\tif isPalindrome(s) && s != "" && !seen[s] {\n\t\tseen[s] = true\n\t\tcount++\n\t}\n\tfor ch, child := range node.children {\n\t\tcount += findPaliSub(child, s+string(ch), seen)\n\t}\n\treturn count\n}\n\nfunc findDistinctPalindromicSub(s string) int {\n\troot := buildSuffixTrie(s)\n\treturn findPaliSub(root, "", make(map[string]bool))\n}\n',
        notes: [
          {
            match: 'children map[rune]*SuffixTrieNode',
            note: 'one child per next letter',
            tone: 'orange',
            role: 'setup',
            why: 'Equal pieces walk the same path, so each different piece gets exactly one node.',
          },
          {
            match: 'return &SuffixTrieNode{',
            note: 'a fresh node with no children',
            tone: 'orange',
            role: 'result',
            why: 'Writing into a nil Go map panics, so every node gets its own empty map the moment it is made.',
          },
          {
            match: 'root := newSuffixTrieNode()',
            note: 'the root: the empty piece',
            tone: 'orange',
            role: 'setup',
            why: 'Every piece is a path that starts here.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'one tail per start spot',
            tone: 'orange',
            role: 'loop',
            why: 'Every piece is the start of some tail, so adding all tails adds every piece.',
          },
          {
            match: 'node := root',
            note: 'each tail starts at the root',
            tone: 'orange',
            role: 'setup',
            why: 'Tail aba begins its walk from the top again.',
          },
          {
            match: 'for j := i; j < len(s); j++ {',
            note: 'the tail, letter by letter',
            tone: 'orange',
            role: 'loop',
            why: 'Each step down makes the piece one letter longer: a, ab, aba.',
          },
          {
            match: 'ch := rune(s[j])',
            note: 'the next letter',
            tone: 'orange',
            role: 'setup',
            why: 'It picks which child to walk into.',
          },
          {
            match: 'if node.children[ch] == nil {',
            note: 'missing child: build a node',
            tone: 'orange',
            role: 'lookup',
            why: 'Tail a at spot 3 finds a already there, so nothing new is built.',
          },
          {
            match: 'node.children[ch] = newSuffixTrieNode()',
            note: 'a new piece joins the trie',
            tone: 'orange',
            role: 'store',
            why: 'Only never-seen pieces add nodes — 8 nodes for 10 pieces here.',
          },
          {
            match: 'node = node.children[ch]',
            note: 'walk down one letter',
            tone: 'green',
            role: 'move',
            why: 'The node now stands for the piece read so far.',
          },
          {
            match: 'return root',
            note: 'the trie of every piece',
            tone: 'orange',
            role: 'result',
            why: 'Every different piece of aaba is now one node.',
          },
          {
            match: 'for i, j := 0, len(s)-1; i < j; i, j = i+1, j-1 {',
            note: 'two fingers walk in from both ends',
            tone: 'red',
            role: 'loop',
            why: 'A mirror word must match outside in; the fingers stop when they meet.',
          },
          {
            match: 'if s[i] != s[j] {',
            note: 'outer letters differ: not a mirror',
            tone: 'red',
            role: 'compare',
            why: 'aab fails at once: a and b differ.',
          },
          {
            match: 'return false',
            note: 'not a mirror word',
            tone: 'red',
            role: 'result',
            why: 'One clash is enough to say no.',
          },
          {
            match: 'return true',
            note: 'every pair matched',
            tone: 'green',
            role: 'result',
            why: 'aba passes: a matches a, b sits alone in the middle.',
          },
          {
            match: 'if node == nil {',
            note: 'no node here?',
            tone: 'red',
            role: 'guard',
            why: 'A safety stop so the walk never reads a missing node.',
          },
          {
            match: 'return 0',
            note: 'nothing to count',
            tone: 'red',
            role: 'result',
            why: 'An empty branch adds 0.',
          },
          {
            match: 'count := 0',
            note: 'mirror words in this branch',
            tone: 'green',
            role: 'setup',
            why: 'Each node adds its own piece, then its children’s counts.',
          },
          {
            match: 'if isPalindrome(s) && s != "" && !seen[s] {',
            note: 'a new, non-empty mirror word?',
            tone: 'green',
            role: 'compare',
            why: 'The root’s empty piece is skipped; seen is a safety net against counting twice.',
          },
          {
            match: 'seen[s] = true',
            note: 'remember this piece',
            tone: 'green',
            role: 'store',
            why: 'So the same mirror word is never counted again.',
          },
          {
            match: 'count++',
            note: 'add one to the count',
            tone: 'green',
            role: 'update',
            why: 'a, aa, aba and b each add 1.',
          },
          {
            match: 'for ch, child := range node.children {',
            note: 'visit every child (random order)',
            tone: 'blue',
            role: 'loop',
            why: 'Every node must be tested; the order does not change the count.',
          },
          {
            match: 'count += findPaliSub(child, s+string(ch), seen)',
            note: 'carry the piece one letter longer',
            tone: 'blue',
            role: 'recurse',
            why: 'The child’s piece is ours plus its letter: a → aa.',
          },
          {
            match: 'return count',
            note: 'this branch’s total',
            tone: 'green',
            role: 'result',
            why: 'The root’s total is the answer, 4.',
          },
          {
            match: 'root := buildSuffixTrie(s)',
            note: 'put every tail in the trie',
            tone: 'orange',
            role: 'recurse',
            why: 'Building first means each different piece is tested only once.',
          },
          {
            match: 'return findPaliSub(root, "", make(map[string]bool))',
            note: 'walk from the root with an empty piece',
            tone: 'blue',
            role: 'result',
            why: 'aaba gives 4: a, aa, aba, b.',
          },
        ],
        cost: {
          time: 'O(n²) nodes, each tested in O(n) → O(n³)',
          space: 'O(n²) trie nodes for n letters',
        },
      },
    },
  ],
};

export default spec;
