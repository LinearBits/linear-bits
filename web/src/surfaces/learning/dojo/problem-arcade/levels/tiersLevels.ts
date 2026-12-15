import {
  levelsOf,
  simulateCanonical,
  type TiersArity,
  type TiersLevel,
  type TiersMode,
  type TiersNode,
} from '@/surfaces/learning/dojo/games/level-order/engine/tiers';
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

interface TiersShape {
  mode: TiersMode;
  arity: TiersArity;
}

/**
 * Which per-level rule each problem's recipe actually runs. Every listed problem
 * is named here outright; the phrase table below is only the fallback for a
 * problem whose seed text carries the same verbatim recipe.
 */
const SHAPE_BY_PLUGIN: Record<string, TiersShape> = {
  'prep-trees-level-order': { mode: 'levels', arity: 'binary' },
  'prep-trees-nary-tree-level-order': { mode: 'levels', arity: 'nary' },
  'prep-trees-binary-tree-zigzag-level-order-traversal': { mode: 'zigzag', arity: 'binary' },
  'prep-trees-print-side-view': { mode: 'sideview', arity: 'binary' },
};

const SHAPE_BY_PHRASE: readonly { phrase: string; shape: TiersShape }[] = [
  { phrase: 'bfs + direction toggle', shape: { mode: 'zigzag', arity: 'binary' } },
  { phrase: 'bfs rightmost', shape: { mode: 'sideview', arity: 'binary' } },
  { phrase: 'n-ary bfs level order', shape: { mode: 'levels', arity: 'nary' } },
  { phrase: 'bfs levels', shape: { mode: 'levels', arity: 'binary' } },
];

function shapeFor(spec: ProblemArcadeSpec): TiersShape {
  const named = SHAPE_BY_PLUGIN[spec.pluginId];
  if (named) return named;
  const haystack = `${spec.pattern} ${spec.nextMove}`.toLowerCase();
  const byPhrase = SHAPE_BY_PHRASE.find((entry) => haystack.includes(entry.phrase));
  return byPhrase?.shape ?? { mode: 'levels', arity: 'binary' };
}

/**
 * How deep each rung's tree may grow and how many nodes it seats before the
 * difficulty step. MECHANICS is written against this ladder, rung for rung:
 * rung 1 is already deep enough that the snapshot matters, and the rungs widen
 * and then deepen from there — the four-level cap is what keeps every mode's
 * par under thirty.
 */
const LAWS: readonly { maxDepth: number; size: number }[] = [
  { maxDepth: 2, size: 4 },
  { maxDepth: 2, size: 5 },
  { maxDepth: 3, size: 6 },
  { maxDepth: 3, size: 7 },
  { maxDepth: 3, size: 9 },
];

const TITLES: Record<TiersMode, readonly string[]> = {
  levels: [
    'Read the snapshot',
    'Children join the back',
    'Deeper, same loop',
    'Rows out of a queue',
    'The full drain',
  ],
  zigzag: [
    'Flag before the pop',
    'Fill from the far end',
    'Toggle, then drain',
    'Same queue, other slot',
    'Four levels, three flips',
  ],
  sideview: [
    'The last pop',
    'Count to sz-1',
    'Not the right spine',
    'One value per level',
    'The full silhouette',
  ],
};

/** One true line per rung and mode, aligned with LAWS index for index. */
const MECHANICS: Record<TiersMode, readonly string[]> = {
  levels: [
    'sz = len(q) read before the first pop is the level boundary: those sz nodes are this row.',
    'Children pushed while a level drains land behind the snapshot, so they are the next row.',
    'Every extra level costs nothing new: snapshot, pop sz, push children, close, repeat.',
    'The queue never stores a level number — the snapshot count is what turns a FIFO into rows.',
    'Every node is pushed once and popped once, so the whole drain is O(n) for any shape.',
  ],
  zigzag: [
    'Zigzag pops the queue in the same order as level order; only the slot each value lands in flips.',
    'On a right-to-left level pop i lands at slot sz-1-i, counted from the far end of the row.',
    'One toggle at each level boundary after the first, made between the close and the first pop, is the whole delta.',
    'The children still go in left then right — reversing pushes would scramble the level after.',
    'Four levels take three flips: the flag turns at every level boundary after the first.',
  ],
  sideview: [
    'The right side view is one value per level: the pop whose index is sz-1.',
    'Counting pops against the snapshot finds the last node without any second queue.',
    'A shallow right subtree hides the rightmost node under the left one; pop sz-1 still finds it.',
    'Nothing is appended until the snapshot is spent — earlier pops are never the answer.',
    'The whole view is one BFS pass: one queue, one snapshot per level, one append per level.',
  ],
};

/**
 * Calibrated against the authored Tier Queue ladder (12, 16, 18, 17, 23 actions)
 * for the plain level-order drain: pop each node, push each edge, close each row.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 7, max: 14 },
  { min: 10, max: 17 },
  { min: 13, max: 21 },
  { min: 15, max: 25 },
  { min: 18, max: 30 },
];

/**
 * The authored ladder is mode-heterogeneous; a generated ladder is not. Zigzag
 * pays one toggle at every level boundary after the first and side view pays one
 * append per level, so those ladders sit a few actions above the plain-drain
 * window on the SAME tree. Without the surcharge the window is unreachable, every
 * attempt misses and the rung silently keeps its first draw.
 */
const MODE_SURCHARGE: Record<TiersMode, number> = { levels: 0, zigzag: 2, sideview: 3 };

/** Never above thirty actions, whatever the mode adds. */
function parWindowFor(mode: TiersMode, index: number): ParWindow {
  const base = PAR_WINDOWS[index]!;
  const extra = MODE_SURCHARGE[mode];
  return { min: base.min + extra, max: Math.min(30, base.max + extra) };
}

function depthsOf(nodes: readonly TiersNode[]): number[] {
  const depths = new Array<number>(nodes.length).fill(0);
  for (const [depth, tier] of levelsOf(nodes).entries()) {
    for (const index of tier) depths[index] = depth;
  }
  return depths;
}

/**
 * Grow a tree one node at a time, hanging each new node on a random parent
 * that still has a free slot and sits above the depth cap: the attachment
 * order IS the shape, so every problem gets a tree of its own.
 */
function growTree(rng: ArcadeRng, arity: TiersArity, size: number, maxDepth: number): TiersNode[] {
  const values = rng.shuffle(Array.from({ length: 48 }, (_, index) => index + 1)).slice(0, size);
  const nodes: TiersNode[] = [];
  const fresh = (value: number): TiersNode =>
    arity === 'binary' ? { value, children: [null, null] } : { value, children: [] };
  nodes.push(fresh(values[0]!));
  for (const value of values.slice(1)) {
    const depths = depthsOf(nodes);
    const open = nodes
      .map((node, index) => ({ node, index }))
      .filter(({ node, index }) => {
        if (depths[index]! >= maxDepth) return false;
        return arity === 'binary' ? node.children.includes(null) : node.children.length < 3;
      });
    if (open.length === 0) break;
    const { node, index } = rng.pick(open);
    nodes.push(fresh(value));
    const child = nodes.length - 1;
    if (arity === 'binary') {
      const slots = node.children
        .map((entry, slot) => (entry === null ? slot : -1))
        .filter((slot) => slot >= 0);
      const slot = rng.pick(slots);
      const children = [...node.children];
      children[slot] = child;
      nodes[index] = { value: node.value, children };
    } else {
      nodes[index] = { value: node.value, children: [...node.children, child] };
    }
  }
  return nodes;
}

/** True when some level's rightmost node is not on the right spine. */
export function hidesTheRightmost(nodes: readonly TiersNode[]): boolean {
  let spine: number | null = 0;
  for (const tier of levelsOf(nodes)) {
    const last = tier[tier.length - 1]!;
    if (spine === null || spine !== last) return true;
    const children: readonly (number | null)[] = nodes[spine]!.children;
    spine = children[children.length - 1] ?? null;
  }
  return false;
}

/** True when some level after the first holds two or more nodes. */
export function hasWideLevel(nodes: readonly TiersNode[]): boolean {
  return levelsOf(nodes).some((tier, depth) => depth > 0 && tier.length >= 2);
}

function objectiveFor(shape: TiersShape, nodes: readonly TiersNode[]): string {
  const tiers = levelsOf(nodes);
  const push =
    shape.arity === 'nary' ? 'push each child in order' : 'push the left child, then the right';
  const drain = `Pop ${countLabel(nodes.length, 'node')} across ${countLabel(tiers.length, 'level')}, ${push}`;
  if (shape.mode === 'zigzag') {
    return `${drain}, and toggle the fill direction before each level after the first.`;
  }
  if (shape.mode === 'sideview') {
    return `${drain}, and append only the pop whose index is sz-1 on each level.`;
  }
  return `${drain}, and close each level after exactly sz pops.`;
}

/**
 * One queue level-order ladder grown for this problem alone. The mode is the
 * problem's own per-level rule — plain rows, zigzag slots, or the right side
 * view — and never changes across the rungs; only the tree grows.
 */
export function buildLevelOrderArcadeLevels(spec: ProblemArcadeSpec): TiersLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|tiers`);
  const step = difficultyStep(spec.difficulty);
  const shape = shapeFor(spec);
  return LAWS.map((law, index) => {
    const size = Math.min(10, law.size + step);
    return pickArcadeLevel<TiersLevel>(
      (attempt) => {
        const nodes = growTree(rng, shape.arity, size, law.maxDepth);
        const draft: TiersLevel = {
          id: arcadeLevelId(index),
          title: TITLES[shape.mode][index]!,
          objective: objectiveFor(shape, nodes),
          lesson: arcadeLesson(spec, index, MECHANICS[shape.mode][index]!),
          mode: shape.mode,
          arity: shape.arity,
          nodes,
          par: 12,
        };
        // A board that never exercises the mode's own move is not that problem's
        // level: zigzag wants a level wide enough for the far slot to differ, and
        // the deep side-view rungs want the rightmost node off the right spine.
        // Early attempts are discarded outright; later ones are kept so a board
        // always exists.
        const needsShape =
          attempt < 16 &&
          ((shape.mode === 'zigzag' && !hasWideLevel(nodes)) ||
            (shape.mode === 'sideview' && index >= 2 && !hidesTheRightmost(nodes)));
        if (needsShape) return { ...draft, par: Number.MAX_SAFE_INTEGER };
        try {
          return { ...draft, par: simulateCanonical(draft).actions };
        } catch {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
      },
      parWindowFor(shape.mode, index),
    );
  });
}
