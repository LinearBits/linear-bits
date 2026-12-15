import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [5, 6, 7, 0, 1, 2, 4] (0 1 2 4 5 6 7 rotated), key 4 → 6, key 6 → 1
 * (the reference spec's train).
 * Instrumented trace:
 *   pivot hunt (same for both keys): low 0 high 6 mid 3 (0 > 4? no) → high 3;
 *     low 0 high 3 mid 1 (6 > 0? yes) → low 2; low 2 high 3 mid 2 (7 > 0? yes) → low 3;
 *     low = high = 3 → pivot 3 (car 0).
 *   key 4: 0 ≤ 4 ≤ 4 → right run 3..6: mid 4 (1) → low 5; mid 5 (2) → low 6; mid 6 (4) → 6.
 *   key 6: 0 ≤ 6 ≤ 4 fails → left run 0..2: mid 1 (6) → 1.
 */

const cars = [5, 6, 7, 0, 1, 2, 4];

const spec: ScribbleSpec = {
  itemId: 'imp-46-search-in-rotated-sorted-array',
  solution: {
    approachId: 'pivot-then-half-binary-search',
    label: 'Pivot then half binary search',
    file: 'variants/pivot-then-half-binary-search.go',
  },
  title: 'Rotated search: pivot first',
  kicker: 'Find where the train was turned, then search the one part that can hold the car',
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
        footer: 'This time: find the drop first, then search one part.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One tricky search, or two plain ones?',
      tone: 'pink',
      body: [
        'The main way runs one loop. At every peek it asks two things: which half is sorted, and does the key fit in it?',
        'This way splits those questions apart. First, [[purple|find the pivot]]: the smallest car, just after the drop. That cuts the train into two sorted parts. Then pick the part whose range can hold the key, and run a [[green|plain binary search]] there.',
      ],
      note: 'Both are O(log n). This way makes two halving passes instead of one, but each pass is simple.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search the turned train',
        cards: [
          {
            title: 'One loop',
            lines: ['which half is sorted?', 'does the key fit?', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Pivot first',
            lines: ['find the smallest car', 'pick the part that fits', 'plain search there'],
            value: 'O(log n)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we follow pivot first.',
      },
    },
    {
      id: 'pivot',
      label: 'The pivot',
      title: 'The pivot splits two sorted parts',
      tone: 'purple',
      body: [
        'There is only **one** drop in the whole train: 7, then 0. The car right after the drop is the smallest car. Its spot is the [[purple|pivot]].',
        'Left of the pivot, 5 6 7 is in order. From the pivot on, 0 1 2 4 is in order too. Inside either part, plain binary search works.',
      ],
      scene: {
        kind: 'array',
        headline: 'Where the train was turned',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'The one drop: 7, then 0, between spots 2 and 3.',
            hops: [{ from: 2, to: 3, tone: 'red', label: 'drop' }],
          },
          {
            hint: 'Car 0 in spot 3, right after the drop, is the smallest car. Spot 3 is the pivot.',
            pointers: [{ at: 3, label: 'pivot', tone: 'purple' }],
            marks: [{ from: 3, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Spots 0 to 2 hold 5, 6, 7 in order. Spots 3 to 6 hold 0, 1, 2, 4 in order.',
            pointers: [{ at: 3, label: 'pivot', tone: 'purple' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 6, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'left part', value: 'spots 0–2: 5 to 7', tone: 'orange' },
              { label: 'right part', value: 'spots 3–6: 0 to 4', tone: 'green' },
            ],
            say: { text: 'two sorted parts, glued at the drop', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'find-pivot',
      label: 'Hunt the pivot',
      title: 'Halve the train to find the drop',
      tone: 'orange',
      body: [
        'Peek at [[orange|mid]] and compare it with the car at [[purple|high]]. Is mid bigger? Then the drop is somewhere right of mid: low = mid + 1.',
        'Not bigger? Then mid to high is in order, so the pivot is mid or left of it: high = mid. When low meets high, that spot is the pivot.',
      ],
      note: 'high = mid, not mid − 1: mid itself might be the smallest car.',
      scene: {
        kind: 'array',
        headline: 'Hunting the smallest car',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'Start: low at 0, high at 6. The pivot could be any of the seven cars.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'mid = 3, car 0. Is 0 bigger than car 4 at high? No: 0 .. 4 is in order. high = 3.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 3, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 4, to: 6, tone: 'faint', style: 'cross' },
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid vs high', value: '0 > 4? no', tone: 'orange' },
              { label: 'move', value: 'high = 3', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 1, car 6. Is 6 bigger than car 0 at high? Yes: the drop is right of mid. low = 2.',
            pointers: [
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 2, label: 'low', tone: 'blue' },
              { at: 3, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 4, to: 6, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid vs high', value: '6 > 0? yes', tone: 'orange' },
              { label: 'move', value: 'low = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 2, car 7. 7 > 0 again: low = 3. Now low meets high.',
            pointers: [
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 3, label: 'low', tone: 'blue' },
              { at: 3, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, to: 6, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'mid vs high', value: '7 > 0? yes', tone: 'orange' },
              { label: 'move', value: 'low = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'low = high = 3. The pivot is spot 3, car 0: the smallest car.',
            pointers: [{ at: 3, label: 'pivot', tone: 'purple' }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, to: 6, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'pivot', value: 'spot 3 (car 0)', tone: 'purple' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: 'three peeks found the drop', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'pick-part',
      label: 'Pick a part',
      title: 'Which part can hold the key?',
      tone: 'teal',
      body: [
        'The right part runs from the pivot car up to the [[green|last car]]: 0 to 4. If the key is between those two, it can only be in the right part.',
        'Otherwise it must be in the [[orange|left part]], spots 0 to pivot − 1. Either way, only one part gets searched.',
      ],
      scene: {
        kind: 'array',
        headline: 'Pivot at spot 3',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'Right part: spots 3 to 6, cars 0 to 4. Left part: spots 0 to 2, cars 5 to 7.',
            pointers: [{ at: 3, label: 'pivot', tone: 'purple' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 6, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Key 4: is 0 ≤ 4 ≤ 4? Yes, so car 4 can only be in the right part.',
            pointers: [{ at: 3, label: 'pivot', tone: 'purple' }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 6, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: '0 ≤ 4 ≤ 4?', value: 'yes → right part', tone: 'green' }],
          },
          {
            hint: 'Key 6: is 0 ≤ 6 ≤ 4? No, so car 6 must be in the left part, spots 0 to 2.',
            pointers: [{ at: 3, label: 'pivot', tone: 'purple' }],
            marks: [
              { from: 3, to: 6, tone: 'faint', style: 'cross' },
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: '0 ≤ 6 ≤ 4?', value: 'no → left part', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'walk-four',
      label: 'Find car 4',
      title: 'Plain halving in the right part',
      tone: 'green',
      body: [
        'Car 4 lives in spots 3 to 6, which are in order, so this is ordinary binary search: too small? low = mid + 1. Too big? high = mid − 1. Equal? Found it.',
      ],
      scene: {
        kind: 'array',
        headline: 'Looking for 4 in spots 3 to 6',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'low at 3, high at 6. Spots 0 to 2 are never looked at.',
            pointers: [
              { at: 3, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 6, tone: 'blue', style: 'bracket' },
            ],
            board: [{ label: 'want', value: '4', tone: 'pink' }],
          },
          {
            hint: 'mid = 3 + (6 − 3) / 2 = 4, car 1. 1 < 4, too small: low = 5.',
            pointers: [
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 5, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'faint', style: 'cross' },
              { from: 5, to: 6, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: '4 → car 1', tone: 'orange' },
              { label: 'move', value: 'low = 5', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 5, car 2. 2 < 4, too small: low = 6.',
            pointers: [
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 6, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: '5 → car 2', tone: 'orange' },
              { label: 'move', value: 'low = 6', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 6, car 4. Found it! Car 4 is in spot 6.',
            pointers: [{ at: 6, label: 'mid', tone: 'orange' }],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'answer', value: '6', tone: 'green' },
              { label: 'peeks', value: '3 pivot + 3', tone: 'purple' },
            ],
            say: { text: 'car 4 found in spot 6 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-six',
      label: 'Find car 6',
      title: 'Plain halving in the left part',
      tone: 'blue',
      body: [
        'Car 6 can only be in spots 0 to 2. The pivot hunt is the same three peeks as before, then the plain search hits the 6 on its very first peek.',
      ],
      scene: {
        kind: 'array',
        headline: 'Looking for 6 in spots 0 to 2',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'low at 0, high at 2. The right part is skipped.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 3, to: 6, tone: 'faint', style: 'cross' },
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [{ label: 'want', value: '6', tone: 'pink' }],
          },
          {
            hint: 'mid = 0 + (2 − 0) / 2 = 1, car 6. Found it in spot 1!',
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
              { label: 'peeks', value: '3 pivot + 1', tone: 'purple' },
            ],
            say: { text: 'the left part held the 6 ✓', tone: 'green' },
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
        'On the train **5, 6, 7, 0, 1, 2, 4** the pivot is spot 3. Car 4 is in spot **6** (3 + 3 peeks) and car 6 is in spot **1** (3 + 1 peeks).',
        'The main way needed 3 and 2 peeks. This way peeks more, but each pass is a plain search that is hard to get wrong.',
      ],
      note: 'With many keys to find on one train, you could hunt the pivot once and reuse it.',
      scene: {
        kind: 'array',
        headline: 'Both cars found',
        rows: [{ label: 'cars', values: cars }],
        frames: [
          {
            hint: 'Car 6 in spot 1, car 4 in spot 6. Both searches began by finding the pivot, spot 3.',
            pointers: [
              { at: 1, label: 'car 6', tone: 'blue' },
              { at: 3, label: 'pivot', tone: 'purple' },
              { at: 6, label: 'car 4', tone: 'green' },
            ],
            marks: [
              { from: 1, tone: 'blue', style: 'done' },
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'find 4', value: 'spot 6', tone: 'green' },
              { label: 'find 6', value: 'spot 1', tone: 'blue' },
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
        'The first loop is the pivot hunt: compare mid with the car at high. The if picks the part whose range holds the key. binarySearchRange is a plain binary search over spots low to high.',
      ],
      scene: {
        kind: 'code',
        code: 'func searchRotated(a []int, key int) int {\n\tif len(a) == 0 {\n\t\treturn -1\n\t}\n\tlow, high := 0, len(a)-1\n\tfor low < high {\n\t\tmiddle := low + (high-low)/2\n\t\tif a[middle] > a[high] {\n\t\t\tlow = middle + 1\n\t\t} else {\n\t\t\thigh = middle\n\t\t}\n\t}\n\tpivot := low\n\tif key >= a[pivot] && key <= a[len(a)-1] {\n\t\treturn binarySearchRange(a, pivot, len(a)-1, key)\n\t}\n\treturn binarySearchRange(a, 0, pivot-1, key)\n}\n\nfunc binarySearchRange(values []int, low int, high int, key int) int {\n\tfor low <= high {\n\t\tmiddle := low + (high-low)/2\n\t\tif values[middle] == key {\n\t\t\treturn middle\n\t\t}\n\t\tif values[middle] < key {\n\t\t\tlow = middle + 1\n\t\t} else {\n\t\t\thigh = middle - 1\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'if len(a) == 0',
            note: 'an empty train?',
            tone: 'red',
            role: 'guard',
            why: 'The pivot hunt reads a[high], which would not exist on an empty train.',
          },
          {
            match: 'return -1',
            note: 'no cars at all: nothing to find',
            tone: 'red',
            role: 'result',
            why: 'An empty train cannot hold the key.',
          },
          {
            match: 'low, high := 0, len(a)-1',
            note: 'fingers on the first and last car',
            tone: 'blue',
            role: 'setup',
            why: 'This method first finds the pivot (the smallest car), then does a normal search in one sorted part.',
          },
          {
            match: 'for low < high',
            note: 'pivot hunt: until low meets high',
            tone: 'purple',
            role: 'loop',
            why: 'Halving narrows down to the one car where the numbers drop, in O(log n) steps.',
          },
          {
            match: 'middle := low + (high-low)/2',
            note: 'the middle car',
            tone: 'blue',
            role: 'setup',
            why: 'Rounding down keeps middle below high, so comparing with a[high] always means something.',
          },
          {
            match: 'a[middle] > a[high]',
            note: 'mid bigger than high? drop is right of mid',
            tone: 'orange',
            role: 'compare',
            why: 'In a sorted run the middle is never bigger than the end; 6 > 0 means the drop lies past the middle.',
          },
          {
            match: 'low = middle + 1',
            note: 'pivot is right of mid',
            tone: 'orange',
            role: 'move',
            why: 'The middle itself is too big to be the smallest car.',
          },
          {
            match: 'high = middle',
            note: 'mid..high in order: pivot is mid or left',
            tone: 'green',
            role: 'move',
            why: 'The middle might be the smallest car, so it stays in the window.',
          },
          {
            match: 'pivot := low',
            note: 'low = high: the smallest car',
            tone: 'pink',
            role: 'setup',
            why: 'The pivot splits the train into two sorted parts: 5 6 7 and 0 1 2 4.',
          },
          {
            match: 'key >= a[pivot] && key <= a[len(a)-1]',
            note: 'does the key fit the right part?',
            tone: 'purple',
            role: 'compare',
            why: 'The right part covers a[pivot]..a[last], so 0 ≤ 4 ≤ 4 sends key 4 there.',
          },
          {
            match: 'binarySearchRange(a, pivot',
            note: 'yes: search the right part',
            tone: 'green',
            role: 'recurse',
            why: 'Two simple searches replace the main way’s one trickier search — easier to get right, two passes.',
          },
          {
            match: 'binarySearchRange(a, 0, pivot-1',
            note: 'no: search the left part',
            tone: 'green',
            role: 'recurse',
            why: 'Key 6 is above 4, so it can only be in 5 6 7, found at spot 1.',
          },
          {
            match: 'for low <= high',
            note: 'plain search over a closed window',
            tone: 'purple',
            role: 'loop',
            why: 'Inside one sorted part, an ordinary binary search works.',
          },
          {
            match: 'middle := low + (high-low)/2',
            note: 'the middle car of this part',
            tone: 'blue',
            role: 'setup',
            why: 'The safe middle formula again: no overflow on huge trains.',
          },
          {
            match: 'values[middle] == key',
            note: 'plain search: found the car',
            tone: 'green',
            role: 'compare',
            why: 'A match ends the search at once.',
          },
          {
            match: 'return middle',
            note: 'its spot is the answer',
            tone: 'green',
            role: 'result',
            why: 'Spot 6 for key 4, spot 1 for key 6.',
          },
          {
            match: 'if values[middle] < key',
            note: 'middle too small?',
            tone: 'orange',
            role: 'compare',
            why: 'The part is sorted, so a too-small middle rules out everything left of it.',
          },
          {
            match: 'low = middle + 1',
            note: 'search right of middle',
            tone: 'orange',
            role: 'move',
            why: 'For key 4, 1 and 2 are too small, so low walks to spot 6.',
          },
          {
            match: 'high = middle - 1',
            note: 'search left of middle',
            tone: 'blue',
            role: 'move',
            why: 'The middle is too big, so it and everything after it are dropped.',
          },
          {
            match: 'return -1',
            note: 'the part does not hold the key',
            tone: 'red',
            role: 'result',
            why: 'The window emptied without a match, so the key is not on the train.',
          },
        ],
        cost: {
          time: 'two halving passes → O(log n)',
          space: 'just low, high, middle and pivot → O(1)',
        },
      },
    },
  ],
};

export default spec;
