import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [1, 2, 1, 3, 5, 6, 4] → 5  (index 1 is also a peak; this search returns 5).
 * Trace from the catalog solution (instrumented):
 *   low 0 high 6 mid 3: 3 < 5 (uphill)   → low = 4
 *   low 4 high 6 mid 5: 6 > 4 (downhill) → high = 5
 *   low 4 high 5 mid 4: 5 < 6 (uphill)   → low = 5
 *   low = high = 5 → return 5.
 */

const hills = [1, 2, 1, 3, 5, 6, 4];

const spec: ScribbleSpec = {
  itemId: 'imp-54-find-peak-element',
  title: 'How Find Peak Element works',
  kicker: 'A hiker in thick fog who can only see one step ahead',
  steps: [
    {
      id: 'story',
      label: 'The foggy ridge',
      title: 'Find a hilltop in the fog',
      tone: 'teal',
      body: [
        'A hiker stands on a ridge of 7 hills, with heights **1, 2, 1, 3, 5, 6, 4**. The fog is so thick she can only compare one hill with the next.',
        'She wants **any** [[pink|peak]]: a hill taller than both of its neighbours. Past either end the ground drops away forever. Where is one?',
      ],
      note: 'No two neighbouring hills have the same height, so every step is either up or down.',
      scene: {
        kind: 'story',
        headline: 'Any hilltop will do',
        props: [
          { icon: 'person', label: 'Hiker', sub: 'lost in the fog', tone: 'blue' },
          { icon: 'mountain', label: '7 hills', sub: '1 2 1 3 5 6 4', tone: 'green' },
          { icon: 'flag', label: 'A peak', sub: 'taller than both', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'one step', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Beyond the ends counts as −∞: a cliff down forever.',
      },
    },
    {
      id: 'peaks',
      label: 'What is a peak',
      title: 'This ridge has two peaks',
      tone: 'blue',
      body: [
        'A peak only has to beat its **own two** neighbours. Hill 1 (height 2) beats 1 and 1. Hill 5 (height 6) beats 5 and 4.',
        'Either one is a correct answer. Because the ends count as −∞, even the very first or last hill can be a peak.',
      ],
      scene: {
        kind: 'array',
        headline: 'Two hilltops: spot 1 and spot 5',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'Hill 1 (2 beats 1 and 1) and hill 5 (6 beats 5 and 4) are both peaks.',
            marks: [
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'peak', value: 'spot 1 (2)', tone: 'pink' },
              { label: 'peak', value: 'spot 5 (6)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Check every hill, or follow the slope?',
      tone: 'pink',
      body: [
        'The obvious way: walk along and compare each hill with its neighbours. Fine for 7 hills, slow for a million.',
        'The smart way: stand in the middle, look one step to the right, and walk [[green|uphill]]. Every look throws away half the ridge.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to reach a hilltop',
        cards: [
          {
            title: 'Check each hill',
            lines: ['compare every hill', 'with both neighbours', '7 hills → up to 7 looks'],
            value: 'O(n)',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Follow the slope',
            lines: ['look at mid and mid + 1', 'go toward the higher side', '7 hills → 3 looks'],
            value: 'O(log n)',
            tone: 'green',
            icon: 'mountain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'slope',
      label: 'Uphill wins',
      title: 'Why walking uphill always finds a peak',
      tone: 'orange',
      body: [
        'Going [[blue|uphill]] to the right? Keep walking right. Either the hills turn down somewhere — that turn is a peak — or they rise all the way to the end, and the last hill is a peak (beyond it is −∞).',
        'Going [[orange|downhill]] to the right? The same idea looking left: this hill, or one to its left, is a peak.',
      ],
      scene: {
        kind: 'array',
        headline: 'Look one step right, keep the higher side',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'At spot 3 (height 3) the next hill is 5: uphill. A peak must lie right of 3.',
            pointers: [{ at: 3, label: 'mid', tone: 'orange' }],
            marks: [
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 4, to: 6, tone: 'green', style: 'bracket' },
            ],
            say: { text: 'uphill → a peak is to the right', tone: 'blue' },
          },
          {
            hint: 'At spot 5 (height 6) the next hill is 4: downhill. Spot 5 or a hill left of it is a peak.',
            pointers: [{ at: 5, label: 'mid', tone: 'orange' }],
            marks: [
              { from: 5, to: 6, tone: 'orange', style: 'fill' },
              { from: 0, to: 5, tone: 'green', style: 'bracket' },
            ],
            say: { text: 'downhill → a peak is here or to the left', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Halve the ridge',
      title: 'Follow the slope, halving each time',
      tone: 'green',
      body: [
        'low and high fence in the hills that still hold a peak. Look at mid and mid + 1: [[blue|uphill]] → low = mid + 1; [[orange|downhill]] → high = mid (mid itself might be the peak).',
        'When low and high meet, only one hill is left — and it is a peak.',
      ],
      note: 'mid is always left of high, so mid + 1 is never off the end.',
      scene: {
        kind: 'array',
        headline: 'Fence in a peak',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'Start: low = 0, high = 6. The whole ridge is in play.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 6, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'low', value: '0', tone: 'blue' },
              { label: 'high', value: '6', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 3: height 3, next is 5. Uphill → a peak is right of 3: low = 4.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'green', style: 'bracket' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'mid', value: '3', tone: 'orange' },
              { label: 'slope', value: '3 < 5, up', tone: 'blue' },
              { label: 'move', value: 'low = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 5: height 6, next is 4. Downhill → a peak is at 5 or left: high = 5.',
            pointers: [
              { at: 4, label: 'low', tone: 'blue' },
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, to: 6, tone: 'green', style: 'bracket' },
              { from: 5, to: 6, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'mid', value: '5', tone: 'orange' },
              { label: 'slope', value: '6 > 4, down', tone: 'orange' },
              { label: 'move', value: 'high = 5', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 4: height 5, next is 6. Uphill → a peak is right of 4: low = 5.',
            pointers: [
              { at: 4, label: 'low', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 6, tone: 'faint', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
              { from: 4, to: 5, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'mid', value: '4', tone: 'orange' },
              { label: 'slope', value: '5 < 6, up', tone: 'blue' },
              { label: 'move', value: 'low = 5', tone: 'blue' },
            ],
          },
          {
            hint: 'low = high = 5: one hill left. Spot 5 (height 6) is a peak.',
            pointers: [
              { at: 5, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'faint', style: 'fill' },
              { from: 6, tone: 'faint', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'low', value: '5', tone: 'blue' },
              { label: 'high', value: '5', tone: 'purple' },
            ],
            say: { text: 'the fence closed on the hill of height 6', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Spot 5 is a peak',
      tone: 'pink',
      body: [
        'The search returns [[pink|5]]: height 6, taller than 5 on its left and 4 on its right.',
        'Spot 1 is a peak too, but the slope pulled the search to the right, so it never went there. Any peak is a correct answer.',
      ],
      note: 'Answer: 5. Three looks, out of 7 hills.',
      scene: {
        kind: 'array',
        headline: 'Height 6 beats 5 and 4',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'Spot 5 (height 6) is the peak this search found. Spot 1 would also be right.',
            pointers: [{ at: 5, label: 'peak', tone: 'pink' }],
            marks: [
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 1, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '5', tone: 'pink' },
              { label: 'looks', value: '3', tone: 'green' },
            ],
            say: { text: '6 > 5 and 6 > 4 ✓', tone: 'green' },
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
        'low and high are the fence. One comparison of nums[mid] with nums[mid+1] tells uphill from downhill, and the fence closes on the higher side.',
      ],
      scene: {
        kind: 'code',
        code: 'func findPeakElement(nums []int) int {\n\tlow, high := 0, len(nums)-1\n\tfor low < high {\n\t\tmid := low + (high-low)/2\n\t\tif nums[mid] > nums[mid+1] {\n\t\t\thigh = mid\n\t\t} else {\n\t\t\tlow = mid + 1\n\t\t}\n\t}\n\treturn low\n}\n',
        notes: [
          {
            match: 'low, high := 0, len(nums)-1',
            note: 'the fence starts around all 7 hills',
            tone: 'green',
            role: 'setup',
            why: 'Some hill is always a peak, because both ends drop away to −∞.',
          },
          {
            match: 'for low < high',
            note: 'stop when one hill is left',
            tone: 'purple',
            role: 'loop',
            why: 'The fence always holds a peak, so the last hill inside it is one.',
          },
          {
            match: 'mid := low + (high-low)/2',
            note: 'the middle hill',
            tone: 'orange',
            role: 'setup',
            why: 'Spots 3, 5, then 4.',
          },
          {
            match: 'if nums[mid] > nums[mid+1]',
            note: 'downhill to the right?',
            tone: 'orange',
            role: 'compare',
            why: 'mid + 1 is safe: low < high means mid is never the last hill.',
          },
          {
            match: 'high = mid',
            note: 'a peak is at mid or to its left',
            tone: 'orange',
            role: 'move',
            why: 'At spot 5, 6 > 4: mid itself might be the peak, so it stays in.',
          },
          {
            match: 'low = mid + 1',
            note: 'uphill: a peak is right of mid',
            tone: 'blue',
            role: 'move',
            why: 'Walking uphill must reach a turn or the end — both are peaks.',
          },
          {
            match: 'return low',
            note: 'spot 5, height 6',
            tone: 'pink',
            role: 'result',
            why: 'Spot 1 is also a peak, but the slope pulled the search right.',
          },
        ],
        cost: {
          time: 'half the ridge is dropped per look → O(log n)',
          space: 'two indexes → O(1)',
        },
      },
    },
  ],
};

export default spec;
