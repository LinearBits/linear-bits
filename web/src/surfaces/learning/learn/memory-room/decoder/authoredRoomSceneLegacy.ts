import type { MemoryRoomSceneSpec } from './types';

export const INTERVAL_SCHEDULING = 'memory-scenes/problems/greedy/interval-scheduling.webp';
export const N_QUEENS = 'memory-scenes/problems/backtracking/n-queens.webp';

export const INTERVAL_SCHEDULING_LEGACY_KEY =
  'memory-scenes/problems/greedy/interval-scheduling.6e0a0b024b03.webp';
export const INTERVAL_SCHEDULING_CURRENT_KEY =
  'memory-scenes/problems/greedy/interval-scheduling.679127af5aa3.webp';
export const N_QUEENS_LEGACY_KEY = 'memory-scenes/problems/backtracking/n-queens.49f3ecf3bb8a.webp';
export const N_QUEENS_CURRENT_KEY =
  'memory-scenes/problems/backtracking/n-queens.e21bd160aab0.webp';
export const N_QUEENS_V2_PLATE_KEY =
  'memory-scenes/problems/backtracking/n-queens.4710ae092ee7.webp';

export const authored = (
  spec: Omit<MemoryRoomSceneSpec, 'grammar' | 'verification' | 'status'>,
): MemoryRoomSceneSpec => ({
  ...spec,
  grammar: 'v1.10',
  verification: 'authored',
  status: 'verified',
});

export const LEGACY_AUTHORED_MEMORY_ROOM_SCENES: Readonly<Record<string, MemoryRoomSceneSpec>> = {
  [INTERVAL_SCHEDULING]: authored({
    key: INTERVAL_SCHEDULING,
    assetPath: INTERVAL_SCHEDULING,
    assetKey: INTERVAL_SCHEDULING_LEGACY_KEY,
    title: 'Interval Scheduling',
    roomName: 'Booking office',
    kindLabel: 'Problem room',
    encoding: 'Sort by finish time and keep the next interval whose start clears the last end.',
    route: 'Memory House / Greedy wing / Intervals / Door 2',
    difficulty: 'Medium',
    imageWidth: 1672,
    imageHeight: 941,
    characters: [
      {
        id: 'ben',
        role: 'anchor',
        mode: 'greedy choice',
        action: 'Lifts the band whose finish edge is nearest the brass sun.',
        face: 'working',
      },
      {
        id: 'tya',
        role: 'support',
        mode: 'sorting',
        action: 'Seats the candidate bands in true finish-time order.',
        face: 'reaction',
      },
      {
        id: 'link',
        role: 'support',
        mode: 'interval relink',
        action: 'Waits at the kept track with an open carabiner for the accepted band.',
        face: 'working',
      },
    ],
    facts: [
      {
        id: 'setting',
        slot: 'setting',
        label: 'Booking office',
        value: 'Calendar wall with a shared time rail',
        detail:
          'The brass sun fixes the start of the day; a band’s wall position is its real time.',
      },
      {
        id: 'anchor-ben',
        slot: 'anchor',
        label: 'Greedy anchor',
        value: 'Ben takes the earliest-finishing candidate',
      },
      {
        id: 'support-tya',
        slot: 'support',
        label: 'Sorting support',
        value: 'Tya orders the bands by their finish edges',
      },
      {
        id: 'support-link',
        slot: 'support',
        label: 'Interval support',
        value: 'Link clips accepted bands onto the kept track',
      },
      {
        id: 'data',
        slot: 'data',
        label: 'Meeting data',
        value: 'Six bands occupy true positions on one shared timeline',
        detail: 'One band is held, three overhang its finish and only two start clear beyond it.',
      },
      {
        id: 'rug',
        slot: 'rug',
        label: 'Difficulty rug',
        value: 'Medium · two orange border stripes',
      },
      {
        id: 'oddity',
        slot: 'oddity',
        label: 'Impossible free room',
        value: 'A crowd of empty brass hooks erupts after the chosen finish edge',
        detail: 'Finishing earliest preserves the most room for every later compatible interval.',
      },
      {
        id: 'tone',
        slot: 'tone',
        label: 'Emotional score',
        value: 'Hushed wonder · theatrical',
      },
      {
        id: 'climb',
        slot: 'climb',
        label: 'Complexity climb',
        value: 'O(n log n) · climb picture pending in this legacy plate',
      },
      {
        id: 'locus',
        slot: 'locus',
        label: 'Frozen address',
        value: 'greedy / intervals / door 2',
      },
    ],
    hotspots: [
      {
        id: 'setting-sun',
        label: 'The shared timeline',
        x: 9.5,
        y: 13,
        factId: 'setting',
        detail: 'The brass sun fixes the day’s start and gives every band one true position.',
      },
      {
        id: 'tya-sort',
        label: 'Tya · sorting support',
        x: 24,
        y: 52,
        characterId: 'tya',
        factId: 'support-tya',
        detail: 'Tya has just seated the bands by finish edge.',
      },
      {
        id: 'data-bands',
        label: 'The meeting bands',
        x: 30,
        y: 12,
        factId: 'data',
        detail: 'The bands are the interval data, staged on one wall timeline.',
      },
      {
        id: 'oddity-hooks',
        label: 'Impossible empty hooks',
        x: 46,
        y: 20,
        factId: 'oddity',
        detail: 'The hooks visualize how much future room the earliest finish leaves.',
      },
      {
        id: 'ben-choice',
        label: 'Ben · greedy anchor',
        x: 55,
        y: 44,
        characterId: 'ben',
        factId: 'anchor-ben',
        detail: 'Ben holds the long band that nevertheless finishes first.',
      },
      {
        id: 'link-kept',
        label: 'Link · kept track',
        x: 75,
        y: 45,
        characterId: 'link',
        factId: 'support-link',
        detail: 'Link waits with an open carabiner to accept the chosen band.',
      },
      {
        id: 'rug-medium',
        label: 'Medium rug',
        x: 46,
        y: 84,
        factId: 'rug',
        detail: 'Two border stripes redundantly encode Medium difficulty.',
      },
    ],
    probe: {
      room: 'The wooden booking office with the shared timeline and brass sun medallion.',
      who: 'Ben lifting the earliest-finishing band; Tya sorts and Link waits to clip it.',
      impossible: 'A crowd of empty brass hooks erupts beyond that band’s finish edge.',
      means:
        'Sort by end time; take a band whose start clears the last end; earliest finish leaves the most room.',
    },
  }),
  [N_QUEENS]: authored({
    key: N_QUEENS,
    assetPath: N_QUEENS,
    assetKey: N_QUEENS_LEGACY_KEY,
    title: 'N-Queens',
    roomName: 'Ness · Queen sightline garden',
    kindLabel: 'Problem room',
    encoding: 'Place one queen per row, block her columns and diagonals, then undo a dead choice.',
    route: 'Memory House / Backtracking wing / N-Queens',
    difficulty: 'Hard',
    imageWidth: 1672,
    imageHeight: 941,
    characters: [
      {
        id: 'ness',
        role: 'anchor',
        mode: 'backtracking',
        action: 'Turns the mechanism that tries one queen while preserving the earlier rows.',
        face: 'working',
      },
    ],
    facts: [
      {
        id: 'setting',
        slot: 'setting',
        label: 'Queen sightline garden',
        value: 'A walkable chess workshop arranged in rising rows',
      },
      {
        id: 'anchor-ness',
        slot: 'anchor',
        label: 'Backtracking anchor',
        value: 'Ness advances one candidate queen at a time',
      },
      {
        id: 'data',
        slot: 'data',
        label: 'Candidate rows',
        value: 'One queen is staged on each successive chess platform',
      },
      {
        id: 'oddity',
        slot: 'oddity',
        label: 'Burning sightlines',
        value: 'The active queen throws impossible colored beams across every attacked square',
        detail:
          'Columns and both diagonal families become unavailable before the next row is tried.',
      },
      {
        id: 'climb',
        slot: 'climb',
        label: 'Recursion climb',
        value: 'The staircase of boards descends one decision deeper per row',
      },
      {
        id: 'tone',
        slot: 'tone',
        label: 'Emotional score',
        value: 'Focused discovery under a single garden light',
      },
    ],
    hotspots: [
      {
        id: 'garden-room',
        label: 'Chess workshop',
        x: 43,
        y: 24,
        factId: 'setting',
        detail: 'The outdoor workshop is a stable, walkable room rather than a code diagram.',
      },
      {
        id: 'row-platforms',
        label: 'Candidate rows',
        x: 31,
        y: 46,
        factId: 'data',
        detail: 'Each raised board is one row in the current partial placement.',
      },
      {
        id: 'recursion-stairs',
        label: 'Recursion climb',
        x: 22,
        y: 39,
        factId: 'climb',
        detail: 'The platforms form a physical decision staircase.',
      },
      {
        id: 'ness-mechanism',
        label: 'Ness · backtracking anchor',
        x: 65,
        y: 40,
        characterId: 'ness',
        factId: 'anchor-ness',
        detail: 'Ness works the mechanism that advances and repairs the placement.',
      },
      {
        id: 'queen-sightlines',
        label: 'Impossible sightlines',
        x: 53,
        y: 73,
        factId: 'oddity',
        detail: 'The glowing beams are the attacked columns and diagonals that prune the next row.',
      },
    ],
    probe: {
      room: 'The garden chess workshop with rising row platforms.',
      who: 'Ness, turning the mechanism that tries one queen and repairs a failed placement.',
      impossible: 'A queen burns colored sightlines through every square she attacks.',
      means:
        'Mark the used column and diagonals, recurse to the next row, then unmark when the branch fails.',
    },
  }),
};
