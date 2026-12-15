import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: height = [3, 1, 2, 5, 0, 1, 4, 2] → 10 (water per tower 0, 2, 1, 0, 4, 3, 0, 0). */

const towers = [3, 1, 2, 5, 0, 1, 4, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-trap-rain-water',
  title: 'How Trap Rain Water works',
  kicker: 'A blocky world, a rainstorm, and two walls that close in',
  steps: [
    {
      id: 'story',
      label: 'The blocky world',
      title: 'How much rain stays?',
      tone: 'teal',
      body: [
        'In a blocky video-game world, eight towers of blocks stand side by side: 3, 1, 2, 5, 0, 1, 4, 2 blocks tall.',
        'A [[blue|rainstorm]] passes. Water fills every dip between taller towers and runs off the two ends. How many **blocks of water** stay trapped?',
      ],
      note: 'Every tower is one block wide, so water is counted in whole blocks.',
      scene: {
        kind: 'story',
        headline: 'Count the trapped water blocks',
        props: [
          { icon: 'building', label: 'Block towers', sub: '3 1 2 5 0 1 4 2', tone: 'orange' },
          { icon: 'water', label: 'Rainstorm', sub: 'fills every dip', tone: 'blue' },
          { icon: 'magnifier', label: 'Count water', sub: 'how many blocks?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Water runs off both ends of the world.',
      },
    },
    {
      id: 'one-tower',
      label: 'Water over one tower',
      title: 'Water over one tower',
      tone: 'blue',
      body: [
        'Look at one tower. Water above it is held by the tallest tower on its [[blue|left]] and the tallest on its [[orange|right]]. It can only rise to the **shorter** of those two.',
        'Water on top = that shorter wall − the tower’s own height.',
      ],
      note: 'water = min(tallest left, tallest right) − height',
      scene: {
        kind: 'array',
        headline: 'The shorter of the two walls decides',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Tower 4 (height 0): tallest left is 5, tallest right is 4. Shorter: 4, so 4 − 0 = 4.',
            pointers: [{ at: 4, label: 'here', tone: 'teal' }],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'left wall', value: '5', tone: 'blue' },
              { label: 'right wall', value: '4', tone: 'orange' },
              { label: 'water', value: '4 − 0 = 4', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 1 (height 1): tallest left is 3, tallest right is 5. Shorter: 3, so 3 − 1 = 2.',
            pointers: [{ at: 1, label: 'here', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'water', level: 3 },
            ],
            board: [
              { label: 'left wall', value: '3', tone: 'blue' },
              { label: 'right wall', value: '5', tone: 'orange' },
              { label: 'water', value: '3 − 1 = 2', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to count',
      title: 'Scan both ways, every time?',
      tone: 'pink',
      body: [
        'The obvious way: for each tower, scan the whole world to its left and to its right to find the two tallest. That is about n × n looks.',
        'The smart way: [[blue|two walls]] start at the ends and close in. Each step settles one tower’s water for good.',
      ],
      note: 'One pass, and no extra lists of tallest-so-far.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the water',
        cards: [
          {
            title: 'Scan both ways',
            lines: ['for every tower:', 'find tallest left & right', '8 towers → ~64 looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Two walls',
            lines: ['a wall at each end', 'move the shorter side in', 'settle its water'],
            value: '1 pass',
            tone: 'green',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'safe-side',
      label: 'The lower side is safe',
      title: 'Why the lower side can be settled',
      tone: 'orange',
      body: [
        'Say the tallest tower seen from the left is [[blue|3]] and from the right is [[orange|4]]. The next tower in from the left has that 3 on its left — and somewhere on its right stands at least a 4.',
        'So its water is capped by the 3, no matter what the towers in the middle look like. Settle it now.',
      ],
      note: 'Always move the side whose wall is lower — that wall is the one in charge.',
      scene: {
        kind: 'array',
        headline: 'Left wall 3, right wall 4: settle the left',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'leftMax is 3 (tower 0), rightMax is 4 (tower 6). The left side is lower.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'Tower 1 holds 3 − 1 = 2, whatever towers 2 to 5 look like — the right side has a 4.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'water', level: 3 },
              { from: 2, to: 5, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '3 − 1 = 2', tone: 'teal' },
            ],
            say: { text: 'the lower wall (3) is the limit', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Close in',
      title: 'Close the walls in, one tower at a time',
      tone: 'green',
      body: [
        'Move the side with the **lower** wall one tower inward. If that tower is taller than its wall, it becomes the new wall. If not, it holds [[blue|wall − height]] blocks of water.',
        'Stop when the two sides meet.',
      ],
      note: 'Blue fill = left wall (leftMax). Orange fill = right wall (rightMax).',
      scene: {
        kind: 'array',
        headline: 'The lower wall moves in',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Start at both ends: leftMax = 3, rightMax = 2. No water yet.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 7, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '2', tone: 'orange' },
              { label: 'water', value: '0', tone: 'teal' },
            ],
          },
          {
            hint: 'Right wall (2) is lower → r steps in to the 4. Taller than 2: new rightMax = 4.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '0', tone: 'teal' },
            ],
          },
          {
            hint: 'Left wall (3) is lower → l steps in to the 1. It holds 3 − 1 = 2 blocks.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'water', level: 3 },
            ],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '2', tone: 'teal' },
            ],
          },
          {
            hint: 'Left is still lower → l steps to the 2. It holds 3 − 2 = 1 block. Total 3.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
            ],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'Left still lower → l steps to the 5. Taller than 3: new leftMax = 5. No water here.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'Now the right wall (4) is lower → r steps to the 1. It holds 4 − 1 = 3. Total 6.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '6', tone: 'teal' },
            ],
          },
          {
            hint: 'Right still lower → r steps to the 0. It holds 4 − 0 = 4. Total 10.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: 'Right still lower → r steps onto the 5: new rightMax = 5. l and r meet — stop.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '5', tone: 'orange' },
              { label: 'water', value: '10', tone: 'teal' },
            ],
            say: { text: 'the walls met at the 5: return 10', tone: 'pink' },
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
        'Two pools: 2 + 1 blocks left of the 5, and 4 + 3 blocks right of it. In total, [[pink|10 blocks]] of water stay.',
        'The two walls needed just 7 steps for 8 towers — no tower was ever measured twice for water.',
      ],
      note: 'Answer: 10.',
      scene: {
        kind: 'array',
        headline: 'Two pools, 10 blocks of water',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Water: 2 on tower 1, 1 on tower 2, 4 on tower 4, 3 on tower 5.',
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [{ label: 'answer', value: '10', tone: 'pink' }],
            say: { text: '2 + 1 + 4 + 3 = 10 blocks ✓', tone: 'green' },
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
        'l and r are the two walls closing in; leftMax and rightMax are the tallest towers each side has seen. ans is the water total.',
      ],
      note: 'The if/else picks the lower side; inside, a taller tower becomes the new wall, otherwise it holds water.',
      scene: {
        kind: 'code',
        code: 'func trapRainWater(height []int) int {\n\tif len(height) == 0 {\n\t\treturn 0\n\t}\n\tl, r := 0, len(height)-1\n\tleftMax, rightMax := height[l], height[r]\n\tans := 0\n\tfor l < r {\n\t\tif leftMax < rightMax {\n\t\t\tl++\n\t\t\tif height[l] > leftMax {\n\t\t\t\tleftMax = height[l]\n\t\t\t} else {\n\t\t\t\tans += leftMax - height[l]\n\t\t\t}\n\t\t} else {\n\t\t\tr--\n\t\t\tif height[r] > rightMax {\n\t\t\t\trightMax = height[r]\n\t\t\t} else {\n\t\t\t\tans += rightMax - height[r]\n\t\t\t}\n\t\t}\n\t}\n\treturn ans\n}\n',
        notes: [
          {
            match: 'if len(height) == 0',
            note: 'no towers, no water',
            tone: 'red',
            role: 'guard',
            why: 'height[r] with r = −1 would crash, so an empty world answers 0 first.',
          },
          {
            match: 'return 0',
            note: 'no water to trap',
            tone: 'red',
            role: 'guard',
            why: 'Leaves before height[r] is read with r = −1; the 8 towers of the example skip it.',
          },
          {
            match: 'l, r := 0',
            note: 'one wall at each end',
            tone: 'teal',
            role: 'setup',
            why: 'The end towers hold no water — rain runs off the edges.',
          },
          {
            match: 'leftMax, rightMax :=',
            note: 'tallest seen from each side',
            tone: 'purple',
            role: 'setup',
            why: 'Water over a tower rises to the shorter of the tallest on each side.',
          },
          {
            match: 'ans := 0',
            note: 'water blocks so far',
            tone: 'blue',
            role: 'setup',
            why: 'Each settled tower adds its water here.',
          },
          {
            match: 'for l < r',
            note: 'until the walls meet',
            tone: 'teal',
            role: 'loop',
            why: 'Each step settles one tower for good — 7 steps for 8 towers.',
          },
          {
            match: 'if leftMax < rightMax',
            note: 'left wall is lower: settle the left',
            tone: 'blue',
            role: 'compare',
            why: 'Somewhere right stands a wall at least rightMax, so leftMax alone caps the next left tower.',
          },
          {
            match: 'l++',
            note: 'next tower from the left',
            tone: 'blue',
            role: 'move',
            why: 'Step in to the tower being settled.',
          },
          {
            match: 'if height[l] > leftMax',
            note: 'taller than the left wall?',
            tone: 'blue',
            role: 'compare',
            why: 'A taller tower holds no water itself and becomes the new wall.',
          },
          {
            match: 'leftMax = height[l]',
            note: 'taller tower: a new left wall',
            tone: 'blue',
            role: 'update',
            why: 'The 5 becomes the left wall.',
          },
          {
            match: 'ans += leftMax - height[l]',
            note: 'water fills up to leftMax',
            tone: 'blue',
            role: 'update',
            why: 'Tower 1 (height 1) under a wall of 3 holds 2 blocks.',
          },
          {
            match: 'r--',
            note: 'else settle the right side',
            tone: 'orange',
            role: 'move',
            why: 'The right wall is lower (or equal), so the right side is safe to settle.',
          },
          {
            match: 'if height[r] > rightMax',
            note: 'taller than the right wall?',
            tone: 'orange',
            role: 'compare',
            why: 'Then it holds no water and becomes the new right wall.',
          },
          {
            match: 'rightMax = height[r]',
            note: 'taller tower: a new right wall',
            tone: 'orange',
            role: 'update',
            why: 'The 4 replaces the 2 as the right wall.',
          },
          {
            match: 'ans += rightMax - height[r]',
            note: 'water fills up to rightMax',
            tone: 'orange',
            role: 'update',
            why: 'Under the 4 wall, the 0 tower holds 4 and the 1 tower holds 3.',
          },
          {
            match: 'return ans',
            note: 'all the trapped water',
            tone: 'pink',
            role: 'result',
            why: '2 + 1 + 4 + 3 = 10 blocks.',
          },
        ],
        cost: {
          time: 'each tower is settled once → O(n)',
          space: 'two walls, two maxes and a total → O(1)',
        },
      },
    },
  ],
};

export default spec;
