import type { AlgorithmMemoryFamilyId } from './memoryHubTypes';

export type AlgorithmMemoryPhase = 'spot' | 'predict' | 'reveal';

export type SceneProps = {
  revealed: boolean;
};

export type SceneMeta = {
  key: string;
  cue: string;
  reveal: string;
};

export type ScratchTarget = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  label: string;
};

export const INK = '#111418';
export const PAPER = '#fffef9';
export const SOFT = '#f1f0e9';

export const ALGORITHM_MEMORY_SCENE_META = {
  backtracking: {
    key: 'mouse-maze-undo',
    cue: 'A caped mouse reaches a choice fork with two uncertain tunnels.',
    reveal: 'The dead tunnel is crossed out and the mouse rewinds to take the surviving branch.',
  },
  graphs: {
    key: 'raccoon-signal-network',
    cue: 'A raccoon messenger faces a network of unvisited relay towers.',
    reveal: 'A frontier wave visits each tower once and leaves a bold route to the destination.',
  },
  'binary-search': {
    key: 'owl-halving-library',
    cue: 'An owl librarian watches a full ordered shelf and marks its middle drawer.',
    reveal: 'Discarded halves fade away until one target drawer remains.',
  },
  greedy: {
    key: 'fox-clock-market',
    cue: 'A fox sees several overlapping clocks and must make one local choice.',
    reveal: 'The earliest-finishing clocks form a complete schedule while overlaps are rejected.',
  },
  'sliding-window': {
    key: 'snail-window-carriage',
    cue: 'A snail conductor surrounds a long run of tiles with a movable carriage.',
    reveal: 'The right edge grows, then the left edge shrinks until the carriage is valid.',
  },
  sorting: {
    key: 'penguin-swap-parade',
    cue: 'A penguin marshal finds one inverted pair in a scrambled parade.',
    reveal: 'The pair swaps and the parade snaps into increasing order.',
  },
  intervals: {
    key: 'giraffe-ticket-merge',
    cue: 'A giraffe stationmaster finds train tickets whose time bands overlap.',
    reveal: 'Touching bands fuse into one continuous ticket while the separate trip stays apart.',
  },
  'prefix-sum': {
    key: 'beaver-ledger-bridge',
    cue: 'A beaver records each new crate total in a running ledger.',
    reveal: 'Two ledger posts are subtracted to expose the sum of the crates between them.',
  },
  math: {
    key: 'rabbit-power-ladder',
    cue: 'A rabbit magician faces a huge exponent and an impossibly tall multiplication stack.',
    reveal: 'Repeated squaring turns the exponent into a short binary power ladder.',
  },
  'streams-io': {
    key: 'otter-one-bucket-stream',
    cue: 'An otter receives an endless river of records with nowhere to store the whole stream.',
    reveal: 'One bounded bucket is processed and released before the next record arrives.',
  },
} as const satisfies Record<AlgorithmMemoryFamilyId, SceneMeta>;

export const ALGORITHM_MEMORY_SCRATCH_TARGETS = {
  backtracking: {
    cx: 197,
    cy: 115,
    rx: 31,
    ry: 35,
    label: 'the choice fork',
  },
  graphs: {
    cx: 286,
    cy: 116,
    rx: 34,
    ry: 35,
    label: 'the frontier node and its edges',
  },
  'binary-search': {
    cx: 352,
    cy: 112,
    rx: 64,
    ry: 55,
    label: 'the middle drawer and surviving half',
  },
  greedy: {
    cx: 172,
    cy: 105,
    rx: 42,
    ry: 45,
    label: 'the earliest-finishing clock',
  },
  'sliding-window': {
    cx: 334,
    cy: 123,
    rx: 185,
    ry: 45,
    label: 'the left and right window boundaries',
  },
  sorting: {
    cx: 230,
    cy: 116,
    rx: 71,
    ry: 72,
    label: 'the inverted pair',
  },
  intervals: {
    cx: 292,
    cy: 107,
    rx: 43,
    ry: 49,
    label: 'the overlap seam',
  },
  'prefix-sum': {
    cx: 299,
    cy: 124,
    rx: 119,
    ry: 55,
    label: 'the two prefix endpoints',
  },
  math: {
    cx: 316,
    cy: 106,
    rx: 67,
    ry: 65,
    label: 'the selected power nodes',
  },
  'streams-io': {
    cx: 315,
    cy: 124,
    rx: 45,
    ry: 49,
    label: 'the active record and bounded buffer',
  },
} as const satisfies Record<AlgorithmMemoryFamilyId, ScratchTarget>;
