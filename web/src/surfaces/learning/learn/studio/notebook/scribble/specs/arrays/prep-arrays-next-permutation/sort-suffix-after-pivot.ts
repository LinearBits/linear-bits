import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: [1, 3, 5, 4, 2] → [1, 4, 2, 3, 5]. Wrap-around: [3, 2, 1] → [1, 2, 3].
 * pivot scan: 4 ≥ 2, 5 ≥ 4, then 3 < 5 → pivot = 1.
 * successor scan: 2 ≤ 3, then 4 > 3 → successor = 3. Swap → [1, 4, 5, 3, 2].
 * sort.Ints(nums[2:]) → [1, 4, 2, 3, 5].
 * [3, 2, 1]: pivot runs off to −1, no swap, sort.Ints(nums[0:]) → [1, 2, 3].
 */

const tiles = [1, 3, 5, 4, 2];
const goCode =
  'import "sort"\n\nfunc nextPermutation(nums []int) {\n\tpivot := len(nums) - 2\n\tfor pivot >= 0 && nums[pivot] >= nums[pivot+1] {\n\t\tpivot--\n\t}\n\tif pivot >= 0 {\n\t\tsuccessor := len(nums) - 1\n\t\tfor nums[successor] <= nums[pivot] {\n\t\t\tsuccessor--\n\t\t}\n\t\tnums[pivot], nums[successor] = nums[successor], nums[pivot]\n\t}\n\tsort.Ints(nums[pivot+1:])\n}\n';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-next-permutation',
  solution: {
    approachId: 'sort-suffix-after-pivot',
    label: 'Sort suffix after pivot',
    file: 'variants/sort-suffix-after-pivot.go',
  },
  title: 'Next permutation by sorting the tail',
  kicker: 'Five number tiles on the fridge: swap one, then sort the ones after it',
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
        footer: 'This time: swap one tile, then sort the tiles after it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Flip the tail, or sort it?',
      tone: 'pink',
      body: [
        'Both ways start the same: find the [[orange|dip]] from the right, and swap it with the next bigger tile in the tail.',
        'Then the tail must become as small as possible. The main way [[purple|flips]] it, because it knows the tail is falling. This way simply [[green|sorts]] it — a sort doesn’t need to know.',
      ],
      note: 'A flip is about n/2 swaps. A sort usually takes about n log n steps.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to finish the tail',
        cards: [
          {
            title: 'Flip the tail',
            lines: ['find the dip, swap', 'the tail falls: flip it', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'Sort the tail',
            lines: ['find the dip, swap', 'sort the tail upward', 'works on any order'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the sort.',
      },
    },
    {
      id: 'idea',
      label: 'Change the right end',
      title: 'Smallest tail = sorted tail',
      tone: 'orange',
      body: [
        'A number grows the least when you change its [[orange|rightmost]] digits. The tail 5 4 2 is falling — already its biggest — so the change starts at the dip, 3.',
        'Once the dip goes up, the tail should be as **small** as it can be. The smallest order of any tiles is simply small to big: [[green|sorted]].',
      ],
      note: 'In the code the dip is called pivot; the tile it swaps with is the successor.',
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
      label: 'Pivot, swap, sort',
      title: 'Find the pivot, swap, sort',
      tone: 'green',
      body: [
        '**Find the pivot**: from the right, the first tile smaller than its right neighbour. **Find the successor**: from the right, the first tile bigger than the pivot. **Swap** them.',
        'Then [[green|sort]] every tile after the pivot, small to big.',
      ],
      note: 'The successor is the smallest tail tile that still beats the pivot.',
      scene: {
        kind: 'array',
        headline: 'Pivot, swap, then sort the tail',
        rows: [{ label: 'tiles', values: tiles }],
        frames: [
          {
            hint: 'pivot = 3: is 4 ≥ 2? Yes, still falling. Move left.',
            pointers: [{ at: 3, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 3, to: 4, tone: 'purple', style: 'fill' }],
            board: [{ label: 'pivot', value: '3', tone: 'orange' }],
          },
          {
            hint: 'pivot = 2: is 5 ≥ 4? Yes, still falling. Move left.',
            pointers: [{ at: 2, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 2, to: 4, tone: 'purple', style: 'fill' }],
            board: [{ label: 'pivot', value: '2', tone: 'orange' }],
          },
          {
            hint: 'pivot = 1: is 3 ≥ 5? No! The pivot is the 3 at index 1.',
            pointers: [{ at: 1, label: 'pivot', tone: 'orange' }],
            marks: [
              { from: 2, to: 4, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: '1', tone: 'orange' }],
          },
          {
            hint: 'successor = 4: is 2 ≤ 3? Yes, too small. Move left.',
            pointers: [
              { at: 1, label: 'pivot', tone: 'orange' },
              { at: 4, label: 'succ', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'pivot', value: '1', tone: 'orange' },
              { label: 'successor', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'successor = 3: is 4 ≤ 3? No — 4 beats the pivot. Stop here.',
            pointers: [
              { at: 1, label: 'pivot', tone: 'orange' },
              { at: 3, label: 'succ', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'pivot', value: '1', tone: 'orange' },
              { label: 'successor', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Swap them: 1 4 5 3 2. The front now starts 14 instead of 13.',
            values: [[1, 4, 5, 3, 2]],
            pointers: [
              { at: 1, label: 'pivot', tone: 'orange' },
              { at: 3, label: 'succ', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 3, tone: 'green', label: 'swap', both: true }],
            marks: [{ from: 2, to: 4, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'sort.Ints(nums[2:]) sorts the tail 5 3 2 into 2 3 5 → 1 4 2 3 5.',
            values: [[1, 4, 2, 3, 5]],
            pointers: [{ at: 1, label: 'pivot', tone: 'orange' }],
            marks: [
              { from: 2, to: 4, tone: 'green', style: 'fill' },
              { from: 2, to: 4, tone: 'purple', style: 'bracket' },
            ],
            say: { text: '13542 → 14235', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'wrap',
      label: 'The biggest one',
      title: 'Already the biggest? Sort it all',
      tone: 'purple',
      body: [
        'Try 3 2 1. The whole row falls, so the pivot search runs off the left end: [[purple|pivot = −1]], and there is nothing to swap.',
        'The sort still runs, on nums[0:] — the **whole** row — and 3 2 1 becomes 1 2 3, the smallest.',
      ],
      note: 'One line covers both cases: sort everything after the pivot, even when the pivot is −1.',
      scene: {
        kind: 'array',
        headline: '3 2 1 is the biggest order',
        rows: [{ label: 'tiles', values: [3, 2, 1] }],
        frames: [
          {
            hint: 'pivot = 1: is 2 ≥ 1? Yes. Move left.',
            pointers: [{ at: 1, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 1, to: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'pivot = 0: is 3 ≥ 2? Yes. Move left.',
            pointers: [{ at: 0, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'pivot = −1: no dip anywhere. Skip the swap.',
            pointers: [{ at: -1, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: 'pivot', value: '−1', tone: 'orange' }],
          },
          {
            hint: 'sort.Ints(nums[0:]) sorts the whole row → 1 2 3.',
            values: [[1, 2, 3]],
            pointers: [{ at: -1, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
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
        'The tiles now read [[pink|14235]]. The pivot went up from 3 to 4, and the sort set the tail to its smallest order, 2 3 5.',
        'That is exactly what the main way’s flip gives — sorting a falling tail and flipping it end up the same.',
      ],
      note: 'Answer: [1, 4, 2, 3, 5].',
      scene: {
        kind: 'array',
        headline: '13542 → 14235',
        rows: [{ label: 'tiles', values: [1, 4, 2, 3, 5] }],
        frames: [
          {
            hint: 'The 4 is where the pivot was; 2 3 5 is the tail, sorted.',
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, to: 4, tone: 'green', style: 'fill' },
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
      body: [
        'Two little loops find the pivot and its successor, one line swaps them, and sort.Ints does the rest on the tail.',
      ],
      note: 'nums[pivot+1:] is the tail; when pivot is −1 it is the whole row.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s ready-made sort',
            tone: 'green',
            role: 'setup',
            why: 'This way leans on the library sort instead of knowing the tail is falling and flipping it.',
          },
          {
            match: 'pivot := len(nums) - 2',
            note: 'start one tile in from the right',
            tone: 'orange',
            role: 'setup',
            why: 'The pivot is compared with its right neighbour, so the search starts at the second-to-last tile.',
          },
          {
            match: 'for pivot >= 0 && nums[pivot] >= nums[pivot+1]',
            note: 'still falling? move left',
            tone: 'orange',
            role: 'loop',
            why: 'A falling tail is already its biggest, so the change must start further left — at the first dip, 3.',
          },
          {
            match: 'pivot--',
            note: 'one tile further left',
            tone: 'orange',
            role: 'move',
            why: 'On 13542 the scan passes 4 and 5, then stops on the 3 at slot 1.',
          },
          {
            match: 'if pivot >= 0',
            note: 'found a dip? swap it (−1 means none)',
            tone: 'purple',
            role: 'branch',
            why: 'For 3 2 1 there is no dip, so there is nothing to swap — the sort below alone wraps it to 1 2 3.',
          },
          {
            match: 'successor := len(nums) - 1',
            note: 'search the tail from the right end',
            tone: 'blue',
            role: 'setup',
            why: 'The tail is falling, so scanning from the right finds the smallest tile that is still bigger than the pivot.',
          },
          {
            match: 'for nums[successor] <= nums[pivot]',
            note: 'rightmost tile bigger than the pivot',
            tone: 'blue',
            role: 'loop',
            why: 'Tiles not bigger than the pivot would make the number smaller, so they are passed over.',
          },
          {
            match: 'successor--',
            note: 'too small: step left',
            tone: 'blue',
            role: 'move',
            why: 'The 2 is not bigger than 3, so the scan steps left and finds the 4.',
          },
          {
            match: 'nums[pivot], nums[successor] = ',
            note: 'swap the pivot with it',
            tone: 'green',
            role: 'move',
            why: 'Raising the dip by the smallest possible step makes the number grow as little as it can: 13542 → 14532.',
          },
          {
            match: 'sort.Ints(nums[pivot+1:])',
            note: 'sort the tail, small to big',
            tone: 'green',
            role: 'sort',
            why: 'A sorted tail is the smallest tail; sorting costs O(k log k) where the main way’s flip costs O(k).',
          },
        ],
        cost: {
          time: 'two scans, then a sort of the tail → O(n log n)',
          space: 'the sort’s own bookkeeping → O(n) at most',
        },
      },
    },
  ],
};

export default spec;
