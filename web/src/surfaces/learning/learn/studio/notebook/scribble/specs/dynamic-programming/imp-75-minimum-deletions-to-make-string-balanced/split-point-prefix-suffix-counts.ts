import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): s = "aababbab" → 2.
 * A wall before box k: apples must stay left of it, bananas right of it.
 * First walk counts the apples: remainingA = 4, so the wall before box 0 costs 4 (best = 4).
 * Then the wall slides one fruit at a time (leftB + remainingA, best):
 *   past a0 → 0 + 3 = 3 (best 3) · past a1 → 0 + 2 = 2 (best 2) · past b2 → 1 + 2 = 3
 *   past a3 → 1 + 1 = 2 (tie, best stays) · past b4 → 2 + 1 = 3 · past b5 → 3 + 1 = 4
 *   past a6 → 3 + 0 = 3 · past b7 → 4 + 0 = 4  → return 2.
 * The first best wall (before box 2) removes the apples at 3 and 6 → aabbbb.
 */

const fruit = ['a', 'a', 'b', 'a', 'b', 'b', 'a', 'b'];

const stand: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'fruit', values: fruit }],
};

/* Brackets for the two sides of a wall before box k, and crosses on the fruit that must go. */
const sides = (
  k: number,
  crosses: number[],
): NonNullable<ArrayScene['frames'][number]['marks']> => [
  ...(k > 0 ? [{ from: 0, to: k - 1, tone: 'green' as const, style: 'bracket' as const }] : []),
  ...(k < 8 ? [{ from: k, to: 7, tone: 'yellow' as const, style: 'bracket' as const }] : []),
  ...crosses.map((at) => ({ from: at, tone: 'red' as const, style: 'cross' as const })),
];

const spec: ScribbleSpec = {
  itemId: 'imp-75-minimum-deletions-to-make-string-balanced',
  solution: {
    approachId: 'split-point-prefix-suffix-counts',
    label: 'Split-point prefix/suffix counts',
    file: 'variants/split-point-counts.go',
  },
  title: 'Minimum Deletions by sliding a wall',
  kicker: 'Put a wall in the fruit row: apples left, bananas right — where is it cheapest?',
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
        footer: 'This time: choose where the bananas start.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Choose at each apple, or pick a wall?',
      tone: 'pink',
      body: [
        'The main way walks the stand once, and at every apple picks the cheaper fix: take this apple away, or take away every banana before it.',
        'This way imagines a [[purple|wall]] in the row: apples must stay left of it, bananas right of it. Every banana left of the wall and every apple right of it must go. Try every wall and keep the cheapest.',
      ],
      note: 'Both are O(n) time with a few counters. This way walks the row twice: once to count apples, once to slide the wall.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the removals',
        cards: [
          {
            title: 'Choose per apple',
            lines: ['walk once, count bananas', 'at an apple: remove it', 'or the bananas before'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Pick a wall',
            lines: ['apples left, bananas right', 'remove b left + a right', 'try every wall'],
            value: 'O(n)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we follow the wall.',
      },
    },
    {
      id: 'the-wall',
      label: 'Put up a wall',
      title: 'A wall splits the row in two',
      tone: 'orange',
      body: [
        'Any balanced row has a spot where the apples end and the bananas begin. Put a [[purple|wall]] there.',
        'Left of the wall only apples may stay, so every [[yellow|banana]] there goes. Right of the wall only bananas may stay, so every [[green|apple]] there goes.',
      ],
      note: 'The wall arrow points at the first fruit on the banana side.',
      scene: {
        ...stand,
        headline: 'Remove = bananas left + apples right',
        frames: [
          {
            hint: 'Wall before box 4: one banana left of it (box 2), one apple right of it (box 6). Remove 2.',
            pointers: [{ at: 4, label: 'wall', tone: 'purple' }],
            marks: sides(4, [2, 6]),
            board: [
              { label: 'b left', value: '1', tone: 'yellow' },
              { label: 'a right', value: '1', tone: 'green' },
              { label: 'remove', value: '1 + 1 = 2', tone: 'purple' },
            ],
            say: { text: 'left of the wall: only a · right: only b', tone: 'purple' },
          },
          {
            hint: 'Wall before box 6: three bananas on the left, one apple on the right. Remove 4 — worse.',
            pointers: [{ at: 6, label: 'wall', tone: 'purple' }],
            marks: sides(6, [2, 4, 5, 6]),
            board: [
              { label: 'b left', value: '3', tone: 'yellow' },
              { label: 'a right', value: '1', tone: 'green' },
              { label: 'remove', value: '3 + 1 = 4', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'count-apples',
      label: 'Count the apples',
      title: 'First walk: count every apple',
      tone: 'green',
      body: [
        'Start with the wall at the very front, before box 0. Then everything is on the banana side — so every apple would have to go.',
        'That is why the code first walks the row just to count the [[green|apples]].',
      ],
      note: 'remainingA = apples still right of the wall. leftB = bananas left of it.',
      scene: {
        ...stand,
        headline: 'Wall at the front',
        frames: [
          {
            hint: 'Count the apples: boxes 0, 1, 3 and 6. remainingA = 4.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'ring' },
              { from: 3, tone: 'green', style: 'ring' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'remainingA', value: '4', tone: 'green' }],
          },
          {
            hint: 'Wall before box 0: no bananas on the left, all 4 apples on the right. best starts at 4.',
            pointers: [{ at: 0, label: 'wall', tone: 'purple' }],
            marks: sides(0, [0, 1, 3, 6]),
            board: [
              { label: 'leftB', value: '0', tone: 'yellow' },
              { label: 'remainingA', value: '4', tone: 'green' },
              { label: 'best', value: '4', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'slide',
      label: 'Slide the wall',
      title: 'Slide the wall one fruit at a time',
      tone: 'purple',
      body: [
        'Moving the wall past one fruit changes just **one** count: passing a [[yellow|banana]] puts one more banana on the wrong side; passing an [[green|apple]] means one fewer apple to remove.',
        'After each move, check whether leftB + remainingA beats the best so far.',
      ],
      note: 'A tie does not replace best — only a smaller total does.',
      scene: {
        ...stand,
        headline: 'leftB + remainingA at every wall',
        frames: [
          {
            hint: 'Past apple 0: one fewer apple to remove. 0 + 3 = 3 — new best.',
            pointers: [{ at: 1, label: 'wall', tone: 'purple' }],
            marks: [...sides(1, [1, 3, 6]), { from: 0, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '0', tone: 'yellow' },
              { label: 'remainingA', value: '3', tone: 'green' },
              { label: 'remove', value: '0 + 3 = 3', tone: 'purple' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Past apple 1: 0 + 2 = 2 — new best.',
            pointers: [{ at: 2, label: 'wall', tone: 'purple' }],
            marks: [...sides(2, [3, 6]), { from: 1, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '0', tone: 'yellow' },
              { label: 'remainingA', value: '2', tone: 'green' },
              { label: 'remove', value: '0 + 2 = 2', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
            say: { text: 'remove the apples at 3 and 6', tone: 'pink' },
          },
          {
            hint: 'Past banana 2: it is now on the apple side. 1 + 2 = 3, not better.',
            pointers: [{ at: 3, label: 'wall', tone: 'purple' }],
            marks: [...sides(3, [2, 3, 6]), { from: 2, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '1', tone: 'yellow' },
              { label: 'remainingA', value: '2', tone: 'green' },
              { label: 'remove', value: '1 + 2 = 3', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Past apple 3: 1 + 1 = 2. A tie with best, so best stays 2.',
            pointers: [{ at: 4, label: 'wall', tone: 'purple' }],
            marks: [...sides(4, [2, 6]), { from: 3, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '1', tone: 'yellow' },
              { label: 'remainingA', value: '1', tone: 'green' },
              { label: 'remove', value: '1 + 1 = 2', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Past banana 4: 2 + 1 = 3.',
            pointers: [{ at: 5, label: 'wall', tone: 'purple' }],
            marks: [...sides(5, [2, 4, 6]), { from: 4, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '2', tone: 'yellow' },
              { label: 'remainingA', value: '1', tone: 'green' },
              { label: 'remove', value: '2 + 1 = 3', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Past banana 5: 3 + 1 = 4.',
            pointers: [{ at: 6, label: 'wall', tone: 'purple' }],
            marks: [...sides(6, [2, 4, 5, 6]), { from: 5, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '3', tone: 'yellow' },
              { label: 'remainingA', value: '1', tone: 'green' },
              { label: 'remove', value: '3 + 1 = 4', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Past apple 6: no apples left on the right. 3 + 0 = 3.',
            pointers: [{ at: 7, label: 'wall', tone: 'purple' }],
            marks: [...sides(7, [2, 4, 5]), { from: 6, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '3', tone: 'yellow' },
              { label: 'remainingA', value: '0', tone: 'green' },
              { label: 'remove', value: '3 + 0 = 3', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Past banana 7: the wall is past the end. All 4 bananas would go: 4 + 0 = 4. best = 2.',
            pointers: [{ at: 8, label: 'wall', tone: 'purple' }],
            marks: [...sides(8, [2, 4, 5, 7]), { from: 7, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'leftB', value: '4', tone: 'yellow' },
              { label: 'remainingA', value: '0', tone: 'green' },
              { label: 'remove', value: '4 + 0 = 4', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
            say: { text: 'cheapest wall: 2 removals', tone: 'pink' },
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
        'The cheapest wall costs [[pink|2]]. The first one found sits before box 2: take away the apples at 3 and 6.',
        'What is left is **a a b b b b** — every apple before every banana.',
      ],
      note: 'Answer: 2. The wall before box 4 ties (remove 2 and 6 → aaabbb), but a tie never replaces best.',
      scene: {
        ...stand,
        headline: 'Wall before box 2 → aabbbb',
        frames: [
          {
            hint: 'Cross out the apples at 3 and 6: a a b b b b remains.',
            pointers: [{ at: 2, label: 'wall', tone: 'purple' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'yellow', style: 'fill' },
              { from: 4, to: 5, tone: 'yellow', style: 'fill' },
              { from: 7, tone: 'yellow', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
              { from: 6, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'answer', value: '2', tone: 'pink' },
              { label: 'left over', value: 'aabbbb', tone: 'green' },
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
        'The first loop counts the apples — the wall at the front. The second loop slides the wall past one fruit at a time and keeps the cheapest total.',
      ],
      note: 'Two walks along the row and three numbers: remainingA, leftB and best.',
      scene: {
        kind: 'code',
        code: "func minimumDeletions(s string) int {\n\tremainingA := 0\n\tfor index := 0; index < len(s); index++ {\n\t\tif s[index] != 'b' {\n\t\t\tremainingA++\n\t\t}\n\t}\n\tleftB := 0\n\tbest := remainingA\n\tfor index := 0; index < len(s); index++ {\n\t\tif s[index] == 'b' {\n\t\t\tleftB++\n\t\t} else {\n\t\t\tremainingA--\n\t\t}\n\t\tif leftB+remainingA < best {\n\t\t\tbest = leftB + remainingA\n\t\t}\n\t}\n\treturn best\n}\n",
        notes: [
          {
            match: 'remainingA := 0',
            note: 'apples right of the wall (all, at first)',
            tone: 'green',
            role: 'setup',
            why: 'With the wall before box 0, every apple is on the wrong side; we first need to know how many.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'first walk over the fruit',
            tone: 'green',
            role: 'loop',
            why: 'This method pays an extra pass to count apples up front; the reference does it in one walk.',
          },
          {
            match: "if s[index] != 'b'",
            note: 'first walk: count every apple',
            tone: 'green',
            role: 'compare',
            why: 'Only apples need counting for the starting wall.',
          },
          {
            match: 'remainingA++',
            note: 'one more apple to the right',
            tone: 'green',
            role: 'update',
            why: '"aababbab" has 4 apples, so the wall before box 0 costs 4.',
          },
          {
            match: 'leftB := 0',
            note: 'bananas left of the wall',
            tone: 'yellow',
            role: 'setup',
            why: 'Nothing is left of the first wall, so no bananas to remove yet.',
          },
          {
            match: 'best := remainingA',
            note: 'wall before box 0: remove every apple',
            tone: 'purple',
            role: 'setup',
            why: 'That first wall is a real option, so its cost is the first best.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'slide the wall past one fruit',
            tone: 'yellow',
            role: 'loop',
            why: 'Every gap between fruit is a possible wall; each step moves it right by one.',
          },
          {
            match: "if s[index] == 'b'",
            note: 'the wall passes a banana…',
            tone: 'yellow',
            role: 'compare',
            why: 'The fruit the wall just passed changes exactly one of the two counts.',
          },
          {
            match: 'leftB++',
            note: '…now it is on the wrong side',
            tone: 'yellow',
            role: 'update',
            why: 'Bananas must be right of the wall, so this one now must go.',
          },
          {
            match: 'remainingA--',
            note: 'passed an apple: one fewer to remove',
            tone: 'green',
            role: 'update',
            why: 'The apple is now left of the wall, where it belongs.',
          },
          {
            match: 'if leftB+remainingA < best',
            note: 'is this wall cheaper?',
            tone: 'purple',
            role: 'compare',
            why: 'Cost = wrong-side bananas + wrong-side apples; past a1 it is 0 + 2 = 2.',
          },
          {
            match: 'best = leftB + remainingA',
            note: 'keep the cheaper wall',
            tone: 'purple',
            role: 'update',
            why: 'Strictly less only, so the first wall at cost 2 is the one kept.',
          },
          {
            match: 'return best',
            note: 'the cheapest wall',
            tone: 'pink',
            role: 'result',
            why: 'Every wall was tried; removing apples 3 and 6 leaves aabbbb, [[pink|2]] deletions.',
          },
        ],
        cost: {
          time: 'one walk to count, one to slide → O(n)',
          space: 'three counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
