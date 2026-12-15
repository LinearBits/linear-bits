import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: text1 = "CAB" (Zoe, rows), text2 = "ABC" (Sam, columns) → 2 ("AB"), the reference
 * example. Box (i, j) = longest shared order of Zoe's rides i.. and Sam's rides j..;
 * row · and column · = someone ran out → 0. Instrumented trace of btLCS (8 writes):
 *   (C,A) ≠ → asks below first: (A,A) = match → (B,B) = match → (·,C) = 0
 *   (B,B) = 1 + 0 = 1     (A,A) = 1 + 1 = 2
 *   (C,A) then asks right: (C,B) ≠ → below (A,B) ≠ → below (B,B): memo read 1
 *                                         → right (A,C) ≠ → (B,C) ≠ = max(0, 0) = 0
 *   (A,C) = max(0, 0) = 0  (A,B) = max(1, 0) = 1
 *   (C,B) → right (C,C) = match → 1 + (A,·) 0 = 1;  (C,B) = max(1, 1) = 1
 *   (C,A) = max(2, 1) = 2
 * 14 calls, 1 notebook read; box (B,A) is never asked. Call counts with no shared ride,
 * memo vs plain recursion: 5 each 51 vs 503, 10 each 201 vs 369,511, 15 each 451 vs 310,235,039.
 */

const e = '';

const writes: [number, number, number][] = [
  [2, 1, 1],
  [1, 0, 2],
  [2, 2, 0],
  [1, 2, 0],
  [1, 1, 1],
  [0, 2, 1],
  [0, 1, 1],
  [0, 0, 2],
];

/** The notebook after the first `k` writes. */
const after = (k: number): SpecCell[][] => {
  const grid: SpecCell[][] = [
    [e, e, e, 0],
    [e, e, e, 0],
    [e, e, e, 0],
    [0, 0, 0, 0],
  ];
  for (const [r, c, v] of writes.slice(0, k)) grid[r]![c] = v;
  return grid;
};

const table = (cells: SpecCell[][]): Omit<GridScene, 'frames' | 'headline'> => ({
  kind: 'grid',
  rowLabels: ['C', 'A', 'B', '·'],
  colLabels: ['A', 'B', 'C', '·'],
  cells,
});

const spec: ScribbleSpec = {
  itemId: 'imp-65-longest-common-subsequence',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'LCS by asking from the first ride',
  kicker: 'Compare the first rides, skip one if they differ, and note every answer',
  steps: [
    {
      id: 'story',
      label: 'The theme park',
      title: 'Same rides, same order',
      tone: 'teal',
      body: [
        '[[teal|Zoe]] rode the Coaster, then the Arcade, then the Bumper cars: **C A B**. [[orange|Sam]] did the Arcade, the Bumper cars, then the Coaster: **A B C**.',
        'What is the longest list of rides they **both** did in the **same order**? You may skip rides, but never swap their order.',
      ],
      note: 'A list you get by skipping items (never reordering) is called a **subsequence**.',
      scene: {
        kind: 'story',
        headline: 'Longest shared order of rides?',
        props: [
          { icon: 'person', label: 'Zoe', sub: 'C → A → B', tone: 'teal' },
          { icon: 'person', label: 'Sam', sub: 'A → B → C', tone: 'orange' },
          { icon: 'magnifier', label: 'Shared order', sub: 'longest possible', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'C, A, B = Coaster, Arcade, Bumper cars. Start at ride 1.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill the table, or ask from the start?',
      tone: 'pink',
      body: [
        'The main way fills a table row by row, from short lists of rides up to the full lists.',
        'This way asks the full question straight away and looks at the [[pink|first rides]] of both lists. If they match, both move on together. If not, it asks about [[orange|skipping one ride]] from either list. Every answer goes in a notebook.',
      ],
      note: 'Same table size, at most the same checks — boxes are filled in the order the questions need them, and some are never needed.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the shared order',
        cards: [
          {
            title: 'Fill the table',
            lines: ['shorter lists first', 'match → diagonal + 1', 'the main way'],
            value: 'O(M·N)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Ask from ride 1',
            lines: ['compare the first rides', 'match → both move on', 'else skip one, note it'],
            value: 'O(M·N)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'M and N = how many rides each did. We follow the asking.',
      },
    },
    {
      id: 'first-rides',
      label: 'Match or skip',
      title: 'Compare the first rides',
      tone: 'orange',
      body: [
        'A box answers: the longest shared order using Zoe’s rides from [[teal|this row]] on and Sam’s from [[orange|this column]] on. Row · and column · mean someone has no rides left: 0.',
        'If the two rides [[green|match]], add 1 to the box diagonally **below-right**. If not, take the bigger of the box **below** (skip Zoe’s ride) and the box to the **right** (skip Sam’s).',
      ],
      note: 'match → 1 + below-right · no match → max(below, right)',
      scene: {
        ...table(after(0)),
        headline: 'The table, read from the bottom-right',
        frames: [
          {
            hint: 'Row · and column ·: one of them has no rides left, so nothing more can match. 0.',
            marks: [
              { r: 3, c: 0, c2: 3, tone: 'teal', style: 'fill' },
              { r: 0, c: 3, r2: 2, tone: 'teal', style: 'fill' },
            ],
          },
          {
            hint: 'The question: C vs A. No match — skip Zoe’s C (box below) or Sam’s A (box right).',
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            arrows: [
              { from: [1, 0], to: [0, 0], tone: 'blue', label: 'skip C' },
              { from: [0, 1], to: [0, 0], tone: 'orange', label: 'skip A' },
            ],
            say: { text: 'C ≠ A → max(below, right)', tone: 'orange' },
          },
          {
            hint: 'A box with a match, like A vs A: both move on, so 1 + the box below-right.',
            marks: [{ r: 1, c: 0, tone: 'green', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [1, 0], tone: 'green', label: '+1' }],
            say: { text: 'A = A → 1 + below-right', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'skip-coaster',
      label: 'Skip Zoe’s Coaster',
      title: 'First: skip Zoe’s Coaster',
      tone: 'blue',
      body: [
        'C ≠ A, and the code tries **below** first: drop Zoe’s Coaster. That gives A vs A — a match — and then B vs B — another match. Then Zoe is out of rides.',
        'Answers come back up the chain, and each one is [[green|written down]] on the way.',
      ],
      note: 'Two matches in a row: Arcade, then Bumper cars.',
      scene: {
        ...table(after(0)),
        headline: 'C ≠ A → try below first',
        frames: [
          {
            hint: 'C ≠ A → below: A vs A, match → B vs B, match → Zoe has run out of rides: 0.',
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 1],
                [3, 2],
              ],
              tone: 'pink',
            },
            marks: [{ r: 3, c: 2, tone: 'teal', style: 'ring' }],
          },
          {
            hint: 'B vs B: match! 1 + the box below-right (0) = 1. Write 1.',
            values: after(1),
            marks: [{ r: 2, c: 1, tone: 'green', style: 'fill' }],
            arrows: [{ from: [3, 2], to: [2, 1], tone: 'green', label: '+1' }],
            board: [{ label: 'B = B', value: '1 + 0 = 1', tone: 'green' }],
          },
          {
            hint: 'A vs A: match! 1 + the box below-right (1) = 2. Write 2.',
            values: after(2),
            marks: [{ r: 1, c: 0, tone: 'green', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [1, 0], tone: 'green', label: '+1' }],
            board: [{ label: 'A = A', value: '1 + 1 = 2', tone: 'green' }],
            say: { text: 'without Zoe’s Coaster: 2 rides shared', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'skip-arcade',
      label: 'Skip Sam’s Arcade',
      title: 'Then: skip Sam’s Arcade',
      tone: 'green',
      body: [
        'Now C vs A tries the box on the **right**: drop Sam’s Arcade. C vs B and then A vs B don’t match, so more skips get asked.',
        'One of those questions, B vs B, was [[purple|already written]] — it is read in one look instead of worked out again.',
      ],
      note: 'Purple ring = a notebook read. Box B vs A is never asked at all.',
      scene: {
        ...table(after(2)),
        headline: 'C ≠ A → now try right',
        frames: [
          {
            hint: 'C ≠ A → right: C vs B. No match → below first: A vs B. No match → below: B vs B.',
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [2, 1],
              ],
              tone: 'pink',
            },
          },
          {
            hint: 'B vs B is already in the notebook: 1. Read it — no new questions.',
            marks: [{ r: 2, c: 1, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [1, 1], tone: 'purple', label: 'read' }],
            board: [{ label: 'below', value: '1 (read)', tone: 'purple' }],
          },
          {
            hint: 'A vs B → right: A vs C ≠ → below: B vs C ≠. Both of its skips are 0. Write 0.',
            values: after(3),
            marks: [{ r: 2, c: 2, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [3, 2], to: [2, 2], tone: 'blue' },
              { from: [2, 3], to: [2, 2], tone: 'orange' },
            ],
            board: [{ label: 'B ≠ C', value: 'max(0, 0) = 0', tone: 'orange' }],
          },
          {
            hint: 'A vs C: below is 0, right is 0 (Sam ran out). Write 0.',
            values: after(4),
            marks: [{ r: 1, c: 2, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [2, 2], to: [1, 2], tone: 'blue' },
              { from: [1, 3], to: [1, 2], tone: 'orange' },
            ],
            board: [{ label: 'A ≠ C', value: 'max(0, 0) = 0', tone: 'orange' }],
          },
          {
            hint: 'A vs B: below (read) 1, right 0. Write 1.',
            values: after(5),
            marks: [
              { r: 1, c: 1, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'purple', style: 'ring' },
            ],
            arrows: [
              { from: [2, 1], to: [1, 1], tone: 'purple' },
              { from: [1, 2], to: [1, 1], tone: 'orange' },
            ],
            board: [{ label: 'A ≠ B', value: 'max(1, 0) = 1', tone: 'orange' }],
          },
          {
            hint: 'Back in C vs B → right: C vs C, a match! 1 + below-right (0) = 1. Write 1.',
            values: after(6),
            marks: [{ r: 0, c: 2, tone: 'green', style: 'fill' }],
            arrows: [{ from: [1, 3], to: [0, 2], tone: 'green', label: '+1' }],
            board: [{ label: 'C = C', value: '1 + 0 = 1', tone: 'green' }],
          },
          {
            hint: 'C vs B: below 1, right 1. Write 1.',
            values: after(7),
            marks: [{ r: 0, c: 1, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [1, 1], to: [0, 1], tone: 'blue' },
              { from: [0, 2], to: [0, 1], tone: 'orange' },
            ],
            board: [{ label: 'C ≠ B', value: 'max(1, 1) = 1', tone: 'orange' }],
          },
          {
            hint: 'Back at the first question, C vs A: below 2, right 1. Write 2!',
            values: after(8),
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 0], to: [0, 0], tone: 'blue', label: 'skip C' },
              { from: [0, 1], to: [0, 0], tone: 'orange', label: 'skip A' },
            ],
            board: [{ label: 'C ≠ A', value: 'max(2, 1) = 2', tone: 'pink' }],
            say: { text: 'longest shared order: 2 rides', tone: 'pink' },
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
        'The top-left box says [[pink|2]]. Its 2 came from **below**: skip Zoe’s Coaster. Then two [[green|matches]] in a row, each a step diagonally down-right: the Arcade, then the Bumper cars.',
      ],
      note: 'Answer: 2 (Arcade → Bumper cars) — the same as the table the main way fills.',
      scene: {
        ...table(after(8)),
        headline: 'Diagonal steps = shared rides',
        frames: [
          {
            hint: 'Skip Zoe’s C, then A = A and B = B: two shared rides.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
              { r: 1, c: 0, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'fill' },
              { r: 2, c: 0, tone: 'faint', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 1],
                [3, 2],
              ],
              tone: 'teal',
            },
            board: [
              { label: 'shared', value: 'A → B', tone: 'green' },
              { label: 'answer', value: '2', tone: 'pink' },
              { label: 'never asked', value: 'B vs A' },
            ],
          },
        ],
      },
    },
    {
      id: 'why-notes',
      label: 'Why the notebook',
      title: 'Why write the answers down?',
      tone: 'purple',
      body: [
        'Here the notebook saved only one question: 14 instead of 15. But when the lists share **no** ride at all, every box asks two more, and the same boxes get asked over and over.',
        'With the notebook, each box is worked out once. Without it, the questions [[red|explode]].',
      ],
      note: 'Counted by running the code on lists with no shared ride, with and without the memo.',
      scene: {
        kind: 'growth',
        headline: 'Questions asked: notebook vs none',
        rows: [
          { left: '5 rides', right: '51 vs 503' },
          { left: '10 rides', right: '201 vs 369,511' },
          { left: '15 rides', right: '451 vs 310 million' },
        ],
        mood: 'happy',
        footer: 'Each person did that many rides, and none of them match.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'btLCS(i, j) is one box: Zoe’s rides from i on against Sam’s from j on. The memo map is the notebook, keyed by the pair [i, j].',
      ],
      note: 'max(…, …) asks below first, then right — the order you just walked.',
      scene: {
        kind: 'code',
        code: 'func longestCommonSubsequenceMemo(text1, text2 string) int {\n\tmemo := map[[2]int]int{}\n\treturn btLCS(text1, text2, 0, 0, memo)\n}\n\nfunc btLCS(text1, text2 string, i, j int, memo map[[2]int]int) int {\n\tif i == len(text1) || j == len(text2) {\n\t\treturn 0\n\t}\n\tkey := [2]int{i, j}\n\tif v, ok := memo[key]; ok {\n\t\treturn v\n\t}\n\tif text1[i] == text2[j] {\n\t\tmemo[key] = 1 + btLCS(text1, text2, i+1, j+1, memo)\n\t} else {\n\t\tmemo[key] = max(btLCS(text1, text2, i+1, j, memo), btLCS(text1, text2, i, j+1, memo))\n\t}\n\treturn memo[key]\n}\n',
        notes: [
          {
            match: 'memo := map[[2]int]int{}',
            note: 'the notebook: (i, j) → longest',
            tone: 'purple',
            role: 'setup',
            why: 'With no shared rides, 10 each makes 369,511 plain calls; the notebook cuts that to 201 by answering repeats.',
          },
          {
            match: 'return btLCS(text1, text2, 0, 0, memo)',
            note: 'the first question: both from ride 1',
            tone: 'pink',
            role: 'result',
            why: 'Box (C,A) is the whole question; top-down only visits boxes it needs — (B,A) is never asked.',
          },
          {
            match: 'if i == len(text1) || j == len(text2)',
            note: 'row · or column ·: someone ran out → 0',
            tone: 'teal',
            role: 'guard',
            why: 'When one list is empty there is nothing left to share, so every chain of asks ends here.',
          },
          {
            match: 'return 0',
            note: 'someone ran out: 0 shared',
            tone: 'teal',
            role: 'result',
            why: 'An empty list shares nothing, so box (·,C) answers 0 — and (B,B) = 1 + 0 = 1 is built on it.',
          },
          {
            match: 'key := [2]int{i, j}',
            note: 'the box’s name: row, column',
            tone: 'purple',
            role: 'setup',
            why: 'Zoe’s finger and Sam’s finger together pick one box.',
          },
          {
            match: 'if v, ok := memo[key]',
            note: 'written already? read it',
            tone: 'purple',
            role: 'lookup',
            why: 'Box (B,B) is asked again from (A,B); its 1 is read instead of recomputed.',
          },
          {
            match: 'return v',
            note: 'hand back the written length',
            tone: 'purple',
            role: 'result',
            why: 'The one hit here: (A,B) asks (B,B) again and gets 1 at once, with no new asks below it.',
          },
          {
            match: 'if text1[i] == text2[j]',
            note: 'do the two first rides match?',
            tone: 'green',
            role: 'compare',
            why: 'Matching first rides can always go in the shared order, so they decide which rule applies.',
          },
          {
            match: 'memo[key] = 1 + btLCS(text1, text2, i+1, j+1, memo)',
            note: 'match: 1 + the box below-right',
            tone: 'green',
            role: 'store',
            why: 'Keep the match and move both fingers on: (A,A) = 1 + (B,B) = 2.',
          },
          {
            match:
              'memo[key] = max(btLCS(text1, text2, i+1, j, memo), btLCS(text1, text2, i, j+1, memo))',
            note: 'no match: bigger of below and right',
            tone: 'orange',
            role: 'store',
            why: 'One of the two first rides is not in the answer; drop Zoe’s (below) or Sam’s (right) and keep the longer.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the written answer back',
            tone: 'blue',
            role: 'result',
            why: 'The caller gets the box’s value, saved for later asks; at the top that is [[pink|2]] ("AB").',
          },
        ],
        cost: {
          time: 'each (i, j) box is worked out once → O(M·N)',
          space: 'a notebook box per pair, plus the call stack → O(M·N)',
        },
      },
    },
  ],
};

export default spec;
