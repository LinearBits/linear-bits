import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-matrices-longest-increasing-path-in-a-matrix/topological-layersPart2';
import {
  both,
  city,
} from '../_parts/prep-matrices-longest-increasing-path-in-a-matrix/topological-layersShared';

/*
 * Example (same block as the main explainer):
 *   3 4 5
 *   3 2 6
 *   2 2 1   → 4 (3 → 4 → 5 → 6, and also 2 → 4 → 5 → 6).
 *
 * Instrumented trace (the Go; directions down, up, right, left):
 *   arrows out (outdegree) [[1,1,1],[0,3,0],[1,0,2]] → queue [1,0 1,2 2,1]
 *   layer 1: pop (1,0)=3: (2,0) 1→0 join, (1,1) 3→2
 *            pop (1,2)=6: (2,2) 2→1, (0,2) 1→0 join, (1,1) 2→1
 *            pop (2,1)=2: (2,2) 1→0 join          queue [2,0 0,2 2,2]
 *   layer 2: pop (2,0)=2: nothing shorter
 *            pop (0,2)=5: (0,1) 1→0 join
 *            pop (2,2)=1: nothing shorter          queue [0,1]
 *   layer 3: pop (0,1)=4: (1,1) 1→0 join, (0,0) 1→0 join   queue [1,1 0,0]
 *   layer 4: pop (1,1)=2, pop (0,0)=3: nothing shorter    queue empty → 4
 * Layer each roof left in: [[4,3,2],[1,4,1],[2,1,2]] (drawn only; the code
 * just counts layers) — the same numbers as the main way's memo.
 */

const c0 = [
  [1, 1, 1],
  [0, 3, 0],
  [1, 0, 2],
];

const c1 = [
  [1, 1, 1],
  [0, 2, 0],
  [0, 0, 2],
];

const c2 = [
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const c3 = [
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 0],
];

const c4 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 0],
];

const c5 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

type Cell = [number, number];

const queue = (...cells: Cell[]) => ({
  label: 'queue',
  items: cells.map(([r, c]) => `${r},${c}`),
});

const gone = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'green' as const, style: 'done' as const }));

const waiting = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'blue' as const, style: 'ring' as const }));

const now = ([r, c]: Cell) => ({ r, c, tone: 'orange' as const, style: 'ring' as const });

const dropped = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c: c + 3, tone: 'yellow' as const, style: 'fill' as const }));

/** An uphill arrow from a lower roof into the roof being removed: it vanishes. */
const lost = (from: Cell, to: Cell) => ({ from, to, tone: 'red' as const, label: '−1' });

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-longest-increasing-path-in-a-matrix',
  solution: {
    approachId: 'topological-layers',
    label: 'Topological layers',
    file: 'variants/topological-layers.go',
  },
  title: 'Longest Increasing Path, layer by layer',
  kicker: 'A rooftop runner, uphill arrows, and a city block taken apart in layers',
  steps: [
    {
      id: 'story',
      label: 'The rooftop run',
      title: 'Hop to ever-taller roofs',
      tone: 'teal',
      body: [
        'A rooftop runner crosses a 3 × 3 block of buildings. Each number is a building’s height. She may jump to the building **right, left, below or above** on the map, but only if it is [[green|strictly taller]].',
        'Counting every roof she stands on, how long can her run be?',
      ],
      note: 'No diagonal jumps. A roof of the same height is not taller.',
      scene: {
        kind: 'story',
        headline: 'Every jump must land higher',
        props: [
          { icon: 'building', label: 'City block', sub: '3 × 3 heights', tone: 'teal' },
          { icon: 'person', label: 'The runner', sub: 'jumps uphill only', tone: 'orange' },
          { icon: 'trophy', label: 'Longest run', sub: 'how many roofs?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start where every run ends, and work back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive up the arrows, or peel the block?',
      tone: 'pink',
      body: [
        'The main way dives up the arrows from every roof and keeps a notebook of best runs, filled on the way back.',
        'This way never dives. It first removes the roofs where runs **end** — no taller neighbour — then the roofs that only led there, and so on, [[purple|layer by layer]] with a queue. Same speed and memory, no recursion.',
      ],
      note: 'An arrow means “may jump up to”: it always points at a taller roof.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to measure the longest run',
        cards: [
          {
            title: 'Notebook dives',
            lines: ['dive up the arrows', 'note each roof’s best run', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Peel in layers',
            lines: [
              'count arrows out of each roof',
              'peel roofs with 0 left',
              'layers = longest run',
            ],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Here we follow the peeling.',
      },
    },
    {
      id: 'arrows-out',
      label: 'Arrows out',
      title: 'Count the arrows out of each roof',
      tone: 'orange',
      body: [
        'Draw an arrow from each roof to every taller neighbour. A roof’s count is its number of [[blue|arrows out]]. With **0 arrows out**, every run that reaches the roof must end there.',
        'Remove those roofs first: layer 1. Removing a roof deletes the arrows pointing **into** it, so each shorter neighbour loses one. A roof whose count hits 0 joins the next layer.',
      ],
      note: 'A roof leaves only after every roof it can jump to has left. So the roofs that leave last start the longest runs.',
      scene: {
        ...city,
        headline: 'Roofs | arrows out of each roof',
        cells: both(c0),
        frames: [
          {
            hint: 'Left: the 9 uphill arrows. Right: how many arrows leave each roof.',
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'blue' },
              { from: [0, 1], to: [0, 2], tone: 'blue' },
              { from: [0, 2], to: [1, 2], tone: 'blue' },
              { from: [1, 1], to: [1, 2], tone: 'blue' },
              { from: [1, 1], to: [1, 0], tone: 'blue' },
              { from: [1, 1], to: [0, 1], tone: 'blue' },
              { from: [2, 0], to: [1, 0], tone: 'blue' },
              { from: [2, 2], to: [2, 1], tone: 'blue' },
              { from: [2, 2], to: [1, 2], tone: 'blue' },
            ],
            marks: [{ r: 1, c: 4, tone: 'orange', style: 'ring' }],
            say: { text: 'the middle 2 has 3 arrows out', tone: 'orange' },
          },
          {
            hint: '(1, 0), (1, 2) and (2, 1) have 0 arrows out: runs end there. They start the queue.',
            marks: [
              ...waiting([1, 0], [1, 2], [2, 1]),
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 5, tone: 'purple', style: 'fill' },
              { r: 2, c: 4, tone: 'purple', style: 'fill' },
            ],
            strip: queue([1, 0], [1, 2], [2, 1]),
            say: { text: 'run-enders first: layer 1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'layer-one',
      label: 'Layer 1',
      title: 'Layer 1: where runs end',
      tone: 'green',
      body: [
        'Take the three run-enders off the queue one by one. For each, every **shorter** neighbour loses its arrow into it.',
        'A neighbour whose count drops to 0 goes to the back of the queue, for the next layer.',
      ],
      note: 'Neighbours are checked in the order down, up, right, left. A crossed-out count is an arrow that vanished.',
      scene: {
        ...city,
        headline: 'Roofs | arrows out of each roof',
        cells: both(c0),
        frames: [
          {
            hint: 'Layer 1 starts: the 3 at (1, 0), the 6 and the 2 at (2, 1) wait in the queue.',
            marks: waiting([1, 0], [1, 2], [2, 1]),
            strip: queue([1, 0], [1, 2], [2, 1]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 3 at (1, 0). The 2 below drops 1 → 0 and joins; the middle 2 drops 3 → 2.',
            values: both(c1),
            marks: [
              ...gone([1, 0]),
              now([1, 0]),
              ...waiting([1, 2], [2, 1], [2, 0]),
              ...dropped([2, 0], [1, 1]),
            ],
            arrows: [lost([2, 0], [1, 0]), lost([1, 1], [1, 0])],
            strip: queue([1, 2], [2, 1], [2, 0]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 6. The 1, the 5 and the middle 2 each lose an arrow; the 5 hits 0 and joins.',
            values: both(c2),
            marks: [
              ...gone([1, 0], [1, 2]),
              now([1, 2]),
              ...waiting([2, 1], [2, 0], [0, 2]),
              ...dropped([2, 2], [0, 2], [1, 1]),
            ],
            arrows: [lost([2, 2], [1, 2]), lost([0, 2], [1, 2]), lost([1, 1], [1, 2])],
            strip: queue([2, 1], [2, 0], [0, 2]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 2 at (2, 1). The 1 beside it loses its last arrow: 1 → 0. It joins.',
            values: both(c3),
            marks: [
              ...gone([1, 0], [1, 2], [2, 1]),
              now([2, 1]),
              ...waiting([2, 0], [0, 2], [2, 2]),
              ...dropped([2, 2]),
            ],
            arrows: [lost([2, 2], [2, 1])],
            strip: queue([2, 0], [0, 2], [2, 2]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
            say: { text: 'layer 1 done: 3 roofs wait for layer 2', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'more-layers',
      label: 'Layers 2 to 4',
      title: 'Peel layer after layer',
      tone: 'purple',
      body: [
        'A layer is exactly the roofs in the queue when it begins. Roofs that drop to 0 during a layer wait for the next one.',
        'When the queue is empty, every roof is gone. The number of layers is the answer.',
      ],
      note: 'The 3 at (0, 0) and the middle 2 both need the 4 gone first — so they leave together, last.',
      scene: {
        ...city,
        headline: 'Roofs | arrows out of each roof',
        cells: both(c3),
        frames: [
          {
            hint: 'Layer 2 starts: the 2 at (2, 0), the 5 and the 1 wait in the queue.',
            marks: [...gone([1, 0], [1, 2], [2, 1]), ...waiting([2, 0], [0, 2], [2, 2])],
            strip: queue([2, 0], [0, 2], [2, 2]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 2 at (2, 0). No arrow points into it, so no count changes.',
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0]),
              now([2, 0]),
              ...waiting([0, 2], [2, 2]),
            ],
            strip: queue([0, 2], [2, 2]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 5. The 4 loses its only arrow: 1 → 0. It waits for layer 3.',
            values: both(c4),
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2]),
              now([0, 2]),
              ...waiting([2, 2], [0, 1]),
              ...dropped([0, 1]),
            ],
            arrows: [lost([0, 1], [0, 2])],
            strip: queue([2, 2], [0, 1]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 1 at (2, 2). No arrow points into it. Layer 2 done.',
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2], [2, 2]),
              now([2, 2]),
              ...waiting([0, 1]),
            ],
            strip: queue([0, 1]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Layer 3: remove the 4. The middle 2 and the 3 at (0, 0) both drop 1 → 0 and join.',
            values: both(c5),
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2], [2, 2], [0, 1]),
              now([0, 1]),
              ...waiting([1, 1], [0, 0]),
              ...dropped([1, 1], [0, 0]),
            ],
            arrows: [lost([1, 1], [0, 1]), lost([0, 0], [0, 1])],
            strip: queue([1, 1], [0, 0]),
            board: [{ label: 'layer', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Layer 4: remove the middle 2, then the 3 at (0, 0). No arrows into them. Queue empty.',
            marks: gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2], [2, 2], [0, 1], [1, 1], [0, 0]),
            strip: queue(),
            board: [{ label: 'layer', value: '4', tone: 'pink' }],
            say: { text: 'queue empty after 4 layers → answer 4', tone: 'purple' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
