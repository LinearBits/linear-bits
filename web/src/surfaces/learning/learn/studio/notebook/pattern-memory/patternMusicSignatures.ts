/**
 * Compact learner-facing projection of the algorithm-pattern music signatures.
 * Full prompts and render contracts remain in catalog/designed;
 * this committed projection keeps Learn standalone at build and runtime.
 *
 * Playback never shipped. The pattern-memory dialog no longer renders this
 * metadata — keep the table for authoring and tests, not as a learner surface.
 */
import type { PatternMemorySceneId } from './patternMemoryScenes';

export type PatternMusicSignature = Readonly<{
  bpm: number;
  meter: string;
  tonic: string;
  mode: string;
  bars: 4;
  motif: string;
  leadTimbre: string;
  semanticCue: string;
  status: 'designed';
}>;

const define = (
  bpm: number,
  meter: string,
  tonic: string,
  mode: string,
  motif: string,
  leadTimbre: string,
  semanticCue: string,
): PatternMusicSignature => ({
  bpm,
  meter,
  tonic,
  mode,
  bars: 4,
  motif,
  leadTimbre,
  semanticCue,
  status: 'designed',
});

export const PATTERN_MUSIC_SIGNATURES = {
  'pattern-two-pointers': define(
    104,
    '4/4',
    'D',
    'Dorian',
    '1/e 8/e 2/e 7/e 3/e 6/e 4/e 5/e',
    'Two stereo marimbas',
    'two ends converge',
  ),
  'pattern-sliding-window': define(
    112,
    '4/4',
    'E',
    'Mixolydian',
    '1/q 2/s 3/s 5/e 2/e 3/e 5/e 6/e',
    'Glass mallet and soft shaker',
    'a fixed frame moves forward',
  ),
  'pattern-prefix-sum': define(
    96,
    '4/4',
    'C',
    'Ionian',
    '1/dq 1/s 2/s 1/s 2/s 3/e 5/e 6/e',
    'Vibraphone and coin-like tick',
    'accumulate and store each running total',
  ),
  'pattern-hash-map': define(
    118,
    '4/4',
    'F',
    'Aeolian',
    '1/e 5/q 3/s 1/s 2/e 6/e 5/e 1/e',
    'Woodblock and muted bass pluck',
    'a key gets an immediate compartment answer',
  ),
  'pattern-sorting': define(
    120,
    '4/4',
    'G',
    'Ionian',
    '4/s 1/s 6/s 2/s 7/e 3/e 5/q 8/q',
    'Xylophone and brushed snare',
    'scrambled values become ordered structure',
  ),
  'pattern-binary-search': define(
    92,
    '4/4',
    'B',
    'Phrygian',
    '1/q 8/q 5/e 3/e 4/s 5/s 4/s 1/s',
    'Pizzicato strings and dry click',
    'halve the search toward the midpoint',
  ),
  'pattern-monotonic-stack': define(
    108,
    '4/4',
    'A',
    'Aeolian',
    '1/e 2/e 3/q 4/s 3/s 2/e 4/e 5/e',
    'Kalimba and rim click',
    'stack upward, pop, then resume',
  ),
  'pattern-intervals': define(
    86,
    '4/4',
    'E',
    'Ionian',
    '1/s 3/e 5/s 2/e 4/s 6/e 5/s 1/dq',
    'Felt piano and warm strings',
    'overlaps fuse into one span',
  ),
  'pattern-heap-top-k': define(
    124,
    '4/4',
    'C',
    'Dorian',
    '1/s 5/s 3/e 7/e 2/q 6/s 4/s 8/q',
    'Muted marimba and small trophy bell',
    'a ranked shelf retains only the best K candidates',
  ),
  'pattern-cycle-detection': define(
    120,
    '6/8',
    'F',
    'Mixolydian',
    '1/q 5/e 2/s 3/s 4/s 5/s 6/s 8/s',
    'Handpan and claves',
    'slow and fast walkers meet on a closed loop',
  ),
  'pattern-linked-list-reversal': define(
    100,
    '4/4',
    'D',
    'Harmonic Minor',
    '1/e 2/s 3/s 5/q 5/e 3/s 2/s 1/q',
    'Nylon guitar and dry reverse-pluck accent',
    'each saved next link lets the chain reverse safely',
  ),
  'pattern-trie': define(
    90,
    '3/4',
    'G',
    'Lydian',
    '1/q 2/e 3/s 5/s 6/s 5/s 7/s 5/s',
    'Harp and breathy clarinet',
    'shared prefix drawers branch to marked word endings',
  ),
  'pattern-bit-manipulation': define(
    128,
    '4/4',
    'C-sharp',
    'Aeolian',
    '8/e 1/e 8/e 8/e 1/e 1/e 8/e 1/e',
    'Soft pulse synth and switch click',
    'eight switches encode and shift one binary state',
  ),
  'pattern-bfs': define(
    102,
    '4/4',
    'B-flat',
    'Ionian',
    '1/q 2/s 3/s 5/e 2/e 4/e 6/e 8/e',
    'Marimba then pizzicato then soft horn',
    'Gigabyte expands the frontier in concentric breadth levels',
  ),
  'pattern-dfs': define(
    98,
    '4/4',
    'E',
    'Aeolian',
    '1/dq 3/s 5/s 8/s 7/s 5/e 3/e 1/e',
    'Cello pizzicato and wood flute',
    'Badger follows one branch deeply and then retraces',
  ),
  'pattern-2-coloring': define(
    116,
    '7/8',
    'A',
    'Lydian',
    '1/q 3/e 5/e 2/e 6/s 4/s 7/s 8/s',
    'Marimba, clav, bell, and pizzicato rotation',
    'adjacent graph nodes never share a color and a clash is invalid',
  ),
  'pattern-topological-sort': define(
    110,
    '4/4',
    'D',
    'Ionian',
    '1/e 3/q 2/s 5/s 4/e 6/e 7/e 8/e',
    'Domino woodblocks and piano',
    'Each note enters only after its prerequisite click sounds.',
  ),
  'pattern-union-find': define(
    94,
    '4/4',
    'G',
    'Aeolian',
    '1/s 3/e 6/s 2/e 7/s 5/e 4/s 1/dq',
    'Left/right plucked strings and bass clarinet',
    'Separate stereo motifs collapse onto one shared root bass.',
  ),
  'pattern-mst': define(
    100,
    '5/4',
    'C',
    'Mixolydian',
    '1/q 2/q 3/e 5/e 4/e 6/e 7/e 8/e',
    'Prepared piano and soft string harmonics',
    'Lightest safe links enter until one consonant network spans all voices without a cycle flourish.',
  ),
  'pattern-dijkstra': define(
    106,
    '4/4',
    'F-sharp',
    'Dorian',
    '1/e 2/e 5/q 3/s 6/s 4/e 7/e 8/e',
    'Muted piano and ticking mallet',
    'The lowest-cost pulse is chosen first and neighbours brighten outward in settled order.',
  ),
  'pattern-greedy': define(
    132,
    '4/4',
    'A',
    'Mixolydian',
    '5/dq 3/s 6/s 4/s 7/s 5/e 8/e 1/e',
    'Muted trumpet and short mallet',
    'Each best-valid-now choice gets an immediate bright accent with no undo.',
  ),
  'pattern-backtracking': define(
    108,
    '3/4',
    'C',
    'Aeolian',
    '1/e 2/e 3/e 4/e 3/s 2/s 5/s 6/s',
    'Pizzicato strings and bassoon',
    'Advance four steps, retract two, then try a clearly different branch.',
  ),
  'pattern-dp': define(
    88,
    '4/4',
    'E-flat',
    'Ionian',
    '1/q 3/q 5/e 1/e 3/s 5/s 6/s 8/s',
    'Celesta and warm pad',
    'A cached 1-3-5 cell repeats unchanged then gets reused to build the answer.',
  ),
  'pattern-divide-and-conquer': define(
    96,
    '4/4',
    'B',
    'Aeolian',
    '1/s 5/s 2/s 6/s 3/e 7/e 5/q 8/q',
    'Twin felt pianos and cello',
    'Odd and even notes split to left and right, solve independently, then reunite on the high tonic.',
  ),
  'pattern-directed-cycle-detection': define(
    112,
    '5/4',
    'F',
    'Aeolian',
    '1/e 2/e b3/e 5/e 4/q b6/e 2/e #4/q',
    'Taut pizzicato violin and glass warning pulse',
    'The phrase walks an active path, returns to degree 2 as a back edge, and flashes the tritone warning before tonic resolution; it stays distinct from the fast and slow pointer orbit.',
  ),
} satisfies Readonly<Record<PatternMemorySceneId, PatternMusicSignature>>;

export function getPatternMusicSignature(id: PatternMemorySceneId): PatternMusicSignature {
  return PATTERN_MUSIC_SIGNATURES[id];
}
