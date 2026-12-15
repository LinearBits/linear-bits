import {
  ancestorPath,
  declaresFork,
  depthOf,
  simulateCanonical,
  subtree,
  type ForkFold,
  type ForkLevel,
  type ForkNode,
} from '@/surfaces/learning/dojo/games/lca/engine/fork';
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
 * Which recipe each problem runs, by its own id — never guessed from a word.
 * `stop` is the binary recipe (return at p or q, never enter below); `count`
 * is the n-ary one (count child hits, plus this node). `legs` is whether the
 * problem goes on to measure the distance below the fork.
 */
const RECIPES: Record<string, { fold: ForkFold; legs: boolean }> = {
  'prep-trees-lowest-common-ancestor-of-a-binary-tree': { fold: 'stop', legs: false },
  'prep-trees-nary-tree-lowest-common-ancestor': { fold: 'count', legs: false },
  'prep-trees-find-distance-of-two-nodes': { fold: 'stop', legs: true },
  'prep-trees-nary-tree-distance-of-two-nodes': { fold: 'count', legs: true },
};

const DEFAULT_RECIPE = { fold: 'stop' as ForkFold, legs: false };

/** How each rung sets its marked nodes; MECHANICS below is written against this, rung for rung. */
type Placement = 'apart' | 'ancestor' | 'deep' | 'any';
const PLACEMENTS: readonly Placement[] = ['apart', 'ancestor', 'deep', 'deep', 'any'];

/** A distance ladder measures nothing on its first rung: find the fork, then add the legs. */
const LEG_RUNGS: readonly boolean[] = [false, true, true, true, true];

/**
 * Titles and mechanics for a rung with NO leg phase — the two pure-LCA problems
 * run these on every rung, and the distance problems on their first one.
 */
const TITLES: Record<ForkFold, string[]> = {
  stop: [
    'Where two hits meet',
    'Return at the target',
    'The deep fork',
    'The fork above both',
    'The whole fold',
  ],
  count: [
    'Count the hits',
    'A node counts itself',
    'The deep fork',
    'The fork above both',
    'The wide fold',
  ],
};

/** Rung titles used only when the rung really does measure a distance. */
const LEG_TITLES: readonly (string | null)[] = [
  null,
  'A leg of zero edges',
  'Legs below a deep fork',
  'Two legs down',
  'The whole distance',
];

const MECHANICS: Record<ForkFold, string[]> = {
  stop: [
    'Every node hands one thing back: nil, the one hit below it, or — when both children return non-nil — itself as the fork.',
    'The binary recipe returns the moment it stands on p or q, so a marked node that is an ancestor of the other is its own answer.',
    'The fork is the FIRST node where two hits meet; everything above it just passes the answer up.',
    'When neither marked node sits above the other, the fork is a third node: the first parent whose two children both come back non-nil.',
    'One postorder pass finds the fork in O(n) time and O(h) space — every node reports at most once, and the answer is settled the moment two hits meet: every node above the fork only passes that same answer up, so the fold stops there.',
  ],
  count: [
    'With any number of children there is no left and right, only a count: hits below, plus one if this node is marked.',
    'A marked node counts itself, so one hit from a child plus itself makes it the fork.',
    'Two or more hits stop the climb at this node; exactly one hit is propagated upward.',
    'When neither marked node sits above the other, the fork is a third node: the first one whose hits add up to two.',
    'Every subtree below the fork is entered once: the n-ary fold is O(n) however wide the tree is.',
  ],
};

/** Mechanics used only on the rungs that go on to measure the distance. */
const LEG_MECHANICS: Record<ForkFold, readonly (string | null)[]> = {
  stop: [
    null,
    'When one marked node is itself the fork, its own leg is zero edges — the whole distance is what hangs below it down to the other.',
    'The fork is the FIRST node where two hits meet, and both legs are measured down from it — never from the root.',
    'The distance is two legs measured down from the fork, never from the root.',
    'One postorder pass finds the fork in O(n); the legs below it cost their own edges and nothing more.',
  ],
  count: [
    null,
    'A marked node counts itself, so it can be the fork — and then its own leg is zero edges, with the whole distance hanging below it.',
    'Two hits stop the climb at the fork, and the two legs are the level counts from it down to each marked node.',
    'The distance is two level counts measured down from the fork, never from the root.',
    'Every subtree below the fork is entered once, and the two legs hanging under it are the only edges the distance counts.',
  ],
};

/**
 * Par windows, per rung and per recipe. The binary fold skips whole subtrees at
 * a marked node, so it settles in far fewer actions than the n-ary fold, which
 * has to walk every node below the fork: one shared window cannot hold both.
 * Both ladders rise rung to rung, and `buildLcaArcadeLevels` additionally
 * refuses a rung that would come out easier than the rung before it.
 */
const PAR_WINDOWS: Record<ForkFold, readonly ParWindow[]> = {
  stop: [
    { min: 6, max: 14 },
    { min: 8, max: 17 },
    { min: 10, max: 22 },
    { min: 12, max: 26 },
    { min: 14, max: 30 },
  ],
  count: [
    { min: 10, max: 17 },
    { min: 12, max: 21 },
    { min: 14, max: 25 },
    { min: 16, max: 28 },
    { min: 18, max: 30 },
  ],
};

/**
 * Grow a rooted tree node by node, each fresh node hung under a node with a free
 * slot. `rootChildren` many nodes are hung under the root first, so a rung that
 * asks for two marked nodes forking AT the root gets a tree that can host them
 * instead of a root with a single child, which forks nowhere.
 */
function growTree(rng: ArcadeRng, size: number, maxChildren: number, rootChildren = 1): ForkNode[] {
  const values = rng.shuffle(Array.from({ length: 80 }, (_, index) => index + 2)).slice(0, size);
  const nodes: ForkNode[] = [{ value: values[0]!, children: [] }];
  const forced = Math.min(rootChildren, maxChildren, size - 1);
  for (let i = 1; i <= forced; i += 1) {
    nodes.push({ value: values[i]!, children: [] });
    nodes[0]!.children.push(nodes.length - 1);
  }
  for (let i = forced + 1; i < size; i += 1) {
    const open = nodes
      .map((node, index) => ({ node, index }))
      .filter(({ node }) => node.children.length < maxChildren);
    // Lean towards the deeper open nodes so the tree gets some height.
    const pool = [...open, ...open.filter(({ index }) => depthOf(nodes, index) >= 1)];
    const parent = rng.pick(pool);
    nodes.push({ value: values[i]!, children: [] });
    parent.node.children.push(nodes.length - 1);
  }
  return nodes;
}

function lcaIndex(nodes: readonly ForkNode[], a: number, b: number): number {
  const pathA = ancestorPath(nodes, a);
  const pathB = ancestorPath(nodes, b);
  let shared = 0;
  while (shared < pathA.length && shared < pathB.length && pathA[shared] === pathB[shared]) {
    shared += 1;
  }
  return pathA[shared - 1]!;
}

function pairsFor(nodes: readonly ForkNode[], placement: Placement): [number, number][] {
  const all = nodes.map((_, index) => index);
  const pairs: [number, number][] = [];
  for (const a of all) {
    for (const b of all) {
      if (a === b) continue;
      const related = subtree(nodes, a).includes(b) || subtree(nodes, b).includes(a);
      const fork = lcaIndex(nodes, a, b);
      if (placement === 'ancestor' && related) pairs.push([a, b]);
      if (placement === 'apart' && !related && fork === 0) pairs.push([a, b]);
      if (placement === 'deep' && !related && fork !== 0) pairs.push([a, b]);
      if (placement === 'any' && !related) pairs.push([a, b]);
    }
  }
  return pairs;
}

/**
 * Pick the two marked nodes the rung asks for. A tree that cannot host the
 * asked-for shape — a root with one child hosts no pair that forks at the root,
 * for instance — falls back through shapes that always exist on a tree of two or
 * more nodes, so a board always comes out. The caller rejects the draft in that
 * case, so the fallback only ever ships when no draw could host the shape.
 */
function pickTargets(
  rng: ArcadeRng,
  nodes: readonly ForkNode[],
  placement: Placement,
): [number, number] {
  for (const fallback of [placement, 'any' as Placement, 'ancestor' as Placement]) {
    const pairs = pairsFor(nodes, fallback);
    if (pairs.length) return rng.pick(pairs);
  }
  throw new Error('fork arcade: a tree of fewer than two nodes cannot host two marked nodes');
}

/** One lowest-common-ancestor ladder, grown for this problem alone. */
export function buildLcaArcadeLevels(spec: ProblemArcadeSpec): ForkLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|fork`);
  const step = difficultyStep(spec.difficulty);
  const recipe = RECIPES[spec.pluginId] ?? DEFAULT_RECIPE;
  const maxChildren = recipe.fold === 'count' ? 3 + Math.min(1, step) : 2;
  let previousPar = 0;
  return PLACEMENTS.map((placement, index) => {
    const legs = recipe.legs && LEG_RUNGS[index]!;
    const size = Math.min(10, 5 + index + (recipe.fold === 'stop' ? step : Math.min(step, 1)));
    const window = PAR_WINDOWS[recipe.fold][index]!;
    const level = pickArcadeLevel<ForkLevel>(
      () => {
        const nodes = growTree(rng, size, maxChildren, placement === 'apart' ? 2 : 1);
        // 'any' asks for no particular shape; every other placement is what the
        // rung's own title and mechanic are written about, so a tree that cannot
        // host it is not this rung's tree.
        const hosted = placement === 'any' || pairsFor(nodes, placement).length > 0;
        const targets = pickTargets(rng, nodes, placement);
        const widest = Math.max(...nodes.map((node) => node.children.length));
        const draft: ForkLevel = {
          id: arcadeLevelId(index),
          title:
            (legs ? LEG_TITLES[index] : null) ??
            // The width rung only earns its name on a board that really is wide.
            (recipe.fold === 'count' && index === 4 && widest < 3
              ? 'The whole fold'
              : TITLES[recipe.fold][index]!),
          objective: '',
          lesson: arcadeLesson(
            spec,
            index,
            (legs ? LEG_MECHANICS[recipe.fold][index] : null) ?? MECHANICS[recipe.fold][index]!,
          ),
          nodes,
          targets,
          fold: recipe.fold,
          legs,
          par: 12,
        };
        // The binary fold never declares a fork when one marked node sits above
        // the other, so the objective must not promise one.
        const forked = declaresFork(draft);
        // The board is named by its size; only a fraction of those nodes report
        // on a level whose fold stops at the fork, so the objective never counts
        // them as work.
        const board = `${nodes.length}-node tree`;
        const objective = legs
          ? forked
            ? `Fold the ${board} in postorder to the fork, then seal both legs of the distance.`
            : `Fold the ${board} in postorder: one marked node sits above the other, so no fork is ever declared — its hit climbs to the root, and that marked node is where both legs hang. Then seal them.`
          : forked
            ? `Fold the ${board} in postorder and declare the fork where the two hits meet.`
            : `Fold the ${board} in postorder: one marked node sits above the other, so no fork is ever declared — its hit climbs to the root and that marked node is the answer.`;
        // A draft that cannot host the rung's shape, or that the canonical run
        // cannot settle, is not a level: an unreachable par makes the picker draw
        // another one.
        if (!hosted) return { ...draft, objective, par: Number.MAX_SAFE_INTEGER };
        try {
          return { ...draft, objective, par: simulateCanonical(draft).actions };
        } catch {
          return { ...draft, objective, par: Number.MAX_SAFE_INTEGER };
        }
      },
      // A rung must never come out easier than the one below it — but the
      // rung's own ceiling still stands, so the floor can never outrun it.
      { min: Math.min(Math.max(window.min, previousPar), window.max), max: window.max },
    );
    previousPar = level.par;
    return level;
  });
}
