import { requireHashMapProblem } from '../problems/sceneHashMapProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The vault of pigeonholes: one slot per key, a tally written inside it, and a
 * clerk who must look before filing. The counting vault builds one tally and
 * then differs only in how it is read; the selection dock finds a rank without
 * ordering anything; the index ledger keeps a map that is walked rather than
 * counted.
 */

const FREQUENCY_TABLE_MOTIFS = [
  'hash-brown-map',
  'check-before-store',
  'frequency-ledger',
] as const satisfies readonly SceneMotifId[];

const POPULAR_COST_MOTIFS = [
  'hash-brown-map',
  'frequency-ledger',
  'mode-crown',
  'group-answer',
] as const satisfies readonly SceneMotifId[];

const TWEET_WINDOW_MOTIFS = [
  'time-window',
  'hash-brown-map',
  'frequency-ledger',
] as const satisfies readonly SceneMotifId[];

const TOP_K_FREQUENT_MOTIFS = [
  'hash-brown-map',
  'frequency-ledger',
  'count-as-index',
] as const satisfies readonly SceneMotifId[];

const KTH_LARGEST_MOTIFS = [
  'pivot-partition',
  'pivot-marker',
  'discard-one-side',
] as const satisfies readonly SceneMotifId[];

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

/** Slots, tallies and the clerk who looks before filing. */
export const HASH_MAP_SCENE_ENTRIES = [
  {
    problem: requireHashMapProblem('frequency-counts-core'),
    eyebrow: 'One pass, one key',
    method: 'Hash map · one pass, one increment',
    accent: 'amber',
    requiredMotifIds: FREQUENCY_TABLE_MOTIFS,
    samples: [
      {
        id: 'frequency-counts-single-pass',
        title: 'Single Pass',
        trigger: 'One walk, never look back',
        story:
          'The clerk walks the row once, and each hash-brown map lookup passes through the check-then-file gate before a tally mark lands, so the tally board is finished the moment the row ends.',
        art: drawn({
          archetype: 'rail',
          caption: 'walk the row once',
          values: [1, 1, 1, 2, 2, 3],
          cursors: [{ at: 5, label: 'read', tone: 'read' }],
          band: { from: 0, to: 4, label: 'already filed' },
          marks: [0, 1, 2, 3, 4],
          note: 'no second pass',
        }),
        motifIds: FREQUENCY_TABLE_MOTIFS,
      },
      {
        id: 'frequency-counts-fresh-slot',
        title: 'Fresh Slot',
        trigger: 'Key never filed? Read it as zero',
        story:
          'Value three finds no slot in the hash-brown map, so the check-then-file gate reads that absence as zero, opens a fresh pigeonhole, and lands the first tally mark inside it.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'open a fresh slot',
          // Counts after the prefix 1, 1, 1, 2, 2; the new key starts at zero.
          values: [3, 2, 1, 0, 0, 0, 0, 0],
          labels: ['1 · 3', '2 · 2', '3 · 1', '', '', '', '', ''],
          secondary: [3],
          secondaryLabels: ['new key'],
          marks: [2],
          focus: 2,
          band: { label: 'a missing key reads as zero' },
          note: 'counts sum to 6',
        }),
        motifIds: FREQUENCY_TABLE_MOTIFS,
      },
      {
        id: 'frequency-counts-closed-census',
        title: 'Closed Census',
        trigger: 'Pass ends · counts sum to n',
        story:
          'The walk ends with the tally board reading three, two, one: the hash-brown map holds one slot per distinct key, every count arrived through the check-then-file gate, and the marks sum to six.',
        art: drawn({
          archetype: 'tally',
          caption: 'the closed census',
          values: [3, 2, 1],
          labels: ['1', '2', '3'],
          marks: [0, 1, 2],
          note: 'sums to 6',
        }),
        motifIds: FREQUENCY_TABLE_MOTIFS,
      },
    ],
  },
  {
    problem: requireHashMapProblem('prep-hash-maps-find-most-popular-cost-books'),
    eyebrow: 'Crown a cost',
    method: 'Tally board · crown a cost, collect its books',
    accent: 'ice',
    requiredMotifIds: POPULAR_COST_MOTIFS,
    samples: [
      {
        id: 'popular-cost-tally-by-cost',
        title: 'Cost Slots',
        trigger: 'Count costs, not books',
        story:
          'Every book’s cost passes through the hash-brown map, so the tally board — not the book list — decides which slot gets crowned, and the answer will be every book sharing that one crowned cost.',
        art: drawn({
          archetype: 'tally',
          // Six books at $3, $5, $8: two, three and one respectively.
          caption: 'tally by cost',
          values: [2, 3, 1],
          labels: ['$3', '$5', '$8'],
          marks: [1],
          note: '6 books, 3 costs',
        }),
        motifIds: [...POPULAR_COST_MOTIFS, 'check-before-store'],
      },
      {
        id: 'popular-cost-crowned-cost',
        title: 'Crowned Cost',
        trigger: 'Bigger count? Crown that cost',
        story:
          'The crown weighs five dollars against three: the tally board says three books to two, so the crowned slot in the hash-brown map is a cost, and what it answers with is the whole shelf of books at that cost.',
        art: drawn({
          archetype: 'scale',
          caption: 'weigh count against count',
          values: [3, 2],
          labels: ['$5 · 3', '$3 · 2'],
          band: { label: 'the winner is a cost' },
          note: 'mode = $5',
        }),
        motifIds: POPULAR_COST_MOTIFS,
      },
      {
        id: 'popular-cost-books-not-costs',
        title: 'Books Not Costs',
        trigger: 'Emit every book at the winning cost',
        story:
          'With the tally board closed and the crown resting on five dollars, the clerk rereads the original shelf in order, emitting every id whose hash-brown map key matches that cost — the whole group answers, not one book.',
        art: drawn({
          archetype: 'rail',
          caption: 'collect the books',
          values: [5, 3, 5, 8, 3, 5],
          labels: ['b1 $5', 'b2 $3', 'b3 $5', 'b4 $8', 'b5 $3', 'b6 $5'],
          cursors: [{ at: 5, label: 'emit', tone: 'write' }],
          band: { from: 0, to: 5, label: 'input order decides the output' },
          marks: [0, 2, 5],
          note: 'three ids out',
        }),
        motifIds: POPULAR_COST_MOTIFS,
      },
    ],
  },
  {
    problem: requireHashMapProblem('prep-hash-maps-find-top-k-tweet-words-in-last'),
    eyebrow: 'Window before words',
    method: 'Hash map · filter by time, then tally',
    accent: 'amber',
    requiredMotifIds: TWEET_WINDOW_MOTIFS,
    samples: [
      {
        id: 'tweet-window-clock-gate',
        title: 'Clock Gate',
        trigger: 'Outside the window? Never counted',
        story:
          'A tweet older than the clock gate is never admitted, so it never reaches the hash-brown map at all and the tally board counts only the words that passed the gate — nothing ever has to be taken back.',
        art: drawn({
          archetype: 'rail',
          caption: 'filter by the clock',
          // Seven tweets pass the gate: the census on the next plate (map 4, key 2, go 1).
          values: [40, 72, 75, 80, 85, 88, 92, 95],
          labels: ['t 40', 't 72', 't 75', 't 80', 't 85', 't 88', 't 92', 't 95'],
          cursors: [{ at: 0, label: 'expired', tone: 'pivot' }],
          band: { from: 1, to: 7, label: 'now − 30 ≤ t ≤ now' },
          marks: [1, 2, 3, 4, 5, 6, 7],
          hollowMarks: [0],
          note: 'now = 100',
        }),
        motifIds: [...TWEET_WINDOW_MOTIFS, 'check-before-store'],
      },
      {
        id: 'tweet-window-word-slots',
        title: 'Word Slots',
        trigger: 'One tweet, one word, one mark',
        story:
          'The seven tweets the clock gate admitted each carry a single word, each word is filed in the hash-brown map, and the tally board reads map four, key two, go one — the whole census of the window.',
        art: drawn({
          archetype: 'tally',
          caption: 'tally the survivors',
          values: [4, 2, 1],
          labels: ['map', 'key', 'go'],
          marks: [0],
          note: 'window words only',
        }),
        motifIds: TWEET_WINDOW_MOTIFS,
      },
      {
        id: 'tweet-window-top-two',
        title: 'Top Two Out',
        trigger: 'Rank last · take k',
        story:
          'Ranking happens last: the tally board crowns its two tallest slots, go is cut, and the hash-brown map holds nothing the clock gate refused.',
        art: drawn({
          archetype: 'stack',
          caption: 'take the two tallest',
          values: [4, 2, 1],
          // The pile is built in rank order, so map's four goes down first and
          // key's two lands on top of it.
          secondary: [4, 2],
          secondaryLabels: ['top k'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'cut', tone: 'pivot' }],
          note: 'k = 2',
        }),
        motifIds: [...TWEET_WINDOW_MOTIFS, 'mode-crown'],
      },
    ],
  },
  {
    problem: requireHashMapProblem('prep-hash-maps-find-top-k-frequent-elements'),
    eyebrow: 'Count as index',
    method: 'Bucket shelf · index by count, walk down',
    accent: 'ice',
    requiredMotifIds: TOP_K_FREQUENT_MOTIFS,
    samples: [
      {
        id: 'top-k-frequent-six-votes',
        title: 'Six Votes',
        trigger: 'Tally first, rank never',
        story:
          'One pass fills the hash-brown map, so the tally board holds three for one, two for two, one for three — counts that will shortly become door numbers rather than sort keys.',
        art: drawn({
          archetype: 'tally',
          caption: 'six votes, three keys',
          values: [3, 2, 1],
          labels: ['1', '2', '3'],
          marks: [0, 1],
          note: 'n = 6',
        }),
        motifIds: [...TOP_K_FREQUENT_MOTIFS, 'check-before-store'],
      },
      {
        id: 'top-k-frequent-door-numbers',
        title: 'Door Numbers',
        trigger: 'Count c? File it in bucket c',
        story:
          'Each tally board count becomes the number on a door, so value one files itself behind door three; six votes mean no count can exceed six, so seven count-numbered doors always suffice.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the count is the door',
          // buckets[c] holds the values counted c times: b1 → 3, b2 → 2, b3 → 1.
          values: [0, 3, 2, 1, 0, 0, 0],
          labels: ['b0', 'b1 · 3', 'b2 · 2', 'b3 · 1', 'b4', 'b5', 'b6'],
          secondary: [1],
          secondaryLabels: ['value 1'],
          marks: [3],
          focus: 3,
          band: { label: 'no count can exceed n' },
          note: '7 slots for n = 6',
        }),
        motifIds: TOP_K_FREQUENT_MOTIFS,
      },
      {
        id: 'top-k-frequent-stop-at-two',
        title: 'Stop At Two',
        trigger: 'k collected? Stop walking',
        story:
          'Walking the count-numbered doors downward empties door three, then door two, and the collected list already holds two names, so the tally board and hash-brown map are never consulted again.',
        art: drawn({
          archetype: 'rail',
          caption: 'walk down, stop at k',
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['', '3', '2', '1', '', '', ''],
          cursors: [{ at: 2, label: 'walk', tone: 'right' }],
          band: { from: 2, to: 6, label: 'swept from the top' },
          marks: [2, 3],
          hollowMarks: [0, 4, 5, 6],
          note: 'k = 2 · done',
        }),
        motifIds: TOP_K_FREQUENT_MOTIFS,
      },
    ],
  },
  {
    problem: requireHashMapProblem('prep-hash-maps-find-kth-largest'),
    eyebrow: 'Rank without sorting',
    method: 'Quickselect · partition toward seat n − k',
    accent: 'amber',
    requiredMotifIds: KTH_LARGEST_MOTIFS,
    samples: [
      {
        id: 'kth-largest-seat-four',
        title: 'Seat Four',
        trigger: 'k-th largest sits at index n − k',
        story:
          'Seven values and k of three name one seat, index four, so the pivot prism sorts smaller left, larger right and plants a pivot flag — and whichever half the seat is not in gets sealed away, never examined again.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the seat, not the order',
          values: [7, 2, 9, 4, 8, 3, 5],
          cursors: [
            { at: 0, label: 'lo', tone: 'left' },
            { at: 6, label: 'hi', tone: 'right' },
          ],
          band: { from: 0, to: 6, label: 'seat four decides' },
          marks: [4],
          note: 'k = 3 → seat 4',
        }),
        motifIds: KTH_LARGEST_MOTIFS,
      },
      {
        id: 'kth-largest-pivot-lands',
        title: 'Pivot Lands',
        trigger: 'Pivot below the seat? Go right',
        story:
          'The pivot prism sends everything below five left and everything above it right, planting the pivot flag at index three, so that whole left half is sealed and never examined again.',
        art: drawn({
          archetype: 'rail',
          // After partitioning [7,2,9,4,8,3,5] about its last element 5: it lands at index 3.
          caption: 'the pivot lands',
          values: [2, 4, 3, 5, 8, 9, 7],
          cursors: [
            { at: 3, label: 'p = 3', tone: 'pivot' },
            { at: 4, label: 'seat 4', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'all ≤ 5' },
          marks: [3],
          note: 'p < 4 → go right',
        }),
        motifIds: KTH_LARGEST_MOTIFS,
      },
      {
        id: 'kth-largest-one-side-kept',
        title: 'One Side Kept',
        trigger: 'The other side is never read again',
        story:
          'Only three values remain in play — the sealed left half is never examined again — and the next pivot prism plants its pivot flag among them until one lands on seat four.',
        art: drawn({
          archetype: 'window',
          motion: 'inward',
          caption: 'keep one side only',
          values: [2, 4, 3, 5, 8, 9, 7],
          cursors: [
            { at: 4, label: 'lo', tone: 'left' },
            { at: 6, label: 'hi', tone: 'right' },
          ],
          band: { from: 4, to: 6, label: 'still in play' },
          marks: [4],
          note: 'left side never reread',
        }),
        motifIds: KTH_LARGEST_MOTIFS,
      },
    ],
  },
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
