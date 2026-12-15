import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: words = ["abc", "ab", "bc", "b"] → [5, 4, 3, 2].
 * Trace from the catalog solution (count = words that entered the node):
 *   insert abc: a new (1), ab new (1), abc new (1)
 *   insert ab:  a → 2, ab → 2
 *   insert bc:  b new (1), bc new (1)
 *   insert b:   b → 2
 *   scores: abc = 2 + 2 + 1 = 5; ab = 2 + 2 = 4; bc = 2 + 1 = 3; b = 2.
 * Nodes are named by the prefix they stand for; labels show the letter written in each.
 */

const trie: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'root', x: 50, y: 4 },
    { id: 'a', x: 26, y: 34 },
    { id: 'ab', x: 26, y: 64 },
    { id: 'abc', x: 26, y: 94 },
    { id: 'b', x: 74, y: 34 },
    { id: 'bc', x: 74, y: 64 },
  ],
  edges: [
    { from: 'root', to: 'a' },
    { from: 'a', to: 'ab' },
    { from: 'ab', to: 'abc' },
    { from: 'root', to: 'b' },
    { from: 'b', to: 'bc' },
  ],
};

const LETTER: Record<string, string> = { a: 'a', ab: 'b', abc: 'c', b: 'b', bc: 'c' };
const FINAL: Record<string, string> = { a: '2', ab: '2', abc: '1', b: '2', bc: '1' };

/** Letters inside the shown nodes, counts as tags. */
function draw(
  hide: string[],
  counts: Record<string, string>,
): Pick<GraphFrame, 'hide' | 'labels' | 'tags'> {
  const shown = Object.keys(LETTER).filter((id) => !hide.includes(id));
  return {
    ...(hide.length ? { hide } : {}),
    labels: Object.fromEntries(shown.map((id) => [id, LETTER[id] ?? id])),
    tags: Object.fromEntries(shown.map((id) => [id, `×${counts[id] ?? '0'}`])),
  };
}

const pathAbc: GraphFrame['edges'] = [
  { from: 'root', to: 'a', tone: 'green', style: 'bold' },
  { from: 'a', to: 'ab', tone: 'green', style: 'bold' },
  { from: 'ab', to: 'abc', tone: 'green', style: 'bold' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-sum-of-prefix-scores-of-strings',
  title: 'How Sum of Prefix Scores works',
  kicker: 'Four words, a branching letter tree, and a tally on every branch',
  steps: [
    {
      id: 'story',
      label: 'The word cards',
      title: 'Score every word by its starts',
      tone: 'teal',
      body: [
        'Four word cards: **abc, ab, bc, b**. Each word has starts (prefixes): abc starts with a, ab and abc.',
        'A start’s points = how many of the four words begin with it. A word’s [[pink|score]] adds up the points of all its starts. Find every word’s score.',
      ],
      note: 'A word counts as a start of itself: ab begins with ab.',
      scene: {
        kind: 'story',
        headline: 'Each word’s score?',
        props: [
          { icon: 'cards', label: 'Four words', sub: 'abc ab bc b', tone: 'orange', badge: '4' },
          { icon: 'letters', label: 'Every start', sub: 'a, ab, abc …', tone: 'blue' },
          { icon: 'scroll', label: 'Scores', sub: 'one per word', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'add up', tone: 'faint', dashed: true },
        ],
        footer: 'Points for a start = words that begin with it.',
      },
    },
    {
      id: 'by-hand',
      label: 'Score abc by hand',
      title: 'abc scores 2 + 2 + 1 = 5',
      tone: 'purple',
      body: [
        'Start a: abc and ab begin with a, so **2** points. Start ab: abc and ab again, **2** points. Start abc: only abc itself, **1** point.',
        'So abc scores 5. To get these counts by hand, we checked all four words for every start.',
      ],
      scene: {
        kind: 'array',
        headline: 'The three starts of abc',
        showIndex: false,
        rows: [
          { label: 'start', values: ['a', 'ab', 'abc'] },
          { label: 'points', values: [2, 2, 1] },
        ],
        frames: [
          {
            hint: 'a and ab are starts of abc and ab. abc is a start only of abc.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'words', value: 'abc ab bc b' },
              { label: 'abc scores', value: '2 + 2 + 1 = 5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'slow',
      label: 'Recount every time?',
      title: 'Recounting for every start is slow',
      tone: 'pink',
      body: [
        'Checking every word for every start repeats the same work: words ab and abc both ask “who starts with a?”, and we recount each time.',
        'Better: build a **letter tree** (a trie) once. Each node is one start, and it keeps a [[orange|tally]] of how many words walked through it.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to get the points',
        cards: [
          {
            title: 'Recount',
            lines: ['for every start', 'check every word', 'same counts again'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Letter tree',
            lines: ['one node per start', 'tally as words pass', 'read tallies later'],
            value: 'fast',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'A node’s tally is exactly that start’s points.',
      },
    },
    {
      id: 'build',
      label: 'Build the tree',
      title: 'Walk each word in, tally each node',
      tone: 'orange',
      body: [
        'Each word walks down from the [[blue|root]], one letter per step. A missing branch is grown on the spot. Every node the word enters gets **+1** on its tally.',
      ],
      note: 'The tag ×2 means two words passed through that node.',
      scene: {
        ...trie,
        headline: 'Tally tags: words through each node',
        frames: [
          {
            hint: 'Start: only the root, no branches yet.',
            ...draw(['a', 'ab', 'abc', 'b', 'bc'], {}),
            nodes: { root: 'current' },
          },
          {
            hint: 'Word abc: grow a, b, c in a line. Each new node gets tally 1.',
            ...draw(['b', 'bc'], { a: '1', ab: '1', abc: '1' }),
            nodes: { a: 'visited', ab: 'visited', abc: 'current' },
            edges: pathAbc,
            board: [{ label: 'insert', value: 'abc', tone: 'orange' }],
          },
          {
            hint: 'Word ab: the a and b nodes are already there. Their tallies go up to 2.',
            ...draw(['b', 'bc'], { a: '2', ab: '2', abc: '1' }),
            nodes: { a: 'visited', ab: 'current' },
            edges: [
              { from: 'root', to: 'a', tone: 'green', style: 'bold' },
              { from: 'a', to: 'ab', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'insert', value: 'ab', tone: 'orange' }],
          },
          {
            hint: 'Word bc: no b branch at the root, so grow b, then c. Both get tally 1.',
            ...draw([], { a: '2', ab: '2', abc: '1', b: '1', bc: '1' }),
            nodes: { b: 'visited', bc: 'current' },
            edges: [
              { from: 'root', to: 'b', tone: 'green', style: 'bold' },
              { from: 'b', to: 'bc', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'insert', value: 'bc', tone: 'orange' }],
          },
          {
            hint: 'Word b: the b node is there. Its tally goes up to 2. The tree is built.',
            ...draw([], FINAL),
            nodes: { b: 'current' },
            edges: [{ from: 'root', to: 'b', tone: 'green', style: 'bold' }],
            board: [
              { label: 'insert', value: 'b', tone: 'orange' },
              { label: 'nodes', value: '5 + root' },
            ],
            say: { text: 'each tally = how many words start with that node', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'score',
      label: 'Read the scores',
      title: 'Walk each word again, add tallies',
      tone: 'green',
      body: [
        'Now walk every word down the finished tree a second time. Add up the tally of each node you enter. That sum is the word’s **score**.',
      ],
      note: 'No recounting: every tally was filled in once, while building.',
      scene: {
        ...trie,
        headline: 'Sum the tallies along each path',
        frames: [
          {
            hint: 'The finished tree. Every node holds its start’s points.',
            ...draw([], FINAL),
            nodes: { root: 'current' },
          },
          {
            hint: 'abc: enter a (2), ab (2), abc (1). Score 2 + 2 + 1 = 5.',
            ...draw([], FINAL),
            nodes: { a: 'visited', ab: 'visited', abc: 'current' },
            edges: pathAbc,
            board: [
              { label: 'word', value: 'abc' },
              { label: 'score', value: '2 + 2 + 1 = 5', tone: 'green' },
            ],
          },
          {
            hint: 'ab: enter a (2), ab (2). Score 2 + 2 = 4.',
            ...draw([], FINAL),
            nodes: { a: 'visited', ab: 'current' },
            edges: [
              { from: 'root', to: 'a', tone: 'green', style: 'bold' },
              { from: 'a', to: 'ab', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'word', value: 'ab' },
              { label: 'score', value: '2 + 2 = 4', tone: 'green' },
            ],
          },
          {
            hint: 'bc: enter b (2), bc (1). Score 2 + 1 = 3.',
            ...draw([], FINAL),
            nodes: { b: 'visited', bc: 'current' },
            edges: [
              { from: 'root', to: 'b', tone: 'green', style: 'bold' },
              { from: 'b', to: 'bc', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'word', value: 'bc' },
              { label: 'score', value: '2 + 1 = 3', tone: 'green' },
            ],
          },
          {
            hint: 'b: enter b (2). Score 2.',
            ...draw([], FINAL),
            nodes: { b: 'current' },
            edges: [{ from: 'root', to: 'b', tone: 'green', style: 'bold' }],
            board: [
              { label: 'word', value: 'b' },
              { label: 'score', value: '2', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four words, four scores',
      tone: 'pink',
      body: [
        'Scores come out in the same order as the words: abc 5, ab 4, bc 3, b 2.',
        'The long word abc scores most: it has the most starts, and its first two starts are shared with ab.',
      ],
      note: 'Answer: [5, 4, 3, 2].',
      scene: {
        kind: 'array',
        headline: 'One score per word',
        rows: [
          { label: 'word', values: ['abc', 'ab', 'bc', 'b'] },
          { label: 'score', values: [5, 4, 3, 2] },
        ],
        frames: [
          {
            hint: 'Each score is the sum of tallies along that word’s path.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [{ label: 'answer', value: '[5, 4, 3, 2]', tone: 'green' }],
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
        'A node has 26 branch slots, one per letter, plus its tally count. The first loop builds the tree; the second walks each word again and adds up the tallies.',
      ],
      scene: {
        kind: 'code',
        code: "func sumPrefixScores(words []string) []int {\n\ttype node struct {\n\t\tch    [26]*node\n\t\tcount int\n\t}\n\troot := &node{}\n\tfor _, w := range words {\n\t\tcur := root\n\t\tfor i := 0; i < len(w); i++ {\n\t\t\tc := w[i] - 'a'\n\t\t\tif cur.ch[c] == nil {\n\t\t\t\tcur.ch[c] = &node{}\n\t\t\t}\n\t\t\tcur = cur.ch[c]\n\t\t\tcur.count++\n\t\t}\n\t}\n\tres := make([]int, len(words))\n\tfor i, w := range words {\n\t\tcur := root\n\t\tfor j := 0; j < len(w); j++ {\n\t\t\tcur = cur.ch[w[j]-'a']\n\t\t\tres[i] += cur.count\n\t\t}\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'ch    [26]*node',
            note: 'one branch slot per letter a–z',
            tone: 'blue',
            role: 'setup',
            why: 'A slot per letter lets a word step down one branch per letter, no searching.',
          },
          {
            match: 'count int',
            note: 'the tally tag on the node',
            tone: 'orange',
            role: 'setup',
            why: "The tally is that start's points: how many words begin with it.",
          },
          {
            match: 'root := &node{}',
            note: 'the empty root of the tree',
            tone: 'blue',
            role: 'setup',
            why: 'Every word starts its walk at the [[blue|root]], which stands for the empty start.',
          },
          {
            match: 'for _, w := range words {',
            note: 'walk each word into the tree',
            tone: 'orange',
            role: 'loop',
            why: 'Building once means no start is ever recounted later.',
          },
          {
            match: 'cur := root',
            note: 'start at the root',
            tone: 'blue',
            role: 'setup',
            why: 'Each word begins its walk from the top.',
          },
          {
            match: 'for i := 0; i < len(w); i++ {',
            note: 'one step per letter',
            tone: 'orange',
            role: 'loop',
            why: 'abc steps through nodes a, ab, abc.',
          },
          {
            match: "c := w[i] - 'a'",
            note: 'letter → slot number',
            tone: 'blue',
            role: 'setup',
            why: 'a is slot 0, b slot 1, c slot 2.',
          },
          {
            match: 'if cur.ch[c] == nil {',
            note: 'branch missing? grow it',
            tone: 'orange',
            role: 'branch',
            why: "bc needs a new b branch from the root; ab reuses abc's branches.",
          },
          {
            match: 'cur.ch[c] = &node{}',
            note: 'grow a new node',
            tone: 'orange',
            role: 'store',
            why: 'A fresh node starts with a tally of 0.',
          },
          {
            match: 'cur = cur.ch[c]',
            note: 'step down to that node',
            tone: 'blue',
            role: 'move',
            why: 'The word now stands on the node for its start so far.',
          },
          {
            match: 'cur.count++',
            note: 'this word passed through: +1',
            tone: 'orange',
            role: 'update',
            why: 'After all four words: a ×2, ab ×2, abc ×1, b ×2, bc ×1.',
          },
          {
            match: 'res := make([]int, len(words))',
            note: 'one score per word, in order',
            tone: 'pink',
            role: 'setup',
            why: 'Scores must come out in the same order as the words.',
          },
          {
            match: 'for i, w := range words {',
            note: 'second walk: one word at a time',
            tone: 'green',
            role: 'loop',
            why: 'Now every tally is final, so each word can read its points.',
          },
          {
            match: 'cur := root',
            note: 'start again at the root',
            tone: 'blue',
            role: 'setup',
            why: 'The scoring walk follows the same path the word made.',
          },
          {
            match: 'for j := 0; j < len(w); j++ {',
            note: 'visit each start of the word',
            tone: 'green',
            role: 'loop',
            why: 'Each node on the path is one start of the word.',
          },
          {
            match: "cur = cur.ch[w[j]-'a']",
            note: 'step down one letter',
            tone: 'green',
            role: 'move',
            why: 'The branch exists, because this very word grew it while building.',
          },
          {
            match: 'res[i] += cur.count',
            note: 'add this start’s points',
            tone: 'green',
            role: 'update',
            why: 'abc adds 2 + 2 + 1 = 5; b just adds 2.',
          },
          {
            match: 'return res',
            note: 'the scores: [5, 4, 3, 2]',
            tone: 'pink',
            role: 'result',
            why: "abc 5, ab 4, bc 3, b 2, in the words' order.",
          },
        ],
        cost: {
          time: 'every letter walked twice → O(total letters)',
          space: 'at most one node per letter → O(total letters × 26)',
        },
      },
    },
  ],
};

export default spec;
