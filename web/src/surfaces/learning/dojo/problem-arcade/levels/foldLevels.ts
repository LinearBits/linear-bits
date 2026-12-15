import {
  MAX_CHILDREN,
  expectedReturns,
  realChildren,
  simulateCanonical,
  type FoldArity,
  type FoldLevel,
  type FoldMode,
  type FoldNode,
} from '@/surfaces/learning/dojo/games/postorder-fold/engine/fold';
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

interface FoldShape {
  mode: FoldMode;
  arity: FoldArity;
}

/**
 * Which recipe a problem's fold runs. Keyed on the problem itself, so each one
 * lands on the fold that IS its algorithm; the phrase table below only catches
 * a problem routed here by its pattern that this table does not yet name.
 */
const SHAPE_BY_PLUGIN: Record<string, FoldShape> = {
  'prep-trees-get-height': { mode: 'height', arity: 'binary' },
  'prep-trees-nary-tree-height': { mode: 'height', arity: 'nary' },
  'prep-trees-sum-of-nodes': { mode: 'sum', arity: 'binary' },
  'prep-trees-is-balanced': { mode: 'balanced', arity: 'binary' },
  'prep-trees-get-diameter': { mode: 'diameter', arity: 'binary' },
  'prep-trees-find-leaves-of-binary-tree': { mode: 'leaves', arity: 'binary' },
};

const SHAPE_BY_PATTERN: readonly [RegExp, FoldShape][] = [
  [/n-ary tree dfs height/, { mode: 'height', arity: 'nary' }],
  [/post-order height/, { mode: 'height', arity: 'binary' }],
  [/dfs sum/, { mode: 'sum', arity: 'binary' }],
  [/balance check/, { mode: 'balanced', arity: 'binary' }],
  [/post-order diameter/, { mode: 'diameter', arity: 'binary' }],
  [/height-based dfs/, { mode: 'leaves', arity: 'binary' }],
];

export function foldShapeFor(spec: ProblemArcadeSpec): FoldShape {
  const known = SHAPE_BY_PLUGIN[spec.pluginId];
  if (known) return known;
  const haystack = `${spec.pattern} ${spec.nextMove}`.toLowerCase();
  const byPattern = SHAPE_BY_PATTERN.find(([test]) => test.test(haystack));
  return byPattern ? byPattern[1] : { mode: 'height', arity: 'binary' };
}

/**
 * Each ladder is keyed on the recipe it runs; the N-ary height ladder gets its
 * own titles because its boards never draw a nil slot to talk about.
 */
type FoldLadder = FoldMode | 'nary';

function ladderOf(shape: FoldShape): FoldLadder {
  return shape.arity === 'nary' ? 'nary' : shape.mode;
}

const TITLES: Record<FoldLadder, readonly string[]> = {
  height: [
    'A leaf returns 1',
    'One plus the taller child',
    'Nil counts 0',
    'Every child before the parent',
    'The whole height',
  ],
  nary: [
    'A leaf returns 1',
    'One plus the tallest child',
    'Any number of children',
    'Every child before the parent',
    'The whole height',
  ],
  sum: [
    'A leaf returns itself',
    'Two terms in the ledger',
    'One term for one child',
    'Totals, not values',
    'The whole sum',
  ],
  balanced: [
    'Heights that pass',
    'A difference of one',
    'The −1 flag',
    'Nothing undoes a −1',
    'Balance in one pass',
  ],
  diameter: [
    'The first bend',
    'Only a longer bend bumps',
    'Height up, best aside',
    'Ties change nothing',
    'The whole diameter',
  ],
  leaves: [
    'Round zero',
    'One round after the child',
    'Nil is not a leaf',
    'Rounds are heights',
    'Every leaf in its round',
  ],
};

/**
 * Written rung for rung against the ladder above — MECHANICS[x][i] is the
 * lesson of TITLES[x][i] — and every line is a true statement of the recipe.
 */
const MECHANICS: Record<FoldLadder, readonly string[]> = {
  height: [
    'A leaf returns 1: a missing child is nil, nil returns 0, and 1 + 0 is 1.',
    'Naming the tallest child is the whole decision — the return is 1 plus that height.',
    'A missing child is nil and nil returns 0, so a real child is always the taller side.',
    'A node returns only after every child has: postorder is the order the recursion unwinds in.',
    'Each node returns exactly once, so the fold visits every node once: O(n).',
  ],
  nary: [
    'A leaf returns 1: with no children there is nothing below it, so its height is itself.',
    'Naming the tallest child is the whole decision — the return is 1 plus that height.',
    'Nothing about the fold cares how many children a node has: call into every one, then take the tallest and add one.',
    'A node returns only after every child has: postorder is the order the recursion unwinds in.',
    'Each node returns exactly once, so the fold visits every node once: O(n).',
  ],
  sum: [
    'A leaf returns its own value: nil children contribute 0 to the sum.',
    'Pull each child’s return into the ledger before you return — a term skipped is a subtree lost.',
    'A missing child adds nothing, so a one-child node returns its value plus one term.',
    'The return is val + sum(L) + sum(R): the children’s totals, not their values.',
    'Every child’s total enters exactly one ledger — its parent’s — so the whole sum is O(n).',
  ],
  balanced: [
    'With both heights back, |L − R| > 1 is the local test; pass it and return 1 + max(L, R).',
    'Nil is a child of height 0: a lone leaf beside nothing differs by one and passes — a two-deep branch beside nothing would not.',
    'The height return doubles as a flag: the moment |L − R| > 1, return −1 instead of a height and let it travel up.',
    'Once a child reports −1, return −1 at once — nothing the other subtree says can undo it, so the other side is never called.',
    'One postorder pass answers height and balance together: O(n), not O(n²).',
  ],
  diameter: [
    'The longest path bending through a node spans L + R edges — the two child heights.',
    'Bump the global best only when L + R beats it; the return stays 1 + max(L, R).',
    'The height going up and the diameter kept aside are two different numbers.',
    'A bend that only equals best changes nothing — and a leaf, with L + R = 0, never beats a best already set.',
    'One fold computes both: every node reports its height and tests its own bend once.',
  ],
  leaves: [
    'A leaf has height 0: the round it falls in is its distance to the farthest leaf below.',
    'A node’s height is 1 + its tallest child’s, so its round is one after that child’s.',
    'Nil is not a leaf: a one-child node falls exactly one round after that child.',
    'Every node of height k is removed in round k — the groups are the heights.',
    'One postorder pass assigns every node its round: O(n), with no repeated pruning.',
  ],
};

/**
 * A rising bracket over the authored Return Post ladder's 13–22 keystroke range
 * — the authored pars are 13, 13, 15, 15, 22, which is not itself monotone, so
 * these are a ladder around that range rather than a rung-for-rung match. The
 * width of each rung comes from the keystroke cost of each fold: a
 * height-shaped fold costs 2n − 1, a sum costs 3n − 2, and a diameter adds one
 * bump per strict improvement. Rung one's ceiling clears the largest legitimate
 * opening board — a Hard sum's five nodes cost 13 — so the difficulty step
 * grows rung one too instead of being capped away.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 14 },
  { min: 9, max: 16 },
  { min: 13, max: 21 },
  { min: 17, max: 26 },
  { min: 21, max: 30 },
];

/** Node counts per rung, before the difficulty step, sized so par lands in its window. */
const NODE_BASE: Record<FoldMode, readonly number[]> = {
  height: [4, 6, 8, 10, 12],
  sum: [3, 4, 5, 7, 8],
  balanced: [4, 6, 8, 10, 12],
  diameter: [4, 5, 7, 9, 11],
  leaves: [4, 6, 8, 10, 12],
};

/**
 * Distinct labels, one per node: every refusal message, every aria-label and
 * the leaf-round readout name a node by its value alone, so two nodes sharing a
 * value would make the copy ambiguous. Sum boards draw from a pool only a
 * little wider than the tree so the ledger totals stay small enough to add up
 * in your head.
 */
function labelPool(mode: FoldMode, count: number, rng: ArcadeRng, step: number): number[] {
  const top = mode === 'sum' ? count + 6 : 30 + step * 10;
  return rng.shuffle(Array.from({ length: top }, (_, index) => index + 1)).slice(0, count);
}

/**
 * A random tree grown one attachment at a time: every new node hangs off a
 * node that still has room, in a slot that is still free. Binary trees keep
 * two slots (nil where empty); N-ary trees keep a ragged list of up to four.
 */
function growTree(count: number, shape: FoldShape, rng: ArcadeRng, step: number): FoldNode[] {
  const labels = labelPool(shape.mode, count, rng, step);
  const fresh = (index: number): FoldNode => ({
    value: labels[index]!,
    children: shape.arity === 'binary' ? [null, null] : [],
  });
  const nodes: FoldNode[] = [fresh(0)];
  for (let index = 1; index < count; index += 1) {
    const open = nodes
      .map((node, at) => ({ node, at }))
      .filter(({ node }) =>
        shape.arity === 'binary'
          ? node.children.includes(null)
          : node.children.length < MAX_CHILDREN,
      );
    const { node: parent } = rng.pick(open);
    if (shape.arity === 'binary') {
      const free = parent.children
        .map((child, slot) => (child === null ? slot : -1))
        .filter((slot) => slot >= 0);
      parent.children[rng.pick(free)!] = index;
    } else {
      parent.children.push(index);
    }
    nodes.push(fresh(index));
  }
  return nodes;
}

function isBalancedTree(nodes: FoldNode[]): boolean {
  return expectedReturns(stubLevel('balanced', nodes))[0] !== -1;
}

function objectiveFor(shape: FoldShape, count: number, nodes: FoldNode[]): string {
  const size = countLabel(count, 'node');
  switch (shape.mode) {
    case 'height':
      return shape.arity === 'nary'
        ? `Return 1 + the tallest child's height at every node of this ${count}-node N-ary tree, leaves first.`
        : `Return 1 + max(L, R) at every node of ${size}, leaves first, root last.`;
    case 'sum':
      return `Return val + sum(L) + sum(R) at every node — the ${count}-node total ends at the root.`;
    case 'balanced':
      return isBalancedTree(nodes)
        ? `Return each subtree's height across ${size}; raise −1 the moment |L − R| > 1.`
        : `Return each subtree's height, and let the −1 flag travel up the moment a subtree of these ${size} is lopsided.`;
    case 'diameter':
      return `Return each height and bump the global best whenever L + R beats it, over ${size}.`;
    case 'leaves':
      return `Return each node's height across ${size} — a leaf is 0 — so every node lands in its removal round.`;
  }
}

function stubLevel(mode: FoldMode, nodes: FoldNode[]): FoldLevel {
  return { id: '', title: '', objective: '', lesson: '', mode, arity: 'binary', nodes, par: 0 };
}

const binarySides = (node: FoldNode): [number | null, number | null] => [
  node.children[0] ?? null,
  node.children[1] ?? null,
];

function hasOneChildNode(nodes: FoldNode[]): boolean {
  return nodes.some((node) => realChildren(node).length === 1);
}

function hasTwoChildNode(nodes: FoldNode[]): boolean {
  return nodes.some((node) => realChildren(node).length === 2);
}

/** A node whose child has children of its own — a term that is a total, not a value. */
function hasGrandchild(nodes: FoldNode[]): boolean {
  return nodes.some((node) =>
    realChildren(node).some(({ child }) => realChildren(nodes[child]!).length > 0),
  );
}

function hasWideNode(nodes: FoldNode[]): boolean {
  return nodes.some((node) => realChildren(node).length >= 3);
}

/**
 * Somewhere on the board, a node whose children do not all come back the same
 * height — so naming the tallest is a real decision and the wrong key is
 * refused. Without one, a rung named for that decision never poses it.
 */
function hasTallestChoice(nodes: FoldNode[]): boolean {
  const heights = expectedReturns(stubLevel('height', nodes));
  return nodes.some((node) => {
    const real = realChildren(node);
    return real.length > 1 && new Set(real.map(({ child }) => heights[child]!)).size > 1;
  });
}

/** Balanced, with some node whose sides differ by exactly one. */
function hasDifferenceOfOne(nodes: FoldNode[]): boolean {
  const heights = expectedReturns(stubLevel('height', nodes));
  return nodes.some((node) => {
    const [l, r] = binarySides(node).map((child) => (child === null ? 0 : heights[child]!));
    return Math.abs(l! - r!) === 1;
  });
}

/**
 * The −1 flag skips a subtree only where it comes home from the LEFT child of
 * a node whose right child is real: the canonical fold calls left first, so
 * the right call is the work the short-circuit saves.
 */
function flagSkipsASubtree(nodes: FoldNode[]): boolean {
  const returns = expectedReturns(stubLevel('balanced', nodes));
  return nodes.some((node) => {
    const [left, right] = binarySides(node);
    return left !== null && right !== null && returns[left] === -1;
  });
}

/**
 * Diameter, in postorder: how many bends the canonical run meets that do not
 * bump best (silent), and how many of those exactly tie it.
 */
function diameterFacts(nodes: FoldNode[]): { silent: number; ties: number } {
  const heights = expectedReturns(stubLevel('height', nodes));
  let best = 0;
  let silent = 0;
  let ties = 0;
  const visit = (index: number): void => {
    realChildren(nodes[index]!).forEach(({ child }) => visit(child));
    const [l, r] = binarySides(nodes[index]!).map((child) =>
      child === null ? 0 : heights[child]!,
    );
    const through = l! + r!;
    if (through > best) best = through;
    else if (through > 0) {
      silent += 1;
      if (through === best) ties += 1;
    }
  };
  if (nodes.length) visit(0);
  return { silent, ties };
}

/**
 * What a rung's title claims about its board. A rung is redrawn until its
 * board earns its name, so 'Nil counts 0' really has a nil beside a child and
 * 'Nothing undoes a −1' really lets the flag skip a call.
 */
function rungEarned(shape: FoldShape, index: number, nodes: FoldNode[]): boolean {
  switch (ladderOf(shape)) {
    case 'height':
      if (index === 1) return hasTallestChoice(nodes);
      return index === 2 ? hasOneChildNode(nodes) : true;
    case 'nary':
      if (index === 1) return hasTallestChoice(nodes);
      return index === 2 ? hasWideNode(nodes) : true;
    case 'sum':
      if (index === 1) return hasTwoChildNode(nodes);
      if (index === 2) return hasOneChildNode(nodes);
      if (index === 3) return hasGrandchild(nodes);
      return true;
    case 'balanced':
      // The balance ladder opens on trees that pass and closes on trees that
      // fail, so the flag is met by the rungs named for it and not before.
      if (index === 0) return isBalancedTree(nodes);
      if (index === 1) return isBalancedTree(nodes) && hasDifferenceOfOne(nodes);
      if (index === 3) return flagSkipsASubtree(nodes);
      return !isBalancedTree(nodes);
    case 'diameter':
      if (index === 1) return diameterFacts(nodes).silent > 0;
      if (index === 3) return diameterFacts(nodes).ties > 0;
      return true;
    case 'leaves':
      if (index === 1) return hasTallestChoice(nodes);
      return index === 2 ? hasOneChildNode(nodes) : true;
  }
}

/** Exposed for the ladder tests: does this rung's board earn its title? */
export function foldRungEarned(spec: ProblemArcadeSpec, index: number, nodes: FoldNode[]): boolean {
  return rungEarned(foldShapeFor(spec), index, nodes);
}

/**
 * One postorder-fold ladder — this problem's own recipe on trees of its own.
 * The mode is the problem's algorithm; the rungs only grow the tree, so the
 * loop the player runs on rung five is the loop the problem runs.
 */
export function buildFoldArcadeLevels(spec: ProblemArcadeSpec): FoldLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|fold`);
  const step = difficultyStep(spec.difficulty);
  const shape = foldShapeFor(spec);
  const ladder = ladderOf(shape);
  return TITLES[ladder].map((title, index) =>
    pickArcadeLevel<FoldLevel>((attempt) => {
      const count = NODE_BASE[shape.mode][index]! + step - (attempt % 3 === 2 ? 1 : 0);
      let nodes = growTree(count, shape, rng, step);
      for (let redraw = 0; redraw < 40 && !rungEarned(shape, index, nodes); redraw += 1) {
        nodes = growTree(count, shape, rng, step);
      }
      const draft: FoldLevel = {
        id: arcadeLevelId(index),
        title,
        objective: objectiveFor(shape, count, nodes),
        lesson: arcadeLesson(spec, index, MECHANICS[ladder][index]!),
        mode: shape.mode,
        arity: shape.arity,
        nodes,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A draft the canonical fold cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!),
  );
}
