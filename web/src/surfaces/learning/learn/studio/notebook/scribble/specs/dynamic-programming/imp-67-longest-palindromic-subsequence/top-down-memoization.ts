import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "BBBAB" → 4 ("BBBB"). Calls in Go order:
 *   (0,4) B=B → 2 + (1,3)
 *     (1,3) B≠A → max((2,3), (1,2))
 *       (2,3) B≠A → max((3,3)=1, (2,2)=1) = 1   memo (2,3)=1
 *       (1,2) B=B → 2 + (2,1)=0 = 2             memo (1,2)=2
 *     memo (1,3)=2
 *   memo (0,4)=4
 * 7 calls, 4 memo entries, no memo hits on this string. The cost step uses
 * 40 all-different beads, where pieces repeat: 1,561 calls with the memo,
 * 2^40 − 1 ≈ 1.1 trillion without it (both counted by running the code).
 */

const empty = '';

const beads = ['B', 'B', 'B', 'A', 'B'];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0 B', '1 B', '2 B', '3 A', '4 B'],
  colLabels: ['0 B', '1 B', '2 B', '3 A', '4 B'],
};

const memo = [
  [empty, empty, empty, empty, 4],
  [empty, empty, 2, 2, empty],
  [empty, empty, empty, 1, empty],
  [empty, empty, empty, empty, empty],
  [empty, empty, empty, empty, empty],
];

const spec: ScribbleSpec = {
  itemId: 'imp-67-longest-palindromic-subsequence',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Palindrome subsequence, top-down',
  kicker: 'Ask about the whole bead string, and write down every answer you work out',
  steps: [
    {
      id: 'story',
      label: 'The beads',
      title: 'The best mirror bracelet',
      tone: 'teal',
      body: [
        'Your cousin threaded five beads on a string: [[blue|blue, blue, blue]], [[orange|amber]], [[blue|blue]]. Write them as **B B B A B**.',
        'You may pull beads off, but never change their order. What is the longest pattern you can keep that reads the **same from both ends**?',
      ],
      note: 'A pattern that reads the same both ways is a **palindrome**. The kept beads don’t have to be next to each other.',
      scene: {
        kind: 'story',
        headline: 'Longest mirror pattern you can keep?',
        props: [
          { icon: 'gem', label: 'Five beads', sub: 'B B B A B', tone: 'blue' },
          { icon: 'puzzle', label: 'Pull some off', sub: 'never reorder', tone: 'orange' },
          { icon: 'crown', label: 'Mirror pattern', sub: 'same both ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start from the whole string, ask smaller ones.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill the table, or ask from the top?',
      tone: 'pink',
      body: [
        'The main way fills a table of pieces **bottom-up**: every piece of 2 beads, then 3, then 4, until the whole string.',
        'This way starts at the [[pink|whole string]] and asks only the smaller pieces it needs. Each answer goes in a [[purple|memo]] so no piece is ever worked out twice.',
      ],
      note: 'Same rule, same O(n²) worst case. Top-down skips pieces nobody asks about, but each call and memo lookup costs a little more.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to use the same rule',
        cards: [
          {
            title: 'Fill the table',
            lines: ['short pieces first', 'every box, in order', 'the main way'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Ask from the top',
            lines: ['start with the whole string', 'ask only what it needs', 'save each answer'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the top-down questions.',
      },
    },
    {
      id: 'ask-smaller',
      label: 'Ask a smaller piece',
      title: 'Every piece asks a smaller piece',
      tone: 'orange',
      body: [
        'Ask about any piece, from bead i to bead j. If the two **end beads match**, its answer is [[green|inside + 2]] — so first ask about the inside.',
        'If they don’t match, ask about the piece without its [[blue|left end]] and without its [[orange|right end]], and keep the better.',
      ],
      note: 'Before working on a piece, look in the memo. After working it out, write it in.',
      scene: {
        kind: 'array',
        headline: 'A question turns into smaller questions',
        rows: [{ values: beads }],
        frames: [
          {
            hint: 'Piece 0–4, the whole string: both ends are B. Its answer is (best of 1–3) + 2.',
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'ends', value: 'B = B', tone: 'green' },
              { label: 'asks', value: '1–3, then + 2', tone: 'green' },
            ],
          },
          {
            hint: 'Piece 1–3 is B B A: B ≠ A. It asks 2–3 (drop left) and 1–2 (drop right).',
            marks: [
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'ends', value: 'B ≠ A', tone: 'red' },
              { label: 'drop left', value: 'ask 2–3', tone: 'blue' },
              { label: 'drop right', value: 'ask 1–2', tone: 'orange' },
            ],
            say: { text: 'keep the better of the two', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Follow the questions',
      title: 'Questions go down, answers come up',
      tone: 'green',
      body: [
        'Each question waits on the [[purple|stack]] until its smaller questions come back. A single bead answers [[green|1]] at once, an empty piece [[green|0]].',
        'Every finished piece is written in the memo on its way back up.',
      ],
      note: '[[green|green]] = inside of matching ends · [[blue|blue]] = drop left · [[orange|orange]] = drop right',
      scene: {
        kind: 'graph',
        headline: 'Pieces asked, first bead – last bead',
        directed: true,
        nodes: [
          { id: '0-4', x: 50, y: 6 },
          { id: '1-3', x: 50, y: 30 },
          { id: '2-3', x: 25, y: 56 },
          { id: '1-2', x: 75, y: 56 },
          { id: '3-3', x: 10, y: 84 },
          { id: '2-2', x: 40, y: 84 },
          { id: '2-1', x: 75, y: 84 },
        ],
        edges: [
          { from: '0-4', to: '1-3', weight: '+2' },
          { from: '1-3', to: '2-3' },
          { from: '1-3', to: '1-2' },
          { from: '2-3', to: '3-3' },
          { from: '2-3', to: '2-2' },
          { from: '1-2', to: '2-1', weight: '+2' },
        ],
        frames: [
          {
            hint: 'Ask the whole string, 0–4. Its ends match, so it needs the inside, 1–3.',
            nodes: { '0-4': 'current', '1-3': 'frontier' },
            hide: ['2-3', '1-2', '3-3', '2-2', '2-1'],
            edges: [{ from: '0-4', to: '1-3', tone: 'green', style: 'bold' }],
            strip: { label: 'stack', items: ['0-4'] },
            board: [{ label: 'memo', value: 'empty', tone: 'purple' }],
          },
          {
            hint: '1–3 is B B A: no match. It asks 2–3 first, then 1–2.',
            nodes: { '0-4': 'visited', '1-3': 'current', '2-3': 'frontier', '1-2': 'frontier' },
            hide: ['3-3', '2-2', '2-1'],
            edges: [
              { from: '0-4', to: '1-3', tone: 'green' },
              { from: '1-3', to: '2-3', tone: 'blue', style: 'bold' },
              { from: '1-3', to: '1-2', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['0-4', '1-3'] },
            board: [{ label: 'memo', value: 'empty', tone: 'purple' }],
          },
          {
            hint: '2–3 is B A: no match. Drop left → 3–3 and drop right → 2–2: one bead each, 1.',
            nodes: {
              '0-4': 'visited',
              '1-3': 'visited',
              '2-3': 'current',
              '1-2': 'frontier',
              '3-3': 'done',
              '2-2': 'done',
            },
            tags: { '3-3': '1', '2-2': '1' },
            hide: ['2-1'],
            edges: [
              { from: '0-4', to: '1-3', tone: 'green' },
              { from: '1-3', to: '2-3', tone: 'blue' },
              { from: '1-3', to: '1-2', tone: 'orange' },
              { from: '2-3', to: '3-3', tone: 'blue', style: 'bold' },
              { from: '2-3', to: '2-2', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['0-4', '1-3', '2-3'] },
            board: [{ label: 'memo', value: 'empty', tone: 'purple' }],
          },
          {
            hint: '2–3 = max(1, 1) = 1. Write it in the memo and hand it back to 1–3.',
            nodes: {
              '0-4': 'visited',
              '1-3': 'current',
              '2-3': 'done',
              '1-2': 'frontier',
              '3-3': 'done',
              '2-2': 'done',
            },
            tags: { '2-3': '= 1', '3-3': '1', '2-2': '1' },
            hide: ['2-1'],
            edges: [
              { from: '0-4', to: '1-3', tone: 'green' },
              { from: '1-3', to: '2-3', tone: 'blue', style: 'bold' },
              { from: '1-3', to: '1-2', tone: 'orange' },
              { from: '2-3', to: '3-3', tone: 'faint' },
              { from: '2-3', to: '2-2', tone: 'faint' },
            ],
            strip: { label: 'stack', items: ['0-4', '1-3'] },
            board: [{ label: 'memo', value: '2–3 = 1', tone: 'purple' }],
          },
          {
            hint: 'Now 1–2, B B: the ends match. Its inside 2–1 starts after it ends — empty, 0.',
            nodes: {
              '0-4': 'visited',
              '1-3': 'visited',
              '2-3': 'done',
              '1-2': 'current',
              '3-3': 'done',
              '2-2': 'done',
              '2-1': 'done',
            },
            tags: { '2-3': '= 1', '3-3': '1', '2-2': '1', '2-1': '0' },
            edges: [
              { from: '0-4', to: '1-3', tone: 'green' },
              { from: '1-3', to: '2-3', tone: 'blue' },
              { from: '1-3', to: '1-2', tone: 'orange' },
              { from: '2-3', to: '3-3', tone: 'faint' },
              { from: '2-3', to: '2-2', tone: 'faint' },
              { from: '1-2', to: '2-1', tone: 'green', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['0-4', '1-3', '1-2'] },
            board: [{ label: 'memo', value: '2–3 = 1', tone: 'purple' }],
          },
          {
            hint: '1–2 = 0 + 2 = 2. Into the memo, and back to 1–3.',
            nodes: {
              '0-4': 'visited',
              '1-3': 'current',
              '2-3': 'done',
              '1-2': 'done',
              '3-3': 'done',
              '2-2': 'done',
              '2-1': 'done',
            },
            tags: { '2-3': '= 1', '1-2': '= 2', '3-3': '1', '2-2': '1', '2-1': '0' },
            edges: [
              { from: '0-4', to: '1-3', tone: 'green' },
              { from: '1-3', to: '2-3', tone: 'blue' },
              { from: '1-3', to: '1-2', tone: 'orange', style: 'bold' },
              { from: '2-3', to: '3-3', tone: 'faint' },
              { from: '2-3', to: '2-2', tone: 'faint' },
              { from: '1-2', to: '2-1', tone: 'faint' },
            ],
            strip: { label: 'stack', items: ['0-4', '1-3'] },
            board: [{ label: 'memo', value: '2–3 = 1, 1–2 = 2', tone: 'purple' }],
          },
          {
            hint: '1–3 = max(drop left 1, drop right 2) = 2. Into the memo, back to 0–4.',
            nodes: {
              '0-4': 'current',
              '1-3': 'done',
              '2-3': 'done',
              '1-2': 'done',
              '3-3': 'done',
              '2-2': 'done',
              '2-1': 'done',
            },
            tags: {
              '1-3': '= 2',
              '2-3': '= 1',
              '1-2': '= 2',
              '3-3': '1',
              '2-2': '1',
              '2-1': '0',
            },
            edges: [
              { from: '0-4', to: '1-3', tone: 'green', style: 'bold' },
              { from: '1-3', to: '2-3', tone: 'faint' },
              { from: '1-3', to: '1-2', tone: 'orange', style: 'bold' },
              { from: '2-3', to: '3-3', tone: 'faint' },
              { from: '2-3', to: '2-2', tone: 'faint' },
              { from: '1-2', to: '2-1', tone: 'faint' },
            ],
            strip: { label: 'stack', items: ['0-4'] },
            board: [{ label: 'memo', value: '3 pieces saved', tone: 'purple' }],
          },
          {
            hint: '0–4 = 2 + 2 = 4. Into the memo — and that is the answer for the whole string.',
            nodes: {
              '0-4': 'done',
              '1-3': 'done',
              '2-3': 'done',
              '1-2': 'done',
              '3-3': 'done',
              '2-2': 'done',
              '2-1': 'done',
            },
            tags: {
              '0-4': '= 4',
              '1-3': '= 2',
              '2-3': '= 1',
              '1-2': '= 2',
              '3-3': '1',
              '2-2': '1',
              '2-1': '0',
            },
            edges: [
              { from: '0-4', to: '1-3', tone: 'pink', style: 'bold' },
              { from: '1-3', to: '2-3', tone: 'faint' },
              { from: '1-3', to: '1-2', tone: 'pink', style: 'bold' },
              { from: '2-3', to: '3-3', tone: 'faint' },
              { from: '2-3', to: '2-2', tone: 'faint' },
              { from: '1-2', to: '2-1', tone: 'pink', style: 'bold' },
            ],
            board: [
              { label: 'memo', value: '4 pieces saved', tone: 'purple' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
            say: { text: '7 questions asked, none of them twice', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'memo',
      label: 'What the memo holds',
      title: 'Only the pieces that were asked',
      tone: 'purple',
      body: [
        'Lay the memo out like the main way’s table: row = first bead, column = last bead. Top-down wrote just [[purple|4 boxes]].',
        'The main way fills all 10 boxes for pieces of 2 or more beads. Six of them never mattered for this string.',
      ],
      note: 'One bead (1) and an empty piece (0) are answered on the spot, so they never go in the memo.',
      scene: {
        kind: 'grid',
        headline: 'Row = first bead, column = last bead',
        ...labels,
        cells: memo,
        frames: [
          {
            hint: 'The memo after the walk: 2–3 = 1, 1–2 = 2, 1–3 = 2 and 0–4 = 4.',
            marks: [
              { r: 2, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'written', value: '4 boxes', tone: 'purple' }],
          },
          {
            hint: 'These six pieces were never asked: 0–1, 0–2, 0–3, 1–4, 2–4 and 3–4.',
            marks: [
              { r: 2, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 1, c2: 3, tone: 'faint', style: 'cross' },
              { r: 1, c: 4, r2: 3, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'written', value: '4 boxes', tone: 'purple' },
              { label: 'never asked', value: '6 boxes' },
            ],
            say: { text: 'the main way fills all 10', tone: 'blue' },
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
        'The whole string 0–4 came back as [[pink|4]]. The two outer B’s matched and wrapped the best of B B A, which was B B.',
        'So keep beads 0, 1, 2 and 4, and pull off the amber bead: **B B B B**.',
      ],
      note: 'Answer: 4.',
      scene: {
        kind: 'array',
        headline: 'Keep four beads, drop the amber one',
        rows: [{ values: beads }],
        frames: [
          {
            hint: 'Outer ends 0 and 4 wrap the inside pair 1 and 2. Bead 3 goes.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
              { from: 0, to: 4, tone: 'pink', style: 'bracket' },
            ],
            hops: [{ from: 0, to: 4, tone: 'pink', label: 'mirror' }],
            board: [{ label: 'answer', value: '4 (B B B B)', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'why-memo',
      label: 'Why the memo?',
      title: 'When the same piece comes up again',
      tone: 'purple',
      body: [
        'On B B B A B no piece was asked twice, so the memo never had to answer. But when ends don’t match, drop-left and drop-right both reach the **same inside piece**.',
        'With all 40 beads different, every piece is asked again and again — unless the memo [[green|answers the repeats]].',
      ],
      note: 'Calls counted by running the code on 40 different beads: 2⁴⁰ − 1 without a memo, 1,561 with it.',
      scene: {
        kind: 'cards',
        headline: '40 beads, no two alike',
        cards: [
          {
            title: 'No memo',
            lines: ['every mismatch asks twice', 'same pieces, again and again', 'calls made:'],
            value: '1.1 trillion',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'With the memo',
            lines: ['each piece worked out once', 'repeats come from the memo', 'calls made:'],
            value: '1,561',
            tone: 'green',
            icon: 'book',
            wins: true,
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
        'The memo is a Go map from a piece (i, j) to its answer. btPalSubseq is one question: it checks the memo, asks smaller pieces, then saves its answer.',
      ],
      note: 'Each piece is worked out at most once; after that it is one map lookup.',
      scene: {
        kind: 'code',
        code: 'func longestPalindromeSubseqMemo(s string) int {\n\tmemo := map[[2]int]int{}\n\treturn btPalSubseq(s, 0, len(s)-1, memo)\n}\n\nfunc btPalSubseq(s string, i, j int, memo map[[2]int]int) int {\n\tif i > j {\n\t\treturn 0\n\t}\n\tif i == j {\n\t\treturn 1\n\t}\n\tkey := [2]int{i, j}\n\tif v, ok := memo[key]; ok {\n\t\treturn v\n\t}\n\tif s[i] == s[j] {\n\t\tmemo[key] = 2 + btPalSubseq(s, i+1, j-1, memo)\n\t} else {\n\t\tmemo[key] = max(btPalSubseq(s, i+1, j, memo), btPalSubseq(s, i, j-1, memo))\n\t}\n\treturn memo[key]\n}\n',
        notes: [
          {
            match: 'memo := map[[2]int]int{}',
            note: 'the memo: piece (i, j) → its answer',
            tone: 'purple',
            role: 'setup',
            why: 'On BBBAB nothing repeats, but for 40 different beads it turns 1.1 trillion calls into 1,561.',
          },
          {
            match: 'return btPalSubseq(s, 0, len(s)-1, memo)',
            note: 'ask about the whole string',
            tone: 'pink',
            role: 'result',
            why: 'Piece (0,4) is the whole necklace; top-down asks only the pieces that piece needs — 7 calls here.',
          },
          {
            match: 'if i > j',
            note: 'empty piece: 0',
            tone: 'green',
            role: 'guard',
            why: 'After two matching ends close in, like (2,1), nothing is left inside, adding 0 beads.',
          },
          {
            match: 'return 0',
            note: 'empty piece: 0 beads',
            tone: 'green',
            role: 'result',
            why: 'Piece (2,1) is empty once B…B at (1,2) closes in, so it adds 0 and (1,2) = 2 + 0 = 2.',
          },
          {
            match: 'if i == j',
            note: 'one bead alone is a mirror of 1',
            tone: 'green',
            role: 'guard',
            why: 'A single bead reads the same both ways, so pieces like (3,3) answer 1 on the spot.',
          },
          {
            match: 'return 1',
            note: 'one bead: a mirror of 1',
            tone: 'green',
            role: 'result',
            why: '(3,3) and (2,2) each answer 1 on the spot, so (2,3) = max(1, 1) = 1 without asking further.',
          },
          {
            match: 'key := [2]int{i, j}',
            note: 'the piece’s name: left, right',
            tone: 'purple',
            role: 'setup',
            why: 'The two end positions name one piece of the necklace.',
          },
          {
            match: 'if v, ok := memo[key]',
            note: 'already worked out? reuse it',
            tone: 'purple',
            role: 'lookup',
            why: 'Dropping the left end then the right reaches the same piece as the other order; the memo answers the second time.',
          },
          {
            match: 'return v',
            note: 'hand back the saved answer',
            tone: 'purple',
            role: 'result',
            why: 'On BBBAB no piece repeats, so this never runs here; on 40 different beads it is what keeps the calls at 1,561.',
          },
          {
            match: 'if s[i] == s[j]',
            note: 'do the two end beads match?',
            tone: 'green',
            role: 'compare',
            why: 'Matching ends can wrap around any mirror inside, so they decide the rule.',
          },
          {
            match: 'memo[key] = 2 + btPalSubseq(s, i+1, j-1, memo)',
            note: 'match: inside + 2, saved',
            tone: 'green',
            role: 'store',
            why: 'B…B at (0,4) adds both ends to the best inside: 2 + 2 = 4.',
          },
          {
            match: 'memo[key] = max(btPalSubseq(s, i+1, j, memo), btPalSubseq(s, i, j-1, memo))',
            note: 'no match: drop an end, keep the better',
            tone: 'orange',
            role: 'store',
            why: 'At most one of B and A can be in the mirror, so try without each and keep the longer.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the answer back up',
            tone: 'pink',
            role: 'result',
            why: 'The waiting caller gets the saved value; at the top it is [[pink|4]] ("BBBB").',
          },
        ],
        cost: {
          time: 'each piece (i, j) worked out at most once → O(n²)',
          space: 'the memo holds up to n² ÷ 2 pieces → O(n²)',
        },
      },
    },
  ],
};

export default spec;
