import {
  hashOf,
  simulateCanonical,
  type BucketLevel,
  type BucketOp,
} from '@/surfaces/learning/dojo/games/hash-map/engine/buckets';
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
  'Mod and drop',
  'Collisions chain',
  'Absent key',
  'Load factor bites',
  'The busy table',
];

const MECHANICS = [
  'h(key) = key mod m gives every key one address, computed rather than searched.',
  'Two keys with the same remainder share a bucket; chaining appends instead of losing one.',
  'A miss costs one chain walk — the hash already ruled out every other bucket.',
  'Load factor n/m is the walk length: let it grow and lookups turn into list scans.',
  'Hash first, walk second — and if the walk is long, resize the table, not the algorithm.',
];

/** Calibrated against the authored Bucket Brigade ladder (4, 5, 7, 9, 11 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 6 },
  { min: 4, max: 8 },
  { min: 5, max: 10 },
  { min: 7, max: 13 },
  { min: 9, max: 16 },
];

function keysFor(rng: ArcadeRng, count: number, buckets: number, crowded: boolean): number[] {
  return Array.from({ length: count }, () =>
    // A crowded level draws multiples of m, so every key piles into few buckets.
    crowded ? rng.int(1, 6) * buckets + rng.int(0, 1) : rng.int(2, 40),
  );
}

/** One hash-table ladder — this problem's own keys, buckets and op log. */
export function buildBucketArcadeLevels(spec: ProblemArcadeSpec): BucketLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|buckets`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const buckets = index === 3 ? 3 : Math.min(8, 4 + Math.floor(index / 2) + step);
    return pickArcadeLevel<BucketLevel>(() => {
      const crowded = index === 3;
      const seed = index === 0 ? [] : keysFor(rng, 3 + index, buckets, crowded);
      const ops: BucketOp[] = [];
      const opCount = index === 0 ? 4 : 3 + Math.floor(index / 2);
      for (let count = 0; count < opCount; count += 1) {
        const wantsLookup = index >= 1 && (index === 2 || count % 2 === 1);
        if (wantsLookup && seed.length) {
          // Level 3 is the miss drill; elsewhere look up a key that is really there.
          const key =
            index === 2 && count === 0 ? rng.int(41, 80) : seed[rng.int(0, seed.length - 1)]!;
          ops.push({ kind: 'lookup', key });
        } else {
          ops.push({ kind: 'insert', key: keysFor(rng, 1, buckets, crowded)[0]! });
        }
      }
      const draft: BucketLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Work ${ops.length} ops over ${buckets} buckets — hash first, then walk.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        buckets,
        seed,
        ops,
        par: ops.length * 3,
      };
      const run = simulateCanonical(draft);
      // Every key must still hash into the bucket it sits in — the board's contract.
      for (let bucket = 0; bucket < buckets; bucket += 1) {
        for (const key of run.state.chains[bucket]!) {
          if (hashOf(draft, key) !== bucket) return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
      }
      return { ...draft, par: run.actions };
    }, PAR_WINDOWS[index]!);
  });
}
