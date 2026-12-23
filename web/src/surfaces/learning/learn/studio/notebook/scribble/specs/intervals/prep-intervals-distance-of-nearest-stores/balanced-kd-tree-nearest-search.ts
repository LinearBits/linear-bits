import type { GraphFrame, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-intervals-distance-of-nearest-stores/balanced-kd-tree-nearest-searchPart2';
import type {
  Marks,
  P,
} from '../_parts/prep-intervals-distance-of-nearest-stores/balanced-kd-tree-nearest-searchShared';
import {
  A,
  B,
  S1,
  S2,
  S3,
  S4,
  S5,
  homes,
  map,
  shops,
  tree,
} from '../_parts/prep-intervals-distance-of-nearest-stores/balanced-kd-tree-nearest-searchShared';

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

type Tone = Marks[number]['tone'];

const ring = ([r, c]: P, tone: Tone): Marks[number] => ({ r, c, tone, style: 'ring' });

/** Walls: x = 4 down the whole map; y = 2 on the left piece; y = 6 on the right piece. */
const wallX4: Marks[number] = { r: 0, c: 4, r2: 7, c2: 4, tone: 'purple', style: 'fill' };

const wallY2: Marks[number] = { r: 5, c: 0, c2: 3, tone: 'purple', style: 'fill' };

const wallY6: Marks[number] = { r: 1, c: 5, c2: 7, tone: 'purple', style: 'fill' };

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
    ...stepsPart2,
  ],
};

export default spec;
