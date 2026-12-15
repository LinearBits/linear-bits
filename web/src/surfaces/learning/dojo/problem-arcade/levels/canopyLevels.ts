import {
  simulateCanonical,
  type CanopyLevel,
  type CanopyNode,
  type TraversalOrder,
} from '@/surfaces/learning/dojo/games/tree-walk/engine/canopy';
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

const TITLES = [
  'Left, node, right',
  'Node first',
  'Children first',
  'The long spine',
  'Full canopy',
];

const ORDERS: readonly TraversalOrder[] = [
  'inorder',
  'preorder',
  'postorder',
  'inorder',
  'postorder',
];

const MECHANICS = [
  'Inorder finishes a whole left subtree before the node that owns it.',
  'Preorder takes the node the moment you arrive, which is why it rebuilds a tree.',
  'Postorder waits for both children, so every answer a parent needs is already computed.',
  'A skewed tree costs O(h) stack — the depth you feel here is the depth recursion pays.',
  'Every edge is crossed at most twice, which is why a traversal is O(n) however the tree leans.',
];

/** Calibrated against the authored Canopy Walk ladder (12, 17, 19, 21, 25 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 9, max: 15 },
  { min: 12, max: 19 },
  { min: 14, max: 22 },
  { min: 16, max: 25 },
  { min: 18, max: 29 },
];

/**
 * Build the tree by inserting distinct values in a shuffled order, exactly as a
 * BST grows: the insertion order IS the shape, so every problem gets a tree of
 * its own — and on the inorder levels the walk still reads out sorted.
 */
function buildTree(rng: ArcadeRng, size: number): CanopyNode[] {
  const values = rng.shuffle(Array.from({ length: 60 }, (_, index) => index + 5)).slice(0, size);
  const nodes: CanopyNode[] = [];
  for (const value of values) {
    const fresh: CanopyNode = { value, left: null, right: null };
    if (!nodes.length) {
      nodes.push(fresh);
      continue;
    }
    let cursor = 0;
    for (;;) {
      const node = nodes[cursor]!;
      const goLeft = value < node.value;
      const child = goLeft ? node.left : node.right;
      if (child === null) {
        nodes.push(fresh);
        const index = nodes.length - 1;
        if (goLeft) node.left = index;
        else node.right = index;
        break;
      }
      cursor = child;
    }
  }
  return nodes;
}

/** One tree-traversal ladder, grown for this problem alone. */
export function buildCanopyArcadeLevels(spec: ProblemArcadeSpec): CanopyLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|canopy`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const order = ORDERS[index]!;
    const size = Math.min(9, 5 + index + step);
    return pickArcadeLevel<CanopyLevel>(() => {
      const nodes = buildTree(rng, size);
      const draft: CanopyLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Visit all ${countLabel(nodes.length, 'node')} in ${order}.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        nodes,
        order,
        par: size * 4,
      };
      return { ...draft, par: simulateCanonical(draft).actions };
    }, PAR_WINDOWS[index]!);
  });
}
