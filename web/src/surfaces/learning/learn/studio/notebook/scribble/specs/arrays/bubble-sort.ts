import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: heights [130, 160, 120, 140, 150] → [120, 130, 140, 150, 160] in 3 walks, 9 checks, 4 swaps. */

const line = [130, 160, 120, 140, 150];
const afterWalk1 = [130, 120, 140, 150, 160];
const sorted = [120, 130, 140, 150, 160];

const spec: ScribbleSpec = {
  itemId: 'bubble-sort',
  title: 'How Bubble Sort works',
  kicker: 'Five friends, one class photo, and swaps only with your neighbour',
  steps: [
    {
      id: 'story',
      label: 'The photo line',
      title: 'Shortest to tallest',
      tone: 'teal',
      body: [
        'Five friends line up for a photo. Their heights are [[teal|130, 160, 120, 140, 150]] cm, and the photographer wants them **shortest to tallest**.',
        'One rule: you may only swap with the friend [[orange|right next to you]].',
      ],
      note: 'Sorted means every friend is no taller than the next one.',
      scene: {
        kind: 'story',
        headline: 'Sort the line using only neighbour swaps',
        props: [
          { icon: 'person', label: 'Five friends', sub: 'mixed heights', tone: 'teal' },
          { icon: 'stairs', label: 'Neighbour swaps', sub: 'one pair at a time', tone: 'orange' },
          { icon: 'phone', label: 'Photo', sub: 'short → tall', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Two friends may swap only if they stand side by side.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to sort',
      title: 'Try every order?',
      tone: 'pink',
      body: [
        'You could try every possible order and keep the sorted one. Five friends have 120 orders; ten friends have over **3.6 million**.',
        'Bubble sort is simpler: walk along the line and [[blue|swap any neighbours in the wrong order]]. Repeat the walk until a walk makes **no swaps**.',
      ],
      note: '10 friends: 3,628,800 orders to try, but bubble sort needs at most 45 checks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to line up',
        cards: [
          {
            title: 'Try every order',
            lines: ['5 friends: 120 orders', 'check each one', '10 friends: 3.6 million'],
            value: 'hopeless',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Bubble walks',
            lines: [
              'walk the line left → right',
              'taller one first? swap',
              'repeat until no swaps',
            ],
            value: 'simple',
            tone: 'blue',
            icon: 'stairs',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Tallest floats up',
      title: 'The tallest bubbles to the end',
      tone: 'purple',
      body: [
        'Think of a fizzy drink: the biggest bubble pushes past the small ones and rises to the top. Here the [[purple|tallest friend]] does the same.',
        'Whenever 160 meets a shorter neighbour, they swap — so 160 rides all the way to the end in **one walk**.',
      ],
      note: 'After each walk, the tallest friend not yet settled is at the end — and stays there.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'One walk carries 160 to the end',
        rows: [{ values: line }],
        frames: [
          {
            hint: 'In walk 1, 160 wins every swap from slot 1 and rides to slot 4.',
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            hops: [{ from: 1, to: 4, tone: 'purple', label: '160 floats up' }],
          },
        ],
      },
    },
    {
      id: 'walk-1',
      label: 'Walk 1',
      title: 'Walk 1: check every pair',
      tone: 'blue',
      body: [
        'Fingers [[blue|j]] and [[orange|j+1]] point at two neighbours. If the left one is taller, they **swap**. Then both fingers move one step right.',
        'A flag called [[yellow|swapped]] remembers whether this walk changed anything.',
      ],
      note: 'Walk 1 checks 4 pairs: (0,1), (1,2), (2,3), (3,4).',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Walk 1: is the left one taller?',
        rows: [{ values: line }],
        frames: [
          {
            hint: '130 vs 160: the left one is shorter — already in order, keep.',
            pointers: [
              { at: 0, label: 'j', tone: 'blue' },
              { at: 1, label: 'j+1', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'ring' }],
            board: [{ label: 'swapped', value: 'no', tone: 'yellow' }],
          },
          {
            hint: '160 vs 120: taller one first — swap!',
            values: [[130, 120, 160, 140, 150]],
            pointers: [
              { at: 1, label: 'j', tone: 'blue' },
              { at: 2, label: 'j+1', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 2, tone: 'purple', label: 'swap', both: true }],
            board: [{ label: 'swapped', value: 'yes', tone: 'yellow' }],
          },
          {
            hint: '160 vs 140: swap again.',
            values: [[130, 120, 140, 160, 150]],
            pointers: [
              { at: 2, label: 'j', tone: 'blue' },
              { at: 3, label: 'j+1', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 3, tone: 'purple', label: 'swap', both: true }],
            board: [{ label: 'swapped', value: 'yes', tone: 'yellow' }],
          },
          {
            hint: '160 vs 150: swap — 160 reaches the end of the line.',
            values: [afterWalk1],
            pointers: [
              { at: 3, label: 'j', tone: 'blue' },
              { at: 4, label: 'j+1', tone: 'orange' },
            ],
            hops: [{ from: 3, to: 4, tone: 'purple', label: 'swap', both: true }],
            board: [{ label: 'swapped', value: 'yes', tone: 'yellow' }],
          },
          {
            hint: 'Walk 1 is over: 160 is settled at the end. There were swaps, so walk again.',
            marks: [{ from: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'swapped', value: 'yes', tone: 'yellow' }],
            say: { text: '3 swaps this walk → keep going', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walks-2-3',
      label: 'Walks 2 and 3',
      title: 'Shorter walks, then stop early',
      tone: 'green',
      body: [
        'Each walk can stop **one pair earlier**, because the end of the line is already settled.',
        'Walk 3 checks two pairs and makes [[green|zero swaps]] — so the line must be sorted, and the code stops. No walk 4 needed.',
      ],
      note: 'The swapped flag is the early exit: a walk with no swaps proves the line is sorted.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Walk 2, then walk 3',
        rows: [{ values: afterWalk1 }],
        frames: [
          {
            hint: 'Walk 2: 130 vs 120 — taller one first, swap!',
            values: [sorted],
            pointers: [
              { at: 0, label: 'j', tone: 'blue' },
              { at: 1, label: 'j+1', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 1, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'walk', value: '2', tone: 'blue' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: '130 vs 140: in order, keep.',
            pointers: [
              { at: 1, label: 'j', tone: 'blue' },
              { at: 2, label: 'j+1', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'ring' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'walk', value: '2', tone: 'blue' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: '140 vs 150: keep. Walk 2 never compares with 160 — it is already settled.',
            pointers: [
              { at: 2, label: 'j', tone: 'blue' },
              { at: 3, label: 'j+1', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'blue', style: 'ring' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'walk', value: '2', tone: 'blue' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: 'Walk 2 is over: 150 is settled too. It made a swap, so walk once more.',
            marks: [{ from: 3, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'walk', value: '2', tone: 'blue' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: 'Walk 3: 120 vs 130 — in order, keep.',
            pointers: [
              { at: 0, label: 'j', tone: 'blue' },
              { at: 1, label: 'j+1', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'walk', value: '3', tone: 'blue' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
          },
          {
            hint: '130 vs 140: keep. Walk 3 stops at slot 2.',
            pointers: [
              { at: 1, label: 'j', tone: 'blue' },
              { at: 2, label: 'j+1', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'walk', value: '3', tone: 'blue' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
          },
          {
            hint: 'Walk 3 made no swaps at all, so the whole line is in order. Stop early!',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'walk', value: '3', tone: 'blue' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
            say: { text: 'no swaps → break', tone: 'green' },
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
        'The line is now [[pink|120 130 140 150 160]] — ready for the photo.',
        'It took 3 walks, 9 checks and 4 swaps. In the worst case (a line in reverse order), n friends need about **n × n ÷ 2** checks.',
      ],
      note: 'Sorted in place: the line itself was rearranged, nothing is returned.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Shortest to tallest',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '120, 130, 140, 150, 160 — every friend is no taller than the next.',
            marks: [{ from: 0, to: 4, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'walks', value: '3', tone: 'blue' },
              { label: 'checks', value: '9', tone: 'orange' },
              { label: 'swaps', value: '4', tone: 'purple' },
            ],
            say: { text: 'sorted ✓', tone: 'pink' },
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
        'Two loops: the outer one is a walk, the inner one checks each pair. Each coloured line is something you just played.',
      ],
      note: 'The inner loop ends at n − 1 − i: one more settled friend per walk.',
      scene: {
        kind: 'code',
        code: 'func bubbleSort(nums []int) {\n\tn := len(nums)\n\tfor i := 0; i < n-1; i++ {\n\t\tswapped := false\n\t\tfor j := 0; j < n-1-i; j++ {\n\t\t\tif nums[j] > nums[j+1] {\n\t\t\t\tnums[j], nums[j+1] = nums[j+1], nums[j]\n\t\t\t\tswapped = true\n\t\t\t}\n\t\t}\n\t\tif !swapped {\n\t\t\tbreak\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'n friends in the line',
            tone: 'teal',
            role: 'setup',
            why: 'Every walk is measured against n, so the line length is read once up front.',
          },
          {
            match: 'for i := 0; i < n-1',
            note: 'one walk along the line',
            tone: 'blue',
            role: 'loop',
            why: 'Each walk settles one more tallest friend at the end, so n − 1 walks are always enough.',
          },
          {
            match: 'swapped := false',
            note: 'no swaps yet on this walk',
            tone: 'yellow',
            role: 'setup',
            why: 'A fresh flag per walk lets us spot a walk with **zero swaps** — the sign the line is already sorted.',
          },
          {
            match: 'for j := 0; j < n-1-i',
            note: 'stop before the settled end',
            tone: 'green',
            role: 'loop',
            why: 'After i walks the last i friends are already in place, so checking them again would be wasted work.',
          },
          {
            match: 'if nums[j] > nums[j+1]',
            note: 'left one taller?',
            tone: 'orange',
            role: 'compare',
            why: 'Only a taller friend on the left is out of order; equal heights stay put, so the order of ties is kept.',
          },
          {
            match: 'nums[j], nums[j+1] = ',
            note: 'swap the neighbours',
            tone: 'purple',
            role: 'move',
            why: 'Neighbour swaps are the only move allowed — and they carry the [[purple|tallest]] friend rightward, like 160 in walk 1.',
          },
          {
            match: 'swapped = true',
            note: 'this walk changed something',
            tone: 'yellow',
            role: 'update',
            why: 'Any swap means the line was not sorted yet, so at least one more walk is needed.',
          },
          {
            match: 'if !swapped',
            note: 'no swaps at all: sorted, stop early',
            tone: 'green',
            role: 'branch',
            why: 'Walk 3 makes [[green|zero swaps]]: every pair is in order, so the whole line is sorted.',
          },
          {
            match: 'break',
            note: 'skip the walks that are left',
            tone: 'green',
            role: 'guard',
            why: 'Stopping early is why a line that is already sorted costs just one walk instead of n − 1.',
          },
        ],
        cost: {
          time: 'up to n × n ÷ 2 checks → O(n²); already sorted → O(n)',
          space: 'every swap happens inside the line → O(1)',
        },
      },
    },
  ],
};

export default spec;
