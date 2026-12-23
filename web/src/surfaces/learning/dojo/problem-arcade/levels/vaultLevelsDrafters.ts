import {
  applyMove,
  canonicalMove,
  createState,
  gridEdges,
  gridNodes,
  isComplete,
  regexLattice,
  ringNodes,
  runLengthLattice,
  undirectedEdges,
  type VaultLevel,
  type VaultNode,
} from '@/surfaces/learning/dojo/games/memo-dfs/engine/vault';
import { countLabel } from '@/lib/utils/plural';
import type { ArcadeRng } from './arcadeSpec';
import { CYCLIC_RUNG, LETTERS, type VaultDialect } from './vaultLevelsCopy';

interface Dag {
  edges: number[][];
  /** Node order the construction laid the DAG out in, sources first. */
  order: number[];
  /** Spanning parent per node, -1 for the first in order. */
  parent: number[];
}

/** A random DAG whose ids do not give its order away, with sorted out-lists. */
function randomDag(rng: ArcadeRng, count: number, extra: number): Dag {
  const order = rng.shuffle(Array.from({ length: count }, (_, index) => index));
  const edges: number[][] = Array.from({ length: count }, () => []);
  const parent = Array.from({ length: count }, () => -1);
  const seen = new Set<string>();
  const add = (from: number, to: number): void => {
    const key = `${from}-${to}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges[from]!.push(to);
  };
  for (let at = 1; at < count; at += 1) {
    const from = order[rng.int(0, at - 1)]!;
    add(from, order[at]!);
    parent[order[at]!] = from;
  }
  for (let added = 0; added < extra && count > 1; added += 1) {
    const i = rng.int(0, count - 2);
    const j = rng.int(i + 1, count - 1);
    add(order[i]!, order[j]!);
  }
  for (const list of edges) list.sort((a, b) => a - b);
  return { edges, order, parent };
}

/**
 * A back edge into an ancestor still on the stack, added where the canonical
 * walk over the loop-free board opens its LAST nested frame — so the hunt runs
 * through most of the graph before the gray target shows up, instead of
 * ending on the first descent.
 */
function closeLoopLate(rng: ArcadeRng, count: number, dag: Dag): void {
  const probe: VaultLevel = {
    id: 'probe',
    title: '',
    objective: '',
    lesson: '',
    mode: 'cycle',
    shape: 'ring',
    nodes: ringNodes(alphaLabels(count)),
    edges: dag.edges.map((list) => [...list]),
    roots: [...dag.order],
    par: 0,
  };
  let state = createState(probe);
  let latest: { node: number; ancestors: number[] } | null = null;
  while (!isComplete(state)) {
    const move = canonicalMove(probe, state);
    if (!move) break;
    const result = applyMove(probe, state, move);
    if (!result.ok) break;
    if (result.kind === 'descend' && result.target !== undefined) {
      latest = { node: result.target, ancestors: state.stack.map((frame) => frame.node) };
    }
    state = result.state;
  }
  const from = latest?.node ?? dag.order[dag.order.length - 1]!;
  const candidates = latest?.ancestors ?? [];
  const fallback: number[] = [];
  for (let node = dag.parent[from]!; node !== -1; node = dag.parent[node]!) fallback.push(node);
  const to = rng.pick(candidates.length > 0 ? candidates : fallback);
  const list = dag.edges[from]!;
  if (!list.includes(to)) list.push(to);
  list.sort((a, b) => a - b);
}

function alphaLabels(count: number): string[] {
  return Array.from({ length: count }, (_, index) => String.fromCharCode(65 + index));
}

function chainNodes(values: number[]): VaultNode[] {
  return values.map((value, index) => ({
    label: String(value),
    x: values.length === 1 ? 0.5 : index / (values.length - 1),
    y: 0.5,
  }));
}

type Draft = Omit<VaultLevel, 'id' | 'title' | 'lesson' | 'par'> & { objective: string };

function draftTopo(rng: ArcadeRng, index: number, step: number, attempt: number): Draft {
  const count = Math.min(8, [4, 5, 5, 6, 7][index]! + (step > 0 && index > 1 ? 1 : 0));
  const dag = randomDag(rng, count, index + (attempt % 2));
  return {
    mode: 'topo',
    shape: 'ring',
    nodes: ringNodes(alphaLabels(count)),
    edges: dag.edges,
    // Sources first. Opening roots in id order would finish the sinks before
    // anything nests, and a DFS drill whose stack never holds two frames is
    // not a DFS drill.
    roots: [...dag.order],
    objective: `Finish all ${countLabel(count, 'node')} depth-first; the finish list reversed is the order.`,
  };
}

function draftLongest(rng: ArcadeRng, index: number, step: number, attempt: number): Draft {
  const dims = (
    step > 0
      ? [
          [2, 2],
          [2, 3],
          [2, 3],
          [2, 4],
          [3, 3],
        ]
      : [
          [2, 2],
          [2, 2],
          [2, 3],
          [2, 3],
          [3, 3],
        ]
  )[index]!;
  const [rows, cols] = dims as [number, number];
  // Later attempts lean on repeats: an equal neighbour is no edge, which is
  // how a 3×3 board stays inside par.
  const top = attempt < 8 ? 9 : 5;
  const values = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => rng.int(1, top)),
  );
  return {
    mode: 'longest',
    shape: 'grid',
    nodes: gridNodes(values),
    edges: gridEdges(values),
    roots: Array.from({ length: rows * cols }, (_, node) => node),
    objective: `Stamp every cell of the ${rows}×${cols} grid with 1 + the best answer among its strictly-larger neighbours.`,
  };
}

function draftCloneGraph(rng: ArcadeRng, index: number, step: number, attempt: number): Draft {
  // Rung 4 is titled for a wider graph, so it has to carry a node the rung
  // before it does not: a repeat of 4 would ship two boards of the same size
  // under two different promises.
  const count = [3, 3, 4, 5, 6][index]! + (step > 1 && index === 4 ? 1 : 0);
  const pairs: [number, number][] = [];
  const seen = new Set<string>();
  const add = (a: number, b: number): void => {
    if (a === b) return;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push([a, b]);
  };
  for (let node = 1; node < count; node += 1) add(rng.int(0, node - 1), node);
  const extra = [0, 1, 1, 2, 2][index]! + (attempt % 2);
  for (let added = 0; added < extra; added += 1) add(rng.int(0, count - 1), rng.int(0, count - 1));
  return {
    mode: 'clone',
    shape: 'ring',
    nodes: ringNodes(Array.from({ length: count }, (_, node) => String(node + 1))),
    edges: undirectedEdges(count, pairs),
    roots: [0],
    objective: `Deep-copy ${countLabel(count, 'node')} and ${countLabel(pairs.length, 'edge')}: allocate on entry, link every neighbour.`,
  };
}

function draftCloneList(rng: ArcadeRng, index: number, _step: number, attempt: number): Draft {
  const count = [3, 4, 5, 5, 6][index]!;
  const values = Array.from({ length: count }, () => rng.int(1, 9));
  // Even the opening rung carries one random pointer: a bare next-chain is not
  // the problem, and the objective below would be describing a pointer the
  // board does not have.
  const randoms = Math.max(1, [1, 1, 2, 3, 4][index]! + (attempt % 2));
  const edges: number[][] = values.map((_, node) => (node + 1 < count ? [node + 1] : []));
  const targets = rng.shuffle(Array.from({ length: count }, (_, node) => node)).slice(0, randoms);
  for (const node of targets) edges[node]!.push(rng.int(0, count - 1));
  const pointers = edges.reduce((sum, list) => sum + list.length, 0) - (count - 1);
  return {
    mode: 'clone',
    shape: 'chain',
    nodes: chainNodes(values),
    edges,
    roots: [0],
    objective: `Copy the ${count}-node list: the next chain first, then ${countLabel(pointers, 'random pointer')} — every target off the cache.`,
  };
}

function draftCycle(rng: ArcadeRng, index: number, step: number, attempt: number): Draft {
  // A loop ends the walk the moment it is seen: applyMove's cycle branch settles
  // the board on the first gray edge, so a cyclic rung never gets to charge for
  // the nodes behind the loop. Those rungs therefore need a markedly bigger
  // board than the ones that prove there is none, or their par can never reach
  // the window their place on the ladder asks for.
  const count = Math.min(
    12,
    (CYCLIC_RUNG[index]! ? [4, 6, 6, 9, 11] : [4, 6, 6, 7, 8])[index]! +
      (step > 1 && index > 2 ? 1 : 0),
  );
  const dag = randomDag(rng, count, index + (attempt % 2));
  const cyclic = CYCLIC_RUNG[index]!;
  if (cyclic) closeLoopLate(rng, count, dag);
  return {
    mode: 'cycle',
    shape: 'ring',
    nodes: ringNodes(alphaLabels(count)),
    edges: dag.edges,
    roots: [...dag.order],
    objective: cyclic
      ? `Find the loop among ${countLabel(count, 'node')}: flag the edge into a gray node.`
      : `Prove ${countLabel(count, 'node')} hold no loop: every root must finish black.`,
  };
}

/**
 * A pattern drawn mostly from the string's own letters, starred often: that is
 * what makes two branches land on the same (i, j) state, so the vault is read
 * instead of the lattice being searched twice.
 */
function randomPattern(rng: ArcadeRng, s: string, raw: number): string {
  let pattern = '';
  let stars = 0;
  for (let at = 0; at < raw; at += 1) {
    const roll = rng.int(0, 5);
    pattern += roll === 0 ? '.' : roll === 1 ? rng.pick(LETTERS) : s[rng.int(0, s.length - 1)]!;
    if (rng.int(0, 2) > 0 || (at === raw - 1 && stars === 0)) {
      pattern += '*';
      stars += 1;
    }
  }
  return pattern;
}

function draftRegex(rng: ArcadeRng, index: number, _step: number, attempt: number): Draft {
  const s = Array.from({ length: [2, 2, 2, 3, 3][index]! }, () => rng.pick(LETTERS)).join('');
  // Two starred groups over the same alphabet are what makes "skip the pair"
  // and "consume one character" land on one (i, j) — that state is the vault
  // read the later rungs are named for.
  const p =
    index >= 1 && index !== 2 && attempt % 2 === 0
      ? `${rng.pick(LETTERS)}*${randomPattern(rng, s, [1, 2, 2, 2, 3][index]!)}`
      : randomPattern(rng, s, [2, 3, 3, 3, 4][index]!);
  const lattice = regexLattice(s, p);
  return {
    mode: 'match',
    shape: 'lattice',
    ...lattice,
    objective: `Does "${s}" match "${p}"? Search the (i, j) states, OR each star's branches.`,
  };
}

function randomEncoding(rng: ArcadeRng, length: number): string {
  let text = '';
  for (let at = 0; at < length; at += 1) {
    text += rng.int(0, 2) === 0 ? String(rng.int(1, 3)) : rng.pick(LETTERS);
  }
  return text;
}

/** One string the encoding could stand for: every digit spelled out in letters. */
function decodeEncoding(rng: ArcadeRng, encoded: string): string {
  let text = '';
  for (const ch of encoded) {
    text += ch >= '1' && ch <= '9' ? rng.pick(LETTERS).repeat(Number(ch)) : ch;
  }
  return text;
}

/** Re-encode a plain string with a few of its letters folded into digit runs. */
function reencode(rng: ArcadeRng, plain: string): string {
  let text = '';
  let at = 0;
  while (at < plain.length) {
    const run = Math.min(rng.int(1, 3), plain.length - at);
    text += rng.int(0, 1) === 0 ? String(run) : plain.slice(at, at + run);
    at += run;
  }
  return text;
}

/**
 * Two encodings whose leading digit run carries the same total either way it is
 * parsed: "12" reads as twelve, or as one then two, and the two readings meet
 * again on one (i, j, diff). That meeting is the only way this lattice is ever
 * asked for a state twice — every board small enough for the opening windows is
 * a chain — so it is what the read rungs are built from.
 */
function twinRunEncodings(rng: ArcadeRng, index: number, attempt: number): [string, string] {
  const first = rng.int(1, 3);
  const second = rng.int(1, 3);
  const tail = [0, 0, 0, 0, 1][index]! + (attempt % 2);
  const letters = (): string => Array.from({ length: tail }, () => rng.pick(LETTERS)).join('');
  const s1 = `${first}${second}${letters()}`;
  const flip = attempt % 4 < 2;
  let s2 = `${flip ? second : first}${flip ? first : second}${letters()}`;
  if (s1 === s2) s2 = `${s2}${rng.pick(LETTERS)}`;
  return [s1, s2];
}

function draftRunLength(rng: ArcadeRng, index: number, _step: number, attempt: number): Draft {
  if (index >= 2) {
    const [a, b] = twinRunEncodings(rng, index, attempt);
    const twin = runLengthLattice(a, b);
    return {
      mode: 'match',
      shape: 'lattice',
      ...twin,
      objective: `Could "${a}" and "${b}" decode to one string? Search (i, j, diff) states.`,
    };
  }
  const length = [2, 3, 3, 4, 5][index]!;
  let s1 = randomEncoding(rng, length);
  // Every other draw encodes a string s1 really can decode to, so the ladder
  // holds "yes" boards as well as "no" ones.
  let s2 = attempt % 2 === 0 ? reencode(rng, decodeEncoding(rng, s1)) : randomEncoding(rng, length);
  // Two plain strings never open a digit run — nothing to reconcile.
  if (!/\d/.test(s1) && !/\d/.test(s2)) s1 = `${s1.slice(0, -1)}${rng.int(1, 3)}`;
  if (s1 === s2) s2 = `${rng.int(1, 3)}${s2.slice(1)}`;
  const lattice = runLengthLattice(s1, s2);
  return {
    mode: 'match',
    shape: 'lattice',
    ...lattice,
    objective: `Could "${s1}" and "${s2}" decode to one string? Search (i, j, diff) states.`,
  };
}

export const DRAFTERS: Record<
  VaultDialect,
  (rng: ArcadeRng, index: number, step: number, attempt: number) => Draft
> = {
  topo: draftTopo,
  longest: draftLongest,
  'clone-graph': draftCloneGraph,
  'clone-list': draftCloneList,
  cycle: draftCycle,
  regex: draftRegex,
  runlength: draftRunLength,
};
