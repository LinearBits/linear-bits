import {
  simulateCanonical,
  type PlantLevel,
  type PlantMode,
} from '@/surfaces/learning/dojo/games/tree-build/engine/plant';
import { countLabel } from '@/lib/utils/plural';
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

/**
 * Which source a problem rebuilds from is its algorithm, so it is chosen by
 * the problem itself — first by id, then by a full verbatim phrase, never by a
 * lone word. The router (`problemArcadeEngines.ts`) matches on pattern, recipe
 * and title, and a plant needle may live in any of them, so the phrase pass
 * here reads every authored line the spec carries rather than the next-move
 * line alone.
 */
const MODE_BY_PLUGIN: Record<string, PlantMode> = {
  'prep-trees-convert-sorted-array-to-bst': 'array',
  'prep-trees-convert-sorted-linked-list-to-bst': 'list',
  'prep-trees-serialize-and-deserialize-binary-tree': 'stream',
};

const MODE_BY_PHRASE: readonly [RegExp, PlantMode][] = [
  [/mid divide bst/, 'array'],
  [/inorder simulation/, 'list'],
  [/preorder dfs with a shared index counter/, 'stream'],
];

export function plantModeFor(spec: ProblemArcadeSpec): PlantMode {
  const byId = MODE_BY_PLUGIN[spec.pluginId];
  if (byId) return byId;
  const haystack =
    `${spec.pattern} ${spec.statement} ${spec.invariant} ${spec.nextMove} ${spec.title}`.toLowerCase();
  for (const [phrase, mode] of MODE_BY_PHRASE) if (phrase.test(haystack)) return mode;
  // Every problem routed to this kind today is named above; the sorted array is
  // the family's plain case, so an unrecognised one still gets a coherent drill.
  return 'array';
}

const TITLES: Record<PlantMode, readonly string[]> = {
  array: [
    'Middle first',
    'Halves of halves',
    'Balanced by construction',
    'The stack unwinds',
    'Whole array, no waste',
  ],
  list: [
    'Count, not index',
    'Left, head, right',
    'Heads in order',
    'Empty before head',
    'The whole list',
  ],
  stream: [
    'Read one token',
    'Shared index',
    'Node before children',
    'Null is an answer',
    'The whole stream',
  ],
};

/** One true line per rung, per source — read against SIZES rung for rung. */
const MECHANICS: Record<PlantMode, readonly string[]> = {
  array: [
    'The root of a sorted range is its middle m = ⌊(l + r) / 2⌋ — everything left of it is smaller and everything right is larger, and either side may be empty.',
    'Each half is the same job again — build(l, m-1) then build(m+1, r) — and an empty range is a null child.',
    'Planting the middle every time keeps sibling heights within one of each other, so the BST comes out height-balanced.',
    'The recursion returns on its own: once both halves are settled the cursor climbs to the nearest range still owing its right side.',
    'Every value is planted exactly once and every empty range sealed once, so the build is O(n) with O(log n) stack.',
  ],
  // The list and the stream are forced walks: one key is legal in every state,
  // which is the point — the drill is the recursion ORDER, and the score counts
  // the keys a player spends guessing it. The array is the mode with a choice.
  list: [
    'A list has no middle to index, so the range is split by count and the value comes off the head instead.',
    'Inorder: build the left half first, then take the head as this root, then build the right half.',
    'Because the head advances one node per plant, the roots come out in sorted order without a single index lookup.',
    'An empty range is sealed as null before the head is touched — that is the base case the count keeps honest.',
    'Each list node is consumed once and each range visited once, so the build is O(n) even though the list is never indexed.',
  ],
  stream: [
    'A preorder stream with explicit nulls describes exactly one tree: a value is the node you stand on, a null is a missing child.',
    'The index is shared across every recursive call — whichever token is next belongs to whichever hole the recursion is standing in.',
    'Preorder plants the node before entering its left subtree, then its right — the same order serialize wrote the tokens in.',
    'A null is a real answer, not padding: sealing it is what lets the recursion return and the next token land in the right hole.',
    'Every token is consumed exactly once, so deserialize is O(n) — the serialize half is the same preorder walk writing instead of reading.',
  ],
};

/** Nodes per rung. The array build also spends picker moves, so its top rung stays one node smaller. */
const SIZES: readonly number[] = [2, 3, 4, 5, 6];

/**
 * Calibrated against the authored Root Nursery ladder (14, 23, 17, 17, 29
 * actions): an array of n costs 4n + 1 keys plus its picker walk (0, 1, 1, 2, 3
 * for n = 2..6), a list or a stream costs 4n + 1.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 5, max: 10 },
  { min: 11, max: 15 },
  { min: 16, max: 19 },
  { min: 20, max: 24 },
  { min: 24, max: 30 },
];

function sortedValues(rng: ArcadeRng, size: number, spread: number): number[] {
  const values: number[] = [];
  let value = rng.int(1, 9);
  for (let index = 0; index < size; index += 1) {
    values.push(value);
    value += rng.int(1, spread);
  }
  return values;
}

/**
 * A random binary tree of `size` nodes, serialized in preorder with nulls: the
 * left count of every node is drawn from the stream, so the shape is the
 * problem's own, and the values are not sorted — a serialized tree is any tree.
 */
function preorderStream(rng: ArcadeRng, size: number): (number | null)[] {
  const values = rng.shuffle(Array.from({ length: 40 }, (_, index) => index + 1)).slice(0, size);
  let taken = 0;
  const out: (number | null)[] = [];
  const grow = (count: number): void => {
    if (count === 0) {
      out.push(null);
      return;
    }
    out.push(values[taken]!);
    taken += 1;
    const leftCount = rng.int(0, count - 1);
    grow(leftCount);
    grow(count - 1 - leftCount);
  };
  grow(size);
  return out;
}

/**
 * One rebuild ladder from this problem's own source: a sorted array, a sorted
 * list, or a preorder stream, five sizes deep.
 */
export function buildTreeBuildArcadeLevels(spec: ProblemArcadeSpec): PlantLevel[] {
  const mode = plantModeFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|plant`);
  const step = difficultyStep(spec.difficulty);
  const spread = 3 + step * 2;
  return TITLES[mode].map((title, index) => {
    return pickArcadeLevel<PlantLevel>((attempt) => {
      // A harder problem's top rung grows by one where the par budget allows
      // it; retries nudge the size so a miss can still land in the window.
      const bonus = step > 0 && mode !== 'array' && index === SIZES.length - 1 ? 1 : 0;
      const size = Math.max(1, SIZES[index]! + bonus - (attempt % 3 === 2 ? 1 : 0));
      const tokens =
        mode === 'stream' ? preorderStream(rng, size) : sortedValues(rng, size, spread);
      const draft: PlantLevel = {
        id: arcadeLevelId(index),
        title,
        objective:
          mode === 'array'
            ? `Rebuild ${countLabel(size, 'sorted value')} into a balanced BST: plant each range's middle, seal each empty range.`
            : mode === 'list'
              ? `Rebuild the ${size}-node list in inorder: left half by count, then the head, then the right half.`
              : `Deserialize ${countLabel(size, 'node')} from the preorder stream: a value plants, a null seals.`,
        lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
        mode,
        tokens,
        par: 12,
      };
      try {
        const run = simulateCanonical(draft);
        return { ...draft, par: run.actions };
      } catch {
        // A source the canonical build cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
