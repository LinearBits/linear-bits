import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: nums = [2, 3, 4, 5] → [60, 40, 30, 24]. */

const rolls = [2, 3, 4, 5];
const blank = '';

const leftRows: ArrayScene['rows'] = [
  { label: 'rolls', values: rolls },
  { label: 'out', values: [blank, blank, blank, blank] },
];

const rightRows: ArrayScene['rows'] = [
  { label: 'rolls', values: rolls },
  { label: 'out', values: [1, 2, 6, 24] },
];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-self-exclude-product',
  title: 'How Self exclude product works',
  kicker: 'Four friends, four dice, and a calculator with a broken ÷ key',
  steps: [
    {
      id: 'story',
      label: 'The dice',
      title: 'Everyone except me',
      tone: 'teal',
      body: [
        'Four friends roll dice: [[teal|2, 3, 4, 5]]. For each friend, multiply everyone **else’s** roll. Friend 0 gets 3 × 4 × 5 = 60.',
        'The catch: the calculator’s [[red|÷ key is broken]]. You can’t multiply everything and then divide each friend back out.',
      ],
      note: 'Dividing would break anyway if somebody’s number were 0.',
      scene: {
        kind: 'story',
        headline: 'Multiply everyone except yourself',
        props: [
          {
            icon: 'person',
            label: 'Four friends',
            sub: 'rolled 2 3 4 5',
            tone: 'teal',
            badge: '4',
          },
          { icon: 'phone', label: 'Calculator', sub: '÷ key is broken', tone: 'red' },
          { icon: 'gift', label: 'For each friend', sub: 'the others, ×', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'no ÷', tone: 'faint', dashed: true },
        ],
        footer: 'Answer: one number per friend, in order.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Redo, divide, or split?',
      tone: 'pink',
      body: [
        'Redoing the multiplication for every friend works, but that is n friends × n rolls of work. Dividing the total is quick — and not allowed.',
        'The trick: split “everyone else” into the friends on my [[blue|left]] and the friends on my [[orange|right]].',
      ],
      note: 'Two walks along the row, and no ÷ anywhere.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to skip yourself',
        cards: [
          {
            title: 'Redo each',
            lines: ['for every friend', 'multiply the rest', 'n × n work'],
            value: 'slow',
            tone: 'orange',
            icon: 'clock',
          },
          {
            title: 'Total ÷ me',
            lines: ['120 ÷ 2 = 60…', 'needs the ÷ key', 'fails on a 0'],
            value: 'broken',
            tone: 'red',
            icon: 'phone',
          },
          {
            title: 'Left × right',
            lines: ['my left part', 'times my right', 'two walks'],
            value: '2 walks',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Left × right',
      title: 'Everyone else = left × right',
      tone: 'orange',
      body: [
        'Everyone except friend i is just everyone [[blue|to the left of i]] and everyone [[orange|to the right of i]].',
        'For friend 2: left 2 × 3 = 6, right 5, so 6 × 5 = 30. One walk can collect every left part, another walk every right part.',
      ],
      note: 'Nobody on your left? That part is 1 — multiplying by 1 changes nothing.',
      scene: {
        kind: 'array',
        headline: 'Friend 2: left part × right part',
        rows: [{ label: 'rolls', values: rolls }],
        frames: [
          {
            hint: 'Skip friend 2. Left of them: 2 × 3 = 6. Right of them: 5. So 6 × 5 = 30.',
            pointers: [{ at: 2, label: 'me', tone: 'pink' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'left', value: '2 × 3 = 6', tone: 'blue' },
              { label: 'right', value: '5', tone: 'orange' },
              { label: 'out[2]', value: '6 × 5 = 30', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'left-walk',
      label: 'Walk left to right',
      title: 'First walk: the left parts',
      tone: 'blue',
      body: [
        'Walk left to right, writing each friend’s [[blue|left part]] into out. Friend 0 has nobody on the left, so out[0] = 1.',
        'Each next box is the box before it, times the roll before it.',
      ],
      note: 'out[i] = out[i − 1] × nums[i − 1]',
      scene: {
        kind: 'array',
        headline: 'out[i] = product of everyone left of i',
        rows: leftRows,
        frames: [
          {
            hint: 'Nobody left of friend 0: out[0] = 1.',
            values: [rolls, [1, blank, blank, blank]],
            pointers: [{ row: 1, at: 0, label: 'i', tone: 'blue' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'out[1] = out[0] × roll 0 = 1 × 2 = 2.',
            values: [rolls, [1, 2, blank, blank]],
            pointers: [{ row: 1, at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
              { row: 0, from: 0, tone: 'blue', style: 'bracket' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'blue', label: '× 2' }],
          },
          {
            hint: 'out[2] = out[1] × roll 1 = 2 × 3 = 6.',
            values: [rolls, [1, 2, 6, blank]],
            pointers: [{ row: 1, at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'blue', label: '× 3' }],
          },
          {
            hint: 'out[3] = out[2] × roll 2 = 6 × 4 = 24. Every left part is in.',
            values: [rolls, [1, 2, 6, 24]],
            pointers: [{ row: 1, at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 3, tone: 'blue', style: 'fill' },
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
            ],
            hops: [{ row: 1, from: 2, to: 3, tone: 'blue', label: '× 4' }],
          },
        ],
      },
    },
    {
      id: 'right-walk',
      label: 'Walk right to left',
      title: 'Second walk: times the right parts',
      tone: 'orange',
      body: [
        'Now walk back from the right, carrying one number, [[orange|suffix]]: the product of everyone to the right so far. It starts at 1.',
        'At each friend: multiply their box by suffix, **then** multiply their own roll into suffix for the next friend.',
      ],
      note: 'Multiply first, then update suffix — so a friend never counts their own roll.',
      scene: {
        kind: 'array',
        headline: 'out[i] × product of everyone right of i',
        rows: rightRows,
        frames: [
          {
            hint: 'Start at the right end with suffix = 1 (nobody to the right yet).',
            pointers: [{ row: 1, at: 3, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 0, to: 3, tone: 'blue', style: 'fill' }],
            board: [{ label: 'suffix', value: '1', tone: 'orange' }],
          },
          {
            hint: 'i = 3: out[3] = 24 × 1 = 24. Then suffix = 1 × 5 = 5.',
            pointers: [{ row: 1, at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'suffix', value: '1 → 5', tone: 'orange' }],
          },
          {
            hint: 'i = 2: out[2] = 6 × 5 = 30. Then suffix = 5 × 4 = 20.',
            values: [rolls, [1, 2, 30, 24]],
            pointers: [{ row: 1, at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'suffix', value: '5 → 20', tone: 'orange' }],
          },
          {
            hint: 'i = 1: out[1] = 2 × 20 = 40. Then suffix = 20 × 3 = 60.',
            values: [rolls, [1, 40, 30, 24]],
            pointers: [{ row: 1, at: 1, label: 'i', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
              { row: 1, from: 1, to: 3, tone: 'green', style: 'done' },
              { row: 0, from: 2, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'suffix', value: '20 → 60', tone: 'orange' }],
          },
          {
            hint: 'i = 0: out[0] = 1 × 60 = 60. (suffix becomes 120, never used.)',
            values: [rolls, [60, 40, 30, 24]],
            pointers: [{ row: 1, at: 0, label: 'i', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 0, from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'suffix', value: '60 → 120', tone: 'orange' }],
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
        'out is [[pink|60, 40, 30, 24]]. Check one: friend 1 skips the 3, and 2 × 4 × 5 = 40. ✓',
        'Two walks, a single extra number, and the ÷ key never got pressed.',
      ],
      note: 'Answer: [60, 40, 30, 24].',
      scene: {
        kind: 'array',
        headline: 'Each box skips its own roll',
        rows: [
          { label: 'rolls', values: rolls },
          { label: 'out', values: [60, 40, 30, 24] },
        ],
        frames: [
          {
            hint: '3×4×5 = 60, 2×4×5 = 40, 2×3×5 = 30, 2×3×4 = 24.',
            marks: [
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '60 40 30 24', tone: 'pink' }],
            say: { text: 'no ÷ used', tone: 'green' },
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
        'The out array holds the left parts first; the second loop multiplies the right parts in.',
      ],
      note: 'The answer array itself is the only array — besides it, one number.',
      scene: {
        kind: 'code',
        code: 'func selfExcludeProduct(nums []int) []int {\n\tn := len(nums)\n\tout := make([]int, n)\n\tout[0] = 1\n\tfor i := 1; i < n; i++ {\n\t\tout[i] = out[i-1] * nums[i-1]\n\t}\n\tsuffix := 1\n\tfor i := n - 1; i >= 0; i-- {\n\t\tout[i] *= suffix\n\t\tsuffix *= nums[i]\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'four friends',
            tone: 'teal',
            role: 'setup',
            why: 'The answer row and both walks are sized by n, so the number of friends is read once.',
          },
          {
            match: 'out := make',
            note: 'one answer box per friend',
            tone: 'blue',
            role: 'setup',
            why: 'The answer row doubles as storage for the left parts, so no extra row is needed.',
          },
          {
            match: 'out[0] = 1',
            note: 'nobody left of friend 0',
            tone: 'blue',
            role: 'store',
            why: 'An empty product is 1, so multiplying by it changes nothing.',
          },
          {
            match: 'for i := 1',
            note: 'first walk, left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Each left part builds on the one before it, so one walk fills them all.',
          },
          {
            match: 'out[i] = out[i-1] * nums[i-1]',
            note: 'left part: box before × roll before',
            tone: 'blue',
            role: 'store',
            why: 'Friend 2’s left part is friend 1’s (2) × roll 3 = 6 — no redoing.',
          },
          {
            match: 'suffix := 1',
            note: 'nobody to the right yet',
            tone: 'orange',
            role: 'setup',
            why: 'One running number replaces a whole row of right parts.',
          },
          {
            match: 'for i := n - 1; i >= 0; i--',
            note: 'walk back from the right',
            tone: 'orange',
            role: 'loop',
            why: 'Right parts grow from the right end, so this walk goes backwards.',
          },
          {
            match: 'out[i] *= suffix',
            note: 'times my right part…',
            tone: 'green',
            role: 'update',
            why: 'left × right = everyone except me, and the ÷ key is never pressed.',
          },
          {
            match: 'suffix *= nums[i]',
            note: '…then multiply my roll into suffix',
            tone: 'orange',
            role: 'update',
            why: 'My roll joins suffix only **after** my box is done, so I never count myself.',
          },
          {
            match: 'return out',
            note: 'everyone-but-me products',
            tone: 'pink',
            role: 'result',
            why: '60, 40, 30, 24.',
          },
        ],
        cost: {
          time: 'two walks over n rolls → O(n)',
          space: 'one extra number, suffix (out is the answer) → O(1)',
        },
      },
    },
  ],
};

export default spec;
