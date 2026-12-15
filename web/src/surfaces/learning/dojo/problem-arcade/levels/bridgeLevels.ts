import {
  applyUnion,
  createDsu,
  isConnected,
  type UfIsland,
  type UfLevel,
  type UfOp,
  type UfOpType,
} from '@/surfaces/learning/dojo/games/union-find/engine/dsu';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  type ArcadeRng,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  "Who's your root?",
  'Little under big',
  'Mixed harbor',
  'Kruskal run',
  'Boss harbor',
];

const MECHANICS = [
  'Two islands are connected exactly when they climb to the same root.',
  'Union by size hangs the smaller tree under the bigger root, so finds stay shallow.',
  'Unions change answers: strangers a moment ago may now share a root.',
  'A Kruskal edge is skipped precisely when both ends already share a root.',
  'Every merge reduces the component count by one — that bound is why the sweep is near-linear.',
];

const NAMES = ['Bay', 'Cove', 'Reef', 'Dune', 'Palm', 'Rock', 'Fern', 'Mist', 'Kelp'];

function islandsFor(count: number): UfIsland[] {
  return NAMES.slice(0, count).map((label, index) => ({ key: String(index + 1), label }));
}

function opTypeFor(index: number, rng: ArcadeRng): UfOpType {
  if (index === 0) return 'connected';
  if (index === 1) return 'union';
  if (index === 3) return 'edge';
  return rng.pick(['connected', 'union', 'edge'] as const);
}

/** One union–find ladder — this problem's own harbor, bridges, and op log. */
export function buildBridgeArcadeLevels(spec: ProblemArcadeSpec): UfLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|bridge`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const count = Math.min(NAMES.length, 5 + Math.floor(index / 2) + step);
    const preBridges: [number, number][] = [];
    let state = createDsu(count);
    const preCount = index === 0 ? 3 : 2;
    for (let bridge = 0; bridge < preCount; bridge += 1) {
      const a = rng.int(0, count - 1);
      const b = rng.int(0, count - 1);
      if (a === b || isConnected(state, a, b)) continue;
      preBridges.push([a, b]);
      state = applyUnion(state, a, b);
    }
    const ops: UfOp[] = [];
    const opCount = 4 + index + step;
    for (let op = 0; op < opCount; op += 1) {
      const a = rng.int(0, count - 1);
      let b = rng.int(0, count - 1);
      if (a === b) b = (b + 1) % count;
      const wanted = opTypeFor(index, rng);
      // A union op must have something left to merge; otherwise ask a query.
      const type: UfOpType = wanted === 'union' && isConnected(state, a, b) ? 'connected' : wanted;
      ops.push({ type, a, b });
      if (type === 'union' || (type === 'edge' && !isConnected(state, a, b))) {
        state = applyUnion(state, a, b);
      }
    }
    return {
      id: arcadeLevelId(index),
      title,
      objective: `Work the harbor log: ${ops.length} operations across ${count} islands.`,
      lesson: arcadeLesson(spec, index, MECHANICS[index]!),
      par: ops.length,
      islands: islandsFor(count),
      preBridges,
      ops,
    };
  });
}
