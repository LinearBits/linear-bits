import { requireHashMapProblem } from '../problems/sceneHashMapProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const K_CLOSEST_MOTIFS = [
  'bounded-heap',
  'heap-dome',
  'root-crate',
] as const satisfies readonly SceneMotifId[];

const CAP_SEARCH_MOTIFS = [
  'answer-domain',
  'monotone-measure',
  'discard-one-side',
] as const satisfies readonly SceneMotifId[];

const POPULATION_YEAR_MOTIFS = [
  'hash-brown-map',
  'delta-ledger',
  'prefix-sweep',
] as const satisfies readonly SceneMotifId[];

const SORT_PAIRS_MOTIFS = [
  'hash-brown-map',
  'chain-head',
  'value-as-door',
] as const satisfies readonly SceneMotifId[];

export const HASH_MAP_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireHashMapProblem('prep-hash-maps-find-k-closest-to-center'),
    eyebrow: 'Keep k, evict worst',
    method: 'Bounded max-heap · keep k, evict the worst',
    accent: 'ice',
    requiredMotifIds: K_CLOSEST_MOTIFS,
    samples: [
      {
        id: 'k-closest-squares-only',
        title: 'Squares Only',
        trigger: 'Rank by x² + y² · no square root',
        story:
          'Every point scores x squared plus y squared, no square root taken, and those scores fill a heap dome where each parent outranks its children — capped at three, so its root crate is always the worst point still kept.',
        art: drawn({
          archetype: 'skyline',
          caption: 'squared distance ranks',
          values: [2, 9, 4, 8, 26],
          labels: ['(1,1)', '(3,0)', '(0,2)', '(2,2)', '(5,1)'],
          marks: [0, 2, 3],
          note: 'no square roots',
        }),
        motifIds: K_CLOSEST_MOTIFS,
      },
      {
        id: 'k-closest-root-evicted',
        title: 'Root Evicted',
        trigger: 'Beats the root? Replace the worst',
        story:
          'Score eight arrives fourth at a full k-sized dome and beats its root crate, nine, so nine is evicted and eight takes the root, the new worst of the kept three.',
        art: drawn({
          archetype: 'heap',
          caption: 'the worst root leaves',
          // Scores arrive 2, 9, 4, 8; the dome is full at k = 3, 8 < 9, so the root 9
          // is replaced and 8 becomes the root of the kept three.
          values: [8, 2, 4],
          labels: ['8', '2', '4'],
          secondary: [9],
          secondaryLabels: ['9 out'],
          marks: [0],
          cursors: [{ at: 0, label: 'new root', tone: 'pivot' }],
          band: { label: 'evicted for 8' },
          note: '8 < 9 → replace',
        }),
        motifIds: K_CLOSEST_MOTIFS,
      },
      {
        id: 'k-closest-refused-arrival',
        title: 'Refused Arrival',
        trigger: 'Loses to the root? Refuse it',
        story:
          'Score twenty-six loses to the root crate holding eight, so the k-sized dome refuses it at the door: nothing is evicted, and the dome still keeps two, four, eight.',
        art: drawn({
          archetype: 'stack',
          caption: 'far point refused',
          values: [2, 4, 8],
          secondary: [2, 4, 8],
          secondaryLabels: ['kept three'],
          marks: [2],
          cursors: [{ at: 2, label: 'root 8', tone: 'pivot' }],
          note: '26 > 8',
        }),
        motifIds: K_CLOSEST_MOTIFS,
      },
    ],
  },
  {
    problem: requireHashMapProblem('prep-hash-maps-find-x-to-make-array-sum-to-k'),
    eyebrow: 'Search the answer',
    method: 'Binary search · monotone capped sum',
    accent: 'amber',
    requiredMotifIds: CAP_SEARCH_MOTIFS,
    samples: [
      {
        id: 'cap-x-clipped-bars',
        title: 'Clipped Bars',
        trigger: 'Raise the cap, watch the sum',
        story:
          'A cap of five clips nine and six, so the sum reads fifteen; the search runs over the dial of candidate caps rather than over the bars, and that sum rises with every notch the dial turns.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the cap clips tall bars',
          values: [3, 9, 6, 2],
          water: { from: 0, to: 3, level: 5 },
          marks: [1, 2],
          note: 'Σ min = 15',
        }),
        motifIds: CAP_SEARCH_MOTIFS,
      },
      {
        id: 'cap-x-never-falls',
        title: 'Never Falls',
        trigger: 'Monotone means binary search',
        story:
          'Capped sums four, eight, eleven, thirteen, fifteen, seventeen climb without ever dipping, so this rising line lets one candidate on the dial prove which half of the answer range can be sealed off.',
        art: drawn({
          archetype: 'tally',
          // cappedSum(x) = Σ min(a[i], x) over [3, 9, 6, 2], for x = 1 … 6.
          caption: 'the sum only climbs',
          values: [4, 8, 11, 13, 15, 17],
          labels: ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'],
          marks: [4],
          band: { from: 0, to: 5 },
          note: 'target 14',
        }),
        motifIds: CAP_SEARCH_MOTIFS,
      },
      {
        id: 'cap-x-halve-the-dial',
        title: 'Halve The Dial',
        trigger: 'Reaches the target? Lower the top',
        story:
          'On the dial of caps from two to nine, the first probe, cap five, fell short of sixteen with fifteen and sealed off two through five; now the middle candidate, cap seven, reaches eighteen, so every cap above it is sealed off unexamined.',
        art: drawn({
          archetype: 'rail',
          // Caps min(a) … max(a) for [3, 9, 6, 2], target 16: probe 5 → 15 failed, probe 7 → 18.
          caption: 'halve the value range',
          values: [2, 3, 4, 5, 6, 7, 8, 9],
          cursors: [
            { at: 4, label: 'lo', tone: 'left' },
            { at: 5, label: 'mid', tone: 'pivot' },
            { at: 7, label: 'hi', tone: 'right' },
          ],
          band: { from: 4, to: 7, label: 'x still lives here' },
          marks: [5],
          hollowMarks: [0, 1, 2, 3],
          note: 'cap 7 reaches 18 ≥ 16',
        }),
        motifIds: CAP_SEARCH_MOTIFS,
      },
    ],
  },
  {
    problem: requireHashMapProblem('prep-hash-maps-find-year-with-most-population'),
    eyebrow: 'Births minus deaths',
    method: 'Delta ledger · ascending prefix sweep',
    accent: 'ice',
    requiredMotifIds: POPULATION_YEAR_MOTIFS,
    samples: [
      {
        id: 'population-year-two-marks',
        title: 'Two Marks',
        trigger: '+1 at birth, −1 the year after',
        story:
          'Each life writes plus one into the hash-brown map at its birth year and minus one the year after death, so every slot holds a net change rather than a head count — numbers the eastbound sweep will later add up.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'net change per year',
          // Lives (1990,1995), (1992,1997), (1993,1993), (1996,1997) collapse to
          // +1 at 90, 92, 93; −1 at 94; 0 at 96; −2 at 98.
          values: [1, 1, 1, -1, 0, -2, 0, 0],
          labels: ['90 +1', '92 +1', '93 +1', '94 −1', '96 0', '98 −2', '', ''],
          secondary: [1993],
          secondaryLabels: ['born 93'],
          marks: [2],
          focus: 2,
          band: { label: 'minus one the year after death' },
          note: 'not a head count',
        }),
        motifIds: POPULATION_YEAR_MOTIFS,
      },
      {
        id: 'population-year-peak-year',
        title: 'Peak Year',
        trigger: 'Sweep ascending, keep the peak',
        story:
          'Running ascending, the eastbound sweep adds the hash-brown map’s plus-ones and minus-ones into one, one, two, three, two, two, two, two, and the best-so-far lantern stops on ninety-three.',
        art: drawn({
          archetype: 'skyline',
          caption: 'living people by year',
          values: [1, 1, 2, 3, 2, 2, 2, 2],
          labels: ['90', '91', '92', '93', '94', '95', '96', '97'],
          cursors: [{ at: 3, label: 'peak 3', tone: 'write' }],
          band: { from: 3, to: 3, label: 'earliest peak wins' },
          marks: [3],
          note: 'peak 3 in 93',
        }),
        motifIds: [...POPULATION_YEAR_MOTIFS, 'running-best'],
      },
      {
        id: 'population-year-off-by-one',
        title: 'Off By One',
        trigger: 'Minus at death? Peak undercounts',
        story:
          'Subtracting at the death year instead of the year after puts the wrong net change in that hash-brown map slot, so the eastbound sweep reads two where it should read three and the best-so-far lantern crowns the wrong year.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'death year still counts',
          // Top: the correct sweep. Bottom: −1 at death, which loses 1993 entirely.
          values: [1, 1, 2, 3, 2, 2, 2, 2],
          labels: ['1', '1', '2', '3', '2', '2', '2', '2'],
          secondary: [1, 1, 2, 2, 2, 1, 2, 0],
          secondaryLabels: ['1', '1', '2', '2', '2', '1', '2', '0'],
          marks: [3],
          secondaryMarks: [3],
          cursors: [{ at: 3, label: '1993', tone: 'pivot' }],
          note: 'wrong peak = 2',
        }),
        motifIds: [...POPULATION_YEAR_MOTIFS, 'running-best'],
      },
    ],
  },
  {
    problem: requireHashMapProblem('prep-hash-maps-sort-pairs'),
    eyebrow: 'Follow the arrows',
    method: 'Successor map · find the head, then walk',
    accent: 'amber',
    requiredMotifIds: SORT_PAIRS_MOTIFS,
    samples: [
      {
        id: 'sort-pairs-unpointed-key',
        title: 'Unpointed Key',
        trigger: 'Head is the key nobody points to',
        story:
          'Every pair files a numbered door in the hash-brown map, each key pointing at exactly one destination, so the single slot no door points to — one — is the head.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the key nobody points to',
          // next: 1→4, 4→2, 2→5, 5→3. Destinations are 4, 2, 5, 3; only 1 is absent.
          values: [4, 2, 5, 3, 0, 0],
          labels: ['1 → 4', '4 → 2', '2 → 5', '5 → 3', '', ''],
          secondary: [1],
          secondaryLabels: ['head'],
          marks: [0],
          focus: 0,
          band: { label: '1 is in no destination' },
          note: 'dests 4 2 5 3',
        }),
        motifIds: SORT_PAIRS_MOTIFS,
      },
      {
        id: 'sort-pairs-door-to-door',
        title: 'Door To Door',
        trigger: 'Follow next until it runs out',
        story:
          'From that unpointed head the walk opens each numbered door in turn — one, four, two — since every key in the hash-brown map points at exactly one successor.',
        art: drawn({
          archetype: 'chain',
          caption: 'follow next from the head',
          values: [1, 4, 2, 5, 3],
          marks: [0, 1],
          focus: 2,
          cursors: [{ at: 2, label: 'cur', tone: 'read' }],
          band: { label: 'next[4] = 2' },
          note: 'no branch, no loop',
        }),
        motifIds: SORT_PAIRS_MOTIFS,
      },
      {
        id: 'sort-pairs-no-head-here',
        title: 'No Head Here',
        trigger: 'No head at all? It is a cycle',
        story:
          'Here every key in the hash-brown map is somebody’s destination, so there is no unpointed slot to start from and following the numbered doors would circle forever — detect the cycle instead of walking it.',
        art: drawn({
          archetype: 'ring',
          caption: 'a cycle has no head',
          values: [1, 4, 2, 5, 3],
          cursors: [{ at: 0, label: 'no head', tone: 'pivot' }],
          band: { from: 4, to: 0, label: 'every key is a target' },
          marks: [0, 1, 2, 3, 4],
          note: 'detect, do not walk',
        }),
        motifIds: [...SORT_PAIRS_MOTIFS, 'cycle-loop'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
