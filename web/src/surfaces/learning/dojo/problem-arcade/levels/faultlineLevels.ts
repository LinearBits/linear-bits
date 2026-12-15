import {
  simulateCanonical,
  type FaultLineLevel,
} from '@/surfaces/learning/dojo/games/bridges/engine/faultline';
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
  'Everything is the only way in',
  'The loop protects itself',
  'One tunnel between two loops',
  'The tunnel that reaches back',
  'The whole survey',
];

/** Index-for-index with the shape each slot builds below. */
const MECHANICS = [
  'A line of caverns loops nowhere, so every tunnel you climb back out of is the only way in.',
  'A loop rescues its own tunnels; only the tail hanging off it can be a single point of failure.',
  'Two loops joined by one tunnel: nothing inside either loop is fragile, and the joining tunnel is.',
  'A chord thrown across a loop lets the depths reach back above you, and reaching back is what saves a tunnel.',
  'A real network mixes both: loops that protect themselves, and links whose loss splits the map in two.',
];

/**
 * Calibrated against the authored Fault Line ladder (12, 14, 19, 20, 25). Par is
 * fully determined by the board — a connected simple graph always costs
 * nodes + 2 · tunnels - 1 — so every window is sized around the shape its slot
 * draws at all three difficulties.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 10, max: 19 },
  { min: 12, max: 22 },
  { min: 17, max: 27 },
  { min: 14, max: 24 },
  { min: 20, max: 29 },
];

type Tunnel = [number, number];

interface Cave {
  nodes: number;
  edges: Tunnel[];
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from }, (_, index) => from + index);
}

/** A closed loop over `size` consecutive caverns starting at `from`. */
function loop(from: number, size: number): Tunnel[] {
  return range(0, size).map((index) => [from + index, from + ((index + 1) % size)] as Tunnel);
}

function chain(nodes: number[]): Tunnel[] {
  return nodes.slice(1).map((node, index) => [nodes[index]!, node] as Tunnel);
}

/**
 * The survey always starts at cavern 0 AND the board pins cavern i to ring slot
 * i, so a labelling is both the walk order and the drawing. Rotating the labels
 * — reading the shape backwards first, half the time — is a real change of
 * board: a different cavern is the mouth of the cave, the walk order flips, and
 * different tunnels end up carrying the verdicts. What it does not do is
 * scramble the picture. Every shape below is labelled along the ring so its
 * tunnels draw without a crossing, and a rotation or a reflection of a circle
 * moves all of them together, so the objective still names a shape the player
 * can see. (A free shuffle, which this used to be, does not: it left the ring
 * drawing a hairball while the copy promised a line or two loops.)
 */
function relabel(rng: ArcadeRng, cave: Cave): Cave {
  const size = cave.nodes;
  const offset = rng.int(0, size - 1);
  const reversed = rng.int(0, 1) === 1;
  const order = range(0, size).map(
    (index) => (((reversed ? offset - index : offset + index) % size) + size) % size,
  );
  const edges = cave.edges
    .map(([a, b]) => {
      const x = order[a]!;
      const y = order[b]!;
      return (x < y ? [x, y] : [y, x]) as Tunnel;
    })
    .sort((left, right) => left[0] - right[0] || left[1] - right[1]);
  return { nodes: cave.nodes, edges };
}

/**
 * Every shape numbers its caverns along the ring, and anything hanging off a
 * loop hangs off one END of that loop's arc. A loop of consecutive caverns
 * draws as an arc plus the one chord that closes it, and a chord is only
 * crossed by a tunnel with exactly one end strictly inside it — which is why a
 * tail or a link is joined at an end, never in the middle.
 */
function shapeFor(rng: ArcadeRng, index: number, step: number): Cave {
  if (index === 0) {
    // A line: no loop anywhere, so every tunnel is a fault line.
    const nodes = 5 + step;
    return { nodes, edges: chain(range(0, nodes)) };
  }
  if (index === 1) {
    // One loop with a tail — only the tail can break. Every cavern of a loop
    // looks the same to the survey, so which end the tail hangs off is a
    // relabelling, not a different cave.
    const nodes = 5 + step;
    const size = 3 + rng.int(0, Math.min(1 + step, nodes - 4));
    const attach = rng.int(0, 1) === 0 ? 0 : size - 1;
    return {
      nodes,
      edges: [...loop(0, size), [attach, size], ...chain(range(size, nodes))],
    };
  }
  if (index === 2) {
    // Two loops with exactly one tunnel across: that tunnel is the only bridge.
    // The loops take neighbouring arcs of the ring and the link joins two ends
    // that already sit side by side, so the board reads as what it is.
    const nodes = 6 + step;
    const first = 3 + rng.int(0, nodes - 6);
    const second = nodes - first;
    const across: Tunnel = rng.int(0, 1) === 0 ? [first - 1, first] : [0, nodes - 1];
    return {
      nodes,
      edges: [...loop(0, first), ...loop(first, second), across],
    };
  }
  if (index === 3) {
    // A loop with a chord across it, plus a tail the chord cannot help.
    const nodes = 5 + step;
    const size = 4 + rng.int(0, nodes - 5);
    const chord = 2 + rng.int(0, size - 4);
    const attach = rng.int(0, 1) === 0 ? 0 : size - 1;
    return {
      nodes,
      edges: [...loop(0, size), [0, chord], [attach, size], ...chain(range(size, nodes))],
    };
  }
  // A mixed cave: a triangle, a link across, a second loop, and a dead end.
  const ring = step > 0 ? 4 : 3;
  const nodes = 4 + ring;
  const edges: Tunnel[] = [
    ...loop(0, 3),
    [rng.int(0, 1) === 0 ? 0 : 2, 3],
    ...loop(3, ring),
    [rng.int(0, 1) === 0 ? 3 : nodes - 2, nodes - 1],
  ];
  // Hard caves get a chord across the second loop, saving tunnels inside it.
  if (step > 1)
    edges.push(
      rng.pick<Tunnel>([
        [3, 5],
        [4, 6],
      ]),
    );
  return { nodes, edges };
}

function objectiveFor(index: number, cave: Cave): string {
  if (index === 0) {
    return `Number ${countLabel(cave.nodes, 'cavern')} in a line — every tunnel is the only way in.`;
  }
  if (index === 1) {
    // A verdict follows a climb, and every cavern below the mouth is climbed out
    // of exactly once — so the count to promise is caverns - 1, not tunnels. The
    // extra tunnel here is the one that closes the loop: it is recorded with b
    // and never judged.
    return `One loop, one tail: ${countLabel(cave.nodes - 1, 'tunnel')} to judge on the way out.`;
  }
  if (index === 2) {
    return 'Two loops joined by a single tunnel — find the one that matters.';
  }
  if (index === 3) {
    return 'A chord across the loop rewrites which tunnels are fragile.';
  }
  return `A mixed cave of ${countLabel(cave.nodes, 'cavern')}: loops, a link across, and a dead end.`;
}

/** One bridge-finding ladder — this problem's own cave system. */
export function buildFaultlineArcadeLevels(spec: ProblemArcadeSpec): FaultLineLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|faultline`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<FaultLineLevel>(() => {
      const cave = relabel(rng, shapeFor(rng, index, step));
      const draft: FaultLineLevel = {
        id: arcadeLevelId(index),
        title,
        objective: objectiveFor(index, cave),
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        nodes: cave.nodes,
        edges: cave.edges,
        par: 18,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A cave the canonical survey cannot finish is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
