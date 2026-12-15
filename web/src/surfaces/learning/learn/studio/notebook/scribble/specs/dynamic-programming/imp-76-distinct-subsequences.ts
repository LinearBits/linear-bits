import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: s = "BANANA" (the sign, rows), t = "BAN" (columns) → 3 ways. */

const empty = '';

const sign = ['B', 'A', 'N', 'A', 'N', 'A'];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['·', 'B', 'A', 'N', 'A', 'N', 'A'],
  colLabels: ['·', 'B', 'A', 'N'],
};

const blankRow = [1, empty, empty, empty];

/* dp after the first three sign letters (B, A, N). */
const firstHalf = [
  [1, 0, 0, 0],
  [1, 1, 0, 0],
  [1, 1, 1, 0],
  [1, 1, 1, 1],
];

const filled = [...firstHalf, [1, 1, 2, 1], [1, 1, 2, 3], [1, 1, 3, 3]];

const spec: ScribbleSpec = {
  itemId: 'imp-76-distinct-subsequences',
  title: 'How Distinct Subsequences works',
  kicker: 'A BANANA sign, a pad of sticky notes, and every way to leave BAN',
  steps: [
    {
      id: 'story',
      label: 'The sign',
      title: 'Make the sign say BAN',
      tone: 'teal',
      body: [
        'A shop sign says [[orange|B A N A N A]]. As a prank, you will cover some letters with sticky notes so the rest reads [[pink|BAN]].',
        'Letters can’t move — you can only cover them. How many **different** ways are there? Two ways differ if different letters are left showing.',
      ],
      note: 'The letters you leave showing form a **subsequence**: same order, gaps allowed.',
      scene: {
        kind: 'story',
        headline: 'How many ways to leave BAN?',
        props: [
          { icon: 'letters', label: 'The sign', sub: 'B A N A N A', tone: 'orange' },
          { icon: 'cards', label: 'Sticky notes', sub: 'cover letters', tone: 'teal' },
          { icon: 'magnifier', label: 'Leave BAN', sub: 'count the ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count them — we don’t have to list them.',
      },
    },
    {
      id: 'list-or-count',
      label: 'List or count?',
      title: 'Check every pick?',
      tone: 'pink',
      body: [
        'The obvious way: pick every possible set of 3 letters to leave showing, and check if they spell BAN. For a 6-letter sign that is [[red|20 picks]].',
        'The smart way: walk along the sign **once**, keeping running counts in a table.',
      ],
      note: 'Only 3 of the 20 picks spell BAN — most of that checking is wasted.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count',
        cards: [
          {
            title: 'Try every pick',
            lines: ['leave 3 of 6 letters', 'check each one', 'only 3 spell BAN'],
            value: '20 picks',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Count instead',
            lines: ['go letter by letter', 'keep running counts', 'reuse every count'],
            value: '1 table',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Picks pile up',
      title: 'Picks pile up fast',
      tone: 'pink',
      body: [
        'A longer sign and a longer word make the picks explode. Picking 20 letters out of a 60-letter sign gives about **4 quadrillion** picks.',
      ],
      note: '4 quadrillion = 4 with 15 zeros after it.',
      scene: {
        kind: 'growth',
        headline: 'Picks to try as the sign grows',
        rows: [
          { left: 'pick 3 of 6', right: '20 picks' },
          { left: 'pick 10 of 30', right: '30,045,015 picks' },
          { left: 'pick 20 of 60', right: '~4 quadrillion' },
        ],
        footer: 'Let’s count without listing.',
      },
    },
    {
      id: 'skip-or-use',
      label: 'Skip or use',
      title: 'Every sign letter: skip it or use it',
      tone: 'orange',
      body: [
        'Each box = how many ways the **first few sign letters** can spell the **first few letters** of BAN. Spelling nothing has exactly [[teal|1 way]]: cover everything.',
        'A new sign letter can always be [[blue|skipped]] — copy the box above. If it **matches** the word’s letter, it can also be [[green|used]] — add the box up-left.',
      ],
      note: 'ways = above (skip it) + up-left (use it — only when the letters match)',
      scene: {
        kind: 'grid',
        headline: 'The second A of the sign',
        ...labels,
        cells: [...firstHalf, [1, 1, empty, empty], blankRow, blankRow],
        frames: [
          {
            hint: 'Sign A vs word A: skip it (above: 1 way) + use it (up-left: 1 way) = 2.',
            values: [...firstHalf, [1, 1, 2, empty], blankRow, blankRow],
            marks: [{ r: 4, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [3, 2], to: [4, 2], tone: 'blue', label: 'skip' },
              { from: [3, 1], to: [4, 2], tone: 'green', label: 'use' },
            ],
            say: { text: '1 + 1 = 2 ways to spell BA', tone: 'purple' },
          },
          {
            hint: 'Sign A vs word N: no match, so it can only be skipped. Copy above → 1.',
            values: [...firstHalf, [1, 1, 2, 1], blankRow, blankRow],
            marks: [{ r: 4, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [3, 3], to: [4, 3], tone: 'blue', label: 'skip' }],
            say: { text: 'A ≠ N → copy 1', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk-ban',
      label: 'Fill: B, A, N',
      title: 'Fill the first three rows',
      tone: 'green',
      body: [
        'Row by row, left to right, like the code. Column · is all 1. The rest of the top row is 0: with no sign letters, you can’t spell even one letter of BAN.',
      ],
      note: 'Rows = how much of the sign you’ve used. Columns = how much of BAN you’re spelling.',
      scene: {
        kind: 'grid',
        headline: 'Skip → above, use → + up-left',
        ...labels,
        cells: [[1, 0, 0, 0], blankRow, blankRow, blankRow, blankRow, blankRow, blankRow],
        frames: [
          {
            hint: 'Column ·: every part of the sign spells nothing in exactly 1 way.',
            marks: [{ r: 0, c: 0, r2: 6, tone: 'teal', style: 'fill' }],
          },
          {
            hint: 'Sign B vs word B: skip (0) + use (1) = 1.',
            values: [
              [1, 0, 0, 0],
              [1, 1, empty, empty],
              blankRow,
              blankRow,
              blankRow,
              blankRow,
              blankRow,
            ],
            marks: [{ r: 1, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'blue' },
              { from: [0, 0], to: [1, 1], tone: 'green' },
            ],
          },
          {
            hint: 'Sign B vs word A: no match. Copy above → 0.',
            values: [
              [1, 0, 0, 0],
              [1, 1, 0, empty],
              blankRow,
              blankRow,
              blankRow,
              blankRow,
              blankRow,
            ],
            marks: [{ r: 1, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'blue' }],
          },
          {
            hint: 'Sign B vs word N: no match. Copy above → 0.',
            values: [[1, 0, 0, 0], [1, 1, 0, 0], blankRow, blankRow, blankRow, blankRow, blankRow],
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [0, 3], to: [1, 3], tone: 'blue' }],
          },
          {
            hint: 'Sign A vs word B: no match. Copy above → 1.',
            values: [
              [1, 0, 0, 0],
              [1, 1, 0, 0],
              [1, 1, empty, empty],
              blankRow,
              blankRow,
              blankRow,
              blankRow,
            ],
            marks: [{ r: 2, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'blue' }],
          },
          {
            hint: 'Sign A vs word A: skip (0) + use (1) = 1. "BA" can be spelled once.',
            values: [
              [1, 0, 0, 0],
              [1, 1, 0, 0],
              [1, 1, 1, empty],
              blankRow,
              blankRow,
              blankRow,
              blankRow,
            ],
            marks: [{ r: 2, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'blue' },
              { from: [1, 1], to: [2, 2], tone: 'green' },
            ],
          },
          {
            hint: 'Sign A vs word N: no match. Copy above → 0.',
            values: [
              [1, 0, 0, 0],
              [1, 1, 0, 0],
              [1, 1, 1, 0],
              blankRow,
              blankRow,
              blankRow,
              blankRow,
            ],
            marks: [{ r: 2, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [1, 3], to: [2, 3], tone: 'blue' }],
          },
          {
            hint: 'Sign N vs word B: no match. Copy above → 1.',
            values: [
              [1, 0, 0, 0],
              [1, 1, 0, 0],
              [1, 1, 1, 0],
              [1, 1, empty, empty],
              blankRow,
              blankRow,
              blankRow,
            ],
            marks: [{ r: 3, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [2, 1], to: [3, 1], tone: 'blue' }],
          },
          {
            hint: 'Sign N vs word A: no match. Copy above → 1.',
            values: [
              [1, 0, 0, 0],
              [1, 1, 0, 0],
              [1, 1, 1, 0],
              [1, 1, 1, empty],
              blankRow,
              blankRow,
              blankRow,
            ],
            marks: [{ r: 3, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [2, 2], to: [3, 2], tone: 'blue' }],
          },
          {
            hint: 'Sign N vs word N: skip (0) + use (1) = 1. The first BAN!',
            values: [...firstHalf, blankRow, blankRow, blankRow],
            marks: [{ r: 3, c: 3, tone: 'pink', style: 'ring' }],
            arrows: [
              { from: [2, 3], to: [3, 3], tone: 'blue' },
              { from: [2, 2], to: [3, 3], tone: 'green' },
            ],
            say: { text: 'B A N — 1 way so far', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk-ana',
      label: 'Fill: A, N, A',
      title: 'The rest of the sign',
      tone: 'green',
      body: [
        'The second half of the sign gives the letters more chances. Watch the counts [[green|add up]] every time a letter matches.',
      ],
      note: 'A match never throws old ways away — it adds new ones on top.',
      scene: {
        kind: 'grid',
        headline: 'Matches add up',
        ...labels,
        cells: [...firstHalf, blankRow, blankRow, blankRow],
        frames: [
          {
            hint: 'Sign A vs word B: no match. Copy above → 1.',
            values: [...firstHalf, [1, 1, empty, empty], blankRow, blankRow],
            marks: [{ r: 4, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [3, 1], to: [4, 1], tone: 'blue' }],
          },
          {
            hint: 'Sign A vs word A: skip (1) + use (1) = 2 ways to spell BA.',
            values: [...firstHalf, [1, 1, 2, empty], blankRow, blankRow],
            marks: [{ r: 4, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [3, 2], to: [4, 2], tone: 'blue' },
              { from: [3, 1], to: [4, 2], tone: 'green' },
            ],
          },
          {
            hint: 'Sign A vs word N: no match. Copy above → 1.',
            values: [...firstHalf, [1, 1, 2, 1], blankRow, blankRow],
            marks: [{ r: 4, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [3, 3], to: [4, 3], tone: 'blue' }],
          },
          {
            hint: 'Sign N vs word B: no match. Copy above → 1.',
            values: [...firstHalf, [1, 1, 2, 1], [1, 1, empty, empty], blankRow],
            marks: [{ r: 5, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [4, 1], to: [5, 1], tone: 'blue' }],
          },
          {
            hint: 'Sign N vs word A: no match. Copy above → 2.',
            values: [...firstHalf, [1, 1, 2, 1], [1, 1, 2, empty], blankRow],
            marks: [{ r: 5, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [4, 2], to: [5, 2], tone: 'blue' }],
          },
          {
            hint: 'Sign N vs word N: skip (1) + use (2) = 3. Every BA can end with this N!',
            values: [...firstHalf, [1, 1, 2, 1], [1, 1, 2, 3], blankRow],
            marks: [{ r: 5, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [4, 3], to: [5, 3], tone: 'blue' },
              { from: [4, 2], to: [5, 3], tone: 'green' },
            ],
          },
          {
            hint: 'Sign A vs word B: no match. Copy above → 1.',
            values: [...firstHalf, [1, 1, 2, 1], [1, 1, 2, 3], [1, 1, empty, empty]],
            marks: [{ r: 6, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [5, 1], to: [6, 1], tone: 'blue' }],
          },
          {
            hint: 'Sign A vs word A: skip (2) + use (1) = 3 ways to spell BA.',
            values: [...firstHalf, [1, 1, 2, 1], [1, 1, 2, 3], [1, 1, 3, empty]],
            marks: [{ r: 6, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [5, 2], to: [6, 2], tone: 'blue' },
              { from: [5, 1], to: [6, 2], tone: 'green' },
            ],
          },
          {
            hint: 'Sign A vs word N: no match. Copy above → 3. That’s the answer box.',
            values: filled,
            marks: [
              { r: 6, c: 3, tone: 'pink', style: 'fill' },
              { r: 6, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [5, 3], to: [6, 3], tone: 'blue' }],
            say: { text: '3 ways to leave BAN', tone: 'pink' },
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
        'The bottom-right box says [[pink|3]]. Here they are — the letters left showing, with sticky notes over the rest.',
      ],
      note: 'Answer: 3 ways.',
      scene: {
        kind: 'array',
        headline: 'The three ways to leave BAN',
        rows: [{ values: sign }],
        frames: [
          {
            hint: 'Way 1: letters 0, 1, 2 — B A N, the rest covered.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 3, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'way', value: '1 of 3', tone: 'pink' }],
          },
          {
            hint: 'Way 2: letters 0, 1, 4 — the same B and A, but the second N.',
            marks: [
              { from: 0, to: 1, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'pink', style: 'fill' },
              { from: 2, to: 3, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'way', value: '2 of 3', tone: 'pink' }],
          },
          {
            hint: 'Way 3: letters 0, 3, 4 — the second A and the second N.',
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 3, to: 4, tone: 'pink', style: 'fill' },
              { from: 1, to: 2, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'way', value: '3 of 3', tone: 'pink' }],
            say: { text: 'the last A is never needed', tone: 'faint' },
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
        'Each box starts as “skip it” (the box above), then adds “use it” (the box up-left) when the letters match.',
      ],
      note: 'One box per pair of letter counts — no list of picks anywhere.',
      scene: {
        kind: 'code',
        code: 'func numberOfDistinctSubsequence(s string, t string) int {\n\tm, n := len(s), len(t)\n\tdp := make([][]int, m+1)\n\tfor i := range dp {\n\t\tdp[i] = make([]int, n+1)\n\t}\n\tfor i := 0; i <= m; i++ {\n\t\tdp[i][0] = 1\n\t}\n\tfor i := 1; i <= m; i++ {\n\t\tfor j := 1; j <= n; j++ {\n\t\t\tdp[i][j] = dp[i-1][j]\n\t\t\tif s[i-1] == t[j-1] {\n\t\t\t\tdp[i][j] += dp[i-1][j-1]\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[m][n]\n}\n',
        notes: [
          {
            match: 'm, n := len(s), len(t)',
            note: '6 sign letters, 3 word letters',
            tone: 'teal',
            role: 'setup',
            why: 'One row per sign letter and one column per letter of BAN, plus the empty ones.',
          },
          {
            match: 'dp := make',
            note: 'the table: one extra row and column',
            tone: 'blue',
            role: 'setup',
            why: 'The extra row and column mean no letters yet, so the first real boxes have neighbours.',
          },
          {
            match: 'for i := range dp {',
            note: 'give every row its boxes',
            tone: 'blue',
            role: 'loop',
            why: 'Go builds a table one row at a time.',
          },
          {
            match: 'dp[i] = make([]int, n+1)',
            note: 'a row of 0s',
            tone: 'blue',
            role: 'setup',
            why: 'Starting at 0 is right for the top row: no sign letters can’t spell any of BAN.',
          },
          {
            match: 'for i := 0; i <= m; i++ {',
            note: 'down column ·',
            tone: 'teal',
            role: 'loop',
            why: 'Every number of sign letters can spell the empty word.',
          },
          {
            match: 'dp[i][0] = 1',
            note: 'spelling nothing: 1 way (cover all)',
            tone: 'teal',
            role: 'store',
            why: 'Covering every letter is exactly one way to spell nothing — the seed every count grows from.',
          },
          {
            match: 'for i := 1; i <= m; i++ {',
            note: 'one row per sign letter',
            tone: 'blue',
            role: 'loop',
            why: 'Walking the sign once, top to bottom, keeps the row above ready.',
          },
          {
            match: 'for j := 1; j <= n; j++ {',
            note: 'one column per letter of BAN',
            tone: 'blue',
            role: 'loop',
            why: 'Left to right, so the up-left box is already filled.',
          },
          {
            match: 'dp[i][j] = dp[i-1][j]',
            note: 'skip this sign letter: copy above',
            tone: 'blue',
            role: 'store',
            why: 'A sign letter can always be covered, so every way from the shorter sign still works.',
          },
          {
            match: 'if s[i-1] == t[j-1]',
            note: 'does it match the word’s letter?',
            tone: 'green',
            role: 'compare',
            why: 'Only a matching letter can be left showing as this letter of BAN.',
          },
          {
            match: 'dp[i][j] += dp[i-1][j-1]',
            note: 'use it too: add the up-left box',
            tone: 'green',
            role: 'update',
            why: 'Using it means the earlier letters spell the rest of the word — the [[green|up-left]] count.',
          },
          {
            match: 'return dp[m][n]',
            note: 'the bottom-right box',
            tone: 'pink',
            role: 'result',
            why: 'All of BANANA spelling all of BAN: [[pink|3]] ways.',
          },
        ],
        cost: {
          time: 'one box per pair of letters → O(m × n)',
          space: 'the whole table → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
