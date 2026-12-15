import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: nums = [1, 2, 3, 4, 5, 6, 7], k = 3 → [5, 6, 7, 1, 2, 3, 4] (6 swaps over three flips). */

const deck = [1, 2, 3, 4, 5, 6, 7];
const flippedAll = [7, 6, 5, 4, 3, 2, 1];
const cut = [5, 6, 7, 1, 2, 3, 4];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-rotate-array',
  title: 'How Rotate Array works',
  kicker: 'Seven cards on a table, one cut of the deck, and three flips',
  steps: [
    {
      id: 'story',
      label: 'Cut the deck',
      title: 'Cut the deck',
      tone: 'teal',
      body: [
        'Seven cards lie in a row: [[teal|1 2 3 4 5 6 7]]. You want to **cut the deck**: lift the last [[orange|3 cards]] and put them at the front, still in their order.',
        'The result should be 5 6 7 1 2 3 4. But the table only has room for **one row** — no second row to copy into.',
      ],
      note: 'Rotate right by k = 3: every card moves 3 spots right, and cards that fall off the end wrap round to the front.',
      scene: {
        kind: 'story',
        headline: 'Move the last 3 cards to the front',
        props: [
          { icon: 'cards', label: 'Seven cards', sub: '1 2 3 4 5 6 7', tone: 'teal' },
          {
            icon: 'box',
            label: 'Cut the last 3',
            sub: 'move to the front',
            tone: 'orange',
            badge: 'k = 3',
          },
          { icon: 'flag', label: 'Goal', sub: '5 6 7 1 2 3 4', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'One row of table space — rearrange it in place.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways to cut',
      title: 'Slide, copy, or flip?',
      tone: 'pink',
      body: [
        'Sliding every card one spot right, k times over, is n × k moves. Copying into a second row is quick but needs **n more spots** of table.',
        'The clever way uses only [[green|flips]] — reversing a stretch of cards — and needs no extra room at all.',
      ],
      note: 'Flipping a stretch is just the Reverse Array trick: swap the ends, step inward.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to cut the deck',
        cards: [
          {
            title: 'One step × 3',
            lines: ['slide all 1 right', 'then do it again', 'and again…'],
            value: 'n × k',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Second row',
            lines: ['copy each card', 'to its new spot', 'needs n spots'],
            value: '+n room',
            tone: 'orange',
            icon: 'shelf',
          },
          {
            title: 'Three flips',
            lines: ['flip the row', 'flip each pile', 'zero extra room'],
            value: 'O(n)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Let’s see why three flips make a cut.',
      },
    },
    {
      id: 'idea',
      label: 'Flip, then flip back',
      title: 'Flip all, then flip each pile',
      tone: 'orange',
      body: [
        'Flip the whole row and the last 3 cards jump to the front — but **backwards**: 7 6 5. The other cards are backwards too: 4 3 2 1.',
        'Flip each of those two piles once more and both read the right way round. [[orange|Three flips = one cut.]]',
      ],
      note: 'Flip a pile twice and it is back to normal. That is the whole trick.',
      scene: {
        kind: 'array',
        headline: 'Three rows, three moments',
        rows: [
          { label: 'start', values: deck },
          { label: 'flip all', values: flippedAll },
          { label: 'flip piles', values: cut },
        ],
        frames: [
          {
            hint: 'Flip the whole row: the last 3 cards (5 6 7) land at the front, but as 7 6 5.',
            marks: [
              { row: 0, from: 4, to: 6, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'Flip each pile on its own: 7 6 5 → 5 6 7 and 4 3 2 1 → 1 2 3 4.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, to: 6, tone: 'teal', style: 'bracket' },
              { row: 2, from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 2, from: 3, to: 6, tone: 'teal', style: 'fill' },
            ],
            say: { text: '5 6 7 1 2 3 4 — the deck is cut', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'flip-all',
      label: 'Flip the whole row',
      title: 'Flip 1: the whole row',
      tone: 'blue',
      body: [
        'A flip is two fingers: [[blue|l]] on the left end, [[orange|r]] on the right end. Swap, step both inward, and stop when they meet.',
        'First, k %= n keeps k small. Then flip number one covers the **whole row**, slots 0 to 6.',
      ],
      note: 'If k were 10, k %= n would make it 3: ten spots right on a row of 7 is the same as three.',
      scene: {
        kind: 'array',
        headline: 'reverse(0, 6)',
        rows: [{ values: deck }],
        frames: [
          {
            hint: 'k %= n: 3 % 7 = 3. Now flip slots 0–6, with l = 0 and r = 6.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            board: [{ label: 'k', value: '3 % 7 = 3', tone: 'yellow' }],
          },
          {
            hint: 'Swap 1 and 7, then l and r step inward.',
            values: [[7, 2, 3, 4, 5, 6, 1]],
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 6, tone: 'purple', label: 'swap', both: true }],
          },
          {
            hint: 'l = 1, r = 5: swap 2 and 6.',
            values: [[7, 6, 3, 4, 5, 2, 1]],
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 5, tone: 'purple', label: 'swap', both: true }],
          },
          {
            hint: 'l = 2, r = 4: swap 3 and 5.',
            values: [[7, 6, 5, 4, 3, 2, 1]],
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 4, tone: 'purple', label: 'swap', both: true }],
          },
          {
            hint: 'l = r = 3: the fingers meet, so flip 1 is done. The row reads 7 6 5 4 3 2 1.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'purple', style: 'fill' }],
            say: { text: 'the cut cards are in front — but backwards', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'flip-piles',
      label: 'Flip each pile back',
      title: 'Flips 2 and 3: each pile',
      tone: 'green',
      body: [
        'Pile one is the first k = 3 slots, [[purple|0 to 2]]. Pile two is the rest, [[teal|3 to 6]].',
        'Flip each pile with the same two-finger trick. Press play to watch the cards turn the right way round.',
      ],
      note: 'reverse(0, k − 1), then reverse(k, n − 1).',
      scene: {
        kind: 'array',
        headline: 'reverse(0, 2), then reverse(3, 6)',
        rows: [{ values: flippedAll }],
        frames: [
          {
            hint: 'Pile one is slots 0–2 (7 6 5). Pile two is slots 3–6 (4 3 2 1).',
            marks: [
              { from: 0, to: 2, tone: 'purple', style: 'bracket' },
              { from: 3, to: 6, tone: 'teal', style: 'bracket' },
            ],
          },
          {
            hint: 'Flip pile one: l = 0, r = 2. Swap 7 and 5.',
            values: [[5, 6, 7, 4, 3, 2, 1]],
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 2, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 0, to: 2, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'l = r = 1: pile one is done — 5 6 7, in their old order.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 1, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Flip pile two: l = 3, r = 6. Swap 4 and 1.',
            values: [[5, 6, 7, 1, 3, 2, 4]],
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 3, to: 6, tone: 'teal', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 6, tone: 'teal', style: 'bracket' },
            ],
          },
          {
            hint: 'l = 4, r = 5: swap 3 and 2.',
            values: [[5, 6, 7, 1, 2, 3, 4]],
            pointers: [
              { at: 4, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 4, to: 5, tone: 'teal', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 6, tone: 'teal', style: 'bracket' },
            ],
          },
          {
            hint: 'l = 5, r = 4: the fingers crossed, so pile two is done — 1 2 3 4.',
            pointers: [
              { at: 5, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 6, tone: 'green', style: 'done' }],
            say: { text: '5 6 7 1 2 3 4 ✓', tone: 'pink' },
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
        'Three flips gave [[pink|5 6 7 1 2 3 4]]: the deck is cut, and every card kept its order inside its pile.',
        'Count the swaps: 3 + 1 + 2 = 6. No card was swapped more than twice, and the table never needed a second row.',
      ],
      note: 'Nothing is returned: nums itself is the rotated row.',
      scene: {
        kind: 'array',
        headline: 'The last 3 cards are now in front',
        rows: [{ values: cut }],
        frames: [
          {
            hint: 'The cut cards 5 6 7 lead, followed by 1 2 3 4, both in their old order.',
            marks: [
              { from: 0, to: 2, tone: 'purple', style: 'fill' },
              { from: 3, to: 6, tone: 'teal', style: 'fill' },
              { from: 0, to: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'nums', value: '5 6 7 1 2 3 4', tone: 'pink' },
              { label: 'swaps', value: '3 + 1 + 2 = 6', tone: 'blue' },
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
        'One little flip helper, called three times. Each coloured line is something you just played.',
      ],
      note: 'The helper is a Go closure: it can see nums without being passed it.',
      scene: {
        kind: 'code',
        code: 'func rotateArray(nums []int, k int) {\n\tn := len(nums)\n\tif n == 0 {\n\t\treturn\n\t}\n\tk %= n\n\treverse := func(l, r int) {\n\t\tfor l < r {\n\t\t\tnums[l], nums[r] = nums[r], nums[l]\n\t\t\tl++\n\t\t\tr--\n\t\t}\n\t}\n\treverse(0, n-1)\n\treverse(0, k-1)\n\treverse(k, n-1)\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'seven cards',
            tone: 'teal',
            role: 'setup',
            why: 'Both the wrap-around and the flips are measured against n.',
          },
          {
            match: 'if n == 0',
            note: 'no cards: nothing to do',
            tone: 'red',
            role: 'guard',
            why: 'k % 0 would crash, so an empty row leaves right away.',
          },
          {
            match: 'return',
            note: 'leave the empty row alone',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to rotate.',
          },
          {
            match: 'k %= n',
            note: 'k bigger than n? wrap it round',
            tone: 'yellow',
            role: 'update',
            why: 'Cutting 10 cards off a 7-card deck is the same as cutting 3, so only k mod n matters.',
          },
          {
            match: 'reverse := func',
            note: 'the flip: two fingers walking inward',
            tone: 'blue',
            role: 'setup',
            why: 'All three flips use the same trick, so it is written once as a little helper.',
          },
          {
            match: 'for l < r',
            note: 'until the fingers meet',
            tone: 'blue',
            role: 'loop',
            why: 'When the fingers meet or pass, the stretch is fully reversed.',
          },
          {
            match: 'nums[l], nums[r] = ',
            note: 'swap the two ends of the stretch',
            tone: 'purple',
            role: 'move',
            why: 'Swapping in place is why the table never needs a second row.',
          },
          {
            match: 'l++',
            note: 'left finger in',
            tone: 'blue',
            role: 'move',
            why: 'Step inward from the left.',
          },
          {
            match: 'r--',
            note: 'right finger in',
            tone: 'orange',
            role: 'move',
            why: 'Step inward from the right.',
          },
          {
            match: 'reverse(0, n-1)',
            note: 'flip 1: the whole row',
            tone: 'purple',
            role: 'recurse',
            why: 'The last 3 cards jump to the front, but backwards: 7 6 5 4 3 2 1.',
          },
          {
            match: 'reverse(0, k-1)',
            note: 'flip 2: pile one, the first k cards',
            tone: 'purple',
            role: 'recurse',
            why: '7 6 5 turns the right way round: 5 6 7.',
          },
          {
            match: 'reverse(k, n-1)',
            note: 'flip 3: pile two, the rest',
            tone: 'teal',
            role: 'recurse',
            why: '4 3 2 1 becomes 1 2 3 4 — the deck is cut after 6 swaps in all.',
          },
        ],
        cost: {
          time: 'each card is swapped at most twice → O(n)',
          space: 'just l, r and k — no second row → O(1)',
        },
      },
    },
  ],
};

export default spec;
