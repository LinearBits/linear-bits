import type {
  GraphFrame,
  GraphScene,
  GridFrame,
  GridScene,
  ScribbleSpec,
} from '../../../spec/scribbleSpec';

/*
 * Example: the reference's two shops and three homes leave a tree with nothing
 * to skip (one shop under the other), so this explainer adds three shops:
 *   shops S1 (1,1), S2 (6,4), S3 (3,2), S4 (4,5), S5 (5,6)
 *   homes A (2,3), B (5,1), C (7,7)  → [2, 5, 5]  (brute force agrees)
 * Tree from the Go build (sort by x, then y, middle shop at each level):
 *   S4 (4,5) wall x=4 ─ left S3 (3,2) wall y=2 ─ left S1 (1,1)
 *                     └ right S5 (5,6) wall y=6 ─ left S2 (6,4)
 * Instrumented Go search (empty branches left out):
 *   A: S4 8 → best 8; left first; S3 2 → best 2; S3's near side empty,
 *      1² ≤ 2 → S1 5; back at S4: 2² = 4 > 2 → skip S5, S2.   result 2 (3 shops)
 *   B: S4 17 → best 17; right first; S5 25; left first: S2 10 → best 10;
 *      back at S5: 5² > 10 skip (empty); back at S4: 1² ≤ 10 → cross:
 *      S3 5 → best 5; near side first: S1 16.                 result 5 (5 shops)
 *   C: S4 13 → best 13; right first; S5 5 → best 5; S5's near side empty,
 *      1² ≤ 5 → S2 10; back at S4: 3² = 9 > 5 → skip S3, S1.  result 5 (3 shops)
 * 11 measurements instead of 3 × 5 = 15.
 * Grid cell [r, c] is the point (x = c, y = 7 − r): y grows upward.
 */

type P = [number, number];
const S1: P = [6, 1];
const S2: P = [3, 6];
const S3: P = [5, 3];
const S4: P = [2, 4];
const S5: P = [1, 5];
const A: P = [4, 2];
const B: P = [6, 5];
const C: P = [0, 7];

const town = (): (number | string)[][] => {
  const cells: (number | string)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => ''),
  );
  const put = ([r, c]: P, name: string) => {
    const row = cells[r];
    if (row) row[c] = name;
  };
  put(S1, 'S1');
  put(S2, 'S2');
  put(S3, 'S3');
  put(S4, 'S4');
  put(S5, 'S5');
  put(A, 'A');
  put(B, 'B');
  put(C, 'C');
  return cells;
};

type Marks = NonNullable<GridFrame['marks']>;
type Tone = Marks[number]['tone'];

const shops: Marks = [S1, S2, S3, S4, S5].map(([r, c]) => ({ r, c, tone: 'green', style: 'fill' }));
const homes: Marks = [A, B, C].map(([r, c]) => ({ r, c, tone: 'blue', style: 'fill' }));
const ring = ([r, c]: P, tone: Tone): Marks[number] => ({ r, c, tone, style: 'ring' });

/** Walls: x = 4 down the whole map; y = 2 on the left piece; y = 6 on the right piece. */
const wallX4: Marks[number] = { r: 0, c: 4, r2: 7, c2: 4, tone: 'purple', style: 'fill' };
const wallY2: Marks[number] = { r: 5, c: 0, c2: 3, tone: 'purple', style: 'fill' };
const wallY6: Marks[number] = { r: 1, c: 5, c2: 7, tone: 'purple', style: 'fill' };

const map: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['7', '6', '5', '4', '3', '2', '1', '0'],
  colLabels: ['0', '1', '2', '3', '4', '5', '6', '7'],
  cells: town(),
};

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'S4', x: 50, y: 10 },
    { id: 'S3', x: 26, y: 48 },
    { id: 'S5', x: 74, y: 48 },
    { id: 'S1', x: 12, y: 88 },
    { id: 'S2', x: 60, y: 88 },
  ],
  edges: [
    { from: 'S4', to: 'S3' },
    { from: 'S4', to: 'S5' },
    { from: 'S3', to: 'S1' },
    { from: 'S5', to: 'S2' },
  ],
};

const walls: GraphFrame['tags'] = { S4: 'x=4', S3: 'y=2', S5: 'y=6', S1: 'x=1', S2: 'x=6' };

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-distance-of-nearest-stores',
  solution: {
    approachId: 'balanced-kd-tree-nearest-search',
    label: 'Balanced KD-tree nearest search',
    file: 'variants/kd-tree-nearest.go',
  },
  title: 'Nearest Stores with a shop tree',
  kicker: 'File the shops in a tree of halves, then skip the halves that are too far away',
  steps: [
    {
      id: 'story',
      label: 'The town map',
      title: 'Which shop is nearest?',
      tone: 'teal',
      body: [
        'A town map has five shops, [[green|S1]] to [[green|S5]], and three homes, [[blue|A]] at (2, 3), [[blue|B]] at (5, 1) and [[blue|C]] at (7, 7).',
        'For each home, find the shop nearest **as the crow flies**, and report the squared distance: dx² + dy².',
      ],
      note: 'The main explainer has two shops. With five, skipping shops starts to pay off.',
      scene: {
        kind: 'story',
        headline: 'Nearest shop for every home',
        props: [
          { icon: 'house', label: 'Three homes', sub: 'A, B, C', tone: 'blue', badge: '3' },
          { icon: 'building', label: 'Five shops', sub: 'S1 to S5', tone: 'green', badge: '5' },
          { icon: 'map', label: 'Squared distance', sub: 'to the nearest', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'how far?', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: file the shops in a tree, skip far ones.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check every shop, or skip some?',
      tone: 'pink',
      body: [
        'The main way: every home measures its distance to **every** shop and keeps the smallest. Here that is 3 × 5 = 15 measurements.',
        'This way first files the shops in a [[purple|tree]] that splits the map in halves, again and again. Each home searches its own half first and [[green|skips a half]] that is too far away to hold anything nearer.',
      ],
      note: 'Building the tree costs extra sorting, and an unlucky home can still visit every shop.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the nearest shop',
        cards: [
          {
            title: 'Every shop',
            lines: ['each home measures', 'every single shop', 'keep the smallest'],
            value: '15 checks',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Shop tree',
            lines: ['split the map in halves', 'own half first', 'skip halves too far away'],
            value: '11 checks',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Here we follow the shop tree.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Five shops and three homes',
      tone: 'blue',
      body: [
        'Columns are x (0 to 7, left to right), rows are y (0 at the bottom, 7 at the top). Green squares are shops, blue squares are homes.',
        'Shops: S1 (1, 1), S2 (6, 4), S3 (3, 2), S4 (4, 5), S5 (5, 6).',
      ],
      note: 'A point (x, y): x counts across, y counts up.',
      scene: {
        ...map,
        headline: 'x across, y up',
        frames: [
          {
            hint: 'Five green shops, three blue homes: A (2, 3), B (5, 1), C (7, 7).',
            marks: [...shops, ...homes],
          },
        ],
      },
    },
    {
      id: 'split',
      label: 'Split the map',
      title: 'Split the map with walls',
      tone: 'purple',
      body: [
        'Sort the shops by x and pick the [[purple|middle]] one: its column becomes a wall that cuts the map in two. Then do the same in each half, but by y. Then by x again.',
        'Picking the middle keeps the two halves the same size, so the tree stays short.',
      ],
      note: 'The walls take turns, x then y, because the map has 2 directions. That makes it a k-d tree with k = 2.',
      scene: {
        ...map,
        headline: 'Middle shop → wall, then again',
        frames: [
          {
            hint: 'By x the shops go S1, S3, S4, S5, S2. The middle is S4 (x = 4): wall x = 4.',
            marks: [wallX4, ...shops, ...homes, ring(S4, 'purple')],
            board: [
              { label: 'top', value: 'S4 (4, 5)', tone: 'purple' },
              { label: 'wall', value: 'x = 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Left of it: S1 and S3. By y the middle one is S3 (y = 2): wall y = 2 on that side.',
            marks: [wallX4, wallY2, ...shops, ...homes, ring(S3, 'purple')],
            board: [
              { label: 'left half', value: 'S1, S3', tone: 'purple' },
              { label: 'wall', value: 'y = 2', tone: 'purple' },
            ],
          },
          {
            hint: 'Right of it: S2 and S5. By y the middle one is S5 (y = 6): wall y = 6 there.',
            marks: [wallX4, wallY2, wallY6, ...shops, ...homes, ring(S5, 'purple')],
            board: [
              { label: 'right half', value: 'S2, S5', tone: 'purple' },
              { label: 'wall', value: 'y = 6', tone: 'purple' },
            ],
          },
          {
            hint: 'S1 and S2 are alone in their pieces. Nothing left to split.',
            marks: [
              wallX4,
              wallY2,
              wallY6,
              ...shops,
              ...homes,
              ring(S1, 'purple'),
              ring(S2, 'purple'),
            ],
            say: { text: '5 shops, 3 walls, 3 levels', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'The shop tree',
      title: 'The walls make a tree',
      tone: 'orange',
      body: [
        'S4 is the top. Shops with a [[orange|smaller x]] than 4 hang on its left, shops with a [[orange|bigger x]] on its right.',
        'Under S3 and S5 the wall is a y wall, so S1 (y = 1) and S2 (y = 4) both hang on the left: they are below their walls.',
      ],
      note: 'Each tag is the wall a shop owns: x = 4 means “split by x at 4”.',
      scene: {
        ...tree,
        headline: 'Each shop owns a wall',
        frames: [
          {
            hint: 'S4 (x = 4) on top: S3 and S1 have smaller x, S5 and S2 bigger x.',
            nodes: { S4: 'current' },
            tones: { S4: 'purple' },
            tags: walls,
            edges: [
              { from: 'S4', to: 'S3', tone: 'orange', style: 'bold' },
              { from: 'S4', to: 'S5', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: 'S3 and S5 split by y. S1 and S2 are below their walls, so both hang on the left.',
            nodes: { S3: 'current', S5: 'current' },
            tones: { S3: 'purple', S5: 'purple' },
            tags: walls,
            edges: [
              { from: 'S3', to: 'S1', tone: 'orange', style: 'bold' },
              { from: 'S5', to: 'S2', tone: 'orange', style: 'bold' },
            ],
          },
        ],
      },
    },
    {
      id: 'skip-test',
      label: 'The skip test',
      title: 'Is the wall close enough to cross?',
      tone: 'green',
      body: [
        'Say the best shop so far is [[green|best]] away. Any shop on the far side of a wall is at least as far as the wall itself. If the wall is d squares away and [[red|d² > best]], nothing over there can win: skip that whole side.',
      ],
      note: 'The test compares squares too, so it never needs a square root.',
      scene: {
        ...map,
        headline: 'Distance to the wall, squared',
        frames: [
          {
            hint: 'A’s best so far is S3, 2 away. The wall x = 4 is 2 across: 2² = 4 > 2. Skip!',
            marks: [wallX4, ...shops, ...homes, ring(A, 'orange'), ring(S3, 'green')],
            arrows: [{ from: A, to: [4, 4], tone: 'red', label: '2 across' }],
            board: [
              { label: 'best', value: '2 (S3)', tone: 'green' },
              { label: 'wall', value: '2² = 4', tone: 'red' },
              { label: 'test', value: '4 > 2: skip', tone: 'red' },
            ],
          },
          {
            hint: 'B’s best so far is S2, 10 away. The wall is only 1 across: 1² = 1 ≤ 10. Look!',
            marks: [wallX4, ...shops, ...homes, ring(B, 'orange'), ring(S2, 'green')],
            arrows: [{ from: B, to: [6, 4], tone: 'green', label: '1 across' }],
            board: [
              { label: 'best', value: '10 (S2)', tone: 'green' },
              { label: 'wall', value: '1² = 1', tone: 'green' },
              { label: 'test', value: '1 ≤ 10: cross', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'home-a',
      label: 'Home A',
      title: 'Home A skips a whole half',
      tone: 'blue',
      body: [
        'Every search starts at the top shop and walks down the side the home is on. On the way back up, each wall gets the skip test.',
      ],
      note: 'Tags are the squared distances measured so far.',
      scene: {
        ...tree,
        headline: 'Home A (2, 3)',
        frames: [
          {
            hint: 'Start at the top: S4 (4, 5) is 2² + 2² = 8 from A. best = 8.',
            nodes: { S4: 'current' },
            tags: { S4: '8' },
            board: [
              { label: 'home', value: 'A (2, 3)', tone: 'blue' },
              { label: 'best', value: '8', tone: 'green' },
            ],
          },
          {
            hint: 'A has x = 2 < 4: its side is the left. S3 (3, 2): 1² + 1² = 2. best = 2.',
            nodes: { S4: 'visited', S3: 'current' },
            tags: { S4: '8', S3: '2' },
            edges: [{ from: 'S4', to: 'S3', tone: 'blue', style: 'bold' }],
            board: [
              { label: 'home', value: 'A (2, 3)', tone: 'blue' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'A is above S3’s wall y = 2, but that side is empty. Wall 1 away: 1² ≤ 2, try S1: 5.',
            nodes: { S4: 'visited', S3: 'visited', S1: 'current' },
            tags: { S4: '8', S3: '2', S1: '5' },
            edges: [{ from: 'S3', to: 'S1', tone: 'blue', style: 'bold' }],
            board: [
              { label: 'home', value: 'A (2, 3)', tone: 'blue' },
              { label: 'S1', value: '1² + 2² = 5', tone: 'orange' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Back at the top: wall x = 4 is 2 away, 2² = 4 > 2. Skip S5 and S2 unmeasured!',
            nodes: { S4: 'visited', S3: 'done', S1: 'visited', S5: 'dim', S2: 'dim' },
            tags: { S4: '8', S3: '2', S1: '5' },
            edges: [{ from: 'S4', to: 'S5', tone: 'red', style: 'cross' }],
            board: [
              { label: 'home', value: 'A (2, 3)', tone: 'blue' },
              { label: 'best', value: '2', tone: 'green' },
              { label: 'skipped', value: 'S5, S2', tone: 'red' },
            ],
            say: { text: 'A: 2, after only 3 shops', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'home-b',
      label: 'Home B',
      title: 'Home B has to cross the wall',
      tone: 'orange',
      body: [
        'B lives just 1 square right of the wall x = 4. Its own side gives a best of 10, but the wall is so close that the left side might hide something nearer. It does.',
      ],
      note: 'This is the worst case: B ends up measuring all five shops.',
      scene: {
        ...tree,
        headline: 'Home B (5, 1)',
        frames: [
          {
            hint: 'Top: S4 (4, 5) is 1² + 4² = 17 from B. best = 17. B has x = 5 > 4: right side first.',
            nodes: { S4: 'current' },
            tags: { S4: '17' },
            board: [
              { label: 'home', value: 'B (5, 1)', tone: 'blue' },
              { label: 'best', value: '17', tone: 'green' },
            ],
          },
          {
            hint: 'S5 (5, 6): 0² + 5² = 25, no better. B is below S5’s wall y = 6: S2’s side first.',
            nodes: { S4: 'visited', S5: 'current' },
            tags: { S4: '17', S5: '25' },
            edges: [{ from: 'S4', to: 'S5', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'home', value: 'B (5, 1)', tone: 'blue' },
              { label: 'best', value: '17', tone: 'green' },
            ],
          },
          {
            hint: 'S2 (6, 4): 1² + 3² = 10. best = 10. S5’s other side is empty.',
            nodes: { S4: 'visited', S5: 'visited', S2: 'current' },
            tags: { S4: '17', S5: '25', S2: '10' },
            edges: [{ from: 'S5', to: 'S2', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'home', value: 'B (5, 1)', tone: 'blue' },
              { label: 'best', value: '10', tone: 'green' },
            ],
          },
          {
            hint: 'Back at the top: the wall x = 4 is only 1 away. 1² = 1 ≤ 10, so cross to the left.',
            nodes: { S4: 'current', S5: 'visited', S2: 'visited', S3: 'frontier' },
            tags: { S4: '17', S5: '25', S2: '10' },
            edges: [{ from: 'S4', to: 'S3', tone: 'green', style: 'dashed' }],
            board: [
              { label: 'home', value: 'B (5, 1)', tone: 'blue' },
              { label: 'test', value: '1 ≤ 10: cross', tone: 'green' },
              { label: 'best', value: '10', tone: 'green' },
            ],
          },
          {
            hint: 'S3 (3, 2): 2² + 1² = 5. Nearer! best = 5.',
            nodes: { S4: 'visited', S5: 'visited', S2: 'visited', S3: 'current' },
            tags: { S4: '17', S5: '25', S2: '10', S3: '5' },
            edges: [{ from: 'S4', to: 'S3', tone: 'green', style: 'bold' }],
            board: [
              { label: 'home', value: 'B (5, 1)', tone: 'blue' },
              { label: 'best', value: '5', tone: 'green' },
            ],
            say: { text: 'the nearest shop was over the wall', tone: 'green' },
          },
          {
            hint: 'B is below S3’s wall y = 2, so S1’s side comes first: 4² + 0² = 16. No better.',
            nodes: { S4: 'visited', S5: 'visited', S2: 'visited', S3: 'done', S1: 'current' },
            tags: { S4: '17', S5: '25', S2: '10', S3: '5', S1: '16' },
            edges: [{ from: 'S3', to: 'S1', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'home', value: 'B (5, 1)', tone: 'blue' },
              { label: 'best', value: '5', tone: 'green' },
            ],
            say: { text: 'B: 5, after all 5 shops', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'home-c',
      label: 'Home C',
      title: 'Home C skips the left half',
      tone: 'teal',
      body: [
        'C sits in the top-right corner, 3 squares from the wall x = 4. Once its own side gives a best of 5, the whole left half is out of reach.',
      ],
      note: 'Skipping S3 skips S1 too: they hang on the same side.',
      scene: {
        ...tree,
        headline: 'Home C (7, 7)',
        frames: [
          {
            hint: 'Top: S4 (4, 5) is 3² + 2² = 13 from C. best = 13. C has x = 7 > 4: go right.',
            nodes: { S4: 'current' },
            tags: { S4: '13' },
            board: [
              { label: 'home', value: 'C (7, 7)', tone: 'blue' },
              { label: 'best', value: '13', tone: 'green' },
            ],
          },
          {
            hint: 'S5 (5, 6): 2² + 1² = 5. best = 5. C is above S5’s wall y = 6: that side is empty.',
            nodes: { S4: 'visited', S5: 'current' },
            tags: { S4: '13', S5: '5' },
            edges: [{ from: 'S4', to: 'S5', tone: 'teal', style: 'bold' }],
            board: [
              { label: 'home', value: 'C (7, 7)', tone: 'blue' },
              { label: 'best', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'S5’s wall is 1 away: 1² ≤ 5, so try S2 (6, 4): 1² + 3² = 10. No better.',
            nodes: { S4: 'visited', S5: 'done', S2: 'current' },
            tags: { S4: '13', S5: '5', S2: '10' },
            edges: [{ from: 'S5', to: 'S2', tone: 'teal', style: 'bold' }],
            board: [
              { label: 'home', value: 'C (7, 7)', tone: 'blue' },
              { label: 'best', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Back at the top: wall x = 4 is 3 away, 3² = 9 > 5. Skip S3 and S1!',
            nodes: { S4: 'visited', S5: 'done', S2: 'visited', S3: 'dim', S1: 'dim' },
            tags: { S4: '13', S5: '5', S2: '10' },
            edges: [{ from: 'S4', to: 'S3', tone: 'red', style: 'cross' }],
            board: [
              { label: 'home', value: 'C (7, 7)', tone: 'blue' },
              { label: 'best', value: '5', tone: 'green' },
              { label: 'skipped', value: 'S3, S1', tone: 'red' },
            ],
            say: { text: 'C: 5, after only 3 shops', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every home, its nearest shop',
      tone: 'pink',
      body: [
        'A and B are both nearest to [[green|S3]] (2 and 5). C is nearest to [[green|S5]] (5). In home order: **[2, 5, 5]**.',
        'The tree measured 3 + 5 + 3 = 11 distances instead of 15.',
      ],
      note: 'Answer: [2, 5, 5]. Checking every shop gives the same numbers.',
      scene: {
        ...map,
        headline: 'result = [2, 5, 5]',
        frames: [
          {
            hint: 'Each home’s arrow points to its nearest shop, labelled with the squared distance.',
            marks: [...shops, ...homes],
            arrows: [
              { from: A, to: S3, tone: 'green', label: '2' },
              { from: B, to: S3, tone: 'green', label: '5' },
              { from: C, to: S5, tone: 'green', label: '5' },
            ],
            board: [{ label: 'answer', value: '[2, 5, 5]', tone: 'pink' }],
            say: { text: '11 checks instead of 15 ✓', tone: 'green' },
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
        'buildStoreTree sorts by x or y, keeps the middle shop and builds both halves the same way. nearestStoreDistance walks the home’s own side first, then searches the far side only when the wall passes the skip test.',
      ],
      note: 'best = −1 means “nothing measured yet”, since a real squared distance is never negative.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype GeoPoint struct {\n\tX    float64\n\tY    float64\n\tDist float64\n}\n\ntype storeNode struct {\n\tpoint       GeoPoint\n\taxis        int\n\tleft, right *storeNode\n}\n\nfunc distED(p1, p2 GeoPoint) float64 {\n\tdeltaX := p1.X - p2.X\n\tdeltaY := p1.Y - p2.Y\n\treturn deltaX*deltaX + deltaY*deltaY\n}\n\nfunc distanceOfNearestStores(stores, customers []GeoPoint) []float64 {\n\troot := buildStoreTree(stores, 0)\n\tresult := make([]float64, len(customers))\n\tfor index, customer := range customers {\n\t\tresult[index] = nearestStoreDistance(root, customer)\n\t}\n\treturn result\n}\n\nfunc buildStoreTree(points []GeoPoint, depth int) *storeNode {\n\tif len(points) == 0 {\n\t\treturn nil\n\t}\n\tordered := append([]GeoPoint(nil), points...)\n\taxis := depth % 2\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\tif axis == 0 {\n\t\t\treturn ordered[left].X < ordered[right].X\n\t\t}\n\t\treturn ordered[left].Y < ordered[right].Y\n\t})\n\tmiddle := len(ordered) / 2\n\treturn &storeNode{\n\t\tpoint: ordered[middle],\n\t\taxis:  axis,\n\t\tleft:  buildStoreTree(ordered[:middle], depth+1),\n\t\tright: buildStoreTree(ordered[middle+1:], depth+1),\n\t}\n}\n\nfunc nearestStoreDistance(root *storeNode, customer GeoPoint) float64 {\n\tbest := -1.0\n\tvar search func(*storeNode)\n\tsearch = func(node *storeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tdistance := distED(customer, node.point)\n\t\tif best < 0 || distance < best {\n\t\t\tbest = distance\n\t\t}\n\t\tdelta := customer.X - node.point.X\n\t\tif node.axis == 1 {\n\t\t\tdelta = customer.Y - node.point.Y\n\t\t}\n\t\tfirst, second := node.left, node.right\n\t\tif delta > 0 {\n\t\t\tfirst, second = second, first\n\t\t}\n\t\tsearch(first)\n\t\tif best < 0 || delta*delta <= best {\n\t\t\tsearch(second)\n\t\t}\n\t}\n\tsearch(root)\n\treturn best\n}\n',
        notes: [
          {
            match: 'type storeNode struct',
            note: 'one shop in the tree, with its wall',
            tone: 'purple',
            role: 'setup',
            why: 'The reference measures every shop for every home; a tree node lets the search skip whole groups of shops behind a wall.',
          },
          {
            match: 'deltaX := p1.X - p2.X',
            note: 'how far apart across',
            tone: 'orange',
            role: 'setup',
            why: 'The distance is built from the across and up gaps.',
          },
          {
            match: 'deltaY := p1.Y - p2.Y',
            note: 'how far apart up',
            tone: 'orange',
            role: 'setup',
            why: 'The second side of the right triangle.',
          },
          {
            match: 'return deltaX*deltaX + deltaY*deltaY',
            note: 'dx² + dy²: no square root',
            tone: 'orange',
            role: 'result',
            why: 'Squared distances compare the same way as real ones, so skipping the root is safe and cheaper.',
          },
          {
            match: 'root := buildStoreTree(stores, 0)',
            note: 'file the shops in a tree once',
            tone: 'purple',
            role: 'recurse',
            why: 'Building costs a sort per level, but every home reuses the same tree.',
          },
          {
            match: 'result := make([]float64, len(customers))',
            note: 'one answer per home',
            tone: 'blue',
            role: 'setup',
            why: 'Answers line up with the homes A, B, C.',
          },
          {
            match: 'for index, customer := range customers',
            note: 'each home in turn',
            tone: 'blue',
            role: 'loop',
            why: 'Every home gets its own search of the shared tree.',
          },
          {
            match: 'result[index] = nearestStoreDistance(root, customer)',
            note: 'search the tree for each home',
            tone: 'blue',
            role: 'store',
            why: 'A, B, C give [2, 5, 5] after 11 measurements instead of 15.',
          },
          {
            match: 'return result',
            note: 'every home’s nearest distance',
            tone: 'blue',
            role: 'result',
            why: 'Squared distances, one per home: [2, 5, 5].',
          },
          {
            match: 'if len(points) == 0',
            note: 'no shops on this side',
            tone: 'red',
            role: 'guard',
            why: 'An empty side becomes an empty branch, which ends the recursion.',
          },
          {
            match: 'return nil',
            note: 'an empty branch',
            tone: 'red',
            role: 'result',
            why: 'nil tells the search there is nothing to measure here.',
          },
          {
            match: 'ordered := append([]GeoPoint(nil), points...)',
            note: 'a copy to sort',
            tone: 'purple',
            role: 'setup',
            why: 'Sorting a copy keeps the caller’s shop list unchanged.',
          },
          {
            match: 'axis := depth % 2',
            note: 'walls take turns: x, then y',
            tone: 'purple',
            role: 'setup',
            why: 'Alternating cuts the map into boxes in both directions, not just thin strips.',
          },
          {
            match: 'sort.Slice(ordered, func(left, right int) bool',
            note: 'line the shops up along the axis',
            tone: 'purple',
            role: 'sort',
            why: 'After sorting, the middle shop splits the rest into two equal halves — that keeps the tree balanced.',
          },
          {
            match: 'if axis == 0',
            note: 'an x wall?',
            tone: 'purple',
            role: 'compare',
            why: 'Even levels cut left/right, odd levels cut down/up.',
          },
          {
            match: 'return ordered[left].X < ordered[right].X',
            note: 'sort by x',
            tone: 'purple',
            role: 'compare',
            why: 'At the top, S4 (x = 4) ends up in the middle.',
          },
          {
            match: 'return ordered[left].Y < ordered[right].Y',
            note: 'sort by y',
            tone: 'purple',
            role: 'compare',
            why: 'One level down, S3 and S5 split their halves by height.',
          },
          {
            match: 'middle := len(ordered) / 2',
            note: 'the middle shop owns the wall',
            tone: 'purple',
            role: 'setup',
            why: 'Half the shops fall on each side, so the tree stays about log n deep.',
          },
          {
            match: 'return &storeNode{',
            note: 'make this level’s node',
            tone: 'purple',
            role: 'result',
            why: 'The middle shop, its wall direction and its two halves form one node.',
          },
          {
            match: 'point: ordered[middle],',
            note: 'the wall’s shop',
            tone: 'purple',
            role: 'store',
            why: 'This shop is measured whenever the search reaches the node.',
          },
          {
            match: 'axis:  axis,',
            note: 'which way the wall runs',
            tone: 'purple',
            role: 'store',
            why: 'The search needs to know whether to compare x or y here.',
          },
          {
            match: 'left:  buildStoreTree(ordered[:middle], depth+1)',
            note: 'smaller side hangs left',
            tone: 'purple',
            role: 'recurse',
            why: 'Shops before the middle, filed one level deeper with the other wall direction.',
          },
          {
            match: 'right: buildStoreTree(ordered[middle+1:], depth+1)',
            note: 'bigger side hangs right',
            tone: 'purple',
            role: 'recurse',
            why: 'Shops after the middle, the same way.',
          },
          {
            match: 'best := -1.0',
            note: 'no shop measured yet',
            tone: 'green',
            role: 'setup',
            why: 'Distances are never negative, so −1 safely means "nothing yet".',
          },
          {
            match: 'var search func(*storeNode)',
            note: 'name the helper first',
            tone: 'blue',
            role: 'setup',
            why: 'Declared first so the closure can call itself on the branches.',
          },
          {
            match: 'search = func(node *storeNode)',
            note: 'look in one branch',
            tone: 'blue',
            role: 'recurse',
            why: 'A closure shares customer and best, so the search only passes the node.',
          },
          {
            match: 'if node == nil',
            note: 'empty branch?',
            tone: 'red',
            role: 'guard',
            why: 'Nothing hangs here, so there is nothing to measure.',
          },
          {
            match: 'return',
            note: 'go back up',
            tone: 'red',
            role: 'guard',
            why: 'Stops this branch and returns to the parent node.',
          },
          {
            match: 'distance := distED(customer, node.point)',
            note: 'measure this shop',
            tone: 'green',
            role: 'setup',
            why: 'Every node visited costs one measurement; skipping nodes is the whole saving.',
          },
          {
            match: 'if best < 0 || distance < best',
            note: 'first, or nearer: keep it',
            tone: 'green',
            role: 'compare',
            why: 'Home A: S4 gives 8, then S3 gives 2 — the new nearest.',
          },
          {
            match: 'best = distance',
            note: 'the nearest so far',
            tone: 'green',
            role: 'update',
            why: 'A smaller best makes later skip tests pass more often.',
          },
          {
            match: 'delta := customer.X - node.point.X',
            note: 'how far across to the wall…',
            tone: 'orange',
            role: 'setup',
            why: 'The gap to the wall is the closest any shop behind it could possibly be.',
          },
          {
            match: 'if node.axis == 1',
            note: 'a y wall?',
            tone: 'orange',
            role: 'compare',
            why: 'For a sideways wall the gap is measured up/down instead.',
          },
          {
            match: 'delta = customer.Y - node.point.Y',
            note: '…or how far up, for a y wall',
            tone: 'orange',
            role: 'update',
            why: 'At S3 (wall y = 2), home A at y = 3 is 1 above it.',
          },
          {
            match: 'first, second := node.left, node.right',
            note: 'which side to try first',
            tone: 'blue',
            role: 'setup',
            why: 'Start assuming the home is on the smaller side.',
          },
          {
            match: 'if delta > 0',
            note: 'home past the wall?',
            tone: 'blue',
            role: 'compare',
            why: 'A positive gap means the home sits on the bigger side.',
          },
          {
            match: 'first, second = second, first',
            note: 'home on the bigger side: go right',
            tone: 'blue',
            role: 'move',
            why: 'Home B (x = 5) is right of S4’s wall, so the right branch goes first.',
          },
          {
            match: 'search(first)',
            note: 'the home’s own side first',
            tone: 'blue',
            role: 'recurse',
            why: 'The nearest shop is most likely on the home’s side, so a small best is found early.',
          },
          {
            match: 'if best < 0 || delta*delta <= best',
            note: 'skip test: is the wall close enough?',
            tone: 'red',
            role: 'compare',
            why: 'Home A: wall gap 2² = 4 > best 2, so nothing past S4’s wall can be nearer — S5 and S2 are skipped.',
          },
          {
            match: 'search(second)',
            note: 'look over the wall',
            tone: 'green',
            role: 'recurse',
            why: 'Home B: 1² ≤ 10, so a shop over the wall might be nearer — and S3 at 5 is.',
          },
          {
            match: 'search(root)',
            note: 'start at the top shop',
            tone: 'blue',
            role: 'recurse',
            why: 'Every search begins at S4, the root.',
          },
          {
            match: 'return best',
            note: 'this home’s nearest distance',
            tone: 'green',
            role: 'result',
            why: 'Still squared, like every distance here: 2 for home A, 5 for B and C.',
          },
        ],
        cost: {
          time: 'build O(s log² s); search often quick, worst O(c·s)',
          space: 'the tree and one answer per home → O(s + c)',
        },
      },
    },
  ],
};

export default spec;
