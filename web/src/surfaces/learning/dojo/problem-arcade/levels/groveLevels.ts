import {
  simulateCanonical,
  type GroveLevel,
  type GroveOp,
} from '@/surfaces/learning/dojo/games/trie/engine/grove';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'Plant a word',
  'Shared beginnings',
  'Only a prefix',
  'The missing edge',
  'The whole grove',
];

const MECHANICS = [
  'Letters live on edges: inserting grows a node only where the path does not exist yet.',
  'Words that start alike share their edges, so the second one costs almost nothing.',
  'Reaching a node is not finding a word — only the end-of-word flag says yes.',
  'A search dies at the first missing edge, without touching the rest of the dictionary.',
  'Every op costs the length of its word, never the size of the word list.',
];

/** Calibrated against the authored Prefix Grove ladder (8, 9, 6, 7, 13 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 10 },
  { min: 7, max: 12 },
  { min: 5, max: 10 },
  { min: 6, max: 11 },
  { min: 10, max: 18 },
];

const STEMS = ['ca', 'do', 'ba', 'ma', 'pi', 'ro', 'su', 'te'];
const TAILS = ['t', 'r', 'p', 'n', 'll', 'sk', 'de', 'ge'];

function word(rng: ArcadeRng): string {
  return `${rng.pick(STEMS)}${rng.pick(TAILS)}`;
}

/** One prefix-tree ladder — this problem's own little dictionary. */
export function buildGroveArcadeLevels(spec: ProblemArcadeSpec): GroveLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|grove`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<GroveLevel>(() => {
      const stem = rng.pick(STEMS);
      const family = [`${stem}${rng.pick(TAILS)}`, `${stem}${rng.pick(TAILS)}`];
      const seed = index === 0 ? [] : [...new Set(family)];
      const ops: GroveOp[] = [];
      if (index === 0) {
        ops.push({ kind: 'insert', word: family[0]! }, { kind: 'insert', word: family[1]! });
      } else if (index === 1) {
        ops.push(
          { kind: 'insert', word: `${stem}${rng.pick(TAILS)}` },
          { kind: 'search', word: seed[0]! },
        );
      } else if (index === 2) {
        // The stem is a real path but was never marked a word: search says no,
        // startsWith says yes.
        ops.push({ kind: 'search', word: stem }, { kind: 'startsWith', word: stem });
      } else if (index === 3) {
        ops.push(
          { kind: 'search', word: `${rng.pick(STEMS)}${rng.pick(TAILS)}` },
          { kind: 'search', word: seed[0]! },
        );
      } else {
        ops.push(
          { kind: 'insert', word: word(rng) },
          { kind: 'search', word: seed[0]! },
          { kind: 'search', word: word(rng) },
          { kind: 'startsWith', word: stem },
        );
      }
      const draft: GroveLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Run ${ops.length} ops over the grove — one letter, one edge.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        seed,
        ops: ops.slice(0, 4 + step),
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A generated op the canonical walk cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
