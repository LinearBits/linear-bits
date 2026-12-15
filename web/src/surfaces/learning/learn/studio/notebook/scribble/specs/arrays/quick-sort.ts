import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: bags [3, 7, 1, 6, 2, 5, 4] kg → [1, 2, 3, 4, 5, 6, 7]; flags 4, 2, 6; four one-bag jobs skipped. */

const bags = [3, 7, 1, 6, 2, 5, 4];
const afterSplit = [3, 1, 2, 4, 7, 5, 6];
const sorted = [1, 2, 3, 4, 5, 6, 7];

const spec: ScribbleSpec = {
  itemId: 'quick-sort',
  title: 'How Quick Sort works',
  kicker: 'Seven bags at check-in, a flag on the last one, and two smaller jobs',
  steps: [
    {
      id: 'story',
      label: 'The bags',
      title: 'Lightest bag first',
      tone: 'teal',
      body: [
        'Seven bags wait at the airport check-in, weighing [[teal|3, 7, 1, 6, 2, 5, 4]] kg. Sort them lightest first.',
        'The trick: stick a [[orange|flag]] on one bag. Lighter bags go to its left — and then the flag bag is standing in its **final spot**.',
      ],
      note: 'The code always flags the last bag. Its proper name is the pivot.',
      scene: {
        kind: 'story',
        headline: 'Sort the bags by planting flags',
        props: [
          { icon: 'backpack', label: 'Seven bags', sub: '3 7 1 6 2 5 4 kg', tone: 'teal' },
          { icon: 'flag', label: 'Last bag = flag', sub: 'the pivot', tone: 'orange' },
          { icon: 'trophy', label: 'Flag is home', sub: 'its final spot!', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Then do the same thing on each side of the flag.',
      },
    },
    {
      id: 'two-ways',
      label: 'Nudge or split',
      title: 'Nudge neighbours, or split?',
      tone: 'pink',
      body: [
        'Swapping only neighbours (like bubble sort) moves a bag one slot at a time — bags far from home take forever to arrive.',
        'Splitting around a flag sends bags **straight to the correct side** in one swap, and every split leaves two [[green|smaller jobs]].',
      ],
      note: 'Each split puts one bag in its final spot and, with a middling flag, halves the job.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to sort the bags',
        cards: [
          {
            title: 'Nudge neighbours',
            lines: ['swap side-by-side bags', 'a bag moves 1 slot', 'per swap — slow'],
            value: 'O(n²)',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Split by a flag',
            lines: ['lighter bags left of it', 'the flag lands home', 'repeat on each side'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The flag is home',
      title: 'After one split, the flag is home',
      tone: 'orange',
      body: [
        'Look at the row after a single split: everything left of the [[orange|4]] is lighter, everything right of it is heavier.',
        'Neither side is sorted yet — but the 4 will **never move again**. Now sort each side the same way.',
      ],
      note: 'Left side: 3 1 2. Right side: 7 5 6. Two smaller jobs.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Lighter | flag | heavier',
        rows: [{ values: afterSplit }],
        frames: [
          {
            hint: '3 1 2 are lighter than 4, and 7 5 6 are heavier. The 4 is home.',
            pointers: [{ at: 3, label: 'flag', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 4, to: 6, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'first-split',
      label: 'The first split',
      title: 'The first split, bag by bag',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] marks the next spot for a light bag. Finger [[green|j]] checks every bag before the flag.',
        'Lighter than the flag? Swap it to i and move i on. Heavier? Leave it. At the end, swap the flag into slot i.',
      ],
      note: 'Everything left of i is lighter than the flag — always.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Flag = 4 kg (the last bag)',
        rows: [{ values: bags }],
        frames: [
          {
            hint: 'j = 0: 3 is lighter than 4 → swap it to slot i = 0 (itself). i → 1.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 0, label: 'j', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'j = 1: 7 is heavier — leave it. i stays at 1.',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 1, label: 'j', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'j = 2: 1 is lighter → swap it with slot i = 1. i → 2.',
            values: [[3, 1, 7, 6, 2, 5, 4]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 2, label: 'j', tone: 'green' },
            ],
            hops: [{ from: 2, to: 1, tone: 'blue', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'j = 3: 6 is heavier — leave it.',
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'j = 4: 2 is lighter → swap it with slot i = 2. i → 3.',
            values: [[3, 1, 2, 6, 7, 5, 4]],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'green' },
            ],
            hops: [{ from: 4, to: 2, tone: 'blue', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'j = 5: 5 is heavier — leave it. j has reached the flag.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'Swap the flag into slot i = 3. Bag 4 is home for good!',
            values: [afterSplit],
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            hops: [{ from: 6, to: 3, tone: 'orange', label: 'flag home', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'the-rest',
      label: 'Split each side',
      title: 'Same trick on each side',
      tone: 'green',
      body: [
        'Each split leaves two smaller jobs. The code keeps them on a [[yellow|to-do pile]] (a stack) and always takes the **top** job next.',
        'A job with one bag — or none — is already sorted, so it is skipped.',
      ],
      note: 'The left job is pushed last, so it comes off the pile first.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Take the top job, split it, repeat',
        rows: [{ values: afterSplit }],
        frames: [
          {
            hint: 'To-do pile: slots 0–2 on top, slots 4–6 below. Take 0–2 first.',
            marks: [
              { from: 0, to: 2, tone: 'yellow', style: 'bracket' },
              { from: 4, to: 6, tone: 'faint', style: 'bracket' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['4–6', '0–2'] },
          },
          {
            hint: 'Flag = 2. 3 is heavier and stays; 1 is lighter and swaps to slot 0.',
            values: [[1, 3, 2, 4, 7, 5, 6]],
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            hops: [{ from: 1, to: 0, tone: 'blue', label: 'swap', both: true }],
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['4–6'] },
            board: [
              { label: 'job', value: 'slots 0–2', tone: 'yellow' },
              { label: 'flag', value: '2 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'Seat flag 2 in slot i = 1. Bag 2 is home.',
            values: [[1, 2, 3, 4, 7, 5, 6]],
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            hops: [{ from: 2, to: 1, tone: 'orange', label: 'flag home', both: true }],
            marks: [
              { from: 1, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['4–6'] },
            board: [
              { label: 'job', value: 'slots 0–2', tone: 'yellow' },
              { label: 'flag', value: '2 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'New jobs 0–0 and 2–2 hold one bag each: already sorted, skip them.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: ['4–6', '2–2', '0–0'] },
            board: [{ label: 'skip', value: '0–0, 2–2', tone: 'yellow' }],
          },
          {
            hint: 'Job 4–6, flag = 6. 7 is heavier and stays; 5 is lighter and swaps to slot 4.',
            values: [[1, 2, 3, 4, 5, 7, 6]],
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            hops: [{ from: 5, to: 4, tone: 'blue', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'job', value: 'slots 4–6', tone: 'yellow' },
              { label: 'flag', value: '6 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'Seat flag 6 in slot i = 5. Bag 6 is home.',
            values: [sorted],
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            hops: [{ from: 6, to: 5, tone: 'orange', label: 'flag home', both: true }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 5, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'job', value: 'slots 4–6', tone: 'yellow' },
              { label: 'flag', value: '6 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'Jobs 4–4 and 6–6 are single bags: skip. The to-do pile is empty — done!',
            marks: [{ from: 0, to: 6, tone: 'green', style: 'done' }],
            strip: { label: 'stack', items: [] },
            say: { text: 'three flags did all the work', tone: 'green' },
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
        'The bags are [[pink|1 2 3 4 5 6 7]] kg. Three flags (4, then 2, then 6) did all the work; the other bags ended up home just by being squeezed between flags.',
      ],
      note: 'Seven bags, three real splits, four tiny jobs skipped.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Lightest first',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: 'The flags 4, 2 and 6 were each seated once and never moved again.',
            marks: [
              { from: 0, to: 6, tone: 'pink', style: 'fill' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'splits', value: '3', tone: 'orange' },
              { label: 'skipped jobs', value: '4', tone: 'yellow' },
            ],
            say: { text: 'sorted in place ✓', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'unlucky',
      label: 'Unlucky flags',
      title: 'When the flag is unlucky',
      tone: 'red',
      body: [
        'Quick sort is only quick when the flags split the bags fairly evenly. Then there are about log₂ n levels of splitting.',
        'But feed it bags that are **already sorted**. The last bag is always the heaviest, and every split peels off just one bag. So the work grows like [[red|n × n]].',
      ],
      note: 'Average O(n log n), worst case O(n²). Many real libraries choose the flag more cleverly.',
      scene: {
        kind: 'cards',
        headline: 'Where the flag lands matters',
        cards: [
          {
            title: 'Lucky flag',
            lines: ['flag is a middling bag', 'splits the job in half', 'about log₂ n levels'],
            value: 'n log n',
            tone: 'green',
            icon: 'flag',
          },
          {
            title: 'Unlucky flag',
            lines: ['bags already sorted', 'flag = heaviest bag', 'peels off one bag a time'],
            value: 'n × n',
            tone: 'red',
            icon: 'bomb',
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
        'The to-do pile is a slice of [lo, hi] jobs. Each job is one split, exactly like the ones you played.',
      ],
      note: 'A pile of jobs instead of recursion: same order, no deep call stack.',
      scene: {
        kind: 'code',
        code: 'func quickSort(nums []int) {\n\tstack := [][2]int{{0, len(nums) - 1}}\n\tfor len(stack) > 0 {\n\t\tr := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tlo, hi := r[0], r[1]\n\t\tif lo >= hi {\n\t\t\tcontinue\n\t\t}\n\t\tpivot := nums[hi]\n\t\ti := lo\n\t\tfor j := lo; j < hi; j++ {\n\t\t\tif nums[j] < pivot {\n\t\t\t\tnums[i], nums[j] = nums[j], nums[i]\n\t\t\t\ti++\n\t\t\t}\n\t\t}\n\t\tnums[i], nums[hi] = nums[hi], nums[i]\n\t\tstack = append(stack, [2]int{i + 1, hi})\n\t\tstack = append(stack, [2]int{lo, i - 1})\n\t}\n}\n',
        notes: [
          {
            match: 'stack := [][2]int',
            note: 'to-do pile: start with the whole row',
            tone: 'yellow',
            role: 'setup',
            why: 'A pile of jobs replaces recursion: each job is a stretch of slots still to sort.',
          },
          {
            match: 'for len(stack) > 0',
            note: 'while jobs are left',
            tone: 'yellow',
            role: 'loop',
            why: 'Every split adds smaller jobs; the sort ends when the pile is empty.',
          },
          {
            match: 'r := stack[len(stack)-1]',
            note: 'take the top job',
            tone: 'yellow',
            role: 'lookup',
            why: 'The newest job is taken first, so the lighter side is always done next.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'remove it from the pile',
            tone: 'yellow',
            role: 'pop',
            why: 'The job is being handled now.',
          },
          {
            match: 'lo, hi := r[0], r[1]',
            note: 'the job’s first and last slot',
            tone: 'yellow',
            role: 'setup',
            why: 'The stretch to split this time.',
          },
          {
            match: 'if lo >= hi',
            note: 'one bag or none: nothing to sort',
            tone: 'green',
            role: 'guard',
            why: 'Four one-bag jobs get skipped here.',
          },
          {
            match: 'continue',
            note: 'skip to the next job',
            tone: 'green',
            role: 'guard',
            why: 'A single bag is already in order.',
          },
          {
            match: 'pivot := nums[hi]',
            note: 'the last bag is the flag',
            tone: 'orange',
            role: 'setup',
            why: 'The first flag is the 4 kg bag; lighter bags will end up on its left.',
          },
          {
            match: 'i := lo',
            note: 'i: the next spot for a light bag',
            tone: 'blue',
            role: 'setup',
            why: 'Everything left of i is lighter than the flag.',
          },
          {
            match: 'for j := lo; j < hi',
            note: 'j checks every bag before the flag',
            tone: 'green',
            role: 'loop',
            why: 'Each bag is checked once against the flag.',
          },
          {
            match: 'if nums[j] < pivot',
            note: 'lighter than the flag?',
            tone: 'green',
            role: 'compare',
            why: 'Light bags belong left of the flag; heavy ones stay where they are.',
          },
          {
            match: 'nums[i], nums[j] = ',
            note: 'swap it to the light side',
            tone: 'blue',
            role: 'move',
            why: 'One swap sends the bag straight to the correct side.',
          },
          {
            match: 'i++',
            note: 'the light side grows',
            tone: 'blue',
            role: 'move',
            why: 'Next light bag goes one slot further right.',
          },
          {
            match: 'nums[i], nums[hi] = ',
            note: 'seat the flag in its final spot',
            tone: 'orange',
            role: 'move',
            why: 'Lighter left, heavier right: the 4 lands in slot 3 and never moves again.',
          },
          {
            match: '[2]int{i + 1, hi}',
            note: 'heavier side: later',
            tone: 'yellow',
            role: 'push',
            why: 'Pushed first so it waits under the lighter job.',
          },
          {
            match: '[2]int{lo, i - 1}',
            note: 'lighter side: next',
            tone: 'yellow',
            role: 'push',
            why: 'Pushed last, so it is on top and gets split next — the flag 2 comes before 6.',
          },
        ],
        cost: {
          time: 'fair splits: O(n log n) on average; sorted input: O(n²)',
          space: 'the to-do pile: O(log n) on average, O(n) worst',
        },
      },
    },
  ],
};

export default spec;
