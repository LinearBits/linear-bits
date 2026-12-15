import type { SceneMotifId } from '../sceneMotifs';
import { drawn, requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const BUBBLE_MOTIFS = [
  'adjacent-swap',
  'sorted-suffix',
  'pointer-penguins',
] as const satisfies readonly SceneMotifId[];

const SELECTION_MOTIFS = [
  'scan-for-min',
  'running-best',
  'sorted-prefix',
] as const satisfies readonly SceneMotifId[];

const INSERTION_MOTIFS = [
  'lifted-key',
  'shift-larger',
  'sorted-prefix',
] as const satisfies readonly SceneMotifId[];

const MERGE_SORT_MOTIFS = [
  'doubling-runs',
  'zip-merge',
  'sorted-rails',
] as const satisfies readonly SceneMotifId[];

const QUICK_SORT_MOTIFS = [
  'pivot-partition',
  'pivot-marker',
  'write-boundary',
] as const satisfies readonly SceneMotifId[];

const HEAP_SORT_MOTIFS = [
  'heap-dome',
  'extract-max',
  'sift-repair',
  'sorted-suffix',
] as const satisfies readonly SceneMotifId[];

/** The six sorting-observatory domes, drawn from their own traced data. */
export const SORTING_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('bubble-sort'),
    eyebrow: 'Adjacent swaps only',
    method: 'Adjacent pairs · swap and shrink the pass',
    accent: 'amber',
    requiredMotifIds: BUBBLE_MOTIFS,
    samples: [
      {
        id: 'bubble-heavier-steps-right',
        title: 'The Heavier One Steps Right',
        trigger: 'Neighbors out of order? Trade',
        story:
          'Penguins straddle neighbors: out of order → heavier steps right. One full pass seals the night’s heaviest star at the end — that sealed suffix is the invariant.',
        art: drawn({
          archetype: 'skyline',
          caption: 'neighbors trade places',
          values: [3, 5, 4, 8, 2, 9],
          cursors: [
            { at: 1, label: 'j', tone: 'left' },
            { at: 2, label: 'j+1', tone: 'read' },
          ],
          marks: [1, 2],
          band: { from: 5, to: 5, label: 'sealed' },
          note: 'largest lands last',
        }),
        motifIds: BUBBLE_MOTIFS,
      },
      {
        id: 'bubble-silent-pass',
        title: 'Silent Pass',
        trigger: 'A silent pass means stop',
        story:
          'A pass with zero trades rings the silent bell — array sorted, stop. The swapped flag is the early-exit optimization in the solution.',
        art: drawn({
          archetype: 'rail',
          caption: 'silent pass, stop',
          values: [2, 3, 4, 5, 8, 9],
          cursors: [
            { at: 2, label: 'j', tone: 'left' },
            { at: 3, label: 'j+1', tone: 'read' },
          ],
          band: { from: 0, to: 5, label: 'nothing to trade' },
          note: 'no swaps this pass',
        }),
        motifIds: [...BUBBLE_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'bubble-shrinking-lap',
        title: 'Shrinking Lap',
        trigger: 'Each pass, one shorter lap',
        story:
          'Each lap is one star shorter. Do not recheck the sealed right end — after i laps the inner loop stops at j < n − 1 − i.',
        art: drawn({
          archetype: 'window',
          motion: 'static',
          caption: 'shrinking pass window',
          values: [3, 4, 5, 2, 8, 9],
          cursors: [
            { at: 0, label: 'j', tone: 'left' },
            { at: 3, label: 'end', tone: 'right' },
          ],
          marks: [4, 5],
          band: { from: 0, to: 3, label: 'still unsorted' },
          note: 'tail is final',
        }),
        motifIds: BUBBLE_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('selection-sort'),
    eyebrow: 'One swap per pass',
    method: 'Suffix scan · swap the minimum forward',
    accent: 'ice',
    requiredMotifIds: SELECTION_MOTIFS,
    samples: [
      {
        id: 'selection-whole-sky-first',
        title: 'The Whole Sky First',
        trigger: 'Scan it all before you swap',
        story:
          'Astronomer sweeps every unsorted star for the dimmest, holding one best-so-far lantern. Only after the whole sky is scanned does a swap happen — select, then place.',
        art: drawn({
          archetype: 'skyline',
          caption: 'telescope scans the rest',
          values: [1, 2, 9, 4, 7, 6, 3],
          cursors: [
            { at: 2, label: 'i', tone: 'write' },
            { at: 3, label: 'min', tone: 'pivot' },
            { at: 5, label: 'scan', tone: 'read' },
          ],
          marks: [0, 1],
          note: 'min so far = 4',
        }),
        motifIds: [...SELECTION_MOTIFS, 'read-scout'],
      },
      {
        id: 'selection-sealing-swap',
        title: 'Sealing Swap',
        trigger: 'One swap seals the next slot',
        story:
          'Swap the found minimum into seat i. That seat is sealed forever. Selection sort does at most one write-swap per outer step.',
        art: drawn({
          archetype: 'rail',
          caption: 'swap the minimum in',
          values: [1, 2, 9, 4, 7, 6, 3],
          cursors: [
            { at: 2, label: 'i', tone: 'write' },
            { at: 6, label: 'min', tone: 'pivot' },
          ],
          marks: [2, 6],
          band: { from: 0, to: 1, label: 'sealed' },
          note: 'swap 9 and 3',
        }),
        motifIds: [...SELECTION_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'selection-sealed-head',
        title: 'Sealed Head',
        trigger: 'Sealed left is final, not just tidy',
        story:
          'Left dome fills with sealed smallest stars in order. The algorithm’s outer index i is the boundary between sealed head and wild sky.',
        art: drawn({
          archetype: 'sweep',
          caption: 'sealed head, open tail',
          values: [1, 2, 3, 4, 7, 6, 9],
          cursors: [
            { at: 4, label: 'i', tone: 'write' },
            { at: 5, label: 'min', tone: 'pivot' },
            { at: 6, label: 'scan', tone: 'read' },
          ],
          marks: [0, 1, 2, 3],
          band: { from: 0, to: 3, label: 'sealed' },
          note: 'min so far = 6',
        }),
        motifIds: [...SELECTION_MOTIFS, 'pointer-penguins', 'read-scout'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('insertion-sort'),
    eyebrow: 'Nearly sorted, few shifts',
    method: 'Sorted prefix · shift larger, drop key',
    accent: 'amber',
    requiredMotifIds: INSERTION_MOTIFS,
    samples: [
      {
        id: 'insertion-key-leaves-shelf',
        title: 'The Key Leaves the Shelf',
        trigger: 'Lift the star, hold the key',
        story:
          'Lift star i into hand (key). The hollow slot is where shifts will pour. Holding the key off-array (key = nums[i]) comes before the shift loop starts.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'key star lifted out',
          values: [2, 5, 6, 8, 0, 9],
          labels: ['2', '5', '6', '8', '', '9'],
          secondary: [6],
          secondaryLabels: ['key'],
          marks: [0, 1, 2, 3],
          band: { label: 'sorted hand, gap at 4' },
          note: 'key 6 in hand',
        }),
        motifIds: INSERTION_MOTIFS,
      },
      {
        id: 'insertion-sliding-gap',
        title: 'Sliding Gap',
        trigger: 'Shift only strictly larger',
        story:
          'While the left neighbor is brighter than the key, it slides into the hollow and the hollow moves left. Those assignments are the shift loop — no swaps needed.',
        art: drawn({
          archetype: 'rail',
          caption: 'larger stars slide right',
          values: [2, 5, 6, 0, 8, 9],
          labels: ['2', '5', '6', '', '8', '9'],
          cursors: [
            { at: 2, label: 'j', tone: 'right' },
            { at: 3, label: 'gap', tone: 'write', step: 0 },
          ],
          marks: [4],
          hollowMarks: [3],
          note: '6 = 6, no shift',
        }),
        motifIds: [...INSERTION_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'insertion-gap-drop',
        title: 'Gap Drop',
        trigger: 'Drop the key in the gap',
        story:
          'Hollow stops beside a star not greater than the key. Drop the key in. Prefix [0, i] is sorted again — the invariant restored.',
        art: drawn({
          archetype: 'window',
          motion: 'static',
          caption: 'key drops into gap',
          values: [2, 5, 6, 6, 8, 9],
          cursors: [{ at: 5, label: 'next', tone: 'read' }],
          marks: [3],
          band: { from: 0, to: 4, label: 'sorted hand' },
          note: 'tie keeps its order',
        }),
        motifIds: [...INSERTION_MOTIFS, 'sorted-rails'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('merge-sort'),
    eyebrow: 'Stable, predictable sort',
    method: 'Bottom-up runs · zip neighbors, double the width',
    accent: 'ice',
    requiredMotifIds: MERGE_SORT_MOTIFS,
    samples: [
      {
        id: 'merge-sort-halved-to-singles',
        title: 'Halved to Single Stars',
        trigger: 'Split until one star is left',
        story:
          'Twin mirrors keep cutting the deck in half until every beam holds one star. Size-1 runs are sorted by definition — the base case.',
        art: drawn({
          archetype: 'tree',
          caption: 'split to single stars',
          values: [8, 3, 5, 1, 9, 3],
          secondaryLabels: ['8 3 5', '1 9 3'],
          band: { label: 'the star deck' },
          note: 'two 3s in the deck',
        }),
        motifIds: MERGE_SORT_MOTIFS,
      },
      {
        id: 'merge-sort-smaller-front-wins',
        title: 'The Smaller Front Wins',
        trigger: 'Equal fronts? Take the left',
        story:
          'Two sorted beams feed a zipper. Whichever front star is smaller advances into the output. That compare-and-take is the merge loop.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'zip the smaller front',
          values: [1, 3, 5, 8],
          secondary: [3, 9],
          cursors: [
            { at: 1, label: 'i', tone: 'left' },
            { at: 0, label: 'j', tone: 'left', lane: 'bottom' },
          ],
          marks: [1],
          secondaryMarks: [0],
          note: 'tie: take the left',
        }),
        motifIds: [...MERGE_SORT_MOTIFS, 'smaller-advances', 'pointer-penguins'],
      },
      {
        id: 'merge-sort-filling-beam',
        title: 'Filling Beam',
        trigger: 'Empty lane? Pour the tail in',
        story:
          'When one beam empties, pour the other beam’s remainder straight into the output. The leftover copy finishes the merge.',
        art: drawn({
          archetype: 'rail',
          caption: 'merged beam fills up',
          values: [1, 3, 3, 0, 0, 0],
          labels: ['1', '3', '3', '', '', ''],
          cursors: [{ at: 3, label: 'out', tone: 'write' }],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 5],
          band: { from: 3, to: 5, label: 'still to zip' },
          note: '5 and 8 win, then pour the 9',
        }),
        motifIds: [...MERGE_SORT_MOTIFS, 'write-boundary'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('quick-sort'),
    eyebrow: 'Fast average, in place',
    method: 'Pivot partition · recurse both sides',
    accent: 'amber',
    requiredMotifIds: QUICK_SORT_MOTIFS,
    samples: [
      {
        id: 'quick-sort-scout-line',
        title: 'Scout Line',
        trigger: 'Smaller star? Behind the line',
        story:
          'Pivot flag at the far end. Scout tests each star; smaller than pivot → swap behind the chalk line and advance the line. Partition is that chalk walk.',
        art: drawn({
          archetype: 'rail',
          caption: 'partition around pivot',
          values: [2, 4, 9, 7, 8, 3, 6],
          cursors: [
            { at: 2, label: 'i', tone: 'write' },
            { at: 4, label: 'j', tone: 'read' },
            { at: 6, label: 'pivot', tone: 'pivot' },
          ],
          marks: [0, 1],
          band: { from: 0, to: 1, label: '< pivot' },
          note: 'pivot 6 waits at end',
        }),
        motifIds: [...QUICK_SORT_MOTIFS, 'read-scout'],
      },
      {
        id: 'quick-sort-pivot-landing',
        title: 'Pivot Landing',
        trigger: 'Pivot swaps into its final slot',
        story:
          'After the scout finishes, swap the pivot flag into the chalk boundary. That seat is done forever — never touched by later recursion.',
        art: drawn({
          archetype: 'skyline',
          caption: 'pivot lands for good',
          values: [2, 4, 3, 7, 8, 9, 6],
          cursors: [
            { at: 3, label: 'i', tone: 'write' },
            { at: 6, label: 'pivot', tone: 'pivot' },
          ],
          marks: [0, 1, 2],
          note: 'index 3 is final',
        }),
        motifIds: QUICK_SORT_MOTIFS,
      },
      {
        id: 'quick-sort-lopsided-split',
        title: 'Lopsided Split',
        trigger: 'Already sorted? Worst case',
        story:
          'Recurse on seats left of the pivot and seats right. A lopsided split is still correct, just deeper — average O(n log n), worst O(n²) when pivots are extreme.',
        art: drawn({
          archetype: 'skyline',
          caption: 'sorted input, worst split',
          values: [1, 2, 3, 4, 5, 6],
          cursors: [
            { at: 0, label: 'lo', tone: 'left' },
            { at: 5, label: 'i', tone: 'write' },
            { at: 5, label: 'pivot', tone: 'pivot' },
          ],
          marks: [5],
          band: { from: 0, to: 4, label: 'all five stay left' },
          bandFit: 'enclose',
          note: 'right side empty',
        }),
        motifIds: [...QUICK_SORT_MOTIFS, 'sorted-rails'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('heap-sort'),
    eyebrow: 'Worst-case guarantee',
    method: 'Max-heap · extract, shrink, sift down',
    accent: 'ice',
    requiredMotifIds: HEAP_SORT_MOTIFS,
    samples: [
      {
        id: 'heap-sort-building-dome',
        title: 'Raising the Dome',
        trigger: 'Dim parent? Sink it down',
        story:
          'Start at the last parent star and walk backward, sifting each dim parent down until every subtree obeys the max-heap dome. Build-heap is the first phase.',
        art: drawn({
          archetype: 'heap',
          caption: 'a dim root sinks',
          values: [3, 9, 8, 7, 6, 2, 5],
          cursors: [{ at: 0, label: 'sink', tone: 'pivot' }],
          marks: [0, 1],
          band: { label: 'tail still empty' },
          note: '3 swaps with 9',
        }),
        motifIds: HEAP_SORT_MOTIFS,
      },
      {
        id: 'heap-sort-stand-in-sinks',
        title: 'The Stand-In Sinks',
        trigger: 'Extract max, then sift down',
        story:
          'Swap brightest root to the sealed tail. The stand-in at the root may be dim — sift it down by swapping with the brighter child until the dome holds again.',
        art: drawn({
          archetype: 'heap',
          caption: 'sift the root down',
          values: [5, 7, 8, 3, 6, 2],
          secondary: [9],
          cursors: [{ at: 0, label: 'sift', tone: 'pivot' }],
          marks: [0, 2],
          band: { label: 'sorted tail' },
          note: '5 sinks below 8',
        }),
        motifIds: HEAP_SORT_MOTIFS,
      },
      {
        id: 'heap-sort-shrinking-row',
        title: 'Shrinking Row',
        trigger: 'Heap shrinks, tail grows left',
        story:
          'Each extract grows the sorted right suffix by one. Heap size −− each round until one star remains — that shrink loop is the sort.',
        art: drawn({
          archetype: 'rail',
          caption: 'heap shrinks, tail grows',
          values: [8, 7, 5, 3, 6, 2, 9],
          cursors: [
            { at: 0, label: 'root', tone: 'pivot' },
            { at: 5, label: 'end', tone: 'right' },
          ],
          marks: [6],
          band: { from: 0, to: 5, label: 'active heap' },
          note: '9 parked at the end',
        }),
        motifIds: HEAP_SORT_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
