import type { SceneMotifId } from '../sceneMotifs';
import { drawn, requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const MERGE_MOTIFS = [
  'pointer-penguins',
  'sorted-rails',
  'rear-write-crane',
  'spare-capacity',
  'largest-first',
  'protected-unread',
] as const satisfies readonly SceneMotifId[];

const MOVE_ZEROES_MOTIFS = [
  'read-scout',
  'write-boundary',
  'zero-tail',
] as const satisfies readonly SceneMotifId[];

const DEDUPE_MOTIFS = [
  'sorted-rails',
  'read-scout',
  'write-boundary',
  'distinct-prefix',
] as const satisfies readonly SceneMotifId[];

const REVERSE_MOTIFS = [
  'pointer-penguins',
  'mirror-swap',
  'closing-frame',
] as const satisfies readonly SceneMotifId[];

const ROTATE_MOTIFS = [
  'triple-flip',
  'wrap-seam',
  'mirror-swap',
] as const satisfies readonly SceneMotifId[];

const NEXT_PERMUTATION_MOTIFS = [
  'descending-tail',
  'ascent-pivot',
  'successor-swap',
] as const satisfies readonly SceneMotifId[];

/** The in-place workshop: crates, cranes, mirror gloves and the turntable. */
export const IN_PLACE_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('prep-arrays-merge-two-sorted-arrays'),
    eyebrow: 'Sorted in-place merge',
    method: 'Three pointers · fill from the back',
    accent: 'amber',
    requiredMotifIds: MERGE_MOTIFS,
    samples: [],
  },

  {
    problem: requireMemoryProblem('prep-arrays-move-all-zeros-to-end'),
    eyebrow: 'Stable, in place',
    method: 'Read + write cursors · pack forward, fill zeros',
    accent: 'ice',
    requiredMotifIds: MOVE_ZEROES_MOTIFS,
    samples: [
      {
        id: 'move-zeroes-conveyor',
        title: 'Zero-Crate Conveyor',
        trigger: 'Solid crate? Write it forward',
        story:
          'Scout lantern (read) walks every crate. Solid crate → chalk write line claims it and steps forward. Hollow zero is skipped by write. When the belt ends, every seat past write is painted zero. That pack-then-fill is the solution.',
        art: drawn({
          archetype: 'rail',
          caption: 'pack solid crates',
          values: [3, 5, 2, 0, 0, 7, 0, 4],
          cursors: [
            { at: 3, label: 'write', tone: 'write' },
            { at: 5, label: 'read', tone: 'read' },
          ],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 6],
          note: 'zeros drift right',
        }),
        motifIds: MOVE_ZEROES_MOTIFS,
      },
      {
        id: 'move-zeroes-crane-drop',
        title: 'Forward-Packing Crane',
        trigger: 'Crane drops it on the write line',
        story:
          'The crane claw only closes on solid crates and only then inches the write chalk ahead. Zeros never earn a write step — relative order of solids is preserved because write only grows on keeps.',
        art: drawn({
          archetype: 'crane',
          caption: 'crane packs forward',
          values: [3, 5, 2, 0, 0, 0, 0, 0],
          labels: ['3', '5', '2', '', '', '', '', ''],
          secondary: [3, 5, 2, 0, 0, 7, 0, 4],
          secondaryMarks: [5],
          cursors: [
            { at: 3, label: 'write', tone: 'write' },
            { at: 5, label: 'read', tone: 'read' },
          ],
          note: 'tail waits for the fill',
        }),
        motifIds: [...MOVE_ZEROES_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'move-zeroes-tail-yard',
        title: 'Zero Tail Yard',
        trigger: 'Same eight seats, zeros last',
        story:
          'After packing, the yard past the chalk line still holds stale crates (7 · 0 · 4). The solution’s last loop does not hunt zeros during the scan — it paints that tail zero once at the end.',
        art: drawn({
          archetype: 'sweep',
          caption: 'zeros settle last',
          values: [3, 5, 2, 7, 4, 0, 0, 0],
          cursors: [
            { at: 5, label: 'write', tone: 'write' },
            { at: 7, label: 'read', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 7, label: 'nothing leaves the belt' },
          marks: [0, 1, 2, 3, 4],
          hollowMarks: [5, 6, 7],
          note: 'length stays 8',
        }),
        motifIds: [...MOVE_ZEROES_MOTIFS, 'pointer-penguins'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-remove-duplicates-in-place'),
    eyebrow: 'Sorted with repeats',
    method: 'Sorted scan · write only on change',
    accent: 'amber',
    requiredMotifIds: DEDUPE_MOTIFS,
    samples: [
      {
        id: 'dedupe-stamp-desk',
        title: 'Stamp Desk Scan',
        trigger: 'Label changed? Stamp and step',
        story:
          'Sorted labels. First crate is already stamped (write starts at 1). Scout compares each new label to the last stamp; only a change gets a new stamp and advances write. The stamp count is the answer length.',
        art: drawn({
          archetype: 'rail',
          caption: 'stamp on change',
          values: [1, 2, 2, 2, 2, 3, 4, 4],
          cursors: [
            { at: 2, label: 'write', tone: 'write' },
            { at: 5, label: 'read', tone: 'read' },
          ],
          band: { from: 0, to: 1, label: 'stamped unique' },
          marks: [5],
          note: 'copies get skipped',
        }),
        motifIds: [...DEDUPE_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'dedupe-kept-prefix',
        title: 'Junk Past the Line',
        trigger: 'Past the returned length? Not output',
        story:
          'Everything at or past write is “junk room.” Repeats never cross the chalk. The solution does not delete in place with shifts — it only copies distinct values forward and reports write.',
        art: drawn({
          archetype: 'rail',
          caption: 'only the prefix counts',
          values: [1, 2, 3, 4, 2, 3, 4, 4],
          cursors: [
            { at: 4, label: 'write', tone: 'write', step: 0 },
            { at: 7, label: 'read', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 3, label: 'returned prefix' },
          marks: [0, 1, 2, 3],
          hollowMarks: [4, 5, 6, 7],
          note: 'return 4',
        }),
        motifIds: [...DEDUPE_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'dedupe-copy-skip',
        title: 'Duplicate Skip Shelf',
        trigger: 'Same as last kept? Skip it',
        story:
          'The stamped run already reads 1 2 3 4, so the last kept label is 4. Read reaches the final crate, another 4: it matches the last kept label → skip, nothing is written. Skipping equals keeps every label single.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'copy gets skipped',
          values: [1, 2, 3, 4, 2, 3, 4, 4],
          secondary: [4],
          secondaryLabels: ['last kept'],
          marks: [7],
          band: { label: 'stamped run: 1 2 3 4' },
          note: 'read sees a copy',
        }),
        motifIds: DEDUPE_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-reverse-array'),
    eyebrow: 'Ends move inward',
    method: 'Two pointers · mirror-swap inward',
    accent: 'ice',
    requiredMotifIds: REVERSE_MOTIFS,
    samples: [
      {
        id: 'reverse-end-gloves',
        title: 'End-Swap Gloves',
        trigger: 'Trade the ends, then step in',
        story:
          'Mirror gloves clap the two end seats, trade crates, then both pointer penguins step one seat inward. Repeat until hands meet. Swap-then-step is the entire reverse.',
        art: drawn({
          archetype: 'rail',
          caption: 'swap the ends',
          values: [7, 1, 4, 9, 2, 6, 3],
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 6, label: 'right', tone: 'right' },
          ],
          band: { from: 0, to: 6, label: 'nothing final yet' },
          marks: [0, 6],
          note: 'ends become final',
        }),
        motifIds: REVERSE_MOTIFS,
      },
      {
        id: 'reverse-mirror-map',
        title: 'Mirror Seat Map',
        trigger: 'Every crate mirrors across the center',
        story:
          'The floor map draws a mirror line down the middle. Each swap realizes i ↔ n−1−i. When left meets or crosses right, every mirror pair is done — no extra array.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'mirror the bench',
          values: [7, 1, 4, 9, 2, 6, 3],
          secondary: [3, 6, 2, 9, 4, 1, 7],
          marks: [0, 1, 2],
          secondaryMarks: [6, 5, 4],
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 3, label: 'center', tone: 'pivot' },
            { at: 6, label: 'right', tone: 'right' },
          ],
          note: 'center stays put',
        }),
        motifIds: REVERSE_MOTIFS,
      },
      {
        id: 'reverse-closing-frame',
        title: 'Closing Frame',
        trigger: 'Only the middle is unfinished',
        story:
          'The frame shrinks one seat per side each swap. Odd length leaves the middle crate untouched — the meeting stop condition is the solution’s loop guard.',
        art: drawn({
          archetype: 'window',
          motion: 'inward',
          caption: 'close the frame',
          values: [3, 6, 4, 9, 2, 1, 7],
          cursors: [
            { at: 2, label: 'left', tone: 'left' },
            { at: 4, label: 'right', tone: 'right' },
          ],
          band: { from: 2, to: 4, label: 'still open' },
          marks: [2, 4],
          note: 'outside is final',
        }),
        motifIds: REVERSE_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-rotate-array'),
    eyebrow: 'Right shift by k',
    method: 'Three reversals · all, head, tail',
    accent: 'amber',
    requiredMotifIds: ROTATE_MOTIFS,
    samples: [
      {
        id: 'rotate-wrap-seam',
        title: 'Wrap-Seam Turntable',
        trigger: 'k past the end? Fold it with k %= n',
        story:
          'Seven seats, rotate by 10 → fold to 3 with k %= n. Crew flips the whole turntable, then flips the first 3 seats, then flips the rest. Those three reversals are the rotate solution.',
        art: drawn({
          archetype: 'ring',
          caption: 'k mod n first',
          values: [1, 2, 3, 4, 5, 6, 7],
          cursors: [{ at: 4, label: 'seam', tone: 'pivot' }],
          band: { from: 4, to: 0, label: 'wrap' },
          marks: [4, 5, 6],
          note: 'k = 10 → 3',
        }),
        motifIds: [...ROTATE_MOTIFS, 'pivot-marker'],
      },
      {
        id: 'rotate-head-flip',
        title: 'Head Block Flip',
        trigger: 'Whole flipped? Now flip the head',
        story:
          'Full reverse put the new head block upside-down at the front. Flipping just [0, k) stands that block upright — step two of the algorithm.',
        art: drawn({
          archetype: 'rail',
          caption: 'flip the head',
          values: [7, 6, 5, 4, 3, 2, 1],
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 2, label: 'right', tone: 'right' },
          ],
          band: { from: 0, to: 2, label: 'head of k' },
          marks: [0, 2],
          note: 'k = 3 after mod',
        }),
        motifIds: [...ROTATE_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'rotate-tail-flip',
        title: 'Tail Block Flip',
        trigger: 'Head done, flip the tail block',
        story:
          'The remaining suffix is still reversed from the first flip. One last reverse on [k, n) restores its order. No extra buffer — only reversals.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'reversed',
          caption: 'flip the tail',
          values: [5, 6, 7, 4, 3, 2, 1],
          cursors: [
            { at: 3, label: 'left', tone: 'left' },
            { at: 6, label: 'right', tone: 'right' },
          ],
          band: { from: 3, to: 6, label: 'tail flip' },
          marks: [3, 4, 5, 6],
          note: 'head already done',
        }),
        motifIds: [...ROTATE_MOTIFS, 'pointer-penguins', 'inward-squeeze'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-next-permutation'),
    eyebrow: 'Next larger arrangement',
    method: 'Pivot scan · successor swap · reverse',
    accent: 'ice',
    requiredMotifIds: NEXT_PERMUTATION_MOTIFS,
    samples: [
      {
        id: 'next-perm-downhill-tail',
        title: 'Downhill Tail Scan',
        trigger: 'Find the first rise from the right',
        story:
          'Scan right→left down a descending tail. Plant a rising flag on the first crate that breaks the fall — that seat is the pivot. No ascent means the array is the last permutation (full reverse next).',
        art: drawn({
          archetype: 'rail',
          caption: 'first rise, right side',
          values: [2, 4, 7, 6, 5, 3, 1],
          cursors: [
            { at: 6, label: 'scan', tone: 'right' },
            { at: 1, label: 'pivot', tone: 'pivot' },
          ],
          band: { from: 2, to: 6, label: 'downhill tail' },
          marks: [1],
          note: 'scan right to left',
        }),
        motifIds: NEXT_PERMUTATION_MOTIFS,
      },
      {
        id: 'next-perm-successor-swap',
        title: 'Successor Staircase',
        trigger: 'Swap in the smallest larger crate',
        story:
          'From the right end of the descending tail, pick the smallest crate still taller than the pivot and swap. That successor swap is the minimal increase at the pivot seat.',
        art: drawn({
          archetype: 'skyline',
          caption: 'raise the pivot',
          values: [2, 4, 7, 6, 5, 3, 1],
          cursors: [
            { at: 1, label: 'pivot', tone: 'pivot' },
            { at: 4, label: 'next', tone: 'right' },
          ],
          marks: [1, 4],
          note: 'rightmost bigger',
        }),
        motifIds: [...NEXT_PERMUTATION_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'next-perm-no-pivot-wrap',
        title: 'No Pivot, Full Wrap',
        trigger: 'No rise anywhere? Flip the whole bench',
        story:
          'Fully descending sequence: no pivot. Reverse the entire shelf to the smallest order — the algorithm’s “wrap to first permutation” branch.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'reversed',
          caption: 'flip the whole tail',
          values: [7, 6, 5, 4, 3, 2, 1],
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 6, label: 'right', tone: 'right' },
          ],
          band: { from: 0, to: 6, label: 'the tail is everything' },
          marks: [0, 6],
          note: 'wraps to ascending',
        }),
        motifIds: [...NEXT_PERMUTATION_MOTIFS, 'mirror-swap', 'inward-squeeze'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
