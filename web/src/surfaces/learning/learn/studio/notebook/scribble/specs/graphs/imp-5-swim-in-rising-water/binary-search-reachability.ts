import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): grid [[0,2,7],[3,8,1],[5,4,6]] → 6.
 * Traced: low = max(0, 6) = 6, high = 8 (tallest rock).
 *   middle 7: flood pops 0 2 3 7 5 1 4 6 (flag) → true  → high = 7
 *   middle 6: flood pops 0 2 3 5 4 6 (flag) → true      → high = 6
 *   low = high = 6 → return 6. Two floods; level 5 is never tested
 *   (it can't work: the flag rock is 6).
 */

const pool: SpecCell[][] = [
  [0, 2, 7],
  [3, 8, 1],
  [5, 4, 6],
];

const levels = [0, 1, 2, 3, 4, 5, 6, 7, 8];

const spec: ScribbleSpec = {
  itemId: 'imp-5-swim-in-rising-water',
  solution: {
    approachId: 'binary-search-reachability',
    label: 'Binary-search reachability',
    file: 'variants/binary-search-reachability.go',
  },
  title: 'Swim in Rising Water by guessing levels',
  kicker: 'Guess a water level, flood the pool to test it, and halve the guesses',
  steps: [
    {
      id: 'story',
      label: 'The rock pool',
      title: 'Wait for the tide',
      tone: 'teal',
      body: [
        'A rock pool is a 3 × 3 grid of rocks with heights 0 to 8. The [[blue|tide]] rises one step per second: at second t, the water is at height t.',
        'You can swim between side-by-side rocks once both are **under water**. Starting top-left, what is the earliest second you can reach the [[pink|flag]] bottom-right?',
      ],
      note: 'Swimming is instant. Only the water level matters.',
      scene: {
        kind: 'story',
        headline: 'Earliest time to swim to the flag',
        props: [
          { icon: 'water', label: 'Rising tide', sub: 'height t at time t', tone: 'blue' },
          { icon: 'mountain', label: 'Rocks', sub: 'heights 0 to 8', tone: 'orange' },
          { icon: 'flag', label: 'The flag', sub: 'bottom-right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'covers', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Moves: up, down, left, right. This time: guess and test.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Follow the tide, or guess a level?',
      tone: 'pink',
      body: [
        'The main way follows the tide: keep a pile (a min-heap) of the rocks at the edge of the area you can reach, always swim to the **lowest** one, and the answer is the highest rock taken.',
        'This way [[purple|guesses]] a water level, floods the pool to [[blue|test]] it — can the water carry you to the flag? — and halves the range of guesses each time.',
      ],
      note: 'The tide way floods the pool once. This way floods it once per guess — but each flood is a plain queue, no heap.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the time',
        cards: [
          {
            title: 'Follow the tide',
            lines: ['lowest edge rock next', 'water = highest so far', 'one flood, with a heap'],
            value: 'N² log N',
            tone: 'pink',
            icon: 'water',
          },
          {
            title: 'Guess and test',
            lines: ['guess a water level', 'flood: flag reached?', 'halve the guesses'],
            value: 'N² log H',
            tone: 'purple',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow guess and test.',
      },
    },
    {
      id: 'yes-or-no',
      label: 'Yes stays yes',
      title: 'Higher water never hurts',
      tone: 'orange',
      body: [
        'Ask one yes-or-no question: “At water level L, can I swim to the flag?” If the answer is **yes**, it stays yes for every higher level — more water only covers more rocks.',
        'So the levels look like no, no, no… then yes, yes, yes. We want the [[green|first yes]], and halving finds it fast.',
      ],
      note: 'Any level below 6 must be a no: the flag rock itself (6) would still stick out of the water.',
      scene: {
        kind: 'array',
        headline: 'Water levels 0 to 8',
        rows: [{ label: 'level', values: levels }],
        frames: [
          {
            hint: 'Every water level the answer could be: 0 up to the tallest rock, 8.',
          },
          {
            hint: 'Below 6 the flag rock is still dry — no. At the tallest rock, 8, everything is wet — yes.',
            marks: [
              { from: 0, to: 5, tone: 'red', style: 'cross' },
              { from: 8, tone: 'green', style: 'fill' },
            ],
            say: { text: 'no, no, no … yes: find the first yes', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'range',
      label: 'The range',
      title: 'Start with low and high',
      tone: 'purple',
      body: [
        '[[blue|low]] starts at the higher of the start rock (0) and the flag rock (6): the water must cover both. [[orange|high]] starts at the tallest rock, 8, which surely works.',
        'Then test the [[purple|middle]] level. A yes moves high down to it; a no moves low up past it.',
      ],
      note: 'The answer always stays between low and high.',
      scene: {
        kind: 'array',
        headline: 'The answer is somewhere in low..high',
        rows: [{ label: 'level', values: levels }],
        frames: [
          {
            hint: 'low = 6, high = 8. The answer is 6, 7 or 8.',
            pointers: [
              { at: 6, label: 'low', tone: 'blue' },
              { at: 8, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 6, to: 8, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'Middle of 6..8 is 7. Flood the pool at water level 7 and see.',
            pointers: [
              { at: 6, label: 'low', tone: 'blue' },
              { at: 7, label: 'mid', tone: 'purple' },
              { at: 8, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'test', value: 'level 7', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'flood-7',
      label: 'Test level 7',
      title: 'Flood at level 7',
      tone: 'blue',
      body: [
        'With the water at 7, only rocks of height 7 or less are wet. Start on the top-left rock and spread out with a [[yellow|queue]]: take the first rock, add its wet neighbours you haven’t queued yet.',
        'If the flag rock ever comes out of the queue, the answer to “can I swim?” is [[green|yes]].',
      ],
      note: 'Blue = taken from the queue, orange rings = waiting in it, red cross = a dry rock.',
      scene: {
        kind: 'grid',
        headline: 'Water at 7: is the flag reachable?',
        cells: pool,
        frames: [
          {
            hint: 'Water at 7: only the 8 stays dry. The queue starts with the top-left rock, 0.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['0'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 0. Its wet neighbours 2 and 3 join the queue.',
            marks: [
              { r: 0, c: 0, tone: 'blue', style: 'fill' },
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['2', '3'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 2. The 7 next to it is wet (7 ≤ 7): queue it. The 8 below is dry.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['3', '7'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 3. The 5 below it joins the queue.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['7', '5'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 7. The 1 below it joins the queue.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['5', '1'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 5. The 4 next to it joins the queue.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['1', '4'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 1. The flag rock 6 below it joins the queue.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['4', '6'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 4. Its neighbours are taken, queued or dry (the 8). Nothing new.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['6'] },
            board: [{ label: 'water', value: '7', tone: 'blue' }],
          },
          {
            hint: 'Take 6 — the flag! Level 7 works, so the answer is 7 or lower: high = 7.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'pink', style: 'ring' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'water', value: '7', tone: 'blue' },
              { label: 'flag', value: 'reached: yes', tone: 'green' },
            ],
            say: { text: 'yes → high = 7', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'flood-6',
      label: 'Test level 6',
      title: 'Flood at level 6',
      tone: 'green',
      body: [
        'Now the answer is 6 or 7. The middle of 6..7 is [[purple|6]], so flood again with the water at 6.',
        'This time the 7 is dry too, so the top route is blocked. The flood has to go down the left side.',
      ],
      note: 'Every guess starts a brand-new flood: nothing is remembered from the last one.',
      scene: {
        kind: 'grid',
        headline: 'Water at 6: is the flag reachable?',
        cells: pool,
        frames: [
          {
            hint: 'Water at 6: the 7 and the 8 are dry. Start again from the top-left rock.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['0'] },
            board: [{ label: 'water', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Take 0. Its neighbours 2 and 3 join the queue.',
            marks: [
              { r: 0, c: 0, tone: 'blue', style: 'fill' },
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['2', '3'] },
            board: [{ label: 'water', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Take 2. The 7 and the 8 next to it are both dry. Nothing new.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['3'] },
            board: [{ label: 'water', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Take 3. The 5 below it joins the queue.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['5'] },
            board: [{ label: 'water', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Take 5. The 4 next to it joins the queue.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['4'] },
            board: [{ label: 'water', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Take 4. The flag rock 6 is wet (6 ≤ 6): it joins the queue.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['6'] },
            board: [{ label: 'water', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Take 6 — the flag again! Level 6 works too: high = 6.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'pink', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 1, c: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'water', value: '6', tone: 'blue' },
              { label: 'flag', value: 'reached: yes', tone: 'green' },
            ],
            say: { text: 'yes → high = 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'halving',
      label: 'Low meets high',
      title: 'Halve until low meets high',
      tone: 'purple',
      body: [
        'Each yes pulled [[orange|high]] down to the level just tested. Had a test said no, [[blue|low]] would have jumped to one above it.',
        'When low and high meet, only one level is left. That level is the answer.',
      ],
      note: 'Two floods were enough here. A pool with heights up to a million needs only about 20.',
      scene: {
        kind: 'array',
        headline: 'Guesses so far',
        rows: [{ label: 'level', values: levels }],
        frames: [
          {
            hint: 'Level 7 said yes: high = 7. The answer is 6 or 7.',
            pointers: [
              { at: 6, label: 'low', tone: 'blue' },
              { at: 7, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'level 7', value: 'yes', tone: 'green' }],
          },
          {
            hint: 'Middle of 6..7 is 6, and the flood at 6 says yes too.',
            pointers: [
              { at: 6, label: 'low', tone: 'blue' },
              { at: 6, label: 'mid', tone: 'purple' },
              { at: 7, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 6, to: 7, tone: 'green', style: 'fill' },
              { from: 6, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'level 7', value: 'yes', tone: 'green' },
              { label: 'level 6', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'So high = 6. Now low = high = 6: the loop stops and returns 6.',
            pointers: [
              { at: 6, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 7, to: 8, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
            say: { text: 'the first level that says yes', tone: 'pink' },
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
        'At second [[pink|6]] the flood reaches the flag down the left side: 0 → 3 → 5 → 4 → 6. Below 6 the flag rock itself is dry, so 6 is the earliest.',
      ],
      note: 'Answer: 6 — the same as following the tide.',
      scene: {
        kind: 'grid',
        headline: 'Swim at second 6',
        cells: pool,
        frames: [
          {
            hint: 'Every rock on this route is 6 or lower.',
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
              ],
              tone: 'blue',
            },
            marks: [{ r: 2, c: 2, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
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
        'swimInWater sets low and high and halves the range. canReachAtElevation is one flood: a plain queue, a visited mark per rock, and only rocks under the water get in.',
      ],
      note: 'Each flood looks at every rock at most once.',
      scene: {
        kind: 'code',
        code: 'func swimInWater(grid [][]int) int {\n\tif len(grid) == 0 {\n\t\treturn 0\n\t}\n\tn := len(grid)\n\tlow, high := grid[0][0], grid[0][0]\n\tif grid[n-1][n-1] > low {\n\t\tlow = grid[n-1][n-1]\n\t}\n\tfor row := range grid {\n\t\tfor _, elevation := range grid[row] {\n\t\t\tif elevation > high {\n\t\t\t\thigh = elevation\n\t\t\t}\n\t\t}\n\t}\n\tfor low < high {\n\t\tmiddle := low + (high-low)/2\n\t\tif canReachAtElevation(grid, middle) {\n\t\t\thigh = middle\n\t\t} else {\n\t\t\tlow = middle + 1\n\t\t}\n\t}\n\treturn low\n}\n\nfunc canReachAtElevation(grid [][]int, elevation int) bool {\n\tn := len(grid)\n\tif grid[0][0] > elevation {\n\t\treturn false\n\t}\n\tvisited := make([][]bool, n)\n\tfor row := range visited {\n\t\tvisited[row] = make([]bool, n)\n\t}\n\tqueue := [][2]int{{0, 0}}\n\tvisited[0][0] = true\n\tdirections := [4][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\tfor len(queue) > 0 {\n\t\tcurrent := queue[0]\n\t\tqueue = queue[1:]\n\t\tif current[0] == n-1 && current[1] == n-1 {\n\t\t\treturn true\n\t\t}\n\t\tfor _, direction := range directions {\n\t\t\tnextRow := current[0] + direction[0]\n\t\t\tnextColumn := current[1] + direction[1]\n\t\t\tif nextRow >= 0 && nextRow < n && nextColumn >= 0 && nextColumn < n && !visited[nextRow][nextColumn] && grid[nextRow][nextColumn] <= elevation {\n\t\t\t\tvisited[nextRow][nextColumn] = true\n\t\t\t\tqueue = append(queue, [2]int{nextRow, nextColumn})\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'if len(grid) == 0 {',
            note: 'no pool?',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to swim across.',
          },
          {
            match: 'return 0',
            note: 'no waiting needed',
            tone: 'red',
            role: 'result',
            why: 'An empty pool needs no tide.',
          },
          {
            match: 'n := len(grid)',
            note: 'a 3 × 3 pool',
            tone: 'blue',
            role: 'setup',
            why: 'The flag is at (n − 1, n − 1).',
          },
          {
            match: 'low, high := grid[0][0], grid[0][0]',
            note: 'both start at the start rock',
            tone: 'blue',
            role: 'setup',
            why: 'Adjusted just below to the real search range.',
          },
          {
            match: 'if grid[n-1][n-1] > low {',
            note: 'low: must cover the start and the flag',
            tone: 'blue',
            role: 'compare',
            why: 'The water can’t be below either end, so low = max(0, 6) = 6.',
          },
          {
            match: 'low = grid[n-1][n-1]',
            note: 'low = 6',
            tone: 'blue',
            role: 'update',
            why: 'Levels below 6 are never tested.',
          },
          {
            match: 'for row := range grid {',
            note: 'every row',
            tone: 'orange',
            role: 'loop',
            why: 'Find the tallest rock.',
          },
          {
            match: 'for _, elevation := range grid[row] {',
            note: 'every rock in the row',
            tone: 'orange',
            role: 'loop',
            why: 'All 9 rocks are checked.',
          },
          {
            match: 'if elevation > high {',
            note: 'taller than any so far?',
            tone: 'orange',
            role: 'compare',
            why: '8 is the tallest.',
          },
          {
            match: 'high = elevation',
            note: 'high: the tallest rock surely works',
            tone: 'orange',
            role: 'update',
            why: 'At level 8 every rock is wet, so the answer can’t be higher.',
          },
          {
            match: 'for low < high {',
            note: 'halve until low meets high',
            tone: 'purple',
            role: 'loop',
            why: 'Higher water never hurts, so yes/no switches once and halving finds the switch.',
          },
          {
            match: 'middle := low + (high-low)/2',
            note: 'guess the middle level',
            tone: 'purple',
            role: 'setup',
            why: 'First 7, then 6.',
          },
          {
            match: 'if canReachAtElevation(grid, middle) {',
            note: 'flood at that level: flag reached?',
            tone: 'blue',
            role: 'recurse',
            why: 'Each guess costs a whole flood, but only about log(range) floods are needed.',
          },
          {
            match: 'high = middle',
            note: 'yes: the answer is here or lower',
            tone: 'green',
            role: 'move',
            why: 'Level 7 works, so high = 7; then 6 works, high = 6.',
          },
          {
            match: 'low = middle + 1',
            note: 'no: the answer is higher',
            tone: 'red',
            role: 'move',
            why: 'Never happens on this pool.',
          },
          {
            match: 'return low',
            note: 'low meets high: the answer',
            tone: 'pink',
            role: 'result',
            why: '6, after two floods, the same as the main way’s heap walk.',
          },
          {
            match: 'n := len(grid)',
            note: 'pool size',
            tone: 'blue',
            role: 'setup',
            why: 'Bounds for the flood.',
          },
          {
            match: 'if grid[0][0] > elevation {',
            note: 'start rock dry: no swim at all',
            tone: 'red',
            role: 'guard',
            why: 'You can’t even begin if the start isn’t covered.',
          },
          {
            match: 'return false',
            note: 'this level fails',
            tone: 'red',
            role: 'result',
            why: 'No flood needed.',
          },
          {
            match: 'visited := make([][]bool, n)',
            note: 'rocks already queued',
            tone: 'blue',
            role: 'setup',
            why: 'Fresh for every flood.',
          },
          {
            match: 'for row := range visited {',
            note: 'a row of marks each',
            tone: 'blue',
            role: 'loop',
            why: 'One mark per rock.',
          },
          {
            match: 'visited[row] = make([]bool, n)',
            note: 'all unmarked',
            tone: 'blue',
            role: 'setup',
            why: 'No rock has been reached at this level yet.',
          },
          {
            match: 'queue := [][2]int{{0, 0}}',
            note: 'flood out from the top-left rock',
            tone: 'yellow',
            role: 'setup',
            why: 'A plain queue: any spreading order works for a yes/no answer.',
          },
          {
            match: 'visited[0][0] = true',
            note: 'mark the start',
            tone: 'blue',
            role: 'store',
            why: 'Marked when queued, so no rock joins twice.',
          },
          {
            match: 'directions := [4][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}',
            note: 'right, down, left, up',
            tone: 'blue',
            role: 'setup',
            why: 'Swimming only between side-by-side rocks.',
          },
          {
            match: 'for len(queue) > 0 {',
            note: 'while rocks wait',
            tone: 'yellow',
            role: 'loop',
            why: 'An empty queue means the flag can’t be reached.',
          },
          {
            match: 'current := queue[0]',
            note: 'the front rock',
            tone: 'yellow',
            role: 'pop',
            why: 'Spread from it.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'off the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each rock is spread from once.',
          },
          {
            match: 'if current[0] == n-1 && current[1] == n-1 {',
            note: 'the flag came out: this level works',
            tone: 'pink',
            role: 'compare',
            why: 'At level 6 the flood goes 0 → 3 → 5 → 4 → 6.',
          },
          {
            match: 'return true',
            note: 'yes',
            tone: 'pink',
            role: 'result',
            why: 'No need to flood the rest.',
          },
          {
            match: 'for _, direction := range directions {',
            note: 'each side-by-side rock',
            tone: 'blue',
            role: 'loop',
            why: 'Four neighbours at most.',
          },
          {
            match: 'nextRow := current[0] + direction[0]',
            note: 'neighbour’s row…',
            tone: 'blue',
            role: 'move',
            why: 'One step away.',
          },
          {
            match: 'nextColumn := current[1] + direction[1]',
            note: '…and column',
            tone: 'blue',
            role: 'move',
            why: 'No diagonals.',
          },
          {
            match:
              'if nextRow >= 0 && nextRow < n && nextColumn >= 0 && nextColumn < n && !visited[nextRow][nextColumn] && grid[nextRow][nextColumn] <= elevation {',
            note: 'new, wet neighbours join the queue',
            tone: 'blue',
            role: 'guard',
            why: 'At level 6 the 7 is dry, so the top route is blocked.',
          },
          {
            match: 'visited[nextRow][nextColumn] = true',
            note: 'mark it',
            tone: 'blue',
            role: 'store',
            why: 'Never queued twice.',
          },
          {
            match: 'queue = append(queue, [2]int{nextRow, nextColumn})',
            note: 'spread from it later',
            tone: 'yellow',
            role: 'push',
            why: 'The wet area grows outwards.',
          },
          {
            match: 'return false',
            note: 'flag never reached',
            tone: 'red',
            role: 'result',
            why: 'This level is too low.',
          },
        ],
        cost: {
          time: 'log H guesses, each a flood of N² rocks → O(N² log H)',
          space: 'a visited mark per rock and the queue → O(N²)',
        },
      },
    },
  ],
};

export default spec;
