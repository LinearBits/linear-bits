import type { GraphScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: words ["wrt", "wrf", "er", "ett", "rftt"] → "wertf" (same as the main way).
 * Clues (traced): t→f, w→e, r→t, e→r.
 * DFS (traced): the outer loop scans bytes 0..255, so present letters come as e, f, r, t, w.
 *   visit e → r → t → f; f finishes, then t, r, e (order "ftre");
 *   f, r, t already finished; visit w → e (finished) → w finishes (order "ftrew").
 *   Reverse with two ends: swap f↔w, t↔e → "wertf".
 * Loop trap demo (traced): words ["a", "b", "a"] → clues a→b, b→a; visit a → b → a is
 *   still visiting → "".
 */

const e = '';

const page: SpecCell[][] = [
  ['w', 'r', 't', e],
  ['w', 'r', 'f', e],
  ['e', 'r', e, e],
  ['e', 't', 't', e],
  ['r', 'f', 't', 't'],
];

const clues: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'w', x: 6, y: 50 },
    { id: 'e', x: 28, y: 14 },
    { id: 'r', x: 50, y: 86 },
    { id: 't', x: 72, y: 14 },
    { id: 'f', x: 94, y: 50 },
  ],
  edges: [
    { from: 't', to: 'f' },
    { from: 'w', to: 'e' },
    { from: 'r', to: 't' },
    { from: 'e', to: 'r' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-2-alien-dictionary',
  solution: {
    approachId: 'depth-first-character-order',
    label: 'Depth-first character order',
    file: 'variants/depth-first-character-order.go',
  },
  title: 'Alien Dictionary by diving (DFS)',
  kicker: 'A torn alien dictionary page: dive down the clues, then read backwards',
  steps: [
    {
      id: 'story',
      label: 'The page',
      title: 'What is the alien alphabet?',
      tone: 'teal',
      body: [
        'You find a page from an [[teal|alien dictionary]]. The words use our letters, but they are sorted in the aliens’ own alphabet order.',
        'The page says: **wrt, wrf, er, ett, rftt**. Work out an order of the letters that makes this list sorted.',
      ],
      note: 'If no order works (the page contradicts itself), the answer is an empty string "".',
      scene: {
        kind: 'story',
        headline: 'The words are sorted — but how?',
        props: [
          { icon: 'book', label: 'Dictionary page', sub: 'five sorted words', tone: 'teal' },
          { icon: 'letters', label: 'Five letters', sub: 'w r t f e', tone: 'orange' },
          { icon: 'magnifier', label: 'Their order?', sub: 'rebuild it', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: dive down the clues, then read backwards.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Peel from the front, or the back?',
      tone: 'pink',
      body: [
        'Both ways read clues from neighbouring words and draw them as arrows “a comes before b”.',
        'The main way counts the arrows pointing **into** each letter and writes free letters first, from a queue (Kahn’s method). This way dives along the arrows [[orange|depth-first]]: a letter is finished only once everything after it is finished, so the **last** letter finishes first.',
        'Write letters down as they finish, then read the list backwards. Each letter is visited once; to find its arrows, this code checks all 256 byte slots.',
      ],
      note: 'A dive also spots a loop on its own: it bumps into a letter still on its path.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to order the letters',
        cards: [
          {
            title: 'Kahn’s queue',
            lines: ['count arrows pointing in', 'free letters go first', 'writes first → last'],
            value: 'queue',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'Dive (DFS)',
            lines: ['follow arrows to the end', 'finished letters go down', 'writes last → first'],
            value: 'reverse',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the dive.',
      },
    },
    {
      id: 'clues',
      label: 'Read the clues',
      title: 'Neighbouring words leave clues',
      tone: 'orange',
      body: [
        'Same first job as the main way. Compare each word with the next, letter by letter. At the [[orange|first letter that differs]], the upper word’s letter comes earlier in the alphabet.',
        'Letters after that first difference tell us **nothing** — just like “cat” comes before “dog” no matter what follows.',
      ],
      note: 'Four pairs of neighbours → at most four clues.',
      scene: {
        kind: 'grid',
        headline: 'First difference between neighbours',
        rowLabels: ['1', '2', '3', '4', '5'],
        cells: page,
        frames: [
          {
            hint: 'wrt vs wrf: w and r match, then t vs f. So t comes before f.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'faint', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'orange' }],
            board: [{ label: 'clue 1', value: 't → f', tone: 'orange' }],
          },
          {
            hint: 'wrf vs er: they differ right away. So w comes before e.',
            marks: [
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 0], to: [2, 0], tone: 'orange' }],
            board: [
              { label: 'clue 1', value: 't → f', tone: 'orange' },
              { label: 'clue 2', value: 'w → e', tone: 'orange' },
            ],
          },
          {
            hint: 'er vs ett: e matches, then r vs t. So r comes before t.',
            marks: [
              { r: 2, c: 0, r2: 3, tone: 'faint', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 3, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 1], to: [3, 1], tone: 'orange' }],
            board: [
              { label: 'clue 1', value: 't → f', tone: 'orange' },
              { label: 'clue 2', value: 'w → e', tone: 'orange' },
              { label: 'clue 3', value: 'r → t', tone: 'orange' },
            ],
          },
          {
            hint: 'ett vs rftt: e vs r at once. So e comes before r. The rest is ignored.',
            marks: [
              { r: 3, c: 0, tone: 'orange', style: 'ring' },
              { r: 4, c: 0, tone: 'orange', style: 'ring' },
              { r: 3, c: 1, c2: 2, tone: 'faint', style: 'cross' },
              { r: 4, c: 1, c2: 3, tone: 'faint', style: 'cross' },
            ],
            arrows: [{ from: [3, 0], to: [4, 0], tone: 'orange' }],
            board: [
              { label: 'clue 1', value: 't → f', tone: 'orange' },
              { label: 'clue 2', value: 'w → e', tone: 'orange' },
              { label: 'clue 3', value: 'r → t', tone: 'orange' },
              { label: 'clue 4', value: 'e → r', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'states',
      label: 'Three states',
      title: 'Every letter has a state',
      tone: 'purple',
      body: [
        'To visit a letter, mark it [[orange|visiting]], visit every letter its arrows point to, then mark it [[green|finished]] and write it down.',
        'Bumping into a **finished** letter is fine — skip it. Bumping into a **visiting** letter means you walked in a circle: a loop, so no alphabet exists.',
      ],
      note: 'The code keeps the states in state[…]: 0, 1 or 2 for each of the 256 byte values.',
      scene: {
        kind: 'cards',
        headline: 'state[letter] in the code',
        cards: [
          {
            title: 'Unseen',
            lines: ['not visited yet', 'go visit it'],
            value: '0',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Visiting',
            lines: ['on my path now', 'meet it? a loop!'],
            value: '1',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'Finished',
            lines: ['all after it done', 'meet it? skip'],
            value: '2',
            tone: 'green',
            icon: 'flag',
          },
        ],
        footer: 'A letter is written down the moment it becomes finished.',
      },
    },
    {
      id: 'dive',
      label: 'The dive',
      title: 'Dive down the arrows',
      tone: 'green',
      body: [
        'The outer loop tries the letters in a, b, c… order: e, f, r, t, w. The [[yellow|stack]] holds the letters still visiting — the path of the dive.',
        'Tags show the order letters finish in: #1 finishes first.',
      ],
      note: 'The first letter to finish, f, points nowhere: nothing has to come after it.',
      scene: {
        ...clues,
        headline: 'Orange: visiting · green: finished',
        frames: [
          {
            hint: 'The outer loop starts at e: unseen, so mark it visiting.',
            nodes: { e: 'current' },
            tones: { e: 'orange' },
            strip: { label: 'stack', items: ['e'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 'e → r: r is unseen, so dive in. r is visiting too.',
            nodes: { e: 'visited', r: 'current' },
            tones: { e: 'orange', r: 'orange' },
            edges: [{ from: 'e', to: 'r', tone: 'orange' }],
            strip: { label: 'stack', items: ['e', 'r'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 'r → t: dive again.',
            nodes: { e: 'visited', r: 'visited', t: 'current' },
            tones: { e: 'orange', r: 'orange', t: 'orange' },
            edges: [
              { from: 'e', to: 'r', tone: 'orange' },
              { from: 'r', to: 't', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['e', 'r', 't'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 't → f: dive again. The path is now e, r, t, f.',
            nodes: { e: 'visited', r: 'visited', t: 'visited', f: 'current' },
            tones: { e: 'orange', r: 'orange', t: 'orange', f: 'orange' },
            edges: [
              { from: 'e', to: 'r', tone: 'orange' },
              { from: 'r', to: 't', tone: 'orange' },
              { from: 't', to: 'f', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['e', 'r', 't', 'f'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 'f has no arrows out. f is finished — it is written down first.',
            nodes: { e: 'visited', r: 'visited', t: 'visited', f: 'done' },
            tones: { e: 'orange', r: 'orange', t: 'orange', f: 'green' },
            tags: { f: '#1' },
            edges: [
              { from: 'e', to: 'r', tone: 'orange' },
              { from: 'r', to: 't', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['e', 'r', 't'] },
            board: [{ label: 'finished', value: 'f', tone: 'green' }],
          },
          {
            hint: 'Back in t: its only arrow is done. t is finished.',
            nodes: { e: 'visited', r: 'visited', t: 'done', f: 'done' },
            tones: { e: 'orange', r: 'orange', t: 'green', f: 'green' },
            tags: { f: '#1', t: '#2' },
            edges: [{ from: 'e', to: 'r', tone: 'orange' }],
            strip: { label: 'stack', items: ['e', 'r'] },
            board: [{ label: 'finished', value: 'f t', tone: 'green' }],
          },
          {
            hint: 'Back in r: finished.',
            nodes: { e: 'visited', r: 'done', t: 'done', f: 'done' },
            tones: { e: 'orange', r: 'green', t: 'green', f: 'green' },
            tags: { f: '#1', t: '#2', r: '#3' },
            strip: { label: 'stack', items: ['e'] },
            board: [{ label: 'finished', value: 'f t r', tone: 'green' }],
          },
          {
            hint: 'Back in e: finished. The first dive is over and the stack is empty.',
            nodes: { e: 'done', r: 'done', t: 'done', f: 'done' },
            tones: { e: 'green', r: 'green', t: 'green', f: 'green' },
            tags: { f: '#1', t: '#2', r: '#3', e: '#4' },
            strip: { label: 'stack', items: [] },
            board: [{ label: 'finished', value: 'f t r e', tone: 'green' }],
          },
          {
            hint: 'The outer loop moves on: f, r and t are already finished, so each is skipped.',
            nodes: { e: 'done', r: 'done', t: 'done', f: 'done' },
            tones: { e: 'green', r: 'green', t: 'green', f: 'green' },
            tags: { f: '#1', t: '#2', r: '#3', e: '#4' },
            strip: { label: 'stack', items: [] },
            board: [{ label: 'finished', value: 'f t r e', tone: 'green' }],
          },
          {
            hint: 'w is unseen: visiting. Its arrow w → e hits a finished letter: skip.',
            nodes: { e: 'done', r: 'done', t: 'done', f: 'done', w: 'current' },
            tones: { e: 'green', r: 'green', t: 'green', f: 'green', w: 'orange' },
            tags: { f: '#1', t: '#2', r: '#3', e: '#4' },
            edges: [{ from: 'w', to: 'e', tone: 'green', style: 'dashed' }],
            strip: { label: 'stack', items: ['w'] },
            board: [{ label: 'finished', value: 'f t r e', tone: 'green' }],
          },
          {
            hint: 'w is finished, last of all. Every letter is finished.',
            nodes: { e: 'done', r: 'done', t: 'done', f: 'done', w: 'done' },
            tones: { e: 'green', r: 'green', t: 'green', f: 'green', w: 'green' },
            tags: { f: '#1', t: '#2', r: '#3', e: '#4', w: '#5' },
            strip: { label: 'stack', items: [] },
            board: [{ label: 'finished', value: 'f t r e w', tone: 'green' }],
            say: { text: 'Finish order is the alphabet backwards.', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'reverse',
      label: 'Read backwards',
      title: 'Flip the finish list',
      tone: 'blue',
      body: [
        'The finish list has the last letter first. Flip it with two hands: [[blue|left]] at the front, [[orange|right]] at the back. Swap, step both inwards, and stop when they meet.',
      ],
      note: 'Five letters need just two swaps — the middle one stays put.',
      scene: {
        kind: 'array',
        headline: 'order, flipped in place',
        rows: [{ label: 'order', values: ['f', 't', 'r', 'e', 'w'] }],
        frames: [
          {
            hint: 'Finished order: f, t, r, e, w. left starts at the front, right at the back.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap the two ends: f ↔ w.',
            values: [['w', 't', 'r', 'e', 'f']],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 4, tone: 'purple', both: true }],
          },
          {
            hint: 'Step inwards and swap again: t ↔ e.',
            values: [['w', 'e', 'r', 't', 'f']],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 3, tone: 'purple', both: true }],
          },
          {
            hint: 'left and right meet at r: stop. The list now reads w, e, r, t, f.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '"wertf"', tone: 'pink' }],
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
        'The alien alphabet is [[pink|w, e, r, t, f]]. Check it: wrt < wrf (t before f), wrf < er (w before e), er < ett (r before t), ett < rftt (e before r). Sorted!',
      ],
      note: 'Answer: "wertf" — the same as the main way.',
      scene: {
        ...clues,
        headline: 'w → e → r → t → f',
        frames: [
          {
            hint: 'Following the arrows spells the alphabet: w, e, r, t, f.',
            nodes: { w: 'done', e: 'done', r: 'done', t: 'done', f: 'done' },
            tones: { w: 'pink', e: 'pink', r: 'pink', t: 'pink', f: 'pink' },
            edges: [
              { from: 'w', to: 'e', tone: 'pink' },
              { from: 'e', to: 'r', tone: 'pink' },
              { from: 'r', to: 't', tone: 'pink' },
              { from: 't', to: 'f', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '"wertf"', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'loop-trap',
      label: 'The loop trap',
      title: 'A dive that walks in a circle',
      tone: 'red',
      body: [
        'A bad page: **a, b, a**. It says a comes before b, and also b before a. The dive from a reaches b, and b’s arrow leads straight back to a — which is still [[orange|visiting]]. That is a loop: return [[red|""]].',
        'The other trap is checked before any diving: a longer word listed before its own start, like “abc” before “ab”.',
      ],
      note: 'Every visit that fails passes the false back up, so the whole search stops at once.',
      scene: {
        kind: 'graph',
        directed: true,
        headline: 'Page: a, b, a',
        nodes: [
          { id: 'a', x: 20, y: 50 },
          { id: 'b', x: 80, y: 50 },
        ],
        edges: [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'a' },
        ],
        frames: [
          {
            hint: 'Two clues from the bad page: a → b (a vs b) and b → a (b vs a).',
          },
          {
            hint: 'Visit a: mark it visiting.',
            nodes: { a: 'current' },
            tones: { a: 'orange' },
            strip: { label: 'stack', items: ['a'] },
          },
          {
            hint: 'a → b: b is unseen, so dive in. b is visiting too.',
            nodes: { a: 'visited', b: 'current' },
            tones: { a: 'orange', b: 'orange' },
            edges: [{ from: 'a', to: 'b', tone: 'orange' }],
            strip: { label: 'stack', items: ['a', 'b'] },
          },
          {
            hint: 'b → a: a is still visiting — it’s on our own path. A loop! The answer is "".',
            nodes: { a: 'visited', b: 'current' },
            tones: { a: 'red', b: 'orange' },
            edges: [
              { from: 'a', to: 'b', tone: 'orange' },
              { from: 'b', to: 'a', tone: 'red', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['a', 'b'] },
            board: [{ label: 'answer', value: '""', tone: 'red' }],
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
        'present and adjacency hold the letters and arrows; state holds 0, 1 or 2. visit is the dive, order is the finish list, and the last loop flips it.',
      ],
      note: 'Letters are bytes, so the code keeps arrays of 256 slots, and loops over 0–255 keep a, b, c… order.',
      scene: {
        kind: 'code',
        code: 'func alienOrder(words []string) string {\n\tpresent := [256]bool{}\n\tadjacency := [256]map[byte]bool{}\n\tfor _, word := range words {\n\t\tfor index := 0; index < len(word); index++ {\n\t\t\tpresent[word[index]] = true\n\t\t\tif adjacency[word[index]] == nil {\n\t\t\t\tadjacency[word[index]] = make(map[byte]bool)\n\t\t\t}\n\t\t}\n\t}\n\tfor index := 0; index+1 < len(words); index++ {\n\t\tfirst, second := words[index], words[index+1]\n\t\tif len(first) > len(second) && first[:len(second)] == second {\n\t\t\treturn ""\n\t\t}\n\t\tfor character := 0; character < len(first) && character < len(second); character++ {\n\t\t\tif first[character] != second[character] {\n\t\t\t\tadjacency[first[character]][second[character]] = true\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\tstate := [256]int{}\n\torder := make([]byte, 0)\n\tvar visit func(byte) bool\n\tvisit = func(character byte) bool {\n\t\tif state[character] == 1 {\n\t\t\treturn false\n\t\t}\n\t\tif state[character] == 2 {\n\t\t\treturn true\n\t\t}\n\t\tstate[character] = 1\n\t\tfor next := 0; next < 256; next++ {\n\t\t\tif adjacency[character][byte(next)] && !visit(byte(next)) {\n\t\t\t\treturn false\n\t\t\t}\n\t\t}\n\t\tstate[character] = 2\n\t\torder = append(order, character)\n\t\treturn true\n\t}\n\tfor character := 0; character < 256; character++ {\n\t\tif present[character] && !visit(byte(character)) {\n\t\t\treturn ""\n\t\t}\n\t}\n\tfor left, right := 0, len(order)-1; left < right; left, right = left+1, right-1 {\n\t\torder[left], order[right] = order[right], order[left]\n\t}\n\treturn string(order)\n}\n',
        notes: [
          {
            match: 'present := [256]bool{}',
            note: 'which letters are on the page',
            tone: 'blue',
            role: 'setup',
            why: 'One slot per byte value: the outer dive loop only starts from letters that really appear.',
          },
          {
            match: 'adjacency := [256]map[byte]bool{}',
            note: 'arrows out of each letter',
            tone: 'blue',
            role: 'setup',
            why: 'A set per letter, so the same clue found twice is one arrow, not two.',
          },
          {
            match: 'for _, word := range words {',
            note: 'every word on the page',
            tone: 'blue',
            role: 'loop',
            why: 'First collect the letters, before reading any clues.',
          },
          {
            match: 'for index := 0; index < len(word); index++ {',
            note: 'every letter in the word',
            tone: 'blue',
            role: 'loop',
            why: 'w, r, t, f and e all appear.',
          },
          {
            match: 'present[word[index]] = true',
            note: 'this letter is on the page',
            tone: 'blue',
            role: 'store',
            why: 'Letters with no clues still belong in the alphabet.',
          },
          {
            match: 'if adjacency[word[index]] == nil {',
            note: 'no arrow list yet?',
            tone: 'blue',
            role: 'guard',
            why: 'A nil map can’t be written to in Go.',
          },
          {
            match: 'adjacency[word[index]] = make(map[byte]bool)',
            note: 'an empty arrow list for it',
            tone: 'blue',
            role: 'setup',
            why: 'Ready for clues to add arrows.',
          },
          {
            match: 'for index := 0; index+1 < len(words); index++ {',
            note: 'each pair of neighbouring words',
            tone: 'orange',
            role: 'loop',
            why: 'Only neighbours are compared: wrt–wrf, wrf–er, er–ett, ett–rftt.',
          },
          {
            match: 'first, second := words[index], words[index+1]',
            note: 'upper word and lower word',
            tone: 'orange',
            role: 'setup',
            why: 'The upper word must come first in the alien order.',
          },
          {
            match: 'if len(first) > len(second) && first[:len(second)] == second {',
            note: 'prefix trap: impossible',
            tone: 'red',
            role: 'guard',
            why: 'A longer word can’t come before its own prefix, so no alphabet could sort this page.',
          },
          {
            match: 'return ""',
            note: 'no alphabet works',
            tone: 'red',
            role: 'result',
            why: 'Caught before any diving starts.',
          },
          {
            match:
              'for character := 0; character < len(first) && character < len(second); character++ {',
            note: 'walk both words side by side',
            tone: 'orange',
            role: 'loop',
            why: 'Stops at the shorter word’s end.',
          },
          {
            match: 'if first[character] != second[character] {',
            note: 'first different letter = a clue',
            tone: 'orange',
            role: 'compare',
            why: 'wrt vs wrf first differ at t and f, so t comes before f.',
          },
          {
            match: 'adjacency[first[character]][second[character]] = true',
            note: 'arrow: upper letter → lower letter',
            tone: 'orange',
            role: 'store',
            why: 'The clues are t→f, w→e, r→t, e→r.',
          },
          {
            match: 'break',
            note: 'later letters tell us nothing',
            tone: 'orange',
            role: 'guard',
            why: 'Like “cat” before “dog”: once the first letters differ, the rest are free.',
          },
          {
            match: 'state := [256]int{}',
            note: '0 unseen · 1 visiting · 2 finished',
            tone: 'purple',
            role: 'setup',
            why: 'Visiting is what spots a loop; no in-arrow counts are needed, unlike the main way’s queue.',
          },
          {
            match: 'order := make([]byte, 0)',
            note: 'the finish list',
            tone: 'green',
            role: 'setup',
            why: 'Letters land here as they finish, last letter first.',
          },
          {
            match: 'var visit func(byte) bool',
            note: 'the dive, declared first',
            tone: 'purple',
            role: 'setup',
            why: 'So visit can call itself.',
          },
          {
            match: 'visit = func(character byte) bool {',
            note: 'dive from one letter',
            tone: 'purple',
            role: 'setup',
            why: 'Recursion keeps the dive path on the call stack: e → r → t → f.',
          },
          {
            match: 'if state[character] == 1 {',
            note: 'still on our path? a loop!',
            tone: 'red',
            role: 'guard',
            why: 'On page a, b, a the dive a → b leads back to a, still visiting.',
          },
          {
            match: 'return false',
            note: 'report the loop',
            tone: 'red',
            role: 'result',
            why: 'Every open dive gives up.',
          },
          {
            match: 'if state[character] == 2 {',
            note: 'already finished: skip',
            tone: 'green',
            role: 'guard',
            why: 'When the dive from w reaches e, e is finished, so nothing is redone.',
          },
          {
            match: 'return true',
            note: 'fine: its tail is done',
            tone: 'green',
            role: 'result',
            why: 'A finished letter is already on the list.',
          },
          {
            match: 'state[character] = 1',
            note: 'now on the path: visiting',
            tone: 'orange',
            role: 'update',
            why: 'Marked before following arrows, so a loop back is caught.',
          },
          {
            match: 'for next := 0; next < 256; next++ {',
            note: 'check every possible arrow',
            tone: 'orange',
            role: 'loop',
            why: '256 tries per letter, but it keeps the arrow order fixed: a, b, c…',
          },
          {
            match: 'if adjacency[character][byte(next)] && !visit(byte(next)) {',
            note: 'dive along each arrow',
            tone: 'orange',
            role: 'recurse',
            why: 'Everything a letter points to must finish before it does.',
          },
          {
            match: 'return false',
            note: 'a loop below: give up',
            tone: 'red',
            role: 'result',
            why: 'One loop anywhere means no alphabet.',
          },
          {
            match: 'state[character] = 2',
            note: 'everything after it is done',
            tone: 'green',
            role: 'update',
            why: 'Leaving the path: a later dive that meets it knows it’s safe.',
          },
          {
            match: 'order = append(order, character)',
            note: 'write it down as it finishes',
            tone: 'green',
            role: 'push',
            why: 'f finishes first, then t, r, e, w: “ftrew”.',
          },
          {
            match: 'return true',
            note: 'this dive came back clean',
            tone: 'green',
            role: 'result',
            why: 'No loop below this letter.',
          },
          {
            match: 'for character := 0; character < 256; character++ {',
            note: 'try letters in a, b, c… order',
            tone: 'purple',
            role: 'loop',
            why: 'So present letters come as e, f, r, t, w; one dive from e does most of the work.',
          },
          {
            match: 'if present[character] && !visit(byte(character)) {',
            note: 'start a dive from every letter',
            tone: 'purple',
            role: 'recurse',
            why: 'Finished letters return at once; only w starts a second real dive.',
          },
          {
            match: 'return ""',
            note: 'a loop: no alphabet',
            tone: 'red',
            role: 'result',
            why: 'Contradicting clues make any order impossible.',
          },
          {
            match:
              'for left, right := 0, len(order)-1; left < right; left, right = left+1, right-1 {',
            note: 'two hands walk to the middle',
            tone: 'blue',
            role: 'loop',
            why: 'The finish list is backwards, so it must be flipped.',
          },
          {
            match: 'order[left], order[right] = order[right], order[left]',
            note: 'flip: swap the two ends',
            tone: 'blue',
            role: 'move',
            why: 'Swap f↔w, then t↔e: “ftrew” becomes “wertf”.',
          },
          {
            match: 'return string(order)',
            note: 'wertf',
            tone: 'pink',
            role: 'result',
            why: 'The same alphabet the main way finds, by diving instead of peeling.',
          },
        ],
        cost: {
          time: 'read words once; each letter scans 256 slots → O(W + 256·C)',
          space: 'arrow lists and a state per letter → O(C + E)',
        },
      },
    },
  ],
};

export default spec;
