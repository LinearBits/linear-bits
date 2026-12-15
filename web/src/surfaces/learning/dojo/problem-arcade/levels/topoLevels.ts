import { countLabel } from '@/lib/utils/plural';
import type {
  TopoEdge,
  TopoLevel,
  TopoNode,
} from '@/surfaces/learning/dojo/games/toposort/engine/graph';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = ['One after another', 'The diamond', 'Two melodies', 'Wide fan-out', 'Boss order'];

const MECHANICS = [
  'Only a node with in-degree zero is ready; locking it frees whatever waited on it.',
  'Several nodes can be ready at once, and every valid order is a correct answer.',
  'Independent chains interleave freely — the order is partial, not total.',
  'A fan-out node releases many followers at once, and the in-degrees drop together.',
  'Nothing is ever locked before its prerequisites, which is exactly the invariant.',
];

const LABELS = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti', 'high do'];

/** One dependency-order ladder — this problem's own dependency graph. */
export function buildTopoArcadeLevels(spec: ProblemArcadeSpec): TopoLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|topo`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const count = Math.min(8, 3 + index + step);
    const nodes: TopoNode[] = Array.from({ length: count }, (_, order) => ({
      key: String(order + 1),
      label: LABELS[order % LABELS.length]!,
    }));
    // Edges only ever point forward in this order, so the graph cannot cycle.
    const order = rng.shuffle(Array.from({ length: count }, (_, position) => position));
    const edges: TopoEdge[] = [];
    for (let position = 1; position < count; position += 1) {
      const parent = order[rng.int(0, position - 1)]!;
      edges.push([parent, order[position]!]);
    }
    for (let extra = 0; extra < index; extra += 1) {
      const to = rng.int(1, count - 1);
      const from = rng.int(0, to - 1);
      const edge: TopoEdge = [order[from]!, order[to]!];
      if (!edges.some(([a, b]) => a === edge[0] && b === edge[1])) edges.push(edge);
    }
    return {
      id: arcadeLevelId(index),
      title,
      objective: `Lock all ${countLabel(count, 'note')} in dependency order.`,
      lesson: arcadeLesson(spec, index, MECHANICS[index]!),
      par: count,
      nodes,
      edges,
    };
  });
}
