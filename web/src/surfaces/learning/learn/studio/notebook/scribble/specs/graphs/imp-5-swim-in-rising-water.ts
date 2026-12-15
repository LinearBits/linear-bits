import type { ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: grid [[0,2,7],[3,8,1],[5,4,6]] → 6.
 * Heap pops (traced): 0, 2, 3, 5, 4, 6 (goal). The 7 and 8 are pushed but
 * never popped; the 1 is never reached.
 */

const pool: SpecCell[][] = [
  [0, 2, 7],
  [3, 8, 1],
  [5, 4, 6],
];

const spec: ScribbleSpec = {
  itemId: 'imp-5-swim-in-rising-water',
  title: 'How Swim in Rising Water works',
  kicker: 'A rock pool, a rising tide, and always the lowest rock next',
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
        footer: 'Moves: up, down, left, right.',
      },
    },
    {
      id: 'pool',
      label: 'The pool',
      title: 'Draw the rocks',
      tone: 'blue',
      body: [
        'Each box is a rock, and the number is its height. You start on the 0 and the flag is on the 6.',
        'Any route works once the water covers **its highest rock**. So we want the route whose highest rock is as low as possible.',
      ],
      note: 'Answer = the smallest possible “highest rock on the route”.',
      scene: {
        kind: 'grid',
        headline: 'Rock heights',
        cells: pool,
        frames: [
          {
            hint: 'Start on the 0 (top-left). The flag is on the 6 (bottom-right).',
            marks: [
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 2, c: 2, tone: 'pink', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'routes',
      label: 'Compare routes',
      title: 'The highest rock decides',
      tone: 'orange',
      body: [
        'Across the top and down: 0, 2, 7, 1, 6. Its highest rock is [[red|7]], so you’d wait until second 7.',
        'Down the left and across the bottom: 0, 3, 5, 4, 6. Its highest rock is only [[green|6]].',
      ],
      note: 'A big pool has far too many routes to check one by one. We need a smarter way.',
      scene: {
        kind: 'grid',
        headline: 'Two routes, two waiting times',
        cells: pool,
        frames: [
          {
            hint: 'Top route: 0 → 2 → 7 → 1 → 6. Highest rock 7.',
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
              ],
              tone: 'red',
            },
            marks: [{ r: 0, c: 2, tone: 'red', style: 'ring' }],
            say: { text: 'wait until 7', tone: 'red' },
          },
          {
            hint: 'Left route: 0 → 3 → 5 → 4 → 6. Highest rock 6.',
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
              ],
              tone: 'green',
            },
            marks: [{ r: 2, c: 2, tone: 'green', style: 'ring' }],
            say: { text: 'wait until 6 — better', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Lowest rock first',
      title: 'Always swim to the lowest rock',
      tone: 'pink',
      body: [
        'Think of the tide flooding in. The next rock to go under is always the **lowest** rock next to the area you can already reach.',
        'So keep a [[yellow|pile]] of rocks on the edge of your area, and always take the lowest. The water level you need is the highest rock taken so far.',
      ],
      note: 'The pile is a min-heap: like Dijkstra, but the “distance” is the highest rock, not a sum.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the time',
        cards: [
          {
            title: 'Every route',
            lines: ['find each route', 'note its highest rock', 'routes explode'],
            value: 'slow',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Follow the tide',
            lines: ['lowest edge rock next', 'water = highest so far', 'stop at the flag'],
            value: 'heap',
            tone: 'pink',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'flood',
      label: 'Follow the tide',
      title: 'Lowest edge rock, every time',
      tone: 'green',
      body: [
        'Take the lowest rock from the pile and swim to it. If it is higher than the water so far, the [[blue|water]] must rise to it.',
        'Then add its new neighbours to the pile. Stop the moment you take the flag rock.',
      ],
      note: 'A rock lower than the water (like the 4) is free — the water is already high enough.',
      scene: {
        kind: 'grid',
        headline: 'Blue = reached, rings = in the pile',
        cells: pool,
        frames: [
          {
            hint: 'Start: the pile holds the top-left rock, 0.',
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'water', value: '0', tone: 'blue' }],
            strip: { label: 'heap', items: ['0'] },
          },
          {
            hint: 'Take 0. Water stays 0. Add its neighbours 2 and 3 to the pile.',
            marks: [
              { r: 0, c: 0, tone: 'blue', style: 'fill' },
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'water', value: '0', tone: 'blue' }],
            strip: { label: 'heap', items: ['2', '3'] },
          },
          {
            hint: 'Take 2 (lowest). Water rises to 2. Add 7 and 8.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'water', value: '2', tone: 'blue' }],
            strip: { label: 'heap', items: ['3', '7', '8'] },
          },
          {
            hint: 'Take 3. Water rises to 3. Add the 5 below it.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'water', value: '3', tone: 'blue' }],
            strip: { label: 'heap', items: ['5', '7', '8'] },
          },
          {
            hint: 'Take 5 — still lower than 7 and 8. Water rises to 5. Add the 4.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'water', value: '5', tone: 'blue' }],
            strip: { label: 'heap', items: ['4', '7', '8'] },
          },
          {
            hint: 'Take 4. It is under the water already, so the water stays 5. Add the 6.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'water', value: '5', tone: 'blue' }],
            strip: { label: 'heap', items: ['6', '7', '8'] },
          },
          {
            hint: 'Take 6 — the flag! Water rises to 6. Stop: the answer is 6.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'water', value: '6', tone: 'pink' }],
            strip: { label: 'heap', items: ['7', '8'] },
            say: { text: 'the 7 and 8 were never needed', tone: 'green' },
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
        'At second [[pink|6]] the route 0 → 3 → 5 → 4 → 6 is fully under water. No route has a lower highest rock, so 6 is the earliest.',
      ],
      note: 'Answer: 6',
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
        'The pile is a min-heap of [height, row, col]. res is the water level: the highest rock taken so far. vis makes sure each rock joins the pile once.',
      ],
      note: 'Each of the n² rocks joins the heap at most once, and each heap step costs about log n.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype minHeap [][3]int\n\nfunc (h minHeap) Len() int            { return len(h) }\nfunc (h minHeap) Less(i, j int) bool  { return h[i][0] < h[j][0] }\nfunc (h minHeap) Swap(i, j int)       { h[i], h[j] = h[j], h[i] }\nfunc (h *minHeap) Push(x interface{}) { *h = append(*h, x.([3]int)) }\nfunc (h *minHeap) Pop() interface{} {\n\told := *h\n\tv := old[len(old)-1]\n\t*h = old[:len(old)-1]\n\treturn v\n}\n\nfunc swimInWater(grid [][]int) int {\n\tn := len(grid)\n\tvis := make([][]bool, n)\n\tfor i := range vis {\n\t\tvis[i] = make([]bool, n)\n\t}\n\th := &minHeap{{grid[0][0], 0, 0}}\n\tvis[0][0] = true\n\tdirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}\n\tres := 0\n\tfor h.Len() > 0 {\n\t\tcur := heap.Pop(h).([3]int)\n\t\tif cur[0] > res {\n\t\t\tres = cur[0]\n\t\t}\n\t\tif cur[1] == n-1 && cur[2] == n-1 {\n\t\t\treturn res\n\t\t}\n\t\tfor _, d := range dirs {\n\t\t\tnr, nc := cur[1]+d[0], cur[2]+d[1]\n\t\t\tif nr >= 0 && nr < n && nc >= 0 && nc < n && !vis[nr][nc] {\n\t\t\t\tvis[nr][nc] = true\n\t\t\t\theap.Push(h, [3]int{grid[nr][nc], nr, nc})\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'func (h minHeap) Less(i, j int) bool  { return h[i][0] < h[j][0] }',
            note: 'lowest rock comes out first',
            tone: 'yellow',
            role: 'compare',
            why: 'Comparing heights makes the pile a min-heap: the next rock to go under is always on top.',
          },
          {
            match: 'old := *h',
            note: 'look at the whole pile',
            tone: 'yellow',
            role: 'setup',
            why: 'container/heap has already moved the lowest rock to the last slot.',
          },
          {
            match: 'v := old[len(old)-1]',
            note: 'the lowest rock sits at the end',
            tone: 'yellow',
            role: 'lookup',
            why: 'heap.Pop swaps the top into the last slot before calling this.',
          },
          {
            match: '*h = old[:len(old)-1]',
            note: 'the pile gets one shorter',
            tone: 'yellow',
            role: 'pop',
            why: 'The rock leaves the pile so it’s never taken twice.',
          },
          {
            match: 'return v',
            note: 'hand the rock back',
            tone: 'yellow',
            role: 'result',
            why: 'heap.Pop passes it to the main loop as cur.',
          },
          {
            match: 'n := len(grid)',
            note: 'the pool is n × n',
            tone: 'blue',
            role: 'setup',
            why: '3 × 3 here; the flag is at (n−1, n−1).',
          },
          {
            match: 'vis := make([][]bool, n)',
            note: 'rocks already in the pile',
            tone: 'orange',
            role: 'setup',
            why: 'Each rock should join the pile only once.',
          },
          {
            match: 'for i := range vis {',
            note: 'each row',
            tone: 'orange',
            role: 'loop',
            why: 'Each row of marks is made on its own.',
          },
          {
            match: 'vis[i] = make([]bool, n)',
            note: 'a row of marks',
            tone: 'orange',
            role: 'setup',
            why: 'Nothing is in the pile yet.',
          },
          {
            match: 'h := &minHeap{{grid[0][0], 0, 0}}',
            note: 'the pile starts with the top-left rock',
            tone: 'teal',
            role: 'setup',
            why: 'You start on the 0; each entry is [height, row, col].',
          },
          {
            match: 'vis[0][0] = true',
            note: 'the start is in the pile',
            tone: 'teal',
            role: 'store',
            why: 'Stops a neighbour from adding the start again.',
          },
          {
            match: 'dirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}',
            note: 'right, left, down, up',
            tone: 'orange',
            role: 'setup',
            why: 'You swim only between side-by-side rocks.',
          },
          {
            match: 'res := 0',
            note: 'water level needed so far',
            tone: 'blue',
            role: 'setup',
            why: 'It is the highest rock taken so far.',
          },
          {
            match: 'for h.Len() > 0 {',
            note: 'while edge rocks remain',
            tone: 'green',
            role: 'loop',
            why: 'The flag is always reached before the pile empties.',
          },
          {
            match: 'cur := heap.Pop(h).([3]int)',
            note: 'swim to the lowest edge rock',
            tone: 'green',
            role: 'pop',
            why: 'The lowest edge rock is the next to go under as the tide rises: 0, 2, 3, 5, 4, 6.',
          },
          {
            match: 'if cur[0] > res {',
            note: 'higher rock? the water must rise',
            tone: 'blue',
            role: 'compare',
            why: 'Taking the 5 lifts the needed water from 3 to 5.',
          },
          {
            match: 'res = cur[0]',
            note: 'raise the water',
            tone: 'blue',
            role: 'update',
            why: 'The level only ever goes up.',
          },
          {
            match: 'if cur[1] == n-1 && cur[2] == n-1 {',
            note: 'took the flag rock: done',
            tone: 'pink',
            role: 'compare',
            why: 'The flag comes out as soon as the water covers a whole route to it.',
          },
          {
            match: 'return res',
            note: 'second 6',
            tone: 'pink',
            role: 'result',
            why: 'No route has a lower highest rock than 6.',
          },
          {
            match: 'for _, d := range dirs {',
            note: 'look at the four neighbours',
            tone: 'orange',
            role: 'loop',
            why: 'They are the new edge of the area you can reach.',
          },
          {
            match: 'nr, nc := cur[1]+d[0], cur[2]+d[1]',
            note: 'the neighbour’s row and column',
            tone: 'orange',
            role: 'setup',
            why: 'One rock over in direction d.',
          },
          {
            match: 'if nr >= 0 && nr < n && nc >= 0 && nc < n && !vis[nr][nc] {',
            note: 'a neighbour not in the pile yet',
            tone: 'orange',
            role: 'guard',
            why: 'Stay inside the pool and don’t add a rock twice.',
          },
          {
            match: 'vis[nr][nc] = true',
            note: 'mark it as in the pile',
            tone: 'orange',
            role: 'store',
            why: 'Marked on joining, so another neighbour can’t add it again.',
          },
          {
            match: 'heap.Push(h, [3]int{grid[nr][nc], nr, nc})',
            note: 'add it to the pile',
            tone: 'yellow',
            role: 'push',
            why: 'The 7 and 8 get pushed but never popped: the flag comes out first.',
          },
          {
            match: 'return res',
            note: 'fallback, never reached',
            tone: 'blue',
            role: 'result',
            why: 'The flag is always reachable, so the loop always returns first.',
          },
        ],
        cost: {
          time: 'n² rocks in and out of the heap → O(n² log n)',
          space: 'seen marks and the heap → O(n²)',
        },
      },
    },
  ],
};

export default spec;
