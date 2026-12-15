import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/* Example: s = "aababbab" → 2 deletions (e.g. remove positions 2 and 6 → "aaabbb"). */

const empty = '';
const fruit = ['a', 'a', 'b', 'a', 'b', 'b', 'a', 'b'];
const bananas = [0, 0, 1, 1, 2, 3, 3, 4];
const fewest = [0, 0, 0, 1, 1, 1, 2, 2];
const upTo = (row: number[], k: number): SpecCell[] => row.map((v, i) => (i <= k ? v : empty));
const at = (k: number): SpecCell[][] => [fruit, upTo(bananas, k), upTo(fewest, k)];

const stand: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'fruit', values: fruit },
    { label: 'bananas', values: upTo(bananas, -1) },
    { label: 'fewest', values: upTo(fewest, -1) },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-75-minimum-deletions-to-make-string-balanced',
  title: 'How Minimum Deletions works',
  kicker: 'A fruit stand of apples and bananas, and a very fussy shop owner',
  steps: [
    {
      id: 'story',
      label: 'The fruit stand',
      title: 'Apples first, then bananas',
      tone: 'teal',
      body: [
        'A fruit stand has a row of [[green|apples (a)]] and [[yellow|bananas (b)]]: a a b a b b a b. The owner is fussy: no banana may come **before** an apple.',
        'You may only take fruit away, never move it. What is the **fewest** fruit you must take away?',
      ],
      note: 'Allowed in the end: all apples, then all bananas. (All apples or all bananas is fine too.)',
      scene: {
        kind: 'story',
        headline: 'Fewest fruit to remove?',
        props: [
          { icon: 'shelf', label: 'Fruit stand', sub: 'a a b a b b a b', tone: 'teal' },
          { icon: 'box', label: 'The rule', sub: 'no b before an a', tone: 'orange' },
          { icon: 'magnifier', label: 'Fewest removed', sub: 'how few?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Take fruit away; never swap any around.',
      },
    },
    {
      id: 'rules',
      label: 'What is balanced?',
      title: 'Which rows are allowed?',
      tone: 'blue',
      body: [
        'A row is [[green|balanced]] when every apple sits left of every banana: aabbb is fine, and so are aaaa and bbb.',
        'abab is not — the first b sits before an a. Taking away one fruit fixes it: remove the second a (abb) or the first b (aab).',
      ],
      note: 'The trouble is always a banana with an apple somewhere after it.',
      scene: {
        kind: 'cards',
        headline: 'Balanced, not balanced, fixed',
        cards: [
          {
            title: 'Balanced',
            lines: ['aabbb', 'aaaa   bbb'],
            value: '✓',
            tone: 'green',
            wins: true,
          },
          { title: 'Not yet', lines: ['abab', 'a b before an a'], value: '✗', tone: 'red' },
          { title: 'Fix abab', lines: ['take away 1:', 'abb or aab'], value: '1', tone: 'orange' },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Try every removal?',
      title: 'Trying every removal',
      tone: 'pink',
      body: [
        'Each fruit is either kept or taken away, so 8 fruits give 256 different rows to check.',
        'Every extra fruit **doubles** that. A stand of 60 fruits has over a [[pink|quintillion]] options.',
      ],
      note: 'Instead: walk the row once, keeping two little numbers.',
      scene: {
        kind: 'growth',
        headline: 'Rows to check',
        rows: [
          { left: '8 fruits', right: '256 rows' },
          { left: '30 fruits', right: '1,073,741,824' },
          { left: '60 fruits', right: '1.15 quintillion' },
        ],
        mood: 'dizzy',
      },
    },
    {
      id: 'two-choices',
      label: 'Two choices',
      title: 'Each apple gives you two choices',
      tone: 'orange',
      body: [
        'Walk left to right. A [[yellow|banana]] is never a problem yet — it might be the start of the banana part. Just count it.',
        'An [[green|apple]] is the troublemaker. Either take **this apple** away (one more removal), or keep it and take away **every banana before it**.',
      ],
      note: 'fewest = smaller of (fewest so far + 1) and (bananas so far).',
      scene: {
        kind: 'cards',
        headline: 'At an apple: which is cheaper?',
        cards: [
          {
            title: 'Remove the apple',
            lines: ['the row before was fixed', 'with “fewest” removals', '— add one more'],
            value: 'fewest + 1',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Keep the apple',
            lines: ['then no banana may', 'stay before it: remove', 'every banana so far'],
            value: 'bananas',
            tone: 'green',
            icon: 'shelf',
          },
        ],
        footer: 'Pick whichever number is smaller.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the stand',
      title: 'Walk the stand with two numbers',
      tone: 'green',
      body: [
        'Keep [[yellow|bananas]] — bananas seen so far — and [[purple|fewest]] — the fewest removals that fix the row so far. Both start at 0.',
      ],
      note: 'Each column shows both numbers right after that fruit.',
      scene: {
        ...stand,
        headline: 'Count bananas; at apples, choose',
        frames: [
          {
            hint: 'Apple 0: remove it (0 + 1 = 1) or keep it (0 bananas before). Keep: 0.',
            values: at(0),
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            marks: [{ row: 2, from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'remove it', value: '0 + 1 = 1', tone: 'red' },
              { label: 'keep it', value: '0 bananas', tone: 'green' },
            ],
          },
          {
            hint: 'Apple 1: same story — no bananas yet, so keep it. Still 0.',
            values: at(1),
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            marks: [{ row: 2, from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'remove it', value: '0 + 1 = 1', tone: 'red' },
              { label: 'keep it', value: '0 bananas', tone: 'green' },
            ],
          },
          {
            hint: 'Banana 2: fine for now. Count it: 1 banana.',
            values: at(2),
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [{ row: 1, from: 2, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Apple 3: remove it (0 + 1 = 1) or remove the 1 banana before it (1). A tie: 1.',
            values: at(3),
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { row: 2, from: 3, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'ring' },
            ],
            board: [
              { label: 'remove it', value: '0 + 1 = 1', tone: 'red' },
              { label: 'keep it', value: '1 banana', tone: 'green' },
            ],
          },
          {
            hint: 'Banana 4: count it — 2 bananas.',
            values: at(4),
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [{ row: 1, from: 4, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Banana 5: count it — 3 bananas.',
            values: at(5),
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            marks: [{ row: 1, from: 5, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Apple 6: remove it (1 + 1 = 2) or remove 3 bananas. Removing the apple wins: 2.',
            values: at(6),
            pointers: [{ at: 6, label: 'i', tone: 'teal' }],
            marks: [
              { row: 2, from: 6, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'remove it', value: '1 + 1 = 2', tone: 'red' },
              { label: 'keep it', value: '3 bananas', tone: 'green' },
            ],
          },
          {
            hint: 'Banana 7: count it — 4 bananas. The row is done: fewest = 2.',
            values: at(7),
            pointers: [{ at: 7, label: 'i', tone: 'teal' }],
            marks: [
              { row: 1, from: 7, tone: 'yellow', style: 'fill' },
              { row: 2, from: 7, tone: 'pink', style: 'fill' },
              { row: 2, from: 7, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'Just 2 fruits need to go', tone: 'pink' },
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
        'The last “fewest” box says [[pink|2]]. One way to do it: take away the banana at 2 and the apple at 6.',
        'What is left is **a a a b b b** — every apple before every banana.',
      ],
      note: 'Answer: 2. (Removing positions 3 and 6 also works: aabbbb.)',
      scene: {
        ...stand,
        headline: 'Remove 2 fruits → aaabbb',
        frames: [
          {
            hint: 'Cross out the b at 2 and the a at 6: a a a b b b remains.',
            values: at(7),
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 6, tone: 'red', style: 'cross' },
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'fill' },
              { from: 4, to: 5, tone: 'yellow', style: 'fill' },
              { from: 7, tone: 'yellow', style: 'fill' },
              { row: 2, from: 7, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '2', tone: 'pink' },
              { label: 'left over', value: 'aaabbb', tone: 'green' },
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
        'bCount is the bananas row and dp is the fewest row. At each apple, the if/else picks the cheaper of the two choices.',
      ],
      note: 'One walk, two counters — no lists of rows at all.',
      scene: {
        kind: 'code',
        code: "func minimumDeletions(s string) int {\n\tbCount, dp := 0, 0\n\tfor i := 0; i < len(s); i++ {\n\t\tif s[i] == 'b' {\n\t\t\tbCount++\n\t\t} else {\n\t\t\tif dp+1 < bCount {\n\t\t\t\tdp++\n\t\t\t} else {\n\t\t\t\tdp = bCount\n\t\t\t}\n\t\t}\n\t}\n\treturn dp\n}\n",
        notes: [
          {
            match: 'bCount, dp := 0, 0',
            note: 'bananas so far, fewest removals so far',
            tone: 'purple',
            role: 'setup',
            why: 'Two numbers are all we need: how many bananas we’ve passed and the cheapest fix so far.',
          },
          {
            match: 'for i := 0',
            note: 'walk the stand left to right',
            tone: 'teal',
            role: 'loop',
            why: 'Each fruit only needs the two numbers from the fruit before it.',
          },
          {
            match: "s[i] == 'b'",
            note: 'a banana: fine for now…',
            tone: 'yellow',
            role: 'branch',
            why: 'A banana might be the start of the banana part, so it never breaks the row yet.',
          },
          {
            match: 'bCount++',
            note: '…just count it',
            tone: 'yellow',
            role: 'update',
            why: 'If a later apple is kept, every banana before it must go — so we count them.',
          },
          {
            match: 'if dp+1 < bCount',
            note: 'an apple: is removing it cheaper?',
            tone: 'orange',
            role: 'compare',
            why: 'An apple after bananas is trouble: remove it, or keep it and remove every banana so far.',
          },
          {
            match: 'dp++',
            note: 'yes: remove this apple',
            tone: 'red',
            role: 'update',
            why: 'Taking this apple away costs one more than the fix so far.',
          },
          {
            match: 'dp = bCount',
            note: 'no: keep it, remove the bananas before',
            tone: 'green',
            role: 'update',
            why: 'Keeping the apple means all bananas seen so far must go, which here is cheaper.',
          },
          {
            match: 'return dp',
            note: 'fewest removals for the whole row',
            tone: 'pink',
            role: 'result',
            why: 'For a a b a b b a b that is [[pink|2]], leaving a a a b b b.',
          },
        ],
        cost: { time: 'one walk down the row → O(n)', space: 'two counters → O(1)' },
      },
    },
  ],
};

export default spec;
