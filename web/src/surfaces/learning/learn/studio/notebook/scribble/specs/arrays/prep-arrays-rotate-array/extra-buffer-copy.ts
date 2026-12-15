import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [1, 2, 3, 4, 5, 6, 7], k = 3 → [5, 6, 7, 1, 2, 3, 4].
 * k %= 7 keeps 3. A second row of 7 zeros; card at index i goes to (i + 3) % 7:
 *   1 → 3, 2 → 4, 3 → 5, 4 → 6, 5 → 0 (wraps), 6 → 1, 7 → 2
 *   second row [5, 6, 7, 1, 2, 3, 4], then copy it back over nums.
 * (k = 10 gives the same row: 10 % 7 = 3.)
 */

const deck = [1, 2, 3, 4, 5, 6, 7];
const cut = [5, 6, 7, 1, 2, 3, 4];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-rotate-array',
  solution: {
    approachId: 'extra-buffer-copy',
    label: 'Extra-buffer rotation',
    file: 'variants/extra-buffer.go',
  },
  title: 'Rotate Array with a second row',
  kicker: 'Seven cards, a borrowed second row, and every card sliding k spots along',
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
        footer: 'This time we bend the rule: borrow a second row.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Three flips, or a second row?',
      tone: 'pink',
      body: [
        'The main way flips the whole row, then flips each pile back — no extra room at all.',
        'This way is more direct: work out where each card must land, put it there in a [[green|second row]], then copy that row back. Both take O(n) time, but this one borrows n extra spots of table.',
      ],
      note: 'It is the “Second row” idea from the main explainer, followed all the way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to cut the deck',
        cards: [
          {
            title: 'Three flips',
            lines: ['flip the row', 'flip each pile back', 'zero extra room'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Second row',
            lines: ['each card → spot + k', 'wrap past the end', 'then copy all back'],
            value: '+n room',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the second row, to see what it costs.',
      },
    },
    {
      id: 'idea',
      label: 'Slide and wrap',
      title: 'New spot = (spot + k) % n',
      tone: 'orange',
      body: [
        'Every card slides [[orange|k = 3]] spots to the right. Card 2 sits at spot 1, so it lands on spot 1 + 3 = 4.',
        'Card 6 sits at spot 5: 5 + 3 = 8 is past the end of a 7-card row. **% 7** wraps it round: 8 % 7 = 1, near the front.',
      ],
      note: '% n is the remainder after dividing by n — it is what makes the row a circle.',
      scene: {
        kind: 'array',
        headline: 'Where each card lands',
        rows: [
          { label: 'card', values: deck },
          { label: 'new spot', values: [3, 4, 5, 6, 0, 1, 2] },
        ],
        frames: [
          {
            hint: 'Card 2 at spot 1: (1 + 3) % 7 = 4. It just slides right.',
            marks: [
              { row: 0, from: 1, tone: 'teal', style: 'ring' },
              { row: 1, from: 1, tone: 'teal', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'teal', label: '1 + 3' }],
            board: [{ label: 'new spot', value: '(1 + 3) % 7 = 4', tone: 'teal' }],
          },
          {
            hint: 'Card 6 at spot 5: 5 + 3 = 8 runs off the end, and 8 % 7 = 1 wraps it to the front.',
            marks: [
              { row: 0, from: 5, tone: 'orange', style: 'ring' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 5], to: [1, 5], tone: 'orange', label: '5 + 3' }],
            board: [{ label: 'new spot', value: '(5 + 3) % 7 = 1', tone: 'orange' }],
            say: { text: 'off the end? wrap round to the front', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the second row',
      title: 'Each card lands in the second row',
      tone: 'green',
      body: [
        'First k %= n keeps k small. Then the code makes a [[purple|second row]] of 7 spots — a new Go slice starts full of zeros.',
        'It walks the first row left to right and puts each card at (index + k) % n in the second row.',
      ],
      note: 'If k were 10, k %= n would make it 3: ten spots right on a row of 7 is the same as three.',
      scene: {
        kind: 'array',
        headline: 'rotated[(index + k) % n] = value',
        rows: [
          { label: 'nums', values: deck },
          { label: 'rotated', values: [0, 0, 0, 0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'k %= n: 3 % 7 = 3. make gives a second row of 7 spots, all 0.',
            board: [
              { label: 'k', value: '3 % 7 = 3', tone: 'yellow' },
              { label: 'extra spots', value: '7', tone: 'purple' },
            ],
          },
          {
            hint: 'index 0, card 1 → (0 + 3) % 7 = spot 3.',
            values: [deck, [0, 0, 0, 1, 0, 0, 0]],
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 3], tone: 'teal', label: 'spot 3' }],
            marks: [{ row: 1, from: 3, tone: 'teal', style: 'fill' }],
          },
          {
            hint: 'index 1, card 2 → (1 + 3) % 7 = spot 4.',
            values: [deck, [0, 0, 0, 1, 2, 0, 0]],
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 4], tone: 'teal', label: 'spot 4' }],
            marks: [{ row: 1, from: 3, to: 4, tone: 'teal', style: 'fill' }],
          },
          {
            hint: 'index 2, card 3 → (2 + 3) % 7 = spot 5.',
            values: [deck, [0, 0, 0, 1, 2, 3, 0]],
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 5], tone: 'teal', label: 'spot 5' }],
            marks: [{ row: 1, from: 3, to: 5, tone: 'teal', style: 'fill' }],
          },
          {
            hint: 'index 3, card 4 → (3 + 3) % 7 = spot 6, the last spot.',
            values: [deck, [0, 0, 0, 1, 2, 3, 4]],
            pointers: [{ at: 3, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 6], tone: 'teal', label: 'spot 6' }],
            marks: [{ row: 1, from: 3, to: 6, tone: 'teal', style: 'fill' }],
          },
          {
            hint: 'index 4, card 5 → 4 + 3 = 7 runs off the end; 7 % 7 = spot 0.',
            values: [deck, [5, 0, 0, 1, 2, 3, 4]],
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 0], tone: 'purple', label: 'wrap → 0' }],
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, to: 6, tone: 'teal', style: 'fill' },
            ],
          },
          {
            hint: 'index 5, card 6 → (5 + 3) % 7 = spot 1.',
            values: [deck, [5, 6, 0, 1, 2, 3, 4]],
            pointers: [{ at: 5, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 5], to: [1, 1], tone: 'purple', label: 'wrap → 1' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, to: 6, tone: 'teal', style: 'fill' },
            ],
          },
          {
            hint: 'index 6, card 7 → (6 + 3) % 7 = spot 2. The second row reads 5 6 7 1 2 3 4.',
            values: [deck, cut],
            pointers: [{ at: 6, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 6], to: [1, 2], tone: 'purple', label: 'wrap → 2' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, to: 6, tone: 'teal', style: 'fill' },
            ],
            say: { text: 'the second row is cut — nums is not, yet', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'copy-back',
      label: 'Copy it back',
      title: 'Copy the second row back',
      tone: 'blue',
      body: [
        'The answer has to live in **nums**, the first row. So copy(nums, rotated) writes every spot of the second row back over the first.',
        'After that the borrowed row is not needed any more, and Go throws it away.',
      ],
      note: 'Seven writes to fill the second row, seven more to copy it back.',
      scene: {
        kind: 'array',
        headline: 'copy(nums, rotated)',
        rows: [
          { label: 'nums', values: deck },
          { label: 'rotated', values: cut },
        ],
        frames: [
          {
            hint: 'Before the copy: nums still reads 1 2 3 4 5 6 7.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, to: 6, tone: 'teal', style: 'fill' },
            ],
          },
          {
            hint: 'copy writes all seven spots of rotated over nums, left to right.',
            values: [cut, cut],
            marks: [
              { row: 0, from: 0, to: 6, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, to: 6, tone: 'teal', style: 'fill' },
            ],
            board: [{ label: 'copied', value: '7 spots', tone: 'blue' }],
          },
          {
            hint: 'nums is cut. The borrowed row has done its job and is thrown away.',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'pink', style: 'done' },
              { row: 1, from: 0, to: 6, tone: 'faint', style: 'cross' },
            ],
            say: { text: 'borrowed, used, given back', tone: 'blue' },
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
        'nums now reads [[pink|5 6 7 1 2 3 4]]: the deck is cut, and every card kept its order inside its pile.',
        'No swaps at all — each card was placed once and copied back once.',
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
              { label: 'extra spots', value: '7, for a while', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Room it borrows',
      title: 'The second row grows with the first',
      tone: 'purple',
      body: [
        'The second row is always as long as the first. Seven cards borrow 7 spots; a million cards borrow a million.',
        'The three flips need just two fingers, however long the row is.',
      ],
      note: 'Simple and quick — but the table must have room for a whole second row.',
      scene: {
        kind: 'growth',
        headline: 'Extra spots the second row takes',
        rows: [
          { left: '7 cards', right: '7 extra spots' },
          { left: '1,000 cards', right: '1,000 extra spots' },
          { left: '1 million', right: '1 million extra' },
        ],
        mood: 'worried',
        footer: 'Three flips: 0 extra spots, any length.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Wrap k, fill a second row with one loop, copy it back. Each coloured line is something you just played.',
      ],
      note: 'The empty check comes first: k % 0 would crash the program.',
      scene: {
        kind: 'code',
        code: 'func rotateArray(nums []int, k int) {\n\tn := len(nums)\n\tif n == 0 {\n\t\treturn\n\t}\n\tk %= n\n\trotated := make([]int, n)\n\tfor index, value := range nums {\n\t\trotated[(index+k)%n] = value\n\t}\n\tcopy(nums, rotated)\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'n cards in the row',
            tone: 'teal',
            role: 'setup',
            why: 'n is used for the wrap, the new row and every landing spot, so it is read once.',
          },
          {
            match: 'if n == 0',
            note: 'no cards: stop before % 0 crashes',
            tone: 'red',
            role: 'guard',
            why: 'k % 0 would crash Go, and an empty row has nothing to cut anyway.',
          },
          {
            match: 'return',
            note: 'nothing to rotate',
            tone: 'red',
            role: 'guard',
            why: 'An empty row rotated by anything is still empty.',
          },
          {
            match: 'k %= n',
            note: 'k bigger than n? wrap it round',
            tone: 'yellow',
            role: 'update',
            why: 'Rotating by 7 puts every card back, so k = 10 acts just like k = 3.',
          },
          {
            match: 'rotated := make([]int, n)',
            note: 'a second row of n spots, all 0',
            tone: 'purple',
            role: 'setup',
            why: 'A separate row means no card is overwritten before it moves — at the cost of n extra spots.',
          },
          {
            match: 'for index, value := range nums',
            note: 'each card in turn',
            tone: 'blue',
            role: 'loop',
            why: 'Each card is placed exactly once, so the walk is O(n) with no swaps.',
          },
          {
            match: 'rotated[(index+k)%n] = value',
            note: 'k spots right, wrapping past the end',
            tone: 'teal',
            role: 'store',
            why: 'Card 5 at spot 4 lands on (4 + 3) % 7 = 0: the % sends cards past the end back to the front.',
          },
          {
            match: 'copy(nums, rotated)',
            note: 'copy the new row back into nums',
            tone: 'pink',
            role: 'store',
            why: 'The answer must live in nums, so the second row is copied back over it.',
          },
        ],
        cost: {
          time: 'one pass to place, one copy back → O(n)',
          space: 'a whole second row of n spots → O(n)',
        },
      },
    },
  ],
};

export default spec;
