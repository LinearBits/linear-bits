import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: weights [1, 3, 4, 5], values [1, 4, 5, 7], capacity 7 → 9, the reference
 * example (water 1 kg ★1, snacks 3 kg ★4, sleeping bag 4 kg ★5, boombox 5 kg ★7).
 * best(idx, room) = most ★ from item idx on with room kg free; row 4 (none) = 0.
 * Instrumented trace of btKnapsack — the 13 notebook writes, in order:
 *   (box,7) = max(0, 7+0) = 7     (box,3) = 0 (too heavy)    (bag,7) = max(7, 5+0) = 7
 *   (box,4) = 0   (box,0) = 0     (bag,4) = max(0, 5+0) = 5  (snk,7) = max(7, 4+5) = 9
 *   (box,6) = 7   (box,2) = 0     (bag,6) = max(7, 5+0) = 7
 *   (bag,3) = skip reads memo (box,3) = 0, bag too heavy → 0
 *   (snk,6) = max(7, 4+0) = 7     (wtr,7) = max(9, 1+7) = 9
 * 22 calls, 1 notebook read, 13 of the 32 boxes ever written.
 * Best bag: skip water → take snacks → take sleeping bag → ★9.
 */

const e = '';

const writes: [number, number, number][] = [
  [3, 7, 7],
  [3, 3, 0],
  [2, 7, 7],
  [3, 4, 0],
  [3, 0, 0],
  [2, 4, 5],
  [1, 7, 9],
  [3, 6, 7],
  [3, 2, 0],
  [2, 6, 7],
  [2, 3, 0],
  [1, 6, 7],
  [0, 7, 9],
];

/** The notebook after the first `k` writes. */
const after = (k: number): SpecCell[][] => {
  const grid: SpecCell[][] = [
    [e, e, e, e, e, e, e, e],
    [e, e, e, e, e, e, e, e],
    [e, e, e, e, e, e, e, e],
    [e, e, e, e, e, e, e, e],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ];
  for (const [r, c, v] of writes.slice(0, k)) grid[r]![c] = v;
  return grid;
};

const sheet = (cells: SpecCell[][]): Omit<GridScene, 'frames' | 'headline'> => ({
  kind: 'grid',
  rowLabels: ['1 kg', '3 kg', '4 kg', '5 kg', 'none'],
  colLabels: ['0', '1', '2', '3', '4', '5', '6', '7'],
  cells,
});

const spec: ScribbleSpec = {
  itemId: 'imp-63-0-1-knapsack',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: '0/1 Knapsack by asking take-or-skip',
  kicker: 'Decide the water first, ask about the rest, and note every answer',
  steps: [
    {
      id: 'meet',
      label: 'The backpack',
      title: 'Meet the backpack',
      tone: 'teal',
      body: [
        'You’re packing for a camping trip. Your backpack can carry [[teal|7 kg]] — one gram more and it rips.',
        'Each thing you could bring has a [[blue|weight]] and a [[yellow|fun score ★]]. Which ones should go in?',
      ],
      note: 'Goal: the most **★ fun** without going over **7 kg**.',
      scene: {
        kind: 'story',
        headline: 'Most fun in a 7 kg backpack?',
        props: [
          { icon: 'backpack', label: 'Backpack', sub: 'holds 7 kg', tone: 'teal', badge: '7 kg' },
          { icon: 'bottle', label: 'Water', sub: '★1', tone: 'blue', badge: '1 kg' },
          { icon: 'box', label: 'Snacks', sub: '★4', tone: 'orange', badge: '3 kg' },
          {
            icon: 'scroll',
            label: 'Sleep bag',
            sub: '★5, rolled up',
            tone: 'green',
            badge: '4 kg',
          },
          { icon: 'phone', label: 'Boombox', sub: '★7 (music!)', tone: 'purple', badge: '5 kg' },
        ],
        footer: 'This time: decide one thing at a time, from the water on.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A cheat sheet, or a chain of questions?',
      tone: 'pink',
      body: [
        'The main way keeps one row of boxes, one per bag size, and lets the items in one at a time.',
        'This way asks the big question straight away: the most ★ from the water on, with 7 kg free. The water is [[pink|skipped]] or [[green|taken]], and each choice asks the same question about the next item. Every answer goes in a notebook.',
      ],
      note: 'Same checks in the worst case. The notebook has a box for every item and room size, not just one row.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pack 7 kg',
        cards: [
          {
            title: 'Cheat sheet',
            lines: ['one box per bag size', 'items in, one at a time', 'the main way'],
            value: 'O(N·C)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Take or skip?',
            lines: ['ask: best from this item on', 'skip it, or take it once', 'note every answer'],
            value: 'O(N·C)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'N = items, C = capacity. We follow take or skip.',
      },
    },
    {
      id: 'two-choices',
      label: 'Skip or take',
      title: 'Each item: skip it, or take it once',
      tone: 'orange',
      body: [
        'A box answers: the most ★ from the [[purple|item in this row]] on, with the [[teal|kg in this column]] still free. Row “3 kg” means the snacks are next, then the sleeping bag and the boombox.',
        '**Skip** = the box straight below. **Take** = its ★ + the box below, as many columns left as it weighs.',
      ],
      note: 'An item that weighs more than the room left can only be skipped.',
      scene: {
        ...sheet(after(0)),
        headline: 'Box = bigger of skip and take',
        frames: [
          {
            hint: 'Row none: every item has been decided, so nothing more can go in — ★0.',
            marks: [{ r: 4, c: 0, c2: 7, tone: 'green', style: 'fill' }],
            board: [{ label: 'no items', value: '★0', tone: 'green' }],
          },
          {
            hint: 'The question: water on, 7 kg free. Skip it (the box below), or take it: ★1 + the 6 kg box.',
            marks: [
              { r: 4, c: 0, c2: 7, tone: 'green', style: 'fill' },
              { r: 0, c: 7, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 7], to: [0, 7], tone: 'pink', label: 'skip' },
              { from: [1, 6], to: [0, 7], tone: 'blue', label: '+★1' },
            ],
            say: { text: 'best = bigger of skip and take', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'skip-water',
      label: 'Leave the water',
      title: 'First: leave the water at home',
      tone: 'blue',
      body: [
        'The code always tries **skip** first. So the top question skips the water, the snacks and the sleeping bag, and lands on the boombox with all 7 kg free.',
        'Answers come back up, and each one is [[green|written down]] before it is handed back.',
      ],
      note: 'This half of the search finds the best bag with no water: ★9.',
      scene: {
        ...sheet(after(0)),
        headline: 'Bags without the water',
        frames: [
          {
            hint: 'Skip, skip, skip: down the 7 kg column to the boombox. Nothing is written yet.',
            marks: [{ r: 4, c: 0, c2: 7, tone: 'green', style: 'fill' }],
            path: {
              cells: [
                [0, 7],
                [1, 7],
                [2, 7],
                [3, 7],
              ],
              tone: 'pink',
            },
          },
          {
            hint: 'Boombox, 7 kg free: skip → 0. Take → ★7 + none (0) = 7. Write 7.',
            values: after(1),
            marks: [{ r: 3, c: 7, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [4, 7], to: [3, 7], tone: 'pink', label: 'skip' },
              { from: [4, 2], to: [3, 7], tone: 'purple', label: '+★7' },
            ],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '7 + 0 = 7', tone: 'purple' },
            ],
          },
          {
            hint: 'Sleeping bag in → 3 kg left. Boombox, 3 kg free: too heavy, skip → 0. Write 0.',
            values: after(2),
            marks: [{ r: 3, c: 3, tone: 'green', style: 'fill' }],
            arrows: [{ from: [4, 3], to: [3, 3], tone: 'pink', label: 'skip' }],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '5 kg > 3 kg', tone: 'red' },
            ],
          },
          {
            hint: 'Sleeping bag, 7 kg free: skip → 7. Take → ★5 + 0 = 5. Skip wins. Write 7.',
            values: after(3),
            marks: [{ r: 2, c: 7, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [3, 7], to: [2, 7], tone: 'pink', label: 'skip' },
              { from: [3, 3], to: [2, 7], tone: 'green', label: '+★5' },
            ],
            board: [
              { label: 'skip', value: '7', tone: 'pink' },
              { label: 'take', value: '5 + 0 = 5' },
            ],
          },
          {
            hint: 'Snacks in → 4 kg. The sleeping bag asks: boombox at 4 kg, at 0 kg? Too heavy both. 0, 0.',
            values: after(5),
            marks: [
              { r: 3, c: 4, tone: 'green', style: 'fill' },
              { r: 3, c: 0, tone: 'green', style: 'fill' },
            ],
            arrows: [
              { from: [4, 4], to: [3, 4], tone: 'pink', label: 'skip' },
              { from: [4, 0], to: [3, 0], tone: 'pink', label: 'skip' },
            ],
            board: [
              { label: 'boombox', value: 'too heavy', tone: 'red' },
              { label: 'write', value: '0 and 0' },
            ],
          },
          {
            hint: 'Sleeping bag, 4 kg free: skip → 0. Take → ★5 + 0 = 5. Write 5.',
            values: after(6),
            marks: [{ r: 2, c: 4, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [3, 4], to: [2, 4], tone: 'pink', label: 'skip' },
              { from: [3, 0], to: [2, 4], tone: 'green', label: '+★5' },
            ],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '5 + 0 = 5', tone: 'green' },
            ],
          },
          {
            hint: 'Snacks, 7 kg free: skip → 7. Take → ★4 + 5 = 9. Take wins! Write 9.',
            values: after(7),
            marks: [
              { r: 1, c: 7, tone: 'green', style: 'fill' },
              { r: 1, c: 7, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [2, 7], to: [1, 7], tone: 'pink', label: 'skip' },
              { from: [2, 4], to: [1, 7], tone: 'orange', label: '+★4' },
            ],
            board: [
              { label: 'skip', value: '7' },
              { label: 'take', value: '4 + 5 = 9', tone: 'orange' },
            ],
            say: { text: 'no water: snacks + sleeping bag = ★9', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'take-water',
      label: 'Take the water',
      title: 'Then: pack the water',
      tone: 'green',
      body: [
        'Now the top question tries **take**: the water goes in, 6 kg are left, and the same chain of questions runs again with one kg less.',
        'One of them, “boombox with 3 kg free”, was [[purple|already written]] — so it is read, not worked out.',
      ],
      note: 'Purple ring = a notebook read.',
      scene: {
        ...sheet(after(7)),
        headline: 'Bags with the water: 6 kg left',
        frames: [
          {
            hint: 'Take the water → snacks with 6 kg free. Skip, skip: down to the boombox.',
            path: {
              cells: [
                [0, 7],
                [1, 6],
                [2, 6],
                [3, 6],
              ],
              tone: 'pink',
            },
          },
          {
            hint: 'Boombox, 6 kg free: skip → 0. Take → ★7 + 0 = 7. Write 7.',
            values: after(8),
            marks: [{ r: 3, c: 6, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [4, 6], to: [3, 6], tone: 'pink', label: 'skip' },
              { from: [4, 1], to: [3, 6], tone: 'purple', label: '+★7' },
            ],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '7 + 0 = 7', tone: 'purple' },
            ],
          },
          {
            hint: 'Sleeping bag in → 2 kg left. Boombox, 2 kg free: too heavy. Write 0.',
            values: after(9),
            marks: [{ r: 3, c: 2, tone: 'green', style: 'fill' }],
            arrows: [{ from: [4, 2], to: [3, 2], tone: 'pink', label: 'skip' }],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '5 kg > 2 kg', tone: 'red' },
            ],
          },
          {
            hint: 'Sleeping bag, 6 kg free: skip → 7. Take → ★5 + 0 = 5. Skip wins. Write 7.',
            values: after(10),
            marks: [{ r: 2, c: 6, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [3, 6], to: [2, 6], tone: 'pink', label: 'skip' },
              { from: [3, 2], to: [2, 6], tone: 'green', label: '+★5' },
            ],
            board: [
              { label: 'skip', value: '7', tone: 'pink' },
              { label: 'take', value: '5 + 0 = 5' },
            ],
          },
          {
            hint: 'Snacks in → 3 kg left. Sleeping bag: skip reads boombox, 3 kg (0). Too heavy to take. 0.',
            values: after(11),
            marks: [
              { r: 2, c: 3, tone: 'green', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'ring' },
            ],
            arrows: [{ from: [3, 3], to: [2, 3], tone: 'purple', label: 'read' }],
            board: [
              { label: 'skip', value: '0 (read)', tone: 'purple' },
              { label: 'take', value: '4 kg > 3 kg', tone: 'red' },
            ],
          },
          {
            hint: 'Snacks, 6 kg free: skip → 7. Take → ★4 + 0 = 4. Skip wins. Write 7.',
            values: after(12),
            marks: [{ r: 1, c: 6, tone: 'green', style: 'fill' }],
            arrows: [
              { from: [2, 6], to: [1, 6], tone: 'pink', label: 'skip' },
              { from: [2, 3], to: [1, 6], tone: 'orange', label: '+★4' },
            ],
            board: [
              { label: 'skip', value: '7', tone: 'pink' },
              { label: 'take', value: '4 + 0 = 4' },
            ],
          },
          {
            hint: 'Back at the top: skip the water → 9. Take it → ★1 + 7 = 8. Skip wins: 9!',
            values: after(13),
            marks: [
              { r: 0, c: 7, tone: 'pink', style: 'fill' },
              { r: 0, c: 7, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 7], to: [0, 7], tone: 'pink', label: 'skip' },
              { from: [1, 6], to: [0, 7], tone: 'blue', label: '+★1' },
            ],
            board: [
              { label: 'skip', value: '9', tone: 'pink' },
              { label: 'take', value: '1 + 7 = 8' },
            ],
            say: { text: 'The water stays home: 8 < 9', tone: 'pink' },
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
        'The top box says [[pink|★9]]. Follow the winning choices down: skip the [[blue|water]], take the [[orange|snacks]] (4 kg left), take the [[green|sleeping bag]] (0 kg left), and the boombox can’t fit.',
      ],
      note: 'Answer: snacks + sleeping bag = 7 kg, ★9 — the same bag the cheat sheet finds.',
      scene: {
        ...sheet(after(13)),
        headline: 'Follow the winners down',
        frames: [
          {
            hint: 'Water: skip (9). Snacks: take (4 + 5). Sleeping bag: take (5 + 0). Boombox: no room.',
            marks: [
              { r: 0, c: 7, tone: 'pink', style: 'fill' },
              { r: 1, c: 7, tone: 'orange', style: 'ring' },
              { r: 2, c: 4, tone: 'green', style: 'ring' },
              { r: 3, c: 0, tone: 'faint', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 7],
                [1, 7],
                [2, 4],
                [3, 0],
                [4, 0],
              ],
              tone: 'pink',
            },
            board: [
              { label: 'bag', value: 'snacks + sleep bag', tone: 'pink' },
              { label: 'weight', value: '3 + 4 = 7 kg' },
              { label: 'fun', value: '4 + 5 = ★9', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'only-needed',
      label: 'Only what it needs',
      title: 'Only the questions it needed',
      tone: 'purple',
      body: [
        'Look at the notebook: only [[green|13 of the 32 boxes]] were ever written. Rooms like 1 kg or 5 kg for the snacks never came up, so nobody asked.',
        'The cheat sheet works out its boxes whether they matter or not. Asking from the top only visits what the choices actually reach.',
      ],
      note: 'In the worst case every box gets asked, so the cost is still N × C — but often it is far less.',
      scene: {
        ...sheet(after(13)),
        headline: '13 boxes written, 19 never asked',
        frames: [
          {
            hint: 'Blank boxes were never asked. One written box was asked twice — and read the second time.',
            marks: [
              { r: 3, c: 3, tone: 'purple', style: 'ring' },
              { r: 0, c: 7, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'written', value: '13 of 32 boxes', tone: 'green' },
              { label: 'calls', value: '22', tone: 'blue' },
              { label: 'reads', value: '1', tone: 'purple' },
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
        'btKnapsack(idx, cap) is one box: the most ★ from item idx on with cap kg free. The memo map is the notebook, keyed by that pair.',
      ],
      note: 'best starts as skip, and take replaces it only when it is bigger.',
      scene: {
        kind: 'code',
        code: 'func knapsackMemo(weights, values []int, capacity int) int {\n\tmemo := map[[2]int]int{}\n\treturn btKnapsack(weights, values, 0, capacity, memo)\n}\n\nfunc btKnapsack(weights, values []int, idx, cap int, memo map[[2]int]int) int {\n\tif idx == len(weights) {\n\t\treturn 0\n\t}\n\tkey := [2]int{idx, cap}\n\tif v, ok := memo[key]; ok {\n\t\treturn v\n\t}\n\tbest := btKnapsack(weights, values, idx+1, cap, memo)\n\tw, val := weights[idx], values[idx]\n\tif w <= cap {\n\t\tbest = max(best, val+btKnapsack(weights, values, idx+1, cap-w, memo))\n\t}\n\tmemo[key] = best\n\treturn best\n}\n',
        notes: [
          {
            match: 'memo := map[[2]int]int{}',
            note: 'the notebook: (item, room) → best ★',
            tone: 'purple',
            role: 'setup',
            why: 'A map only stores boxes actually asked — 13 of the 32 — where the bottom-up table fills them all.',
          },
          {
            match: 'return btKnapsack(weights, values, 0, capacity, memo)',
            note: 'the top question: water on, 7 kg',
            tone: 'pink',
            role: 'result',
            why: 'Item 0 with the whole 7 kg is the real question; its answer, [[pink|★9]], comes back up the call stack.',
          },
          {
            match: 'if idx == len(weights)',
            note: 'row none: nothing left → ★0',
            tone: 'green',
            role: 'guard',
            why: 'Past the last item there is nothing to pack, so every chain of choices ends on ★0.',
          },
          {
            match: 'return 0',
            note: 'nothing left to pack: ★0',
            tone: 'green',
            role: 'result',
            why: 'Past the boombox nothing can be added, so every chain of skips and takes ends on ★0 — (box, 7) = max(0, 7 + 0) starts here.',
          },
          {
            match: 'key := [2]int{idx, cap}',
            note: 'the box’s name: item, room',
            tone: 'purple',
            role: 'setup',
            why: 'Which item we are deciding and how many kg are free together decide the answer, so both form the key.',
          },
          {
            match: 'if v, ok := memo[key]',
            note: 'written already? read it',
            tone: 'purple',
            role: 'lookup',
            why: 'Box (boombox, 3 kg) is asked twice; the second ask is one read instead of a new climb down.',
          },
          {
            match: 'return v',
            note: 'hand back the written ★',
            tone: 'purple',
            role: 'result',
            why: 'The one hit here: (bag, 3) skips to (box, 3) and reads ★0 instead of asking the row below again.',
          },
          {
            match: 'best := btKnapsack(weights, values, idx+1, cap, memo)',
            note: 'skip: the box below',
            tone: 'pink',
            role: 'recurse',
            why: 'Leaving this item home keeps all the room for the items after it — always allowed.',
          },
          {
            match: 'w, val := weights[idx], values[idx]',
            note: 'this item’s kg and ★',
            tone: 'orange',
            role: 'lookup',
            why: 'Both are needed for the take choice: kg to check the room, ★ to add to the total.',
          },
          {
            match: 'if w <= cap',
            note: 'only take it if it fits',
            tone: 'red',
            role: 'guard',
            why: 'An item heavier than the free room cannot go in — the boombox (5 kg) never fits in 3 kg.',
          },
          {
            match: 'best = max(best, val+btKnapsack(weights, values, idx+1, cap-w, memo))',
            note: 'take: ★ + the box w kg left, below',
            tone: 'orange',
            role: 'recurse',
            why: 'Taking it earns its ★ and leaves w fewer kg for later items; keep whichever of skip or take is bigger.',
          },
          {
            match: 'memo[key] = best',
            note: 'write the bigger one down',
            tone: 'green',
            role: 'store',
            why: 'Every box is worked out once, so the 22 calls never redo a box.',
          },
          {
            match: 'return best',
            note: 'hand the best ★ back up',
            tone: 'green',
            role: 'result',
            why: 'The caller adds or compares this; (snk, 7) hands ★9 back to (wtr, 7), which keeps 9 over 1 + 7.',
          },
        ],
        cost: {
          time: 'each (item, room) box is worked out once → O(N·C)',
          space: 'a notebook box per item and room → O(N·C)',
        },
      },
    },
  ],
};

export default spec;
