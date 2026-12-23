import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/imp-18-number-of-good-paths/stepsPart2';

/* Example: vals [2,1,2,3,1,3,2], edges [[0,1],[1,2],[2,3],[3,4],[4,5],[3,6]]
   → 9. Nodes 0–6 are drawn as campsites A–G, higher values drawn higher.
   Good paths: 7 single campsites + A–B–C + D–E–F. */

const trails: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'A', x: 6, y: 45 },
    { id: 'B', x: 22, y: 75 },
    { id: 'C', x: 38, y: 45 },
    { id: 'D', x: 56, y: 12 },
    { id: 'E', x: 74, y: 75 },
    { id: 'F', x: 92, y: 12 },
    { id: 'G', x: 56, y: 45 },
  ],
  edges: [
    { from: 'A', to: 'B' },
    { from: 'B', to: 'C' },
    { from: 'C', to: 'D' },
    { from: 'D', to: 'E' },
    { from: 'E', to: 'F' },
    { from: 'D', to: 'G' },
  ],
};

const heights = { A: '2', B: '1', C: '2', D: '3', E: '1', F: '3', G: '2' };

const spec: ScribbleSpec = {
  itemId: 'imp-18-number-of-good-paths',
  title: 'How Number of Good Paths works',
  kicker: 'Seven campsites, a trail map, and a lake that slowly rises',
  steps: [
    {
      id: 'story',
      label: 'The campsites',
      title: 'Count the good hikes',
      tone: 'teal',
      body: [
        'Seven campsites sit on hills, joined by trails into a **tree**: exactly one route between any two campsites. Each campsite has a [[orange|height]].',
        'A [[green|good hike]] starts and ends at campsites of the **same height** and never climbs higher than that on the way. How many good hikes are there?',
      ],
      note: 'A single campsite counts as a hike. A → C and C → A are the same hike.',
      scene: {
        kind: 'story',
        headline: 'Same height at both ends, never higher',
        props: [
          { icon: 'mountain', label: 'Campsites', sub: '7, with heights', tone: 'orange' },
          { icon: 'map', label: 'Trails', sub: 'one route each', tone: 'blue' },
          { icon: 'flag', label: 'Good hikes', sub: 'how many?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'In the code, campsites are nodes 0–6; here they are A–G.',
      },
    },
    {
      id: 'map',
      label: 'Good or not?',
      title: 'Which hikes are good?',
      tone: 'blue',
      body: [
        'Campsites are drawn higher on the page when they are higher on the hill. Tags are heights.',
        'Two height-2 campsites, A and C, are joined through B (height 1): good. But G (also 2) is behind D (height 3) — too high.',
      ],
      note: 'Good means: the highest point of the hike is at its two ends.',
      scene: {
        ...trails,
        headline: 'Tag = height of the campsite',
        frames: [
          {
            hint: 'A → B → C: heights 2, 1, 2. Same ends, nothing higher. Good!',
            tags: heights,
            nodes: { A: 'current', C: 'current' },
            edges: [
              { from: 'A', to: 'B', tone: 'green' },
              { from: 'B', to: 'C', tone: 'green' },
            ],
          },
          {
            hint: 'C → D → G: heights 2, 3, 2. D is higher than the ends. Not good.',
            tags: heights,
            nodes: { C: 'current', G: 'current' },
            edges: [
              { from: 'C', to: 'D', tone: 'red' },
              { from: 'D', to: 'G', tone: 'red' },
            ],
          },
          {
            hint: 'D → E → F: heights 3, 1, 3. Good!',
            tags: heights,
            nodes: { D: 'current', F: 'current' },
            edges: [
              { from: 'D', to: 'E', tone: 'green' },
              { from: 'E', to: 'F', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Walk or flood',
      title: 'Walk every pair?',
      tone: 'pink',
      body: [
        'The obvious way: for every two campsites of equal height, walk the trail between them and check for anything higher. With many campsites that is a huge number of long walks.',
        'Smarter: let a [[blue|lake]] rise slowly and watch which campsites end up in the same pond.',
      ],
      note: 'Handling campsites from lowest to highest is the whole trick.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count',
        cards: [
          {
            title: 'Walk each pair',
            lines: ['pick two equal heights', 'walk the trail between', 'check for a taller hill'],
            value: 'slow',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Rising lake',
            lines: [
              'flood low spots first',
              'ponds join up as it rises',
              'count pairs in each pond',
            ],
            value: 'fast',
            tone: 'blue',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'lake',
      label: 'The rising lake',
      title: 'Same pond = good hike',
      tone: 'blue',
      body: [
        'Raise the water to height v. Every campsite at height **v or lower** is underwater, and you can paddle along any trail between two underwater campsites.',
        'So two height-v campsites in the **same pond** are joined by a route that never goes above v — a good hike!',
      ],
      note: 'Water at height 2: A, B, C share a pond. G is cut off by dry D.',
      scene: {
        ...trails,
        headline: 'Water at height 2',
        frames: [
          {
            hint: 'Underwater: everything with height ≤ 2. D and F are still dry islands.',
            tags: heights,
            tones: { A: 'blue', B: 'blue', C: 'blue', E: 'teal', G: 'orange' },
            nodes: { D: 'dim', F: 'dim' },
            edges: [
              { from: 'A', to: 'B', tone: 'blue' },
              { from: 'B', to: 'C', tone: 'blue' },
            ],
            say: { text: 'A and C share a pond → A–C is a good hike.', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'flood',
      label: 'Raise the water',
      title: 'Lowest campsites first',
      tone: 'green',
      body: [
        'Sort campsites by height. For each height, flood those campsites and join each one to any neighbour that is **already underwater** (not higher). Colours are ponds.',
        'Then, in each pond, count the campsites of this height: c of them give c × (c − 1) ÷ 2 new good hikes.',
      ],
      note: 'The ponds are kept with union-find: merging two ponds is almost instant.',
      scene: {
        ...trails,
        headline: 'Colours are ponds',
        frames: [
          {
            hint: 'Before any water: each campsite alone is a good hike. That’s 7 already.',
            tags: heights,
            board: [
              { label: 'water', value: '0', tone: 'blue' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'Water 1: B and E go under. Every neighbour is higher, so two lone ponds: +0.',
            tags: heights,
            tones: { B: 'blue', E: 'teal' },
            board: [
              { label: 'water', value: '1', tone: 'blue' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'Water 2: A goes under. Neighbour B (1) is lower, so A joins B’s pond.',
            tags: heights,
            tones: { A: 'blue', B: 'blue', E: 'teal' },
            nodes: { A: 'current' },
            edges: [{ from: 'A', to: 'B', tone: 'blue' }],
            board: [
              { label: 'water', value: '2', tone: 'blue' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'C goes under and joins through B. Its other neighbour, D (3), is still dry.',
            tags: heights,
            tones: { A: 'blue', B: 'blue', C: 'blue', E: 'teal' },
            nodes: { C: 'current' },
            edges: [
              { from: 'A', to: 'B', tone: 'blue', style: 'dashed' },
              { from: 'B', to: 'C', tone: 'blue' },
              { from: 'C', to: 'D', tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'water', value: '2', tone: 'blue' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'G goes under, but its only neighbour D is higher. G is a pond on its own.',
            tags: heights,
            tones: { A: 'blue', B: 'blue', C: 'blue', E: 'teal', G: 'orange' },
            nodes: { G: 'current' },
            edges: [{ from: 'D', to: 'G', tone: 'faint', style: 'cross' }],
            board: [
              { label: 'water', value: '2', tone: 'blue' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'Count height-2 campsites: A and C share a pond → 2 × 1 ÷ 2 = 1. G alone → 0.',
            tags: heights,
            tones: { A: 'blue', B: 'blue', C: 'blue', E: 'teal', G: 'orange' },
            nodes: { A: 'done', C: 'done' },
            edges: [
              { from: 'A', to: 'B', tone: 'green' },
              { from: 'B', to: 'C', tone: 'green' },
            ],
            board: [
              { label: 'water', value: '2', tone: 'blue' },
              { label: 'good', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: 'Water 3: D goes under and joins C’s pond, E and G — all lower. One big pond.',
            tags: heights,
            tones: { A: 'blue', B: 'blue', C: 'blue', D: 'blue', E: 'blue', G: 'blue' },
            nodes: { D: 'current' },
            edges: [
              { from: 'C', to: 'D', tone: 'blue' },
              { from: 'D', to: 'E', tone: 'blue' },
              { from: 'D', to: 'G', tone: 'blue' },
            ],
            board: [
              { label: 'water', value: '3', tone: 'blue' },
              { label: 'good', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: 'F goes under and joins through E. D and F share the pond → +1. Total 9.',
            tags: heights,
            tones: {
              A: 'blue',
              B: 'blue',
              C: 'blue',
              D: 'blue',
              E: 'blue',
              F: 'blue',
              G: 'blue',
            },
            nodes: { D: 'done', F: 'done' },
            edges: [
              { from: 'D', to: 'E', tone: 'green' },
              { from: 'E', to: 'F', tone: 'green' },
            ],
            board: [
              { label: 'water', value: '3', tone: 'blue' },
              { label: 'good', value: '9', tone: 'pink' },
            ],
            say: { text: 'Every height is done: 9 good hikes.', tone: 'pink' },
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
        '7 single campsites, plus A–B–C (from water level 2), plus D–E–F (from level 3): [[pink|9 good hikes]].',
        'C–D–G, B–C–D–E and the rest all climb above their ends, so they don’t count.',
      ],
      note: 'Answer: 9.',
      scene: {
        ...trails,
        headline: '7 singles + 2 longer good hikes',
        frames: [
          {
            hint: 'The two longer good hikes: A–B–C and D–E–F.',
            tags: heights,
            tones: { A: 'pink', C: 'pink', D: 'pink', F: 'pink' },
            edges: [
              { from: 'A', to: 'B', tone: 'pink' },
              { from: 'B', to: 'C', tone: 'pink' },
              { from: 'D', to: 'E', tone: 'pink' },
              { from: 'E', to: 'F', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '7 + 1 + 1 = 9', tone: 'pink' }],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
