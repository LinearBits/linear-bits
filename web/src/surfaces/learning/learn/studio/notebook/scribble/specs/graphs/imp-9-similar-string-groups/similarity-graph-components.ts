import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: strs = ["tars", "rats", "arts", "star"] → 2.
 * Pairs in loop order (traced): tars·rats 2 ✓ line, tars·arts 3 (stop),
 * tars·star 3, rats·arts 2 ✓ line, rats·star 3, arts·star 3.
 * Lines: tars [rats], rats [tars arts], arts [rats], star [].
 * Walk (stack): start tars → family 1, pop tars push rats, pop rats (tars
 * seen) push arts, pop arts (rats seen), empty; rats, arts skipped;
 * start star → family 2, pop star, empty. Answer 2.
 */

const nodes: GraphScene['nodes'] = [
  { id: 'tars', x: 8, y: 84 },
  { id: 'rats', x: 50, y: 8 },
  { id: 'arts', x: 92, y: 84 },
  { id: 'star', x: 50, y: 62 },
];

/** Every pair, hidden until its test: the number is how many tiles differ. */
const pairs: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes,
  edges: [
    { from: 'tars', to: 'rats', weight: '2', hidden: true },
    { from: 'tars', to: 'arts', weight: '3+', hidden: true },
    { from: 'tars', to: 'star', weight: '3+', hidden: true },
    { from: 'rats', to: 'arts', weight: '2', hidden: true },
    { from: 'rats', to: 'star', weight: '3+', hidden: true },
    { from: 'arts', to: 'star', weight: '3+', hidden: true },
  ],
};

/** Only the cousin lines the pair test drew. */
const lines: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes,
  edges: [
    { from: 'tars', to: 'rats' },
    { from: 'rats', to: 'arts' },
  ],
};

const goCode =
  'func numSimilarGroups(strs []string) int {\n\tadjacency := make([][]int, len(strs))\n\tfor left := 0; left < len(strs); left++ {\n\t\tfor right := left + 1; right < len(strs); right++ {\n\t\t\tif similarGroupPair(strs[left], strs[right]) {\n\t\t\t\tadjacency[left] = append(adjacency[left], right)\n\t\t\t\tadjacency[right] = append(adjacency[right], left)\n\t\t\t}\n\t\t}\n\t}\n\tvisited := make([]bool, len(strs))\n\tgroups := 0\n\tfor start := range strs {\n\t\tif visited[start] {\n\t\t\tcontinue\n\t\t}\n\t\tgroups++\n\t\tvisited[start] = true\n\t\tstack := []int{start}\n\t\tfor len(stack) > 0 {\n\t\t\tcurrent := stack[len(stack)-1]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tfor _, neighbor := range adjacency[current] {\n\t\t\t\tif !visited[neighbor] {\n\t\t\t\t\tvisited[neighbor] = true\n\t\t\t\t\tstack = append(stack, neighbor)\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn groups\n}\n\nfunc similarGroupPair(first, second string) bool {\n\tdifferences := 0\n\tfor index := 0; index < len(first); index++ {\n\t\tif first[index] != second[index] {\n\t\t\tdifferences++\n\t\t\tif differences > 2 {\n\t\t\t\treturn false\n\t\t\t}\n\t\t}\n\t}\n\treturn differences == 0 || differences == 2\n}\n';

const spec: ScribbleSpec = {
  itemId: 'imp-9-similar-string-groups',
  solution: {
    approachId: 'similarity-graph-components',
    label: 'Similarity graph components',
    file: 'variants/similarity-components.go',
  },
  title: 'Similar String Groups by drawing lines',
  kicker: 'Draw a line between every pair of cousins, then walk each family',
  steps: [
    {
      id: 'story',
      label: 'The tiles',
      title: 'How many word families?',
      tone: 'teal',
      body: [
        'Four words made of the same letter tiles: **tars, rats, arts, star**. Two words are [[teal|cousins]] if swapping two tiles in one gives the other.',
        'A cousin of a cousin is family too. How many separate [[pink|families]] are there?',
      ],
      note: 'A word is also a cousin of an identical copy of itself (0 tiles differ).',
      scene: {
        kind: 'story',
        headline: 'Swap two tiles → cousins',
        props: [
          { icon: 'letters', label: 'Four words', sub: 'same 4 tiles', tone: 'teal' },
          { icon: 'cards', label: 'Swap two tiles', sub: '= cousins', tone: 'orange' },
          { icon: 'puzzle', label: 'Families?', sub: 'count the groups', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: draw cousin lines, then walk each family.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Merge as you go, or draw first?',
      tone: 'pink',
      body: [
        'The main way merges families the moment it finds a cousin pair, using [[purple|captains]].',
        'This way splits the job in two: first [[orange|draw a line]] between every pair of cousins, then [[green|walk along the lines]] to count the separate families.',
      ],
      note: 'Both test every pair tile by tile. The lines are kept in a list per word — with lots of cousins, that is up to n² lines.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the families',
        cards: [
          {
            title: 'Captains',
            lines: ['test pairs, merge captains', 'one arrow per word', 'the main way'],
            value: 'O(n²·L)',
            tone: 'purple',
            icon: 'crown',
          },
          {
            title: 'Draw + walk',
            lines: ['test pairs, draw lines', 'walk each family once', 'keeps every line: O(n²)'],
            value: 'O(n²·L)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Same speed. Here we follow draw + walk.',
      },
    },
    {
      id: 'cousins',
      label: 'Cousin test',
      title: 'Are two words cousins?',
      tone: 'orange',
      body: [
        'Line the words up and count the positions where the tiles **differ**. Exactly [[green|2]] differences means one swap fixes it. 0 means the words are the same.',
        'Since all the words use the same tiles, 1 difference is impossible. And [[red|3 or more]] means one swap can never be enough — so stop counting at 3.',
      ],
      note: 'Cousins: 0 or 2 differences. Anything else: not cousins.',
      scene: {
        kind: 'array',
        headline: 'Count the positions that differ',
        rows: [
          { label: 'word 1', values: ['t', 'a', 'r', 's'] },
          { label: 'word 2', values: ['r', 'a', 't', 's'] },
        ],
        frames: [
          {
            hint: 'tars vs rats: positions 0 and 2 differ. Swap the t and r → cousins!',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 0, from: 0, to: 2, tone: 'green', label: 'swap', both: true }],
            board: [{ label: 'differ', value: '2 → cousins', tone: 'green' }],
          },
          {
            hint: 'tars vs arts: positions 0, 1, 2 all differ. At 3 we stop — not cousins.',
            fresh: true,
            values: [
              ['t', 'a', 'r', 's'],
              ['a', 'r', 't', 's'],
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'differ', value: '3 → stop', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'chains',
      label: 'Families are blobs',
      title: 'A family is everything lines join',
      tone: 'blue',
      body: [
        'Draw each word as a dot, and a [[orange|line]] between every two cousins. tars and arts are not cousins — but a line runs tars → rats and another rats → arts.',
        'So a family is simply a connected blob of dots: start anywhere and walk along lines, and everything you reach is one family.',
      ],
      note: 'Counting families = counting the separate blobs in the drawing.',
      scene: {
        ...lines,
        headline: 'Walk along lines → same family',
        frames: [
          {
            hint: 'tars, rats and arts form one blob through rats. star is a blob of its own.',
            tones: { tars: 'blue', rats: 'blue', arts: 'blue', star: 'purple' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'blue' },
              { from: 'rats', to: 'arts', tone: 'blue' },
            ],
            say: { text: 'tars and arts: family through rats', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'draw',
      label: 'Draw the lines',
      title: 'Test every pair, draw cousin lines',
      tone: 'orange',
      body: [
        'Go through every pair once, in order. Cousins? Draw a [[green|line]] — the code writes it into **both** words’ lists. Not cousins? No line.',
        'Nothing is merged yet. This part only builds the drawing.',
      ],
      note: '4 words → 6 pairs to test. The number on a pair is how many tiles differ (3+ = we stopped at 3).',
      scene: {
        ...pairs,
        headline: 'Every pair, one at a time',
        frames: [
          {
            hint: 'Start: four words, no lines yet.',
            board: [{ label: 'lines', value: '0', tone: 'green' }],
          },
          {
            hint: 'tars · rats: 2 differ → cousins. Draw a line.',
            edges: [{ from: 'tars', to: 'rats', tone: 'green' }],
            board: [
              { label: 'pair', value: 'tars · rats', tone: 'orange' },
              { label: 'differ', value: '2 → line', tone: 'green' },
              { label: 'lines', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'tars · arts: 3 differ → stop counting. No line.',
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'tars', to: 'arts', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'tars · arts', tone: 'orange' },
              { label: 'differ', value: '3 → stop', tone: 'red' },
              { label: 'lines', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'tars · star: 3 differ → no line.',
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'tars', to: 'star', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'tars · star', tone: 'orange' },
              { label: 'differ', value: '3 → stop', tone: 'red' },
              { label: 'lines', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'rats · arts: 2 differ → cousins. Draw a line.',
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
            ],
            board: [
              { label: 'pair', value: 'rats · arts', tone: 'orange' },
              { label: 'differ', value: '2 → line', tone: 'green' },
              { label: 'lines', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'rats · star: 3 differ → no line.',
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
              { from: 'rats', to: 'star', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'rats · star', tone: 'orange' },
              { label: 'differ', value: '3 → stop', tone: 'red' },
              { label: 'lines', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'arts · star: 3 differ → no line. All 6 pairs done: 2 lines drawn.',
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
              { from: 'arts', to: 'star', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'arts · star', tone: 'orange' },
              { label: 'differ', value: '3 → stop', tone: 'red' },
              { label: 'lines', value: '2', tone: 'green' },
            ],
            say: { text: 'star never got a line', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the families',
      title: 'Walk each blob with a stack',
      tone: 'green',
      body: [
        'Now go through the words in order. An unmarked word starts a [[pink|new family]]: mark it and put it on a [[yellow|stack]]. Pop the top word, follow its lines, and mark and push every word not marked yet.',
        'When the stack is empty, that whole blob is marked. Marked words are skipped later.',
      ],
      note: 'A word is marked the moment it goes on the stack, so it can never be pushed twice.',
      scene: {
        ...lines,
        headline: 'One new family per unmarked word',
        frames: [
          {
            hint: 'tars isn’t marked: a new family! Mark it and push it.',
            nodes: { tars: 'frontier' },
            tones: { tars: 'green' },
            strip: { label: 'stack', items: ['tars'] },
            board: [{ label: 'families', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Pop tars. Its line leads to rats: not marked — mark it, push it.',
            nodes: { tars: 'current', rats: 'frontier' },
            tones: { tars: 'green', rats: 'green' },
            edges: [{ from: 'tars', to: 'rats', tone: 'green', style: 'bold' }],
            strip: { label: 'stack', items: ['rats'] },
            board: [{ label: 'families', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Pop rats. tars is marked already. arts isn’t — mark it, push it.',
            nodes: { tars: 'done', rats: 'current', arts: 'frontier' },
            tones: { tars: 'green', rats: 'green', arts: 'green' },
            edges: [
              { from: 'rats', to: 'tars', tone: 'faint', style: 'dashed' },
              { from: 'rats', to: 'arts', tone: 'green', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['arts'] },
            board: [{ label: 'families', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Pop arts. Its only line goes back to rats, already marked. The stack is empty.',
            nodes: { tars: 'done', rats: 'done', arts: 'current' },
            tones: { tars: 'green', rats: 'green', arts: 'green' },
            edges: [{ from: 'arts', to: 'rats', tone: 'faint', style: 'dashed' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'families', value: '1', tone: 'pink' }],
            say: { text: 'family 1: tars, rats, arts', tone: 'green' },
          },
          {
            hint: 'Next words: rats and arts are marked — skip. star isn’t: family 2! Push it.',
            nodes: { tars: 'done', rats: 'done', arts: 'done', star: 'frontier' },
            tones: { tars: 'green', rats: 'green', arts: 'green', star: 'purple' },
            strip: { label: 'stack', items: ['star'] },
            board: [{ label: 'families', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Pop star. It has no lines, so the stack is empty at once. No words left.',
            nodes: { tars: 'done', rats: 'done', arts: 'done', star: 'done' },
            tones: { tars: 'green', rats: 'green', arts: 'green', star: 'purple' },
            strip: { label: 'stack', items: [] },
            board: [{ label: 'families', value: '2', tone: 'pink' }],
            say: { text: 'every word is marked: 2 families', tone: 'pink' },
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
        'Family one: [[green|tars, rats, arts]]. Family two: [[purple|star]], all alone. Two blobs, so [[pink|2]] families.',
      ],
      note: 'Answer: 2 — the same count the captains give.',
      scene: {
        ...lines,
        headline: 'Two families',
        frames: [
          {
            hint: '{tars, rats, arts} and {star}.',
            tones: { tars: 'green', rats: 'green', arts: 'green', star: 'purple' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
            ],
            board: [{ label: 'families', value: '2', tone: 'pink' }],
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
        'The first two loops test every pair and draw the lines into adjacency. The second half walks the blobs with a stack; groups counts the fresh starts. similarGroupPair is the cousin test.',
      ],
      note: 'n words make n × (n − 1) ÷ 2 pairs, each checked in up to L letters.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'adjacency := make([][]int, len(strs))',
            note: 'each word’s list of lines',
            tone: 'orange',
            role: 'setup',
            why: 'This way draws the whole picture first, instead of merging captains as it goes.',
          },
          {
            match: 'for left := 0; left < len(strs); left++ {',
            note: 'every first word',
            tone: 'green',
            role: 'loop',
            why: 'Pairs are tested with left < right, so each pair once.',
          },
          {
            match: 'for right := left + 1; right < len(strs); right++ {',
            note: 'every pair, once',
            tone: 'green',
            role: 'loop',
            why: '4 words make 6 pairs.',
          },
          {
            match: 'if similarGroupPair(strs[left], strs[right]) {',
            note: 'cousins? draw a line…',
            tone: 'green',
            role: 'recurse',
            why: 'tars·rats and rats·arts are cousins; the other 4 pairs are not.',
          },
          {
            match: 'adjacency[left] = append(adjacency[left], right)',
            note: '…into both words’ lists',
            tone: 'green',
            role: 'push',
            why: 'Lines go both ways, so a walk can start from either word.',
          },
          {
            match: 'adjacency[right] = append(adjacency[right], left)',
            note: 'and back the other way',
            tone: 'green',
            role: 'push',
            why: 'rats ends up with lines to tars and arts.',
          },
          {
            match: 'visited := make([]bool, len(strs))',
            note: 'words already marked',
            tone: 'blue',
            role: 'setup',
            why: 'A marked word already belongs to a counted family.',
          },
          {
            match: 'groups := 0',
            note: 'families counted',
            tone: 'pink',
            role: 'setup',
            why: 'One per blob of joined dots.',
          },
          {
            match: 'for start := range strs {',
            note: 'each word in order',
            tone: 'pink',
            role: 'loop',
            why: 'Every word gets a chance to start a family.',
          },
          {
            match: 'if visited[start] {',
            note: 'already in a family?',
            tone: 'blue',
            role: 'guard',
            why: 'rats and arts were marked during tars’s walk.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'blue',
            role: 'guard',
            why: 'Counting it again would count the family twice.',
          },
          {
            match: 'groups++',
            note: 'an unmarked word: a new family',
            tone: 'pink',
            role: 'update',
            why: 'tars starts family 1, star starts family 2.',
          },
          {
            match: 'visited[start] = true',
            note: 'mark the start',
            tone: 'blue',
            role: 'store',
            why: 'Marked as it goes on the stack.',
          },
          {
            match: 'stack := []int{start}',
            note: 'the stack of words to walk from',
            tone: 'yellow',
            role: 'setup',
            why: 'Any walk order works: only which words get reached matters.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'walk until the blob is done',
            tone: 'yellow',
            role: 'loop',
            why: 'An empty stack means the whole family is marked.',
          },
          {
            match: 'current := stack[len(stack)-1]',
            note: 'pop the top word',
            tone: 'yellow',
            role: 'pop',
            why: 'tars, then rats, then arts.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'yellow',
            role: 'pop',
            why: 'Each word is walked from once.',
          },
          {
            match: 'for _, neighbor := range adjacency[current] {',
            note: 'follow each of its lines',
            tone: 'orange',
            role: 'loop',
            why: 'From rats: tars (marked) and arts (new).',
          },
          {
            match: 'if !visited[neighbor] {',
            note: 'not marked yet?',
            tone: 'blue',
            role: 'guard',
            why: 'Marked words are already in this family.',
          },
          {
            match: 'visited[neighbor] = true',
            note: 'mark it as it goes on the stack',
            tone: 'blue',
            role: 'store',
            why: 'Never pushed twice.',
          },
          {
            match: 'stack = append(stack, neighbor)',
            note: 'walk from it later',
            tone: 'yellow',
            role: 'push',
            why: 'arts joins via rats, so tars and arts are family without being cousins.',
          },
          {
            match: 'return groups',
            note: 'one count per family',
            tone: 'pink',
            role: 'result',
            why: '2: {tars, rats, arts} and {star}.',
          },
          {
            match: 'differences := 0',
            note: 'tiles that differ',
            tone: 'orange',
            role: 'setup',
            why: 'Two words are cousins when exactly 2 positions differ.',
          },
          {
            match: 'for index := 0; index < len(first); index++ {',
            note: 'line the words up',
            tone: 'orange',
            role: 'loop',
            why: 'Same length, same tiles, position by position.',
          },
          {
            match: 'if first[index] != second[index] {',
            note: 'a tile that differs',
            tone: 'orange',
            role: 'compare',
            why: 'tars vs rats differ at t/r and r/t.',
          },
          {
            match: 'differences++',
            note: 'one more difference',
            tone: 'orange',
            role: 'update',
            why: 'tars vs arts reaches 3.',
          },
          {
            match: 'if differences > 2 {',
            note: '3 is too many: stop counting',
            tone: 'red',
            role: 'compare',
            why: 'One swap fixes at most 2 positions, so the rest can’t help.',
          },
          {
            match: 'return false',
            note: 'not cousins',
            tone: 'red',
            role: 'result',
            why: 'No line is drawn.',
          },
          {
            match: 'return differences == 0 || differences == 2',
            note: 'same word, or one swap apart',
            tone: 'green',
            role: 'result',
            why: 'Equal words are trivially family; 2 differences means one swap.',
          },
        ],
        cost: {
          time: 'every pair, tile by tile → O(n² · L)',
          space: 'a line list per word: up to n² lines → O(n²)',
        },
      },
    },
  ],
};

export default spec;
