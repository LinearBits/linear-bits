import {
  referenceRun,
  type SignalEdge,
  type SignalLevel,
  type SignalNode,
} from '@/surfaces/learning/dojo/games/dijkstra/engine/signal';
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
  'Straight wire',
  'The tempting shortcut',
  'Two routes',
  'Dense relay',
  'Boss relay',
];

const MECHANICS = [
  'The closest unsettled node is always safe to lock in — no later detour can undercut it.',
  'A cheap label is only tentative; it is final at the moment its node becomes the closest.',
  'Relaxation publishes a distance only when it is strictly shorter than the one on the label.',
  'Stale queue entries are discarded on sight, so a node never settles twice.',
  'No negative edges means settled distances never move again — that is the whole proof.',
];

/** One per node: a board holds up to 9, and a reused name made the target read as the source. */
const NAMES = ['Base', 'Relay', 'Hop', 'Loop', 'Tower', 'Ridge', 'Beacon', 'Dish', 'Mast'];

const VIEW = { w: 420, h: 240 } as const;

/** Calibrated against the authored Signal Runner ladder (4, 4, 5, 6, 7 settles). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 5 },
  { min: 4, max: 6 },
  { min: 4, max: 7 },
  { min: 5, max: 8 },
  { min: 6, max: 9 },
];

function layout(count: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, index) => {
    const column = index % 3;
    const row = Math.floor(index / 3);
    return { x: 60 + column * 150, y: 55 + row * 75 };
  });
}

function buildEdges(rng: ArcadeRng, count: number, extra: number): SignalEdge[] {
  const edges: SignalEdge[] = [];
  const seen = new Set<string>();
  const add = (a: number, b: number, w: number) => {
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (a === b || seen.has(key)) return;
    seen.add(key);
    edges.push({ a, b, w });
  };
  // A spanning path first, so the target is always reachable from the source.
  for (let key = 1; key < count; key += 1) add(key, key + 1, rng.int(1, 9));
  for (let more = 0; more < extra; more += 1) {
    add(rng.int(1, count), rng.int(1, count), rng.int(1, 9));
  }
  return edges;
}

/** One Dijkstra ladder — this problem's own relay network. */
export function buildSignalArcadeLevels(spec: ProblemArcadeSpec): SignalLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|signal`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const count = Math.min(9, 4 + index + step);
    const positions = layout(count);
    const nodes: SignalNode[] = positions.map((position, order) => ({
      key: order + 1,
      name: NAMES[order % NAMES.length]!,
      x: position.x,
      y: position.y,
    }));
    return pickArcadeLevel<SignalLevel>(() => {
      const draft: SignalLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Settle every node in distance order until ${nodes[count - 1]!.name} is final.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        nodes,
        edges: buildEdges(rng, count, index + 1),
        source: 1,
        target: count,
        par: count,
        view: { ...VIEW },
      };
      return { ...draft, par: referenceRun(draft).order.length };
    }, PAR_WINDOWS[index]!);
  });
}
