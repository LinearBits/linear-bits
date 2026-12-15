import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: pairs [(3, 3), (5, -1), (-2, 4), (1, -2), (-4, 3)], k = 2
 *   → [(1, -2), (3, 3)].
 * Trace from the catalog solution (dist_sq, then the true distance for the key-idea step):
 *   (3, 3) → 18 (4.243)   (5, -1) → 26 (5.099)   (-2, 4) → 20 (4.472)
 *   (1, -2) → 5 (2.236)   (-4, 3) → 25 (5.0)
 *   sorted: (1, -2) 5, (3, 3) 18, (-2, 4) 20, (-4, 3) 25, (5, -1) 26 → cp[:2].
 * Go's sort.Slice gives the same order here (every score differs; checked by
 * running the Go reference). k = 2 ≤ 5, so the k > len(cp) clamp never fires.
 * Map positions: x = 50 + 9·px, y = 50 − 9·py, so a halo of 9·distance passes
 * through a tent: the ring through (3, 3) has radius 38.2; (−2, 4) sits at 40.2.
 */

const nodes = [
  { id: 'O', x: 50, y: 50 },
  { id: 'A', x: 77, y: 23 },
  { id: 'B', x: 95, y: 59 },
  { id: 'C', x: 32, y: 14 },
  { id: 'D', x: 59, y: 68 },
  { id: 'E', x: 14, y: 23 },
];

const edges = [
  { from: 'O', to: 'A', hidden: true },
  { from: 'O', to: 'B', hidden: true },
  { from: 'O', to: 'C', hidden: true },
  { from: 'O', to: 'D', hidden: true },
  { from: 'O', to: 'E', hidden: true },
];

const coords = { O: 'fire', A: '3,3', B: '5,-1', C: '-2,4', D: '1,-2', E: '-4,3' };

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-k-closest-to-center',
  title: 'How K Closest to Center works',
  kicker: 'Five tents around a campfire, and only two warm spots',
  steps: [
    {
      id: 'story',
      label: 'The campfire',
      title: 'Which tents sit closest to the fire?',
      tone: 'teal',
      body: [
        'A campfire burns at the center of a grid map, spot (0, 0). Five tents stand at (3, 3), (5, −1), (−2, 4), (1, −2) and (−4, 3).',
        'Only **k = 2** tents get the warm spots. Which two are closest to the fire, as the crow flies?',
      ],
      note: 'Any order is fine for the answer. Only which tents are in it matters.',
      scene: {
        kind: 'story',
        headline: 'The 2 tents nearest the fire?',
        props: [
          {
            icon: 'house',
            label: 'Five tents',
            sub: 'spots on a grid',
            tone: 'orange',
            badge: '5',
          },
          { icon: 'flag', label: 'Campfire', sub: 'the center (0, 0)', tone: 'red' },
          { icon: 'trophy', label: 'Warm spots', sub: 'k = 2', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'how far?', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'pick 2', tone: 'faint', dashed: true },
        ],
        footer: 'A tent at (x, y) is √(x·x + y·y) steps from the fire.',
      },
    },
    {
      id: 'ruler',
      label: 'Skip the root',
      title: 'The square root never changes the order',
      tone: 'pink',
      body: [
        'The real distance needs a **square root**: messy decimals for every tent.',
        'But a bigger x·x + y·y always means a bigger distance. To **compare** tents, the [[green|score]] x·x + y·y is enough.',
      ],
      note: 'This score is the squared distance. Whole numbers, no rounding.',
      scene: {
        kind: 'cards',
        headline: 'How to measure a tent at (3, 3)?',
        cards: [
          {
            title: 'Ruler distance',
            lines: ['√(x·x + y·y)', 'a square root per tent', 'decimals like 4.243'],
            value: '√18 ≈ 4.24',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Score only',
            lines: ['just x·x + y·y', 'whole numbers', 'same order as the ruler'],
            value: '18',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'We only ask “which is closer?”, never “exactly how far?”',
      },
    },
    {
      id: 'same-order',
      label: 'Same winner',
      title: 'Bigger score, farther tent',
      tone: 'purple',
      body: [
        'Compare two tents both ways. The tent with the smaller [[purple|score]] also has the smaller ruler distance.',
      ],
      note: 'Ruler distances are rounded to two places here; the scores are exact.',
      scene: {
        kind: 'array',
        headline: 'Tents (3, 3) and (−2, 4)',
        showIndex: false,
        rows: [
          { label: 'tent', values: ['3,3', '-2,4'] },
          { label: 'score', values: [18, 20] },
          { label: 'ruler', values: ['4.24', '4.47'] },
        ],
        frames: [
          {
            hint: '(3, 3): 3·3 + 3·3 = 18. (−2, 4): 4 + 16 = 20.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' }],
          },
          {
            hint: '18 < 20, and 4.24 < 4.47 too: the same tent wins both ways.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'ring' },
            ],
            say: { text: 'the score keeps the order, no root needed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'score',
      label: 'Score every tent',
      title: 'Write a score by every tent',
      tone: 'blue',
      body: [
        'Walk the map and write each tent’s score beside it: x·x + y·y.',
        'Squares are never negative, so (1, −2) scores 1 + 4 = 5.',
      ],
      scene: {
        kind: 'graph',
        headline: 'The camp map, fire in the middle',
        nodes,
        edges,
        frames: [
          {
            hint: 'Five tents and the fire at (0, 0). No scores yet.',
            labels: coords,
            nodes: { O: 'current' },
          },
          {
            hint: 'Tent (3, 3): 3·3 + 3·3 = 18.',
            labels: coords,
            nodes: { O: 'current', A: 'frontier' },
            tags: { A: '18' },
            edges: [{ from: 'O', to: 'A', tone: 'blue', style: 'dashed' }],
          },
          {
            hint: 'Tent (5, −1): 25 + 1 = 26.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'frontier' },
            tags: { A: '18', B: '26' },
            edges: [{ from: 'O', to: 'B', tone: 'blue', style: 'dashed' }],
          },
          {
            hint: 'Tent (−2, 4): 4 + 16 = 20.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'visited', C: 'frontier' },
            tags: { A: '18', B: '26', C: '20' },
            edges: [{ from: 'O', to: 'C', tone: 'blue', style: 'dashed' }],
          },
          {
            hint: 'Tent (1, −2): 1 + 4 = 5. The smallest so far.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'visited', C: 'visited', D: 'frontier' },
            tags: { A: '18', B: '26', C: '20', D: '5' },
            edges: [{ from: 'O', to: 'D', tone: 'blue', style: 'dashed' }],
          },
          {
            hint: 'Tent (−4, 3): 16 + 9 = 25. Every tent has a score.',
            labels: coords,
            nodes: {
              O: 'current',
              A: 'visited',
              B: 'visited',
              C: 'visited',
              D: 'visited',
              E: 'frontier',
            },
            tags: { A: '18', B: '26', C: '20', D: '5', E: '25' },
            edges: [{ from: 'O', to: 'E', tone: 'blue', style: 'dashed' }],
            say: { text: 'scores: 18, 26, 20, 5, 25', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort by score',
      title: 'Line the tents up, closest first',
      tone: 'orange',
      body: [
        'Copy the list of tents, then **sort** the copy by score, smallest first.',
        'The closest tents are now at the front. Keep the first [[orange|k]] of them.',
      ],
      note: 'If k were bigger than the number of tents, it shrinks to fit: you cannot hand back tents that do not exist.',
      scene: {
        kind: 'array',
        headline: 'The copy, sorted by score',
        rows: [
          { label: 'tent', values: ['3,3', '5,-1', '-2,4', '1,-2', '-4,3'] },
          { label: 'score', values: [18, 26, 20, 5, 25] },
        ],
        frames: [
          {
            hint: 'The copy starts in the order the tents were given.',
            board: [{ label: 'k', value: '2' }],
          },
          {
            hint: 'Sorted by score: 5, 18, 20, 25, 26.',
            fresh: true,
            values: [
              ['1,-2', '3,3', '-2,4', '-4,3', '5,-1'],
              [5, 18, 20, 25, 26],
            ],
            marks: [{ row: 1, from: 0, to: 4, tone: 'orange', style: 'fill' }],
            board: [{ label: 'k', value: '2' }],
          },
          {
            hint: 'Keep the first k = 2: cp[:2]. The other three stay out.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, to: 4, tone: 'faint', style: 'fill' },
            ],
            pointers: [{ row: 1, at: 2, label: 'k', tone: 'orange' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'kept', value: '(1,-2), (3,3)', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The two warm spots',
      tone: 'green',
      body: [
        'Draw a ring around the fire through tent (3, 3). Exactly two tents sit on or inside it: (1, −2) and (3, 3).',
        'Tent (−2, 4) only just misses: score 20 against 18.',
      ],
      note: 'Answer: [(1, −2), (3, 3)].',
      scene: {
        kind: 'graph',
        headline: 'A ring through the 2nd closest tent',
        nodes,
        edges: edges.filter((edge) => edge.to === 'A' || edge.to === 'D'),
        frames: [
          {
            hint: 'Inside the ring: scores 5 and 18. Outside: 20, 25 and 26.',
            labels: coords,
            nodes: { O: 'current', A: 'done', D: 'done', B: 'dim', C: 'dim', E: 'dim' },
            tags: { A: '18', B: '26', C: '20', D: '5', E: '25' },
            halos: { O: 38.2 },
            edges: [
              { from: 'O', to: 'D', tone: 'green', style: 'bold' },
              { from: 'O', to: 'A', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'answer', value: '(1,-2), (3,3)', tone: 'green' }],
            say: { text: 'the two smallest scores win the warm spots', tone: 'green' },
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
        'distSq is the score by each tent. sort.Slice lines the copy up, smallest score first, and cp[:k] keeps the front k.',
      ],
      note: 'sort.Slice may shuffle tents with equal scores. Here every score is different.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\nfunc distSq(p [2]int) int { return p[0]*p[0] + p[1]*p[1] }\n\nfunc findKClosestToCenter(pairs [][2]int, k int) [][2]int {\n\tcp := append([][2]int(nil), pairs...)\n\tsort.Slice(cp, func(i, j int) bool {\n\t\treturn distSq(cp[i]) < distSq(cp[j])\n\t})\n\tif k > len(cp) {\n\t\tk = len(cp)\n\t}\n\treturn cp[:k]\n}\n',
        notes: [
          {
            match: 'func distSq(p [2]int) int',
            note: 'the score: x·x + y·y, no square root',
            tone: 'purple',
            role: 'setup',
            why: 'The square root never changes which tent is closer, so whole-number scores like 18 and 20 are enough.',
          },
          {
            match: 'cp := append([][2]int(nil), pairs...)',
            note: 'a copy: the given list stays put',
            tone: 'orange',
            role: 'setup',
            why: "Sorting moves tents around; working on a copy keeps the caller's list in its original order.",
          },
          {
            match: 'sort.Slice(cp, func(i, j int) bool',
            note: 'line the tents up by score',
            tone: 'orange',
            role: 'sort',
            why: 'Once sorted, the closest tents are simply the first ones: scores 5, 18, 20, 25, 26.',
          },
          {
            match: 'return distSq(cp[i]) < distSq(cp[j])',
            note: 'smaller score goes first',
            tone: 'orange',
            role: 'compare',
            why: 'Comparing scores, not raw x or y, puts (1, −2) with score 5 at the front.',
          },
          {
            match: 'if k > len(cp)',
            note: 'never more tents than exist',
            tone: 'pink',
            role: 'guard',
            why: 'Asking for 10 warm spots among 5 tents would slice past the end and crash.',
          },
          {
            match: 'k = len(cp)',
            note: 'shrink k to the tent count',
            tone: 'pink',
            role: 'update',
            why: 'Then cp[:k] simply returns every tent.',
          },
          {
            match: 'return cp[:k]',
            note: 'the first k tents: the warm spots',
            tone: 'green',
            role: 'result',
            why: 'With k = 2 that is (1, −2) and (3, 3), scores 5 and 18 — inside the ring.',
          },
        ],
        cost: {
          time: 'one score per tent, then a sort → O(n log n)',
          space: 'the copied list → O(n)',
        },
      },
    },
  ],
};

export default spec;
