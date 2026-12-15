import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: [1, 3, 5, 4, 2] → [1, 4, 2, 3, 5]. Wrap-around: [3, 2, 1] → [1, 2, 3]. */

const tiles = [1, 3, 5, 4, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-next-permutation',
  title: 'How Next permutation works',
  kicker: 'Five number tiles on the fridge, and the very next number they can make',
  steps: [
    {
      id: 'story',
      label: 'The fridge tiles',
      title: 'The next number up',
      tone: 'teal',
      body: [
        'Five number tiles on the fridge read [[teal|13542]]. Rearrange the **same** tiles into the very next bigger number — not just any bigger one, the smallest one that beats it.',
        'If no bigger arrangement exists (like 54321), wrap around to the smallest one: 12345.',
      ],
      note: 'The tiles are rearranged in place — nothing is returned.',
      scene: {
        kind: 'story',
        headline: 'Same five tiles, next number up',
        props: [
          { icon: 'letters', label: 'Five tiles', sub: '1 3 5 4 2', tone: 'teal', badge: '13542' },
          { icon: 'stairs', label: 'One step up', sub: 'smallest bigger', tone: 'orange' },
          { icon: 'magnifier', label: 'Which order?', sub: 'same tiles', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'rearrange', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Already the biggest? Go back to the smallest.',
      },
    },
    {
      id: 'too-many',
      label: 'List them all?',
      title: 'List every arrangement?',
      tone: 'pink',
      body: [
        'One way: write out every arrangement in counting order, find 13542, and take the one after it.',
        'Five tiles already make 120 arrangements, and each extra tile multiplies that.',
      ],
      note: 'n tiles → n × (n − 1) × … × 1 arrangements.',
      scene: {
        kind: 'growth',
        headline: 'Arrangements of n tiles',
        rows: [
          { left: '5 tiles', right: '120 orders' },
          { left: '10 tiles', right: '3,628,800 orders' },
          { left: '15 tiles', right: '1.3 trillion orders' },
        ],
        mood: 'dizzy',
        footer: 'We need to jump straight to the next one.',
      },
    },
    {
      id: 'idea',
      label: 'Change the right end',
      title: 'Change as far right as you can',
      tone: 'orange',
      body: [
        'A number grows the **least** when you change its rightmost digits, like the last wheels of a bike lock.',
        'The tail 5 4 2 is [[purple|falling]], so it is already the biggest those three tiles can make. The change must start at the tile just before it — the [[orange|dip]], 3.',
      ],
      note: 'The dip = the first tile, from the right, that is smaller than its right neighbour.',
      scene: {
        kind: 'array',
        headline: 'A falling tail can’t get any bigger',
        rows: [{ label: 'tiles', values: tiles }],
        frames: [
          {
            hint: '5 4 2 falls from left to right: no reorder of it is bigger. The 3 is the dip.',
            marks: [
              { from: 2, to: 4, tone: 'purple', style: 'fill' },
              { from: 2, to: 4, tone: 'purple', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            say: { text: '3 < 5: the dip', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Dip, swap, flip',
      title: 'Find the dip, swap, flip',
      tone: 'green',
      body: [
        'Three moves. **Find the dip** i, scanning from the right. **Swap** it with the rightmost tile j that is bigger than it. **Flip** the tail after i so it rises.',
        'The swap makes the front a little bigger; the flip makes the tail as small as possible.',
      ],
      note: 'After the swap the tail still falls, so flipping it makes it rise — its smallest order.',
      scene: {
        kind: 'array',
        headline: 'Find the dip, swap, flip the tail',
        rows: [{ label: 'tiles', values: tiles }],
        frames: [
          {
            hint: 'i = 3: is 4 ≥ 2? Yes, still falling. Move left.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [{ from: 3, to: 4, tone: 'purple', style: 'fill' }],
            board: [{ label: 'i', value: '3', tone: 'orange' }],
          },
          {
            hint: 'i = 2: is 5 ≥ 4? Yes, still falling. Move left.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [{ from: 2, to: 4, tone: 'purple', style: 'fill' }],
            board: [{ label: 'i', value: '2', tone: 'orange' }],
          },
          {
            hint: 'i = 1: is 3 ≥ 5? No! 3 is the dip.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, to: 4, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'i', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Now j from the right: is 2 bigger than 3? No. Move left.',
            pointers: [
              { at: 1, label: 'i', tone: 'orange' },
              { at: 4, label: 'j', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'i', value: '1', tone: 'orange' },
              { label: 'j', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'j = 3: 4 > 3. The smallest tile in the tail that beats the dip.',
            pointers: [
              { at: 1, label: 'i', tone: 'orange' },
              { at: 3, label: 'j', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '1', tone: 'orange' },
              { label: 'j', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Swap them: 1 4 5 3 2. The front now starts 14 instead of 13.',
            values: [[1, 4, 5, 3, 2]],
            pointers: [
              { at: 1, label: 'i', tone: 'orange' },
              { at: 3, label: 'j', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 3, tone: 'green', label: 'swap', both: true }],
            marks: [{ from: 2, to: 4, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'Flip the tail 5 3 2: swap its ends, l = 2 and r = 4 → 1 4 2 3 5.',
            values: [[1, 4, 2, 3, 5]],
            pointers: [
              { at: 2, label: 'l', tone: 'purple' },
              { at: 4, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 2, to: 4, tone: 'purple', label: 'flip', both: true }],
            marks: [{ from: 2, to: 4, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'l = r = 3: they meet in the middle. Done — the tail 2 3 5 rises.',
            pointers: [{ at: 3, label: 'l·r', tone: 'purple' }],
            marks: [
              { from: 2, to: 4, tone: 'purple', style: 'fill' },
              { from: 0, to: 4, tone: 'pink', style: 'ring' },
            ],
            say: { text: '13542 → 14235', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'wrap',
      label: 'The biggest one',
      title: 'Already the biggest? Wrap around',
      tone: 'purple',
      body: [
        'Try 3 2 1. The whole row falls, so the dip search runs off the left end: [[purple|i = −1]], no dip at all.',
        'There is nothing to swap. The flip still runs — over the **whole** row — and 3 2 1 becomes 1 2 3, the smallest.',
      ],
      note: 'One rule covers both cases: no dip means flip everything.',
      scene: {
        kind: 'array',
        headline: '3 2 1 is the biggest order',
        rows: [{ label: 'tiles', values: [3, 2, 1] }],
        frames: [
          {
            hint: 'i = 1: is 2 ≥ 1? Yes. Move left.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 1, to: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'i = 0: is 3 ≥ 2? Yes. Move left.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'i = −1: no dip anywhere. Skip the swap.',
            pointers: [{ at: -1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: 'i', value: '−1', tone: 'orange' }],
          },
          {
            hint: 'Flip the whole row: l = 0 and r = 2 swap → 1 2 3.',
            values: [[1, 2, 3]],
            pointers: [
              { at: 0, label: 'l', tone: 'purple' },
              { at: 2, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 2, tone: 'purple', label: 'flip', both: true }],
            say: { text: '321 → 123', tone: 'pink' },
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
        'The tiles now read [[pink|14235]]. Only two things changed: the dip went up from 3 to 4, and the tail was set to its smallest order, 2 3 5.',
      ],
      note: 'Answer: [1, 4, 2, 3, 5].',
      scene: {
        kind: 'array',
        headline: '13542 → 14235',
        rows: [{ label: 'tiles', values: [1, 4, 2, 3, 5] }],
        frames: [
          {
            hint: 'The 4 is where the dip was; 2 3 5 is the tail, rising.',
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, to: 4, tone: 'purple', style: 'fill' },
              { from: 2, to: 4, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: '1 4 2 3 5', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: ['Three little loops: find the dip, find its swap partner, flip the tail.'],
      note: 'Everything happens inside nums — no extra array.',
      scene: {
        kind: 'code',
        code: 'func nextPermutation(nums []int) {\n\tn := len(nums)\n\ti := n - 2\n\tfor i >= 0 && nums[i] >= nums[i+1] {\n\t\ti--\n\t}\n\tif i >= 0 {\n\t\tj := n - 1\n\t\tfor nums[j] <= nums[i] {\n\t\t\tj--\n\t\t}\n\t\tnums[i], nums[j] = nums[j], nums[i]\n\t}\n\tl, r := i+1, n-1\n\tfor l < r {\n\t\tnums[l], nums[r] = nums[r], nums[l]\n\t\tl++\n\t\tr--\n\t}\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'five tiles',
            tone: 'teal',
            role: 'setup',
            why: 'Every scan here starts from the right end, so the length is read once.',
          },
          {
            match: 'i := n - 2',
            note: 'start one tile in from the right',
            tone: 'orange',
            role: 'setup',
            why: 'The dip needs a tile to its right to compare with, so the search starts at the second-to-last tile.',
          },
          {
            match: 'nums[i] >= nums[i+1]',
            note: 'still falling? move left to find the dip',
            tone: 'orange',
            role: 'loop',
            why: 'A falling tail (5 4 2) is already the biggest it can be, so the change must start further left.',
          },
          {
            match: 'i--',
            note: 'one tile further left',
            tone: 'orange',
            role: 'move',
            why: 'Keep walking until a tile is smaller than its right neighbour — the 3 at slot 1.',
          },
          {
            match: 'if i >= 0',
            note: 'found a dip? swap it (i = −1 means none)',
            tone: 'purple',
            role: 'branch',
            why: 'For 3 2 1 there is no dip: the row is already the biggest, so only the flip runs and it wraps to 1 2 3.',
          },
          {
            match: 'j := n - 1',
            note: 'search from the right end',
            tone: 'blue',
            role: 'setup',
            why: 'The tail is falling, so the first tile bigger than the dip, from the right, is the **smallest** bigger one.',
          },
          {
            match: 'for nums[j] <= nums[i]',
            note: 'rightmost tile bigger than the dip',
            tone: 'blue',
            role: 'loop',
            why: 'Skip tiles no bigger than the dip — the 2 is skipped, the 4 is picked.',
          },
          {
            match: 'j--',
            note: 'one tile left',
            tone: 'blue',
            role: 'move',
            why: 'Step left until a tile beats the dip.',
          },
          {
            match: 'nums[i], nums[j] = nums[j], nums[i]',
            note: 'swap the dip with it',
            tone: 'green',
            role: 'move',
            why: 'Raising the dip from 3 to 4 makes the number bigger by the least amount possible: 1 4 5 3 2.',
          },
          {
            match: 'l, r := i+1, n-1',
            note: 'the tail after the dip',
            tone: 'purple',
            role: 'setup',
            why: 'After the swap the tail still falls, so flipping it makes it rise — its smallest order.',
          },
          {
            match: 'for l < r',
            note: 'flip while the fingers haven’t met',
            tone: 'purple',
            role: 'loop',
            why: 'Two fingers walking inward reverse the tail in place.',
          },
          {
            match: 'nums[l], nums[r] = nums[r], nums[l]',
            note: 'flip the tail so it rises',
            tone: 'purple',
            role: 'move',
            why: '5 3 2 becomes 2 3 5, giving 14235.',
          },
          {
            match: 'l++',
            note: 'left finger in',
            tone: 'purple',
            role: 'move',
            why: 'Step inward from the left.',
          },
          {
            match: 'r--',
            note: 'right finger in',
            tone: 'purple',
            role: 'move',
            why: 'Step inward from the right.',
          },
        ],
        cost: {
          time: 'at most three walks over n tiles → O(n)',
          space: 'a few indexes, done in place → O(1)',
        },
      },
    },
  ],
};

export default spec;
