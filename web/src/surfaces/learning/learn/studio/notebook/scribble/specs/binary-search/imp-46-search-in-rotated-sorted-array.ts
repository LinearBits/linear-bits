import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [5, 6, 7, 0, 1, 2, 4] (0 1 2 4 5 6 7 rotated), key 4 → 6, key 6 → 1.
 * Trace from the catalog solution (instrumented):
 *   key 4: low 0 high 6 mid 3 (0): a[0]=5 > 0 → right half sorted; 0 < 4 ≤ 4 → low = 4.
 *          low 4 high 6 mid 5 (2): a[4]=1 ≤ 2 → left half sorted; 1 ≤ 4 < 2 fails → low = 6.
 *          low 6 high 6 mid 6 (4) → return 6.
 *   key 6: low 0 high 6 mid 3 (0): right half sorted; 0 < 6 ≤ 4 fails → high = 2.
 *          low 0 high 2 mid 1 (6) → return 1.
 * Plain binary search on key 6 (for the "why plain fails" step):
 *   mid 3 (0 < 6) → lo 4; mid 5 (2 < 6) → lo 6; mid 6 (4 < 6) → lo 7 > hi 6 → −1 (wrong).
 */

const cars = [5, 6, 7, 0, 1, 2, 4];

const spec: ScribbleSpec = {
  itemId: 'imp-46-search-in-rotated-sorted-array',
  title: 'How Rotated Array Search works',
  kicker: 'A train whose back cars got hooked onto the front, and one car to find',
  steps: [
    {
      id: 'story',
      label: 'The mixed-up train',
      title: 'Find car 4 on a turned-around train',
      tone: 'teal',
      body: [
        'A toy train had cars numbered in order: 0, 1, 2, 4, 5, 6, 7. Then someone unhooked the last three and hooked them on the **front**: **5, 6, 7, 0, 1, 2, 4**.',
        'Find the spot of car [[pink|4]], counting from 0. If there is no such car, say −1. Can we still halve the train instead of checking every car?',
      ],
      note: 'All numbers are different. The train is still in order, except for one drop where 7 meets 0.',
      scene: {
        kind: 'story',
        headline: 'Sorted, then turned around once',
        props: [
          { icon: 'car', label: 'Old train', sub: '0 1 2 4 5 6 7', tone: 'blue' },
          { icon: 'car', label: 'New train', sub: '5 6 7 0 1 2 4', tone: 'orange', badge: '7' },
          { icon: 'magnifier', label: 'Find car 4', sub: 'its spot, or −1', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'back to front', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The 5, 6, 7 cars moved from the back to the front.',
      },
    },
    {
      id: 'plain-fails',
      label: 'Plain halving?',
      title: 'Plain halving gets lost',
      tone: 'red',
      body: [
        'Ordinary binary search says: middle too small? Go right. Try it on car [[pink|6]].',
        'The middle car is 0, smaller than 6, so it goes right… but the 6 is on the **left**, hiding in the moved-up part. It ends up saying −1, which is wrong.',
      ],
      note: 'Plain halving trusts that everything left of a small number is smaller. After the turn, that is not true.',
      scene: {
        kind: 'array',
        headline: 'Plain binary search, looking for 6',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'Start: lo at 0, hi at 6. Look for car 6.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 6, label: 'hi', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'want', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Middle car 0 < 6, so plain search throws away the left. But 6 was there!',
            pointers: [
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 4, label: 'lo', tone: 'blue' },
              { at: 6, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'mid', value: 'car 0 < 6', tone: 'orange' }],
          },
          {
            hint: 'Car 2 < 6, go right. Car 4 < 6, go right. lo falls off the end.',
            pointers: [
              { at: 6, label: 'hi', tone: 'purple' },
              { at: 7, label: 'lo', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'peeks', value: '0, 2, 4' },
              { label: 'says', value: '−1 (wrong!)', tone: 'red' },
            ],
            say: { text: 'car 6 sits in spot 1, but it was thrown away', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'one-half-sorted',
      label: 'One half is sorted',
      title: 'Cut anywhere: one half is in order',
      tone: 'purple',
      body: [
        'There is only **one** drop in the whole train (7 → 0). Cut the train at mid, and the drop lands in one half. The [[green|other half]] has no drop, so it is perfectly sorted.',
        'How to tell which? Compare the first car of the left half with mid. If a[low] ≤ a[mid], the left half is sorted. If not, the right half is.',
      ],
      note: 'A sorted half has an easy test: is the key between its two end cars?',
      scene: {
        kind: 'array',
        headline: 'Cut at mid = 3',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'The one drop: 7 then 0, between spots 2 and 3.',
            hops: [{ from: 2, to: 3, tone: 'red', label: 'drop' }],
          },
          {
            hint: 'mid = 3. a[low] = 5 is bigger than a[mid] = 0, so the left half has the drop.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 3, tone: 'red', style: 'bracket' }],
            board: [{ label: 'test', value: 'a[0]=5 ≤ a[3]=0? no', tone: 'red' }],
          },
          {
            hint: 'So the right half, 0 1 2 4, is sorted. Its ends are 0 and 4.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 3, to: 6, tone: 'green', style: 'fill' }],
            board: [{ label: 'sorted half', value: 'spots 3 to 6', tone: 'green' }],
            say: { text: 'any key from just above 0 up to 4 must live here', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'rule',
      label: 'The rule',
      title: 'Is the key inside the sorted half?',
      tone: 'orange',
      body: [
        'Find the sorted half. If the key fits between its two end cars, it **must** be there: keep that half.',
        'If it does not fit, it cannot be there, so it must be in the [[orange|other]] half, the one with the drop. Either way, half the train is gone.',
      ],
      scene: {
        kind: 'cards',
        headline: 'After picking the sorted half',
        cards: [
          {
            title: 'Key fits',
            lines: ['between its ends', 'search this half'],
            value: 'keep',
            tone: 'green',
            icon: 'magnifier',
          },
          {
            title: 'Key does not fit',
            lines: ['it cannot be here', 'search the other half'],
            value: 'switch',
            tone: 'orange',
            icon: 'car',
          },
        ],
        footer: 'Then repeat with the smaller window.',
      },
    },
    {
      id: 'walk-four',
      label: 'Find car 4',
      title: 'Halve the train, looking for 4',
      tone: 'green',
      body: [
        'Each step: peek at mid, find the sorted half, check if 4 fits in it. Fingers [[blue|low]] and [[purple|high]] mark the cars still in play.',
      ],
      note: 'The sorted half can be the left one or the right one. Here we see both.',
      scene: {
        kind: 'array',
        headline: 'Looking for 4',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'Start: low at 0, high at 6. All seven cars are in play.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'want', value: '4', tone: 'pink' }],
          },
          {
            hint: 'mid = 3, car 0. Right half 0..4 is sorted, and 4 fits (0 < 4 ≤ 4). low = 4.',
            pointers: [
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 4, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 3, to: 6, tone: 'green', style: 'fill' },
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'sorted', value: 'right: 0 .. 4', tone: 'green' },
              { label: '4 fits?', value: 'yes → low = 4', tone: 'green' },
            ],
          },
          {
            hint: 'mid = 5, car 2. Left half 1, 2 is sorted, but 4 does not fit. low = 6.',
            pointers: [
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 6, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 4, to: 5, tone: 'orange', style: 'fill' },
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'sorted', value: 'left: 1 .. 2', tone: 'orange' },
              { label: '4 fits?', value: 'no → low = 6', tone: 'orange' },
            ],
          },
          {
            hint: 'mid = 6, car 4. Found it! Car 4 is in spot 6.',
            pointers: [
              { at: 6, label: 'low', tone: 'blue' },
              { at: 6, label: 'mid', tone: 'orange' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'answer', value: '6', tone: 'green' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: 'car 4 found in spot 6 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-six',
      label: 'Find car 6 now',
      title: 'The car plain halving lost',
      tone: 'blue',
      body: [
        'Back to car [[pink|6]], the one plain halving threw away. The sorted-half test now sends the search **left**, where the 6 really is.',
      ],
      scene: {
        kind: 'array',
        headline: 'Looking for 6',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'Start: low at 0, high at 6.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'want', value: '6', tone: 'pink' }],
          },
          {
            hint: 'mid = 3, car 0. Right half 0..4 is sorted, and 6 does not fit. high = 2.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'high', tone: 'purple' },
              { at: 3, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 3, to: 6, tone: 'faint', style: 'cross' },
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'sorted', value: 'right: 0 .. 4', tone: 'orange' },
              { label: '6 fits?', value: 'no → high = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'mid = 1, car 6. Found it in spot 1!',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 2, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 3, to: 6, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'answer', value: '1', tone: 'green' },
              { label: 'peeks', value: '2' },
            ],
            say: { text: 'the test kept the half plain search threw away', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Car 4 in spot 6, car 6 in spot 1',
      tone: 'pink',
      body: [
        'On the train **5, 6, 7, 0, 1, 2, 4**: car 4 is in spot **6** (3 peeks) and car 6 is in spot **1** (2 peeks).',
        'The drop never fooled us, because each step only trusted the half that was really in order.',
      ],
      scene: {
        kind: 'array',
        headline: 'Both cars found',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'Car 6 in spot 1 and car 4 in spot 6.',
            pointers: [
              { at: 1, label: 'car 6', tone: 'blue' },
              { at: 6, label: 'car 4', tone: 'green' },
            ],
            marks: [
              { from: 1, tone: 'blue', style: 'done' },
              { from: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'find 4', value: 'spot 6', tone: 'green' },
              { label: 'find 6', value: 'spot 1', tone: 'blue' },
            ],
            say: { text: 'never more than 3 peeks on 7 cars', tone: 'green' },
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
        'The loop is ordinary halving. The new part is the if a[low] <= a[mid] test that finds the sorted half, and then the “does the key fit between its ends?” check inside each branch.',
      ],
      scene: {
        kind: 'code',
        code: 'func searchRotated(a []int, key int) int {\n\tlow, high := 0, len(a)-1\n\tfor low <= high {\n\t\tmid := low + (high-low)/2\n\t\tif a[mid] == key {\n\t\t\treturn mid\n\t\t}\n\t\tif a[low] <= a[mid] {\n\t\t\tif a[low] <= key && key < a[mid] {\n\t\t\t\thigh = mid - 1\n\t\t\t} else {\n\t\t\t\tlow = mid + 1\n\t\t\t}\n\t\t} else {\n\t\t\tif a[mid] < key && key <= a[high] {\n\t\t\t\tlow = mid + 1\n\t\t\t} else {\n\t\t\t\thigh = mid - 1\n\t\t\t}\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'low, high := 0, len(a)-1',
            note: 'fingers at both ends of the train',
            tone: 'blue',
            role: 'setup',
            why: 'All seven cars are in play at the start.',
          },
          {
            match: 'for low <= high',
            note: 'while a car is still in play',
            tone: 'purple',
            role: 'loop',
            why: 'Each turn throws away half the train.',
          },
          {
            match: 'mid := low + (high-low)/2',
            note: 'peek at the middle car',
            tone: 'orange',
            role: 'setup',
            why: 'The first peek is car 0 at spot 3.',
          },
          {
            match: 'if a[mid] == key',
            note: 'found the car',
            tone: 'green',
            role: 'compare',
            why: 'Car 6 is found on the second peek, at spot 1.',
          },
          {
            match: 'return mid',
            note: 'answer: its spot',
            tone: 'green',
            role: 'result',
            why: 'Car 4 → spot 6, car 6 → spot 1.',
          },
          {
            match: 'if a[low] <= a[mid]',
            note: 'no drop on the left: left half sorted',
            tone: 'purple',
            role: 'compare',
            why: 'There is only one drop (7 → 0); a[0] = 5 > 0 puts it on the left, so the right half is sorted.',
          },
          {
            match: 'if a[low] <= key && key < a[mid]',
            note: 'key fits the left half: keep it',
            tone: 'green',
            role: 'compare',
            why: 'A sorted half can be trusted: the key is inside it only if it fits between its ends.',
          },
          {
            match: 'high = mid - 1',
            note: 'keep the left half',
            tone: 'green',
            role: 'move',
            why: 'The key must be in the sorted left half.',
          },
          {
            match: 'low = mid + 1',
            note: "doesn't fit: go right",
            tone: 'orange',
            role: 'move',
            why: 'Not in the sorted half, so it can only be in the half with the drop.',
          },
          {
            match: 'if a[mid] < key && key <= a[high]',
            note: 'key fits the right half: keep it',
            tone: 'green',
            role: 'compare',
            why: 'Looking for 4: 0 < 4 ≤ 4, so the search moves right. For 6 it fails.',
          },
          {
            match: 'low = mid + 1',
            note: 'keep the right half',
            tone: 'green',
            role: 'move',
            why: 'low jumps to 4 when looking for car 4.',
          },
          {
            match: 'high = mid - 1',
            note: "doesn't fit: go left",
            tone: 'orange',
            role: 'move',
            why: 'For car 6 this sends the search left, where plain halving never looked.',
          },
          {
            match: 'return -1',
            note: 'window empty: no such car',
            tone: 'red',
            role: 'result',
            why: 'Every half that could hold the key was thrown away.',
          },
        ],
        cost: {
          time: 'half the train gone per peek → O(log n)',
          space: 'just low, high and mid → O(1)',
        },
      },
    },
  ],
};

export default spec;
