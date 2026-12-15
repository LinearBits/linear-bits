export const SCENE_ARCHETYPES = [
  'rail',
  'twin-lanes',
  'cubbies',
  'window',
  'skyline',
  'crane',
  'stack',
  'ring',
  'scale',
  'tally',
  'sweep',
  'tree',
  'heap',
  // Dynamic programming
  'grid',
  'loom',
  'ladder',
  'capacity',
  'interval',
  'modes',
  // Graphs
  'graph',
  'islands',
  'layers',
  'forest',
  // Linear and linked structures
  'chain',
  'queue',
  'binary-tree',
  'trie',
] as const;

export type SceneArchetypeId = (typeof SCENE_ARCHETYPES)[number];

/** Props every archetype renderer takes; `markerId` names the shared arrowhead. */
export type SceneRendererProps = { spec: SceneArtSpec; markerId: string };

export type SceneCursorTone = 'left' | 'right' | 'write' | 'read' | 'pivot';

export type SceneCursor = {
  /** Index into the lane the cursor sits under. */
  at: number;
  label: string;
  tone: SceneCursorTone;
  lane?: 'top' | 'bottom';
  /** Overrides the travel direction implied by the tone (both window walls travel right). */
  step?: -1 | 0 | 1;
};

export type SceneArtSpec = {
  archetype: SceneArchetypeId;
  /** Two to five words drawn into the artwork itself. */
  caption: string;
  values: readonly number[];
  labels?: readonly string[];
  secondary?: readonly number[];
  secondaryLabels?: readonly string[];
  cursors?: readonly SceneCursor[];
  /**
   * A highlighted region and/or its caption. Archetypes that draw a range need
   * `from`/`to` (`ring` may wrap, so `from` is allowed past `to` there); the ones
   * that only print the caption take `label` alone — see SCENE_ARCHETYPE_FIELDS.
   */
  band?: { from?: number; to?: number; label?: string };
  marks?: readonly number[];
  secondaryMarks?: readonly number[];
  /** Primary-lane indices drawn as empty slots (packed-out zeros, spare capacity). */
  hollowMarks?: readonly number[];
  water?: { from: number; to: number; level: number };
  /** `window` only: does the frame slide right, squeeze inward, or hold still? */
  motion?: 'slide' | 'inward' | 'static';
  /** `skyline` only: a band is a rectangle under its lowest bar unless it encloses the group. */
  bandFit?: 'rectangle' | 'enclose';
  /**
   * `sweep` only: the label of a second, right-to-left pass (a suffix pass, a
   * backward fill, a reversed range). One-way scans leave it unset.
   */
  returnSweep?: string;
  /** `modes` only: neighbouring modes can also step back, so draw return arrows. */
  twoWay?: boolean;
  /** `cubbies` only: the one cell the held item points at, when `marks` is a run. */
  focus?: number;
  /** Row width for the row-major archetypes (`grid`, `loom`, `islands`). */
  columns?: number;
  note?: string;
};

/** Which optional SceneArtSpec fields each archetype actually draws. */
export const SCENE_ARCHETYPE_FIELDS = {
  rail: ['labels', 'marks', 'hollowMarks', 'cursors', 'bandRange', 'bandLabel'],
  'twin-lanes': [
    'labels',
    'secondary',
    'secondaryLabels',
    'marks',
    'secondaryMarks',
    'cursors',
    'bandRange',
  ],
  cubbies: ['labels', 'marks', 'focus', 'secondary', 'secondaryLabels', 'cursors', 'bandLabel'],
  window: ['labels', 'marks', 'cursors', 'motion', 'bandRange', 'bandLabel'],
  skyline: ['labels', 'marks', 'cursors', 'water', 'bandFit', 'bandRange', 'bandLabel'],
  crane: [
    'labels',
    'secondary',
    'secondaryLabels',
    'marks',
    'secondaryMarks',
    'hollowMarks',
    'cursors',
  ],
  stack: ['marks', 'secondary', 'secondaryLabels', 'cursors'],
  ring: ['labels', 'marks', 'cursors', 'bandRange', 'bandLabel'],
  scale: ['labels', 'bandLabel'],
  tally: ['labels', 'marks', 'bandRange'],
  sweep: ['labels', 'marks', 'hollowMarks', 'cursors', 'returnSweep', 'bandRange', 'bandLabel'],
  tree: ['labels', 'marks', 'secondaryLabels', 'bandLabel'],
  heap: ['labels', 'marks', 'secondary', 'secondaryLabels', 'cursors', 'bandLabel'],
  grid: ['labels', 'marks', 'secondaryMarks', 'focus', 'columns', 'bandLabel'],
  loom: ['labels', 'secondaryLabels', 'marks', 'secondaryMarks', 'focus', 'columns', 'bandLabel'],
  ladder: ['labels', 'marks', 'secondaryMarks', 'focus', 'cursors', 'bandLabel'],
  capacity: ['labels', 'secondary', 'secondaryLabels', 'marks', 'focus', 'bandLabel'],
  interval: ['labels', 'marks', 'focus', 'cursors', 'bandRange', 'bandLabel'],
  modes: ['labels', 'secondaryLabels', 'marks', 'focus', 'twoWay', 'bandLabel'],
  graph: ['labels', 'marks', 'secondary', 'secondaryMarks', 'cursors', 'focus', 'bandLabel'],
  islands: ['labels', 'marks', 'secondaryMarks', 'focus', 'columns', 'bandLabel'],
  layers: ['labels', 'marks', 'secondary', 'secondaryLabels', 'focus', 'bandLabel'],
  forest: ['labels', 'marks', 'secondary', 'secondaryLabels', 'focus', 'bandLabel'],
  chain: ['labels', 'marks', 'secondaryMarks', 'focus', 'cursors', 'bandLabel'],
  queue: ['labels', 'marks', 'focus', 'cursors', 'bandRange', 'bandLabel'],
  'binary-tree': ['labels', 'marks', 'secondary', 'focus', 'cursors', 'bandLabel'],
  trie: ['labels', 'marks', 'secondary', 'secondaryLabels', 'focus', 'bandLabel'],
} as const satisfies Record<SceneArchetypeId, readonly string[]>;
