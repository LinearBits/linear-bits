import {
  applyMove,
  canonicalMove,
  createState,
  gridEdges,
  gridNodes,
  isComplete,
  mustReturn,
  nextEdge,
  regexLattice,
  ringNodes,
  runLengthLattice,
  simulateCanonical,
  undirectedEdges,
  vaultAudit,
  type VaultLevel,
  type VaultMode,
  type VaultNode,
} from '@/surfaces/learning/dojo/games/memo-dfs/engine/vault';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/**
 * The board a problem's recursion actually runs over. Two of these share an
 * engine mode (clone graph and the random-pointer list both memoize on entry;
 * both longest-increasing-path twins fold 1 + max) but draw different graphs.
 */
type VaultDialect =
  | 'topo'
  | 'longest'
  | 'clone-graph'
  | 'clone-list'
  | 'cycle'
  | 'regex'
  | 'runlength';

const MODE_OF: Record<VaultDialect, VaultMode> = {
  topo: 'topo',
  longest: 'longest',
  'clone-graph': 'clone',
  'clone-list': 'clone',
  cycle: 'cycle',
  regex: 'match',
  runlength: 'match',
};

/** Every problem this game serves, pinned to the recursion its recipe names. */
const DIALECT_BY_PROBLEM: Record<string, VaultDialect> = {
  'imp-0-02-clone-graph': 'clone-graph',
  'prep-linked-lists-deep-copy-random-pointers': 'clone-list',
  'imp-23-detect-cycle': 'cycle',
  'prep-matrices-longest-increasing-path': 'longest',
  'prep-matrices-longest-increasing-path-in-a-matrix': 'longest',
  'imp-82-regular-expression-matching': 'regex',
  'imp-57-check-if-an-original-string-exists-given-two-enc': 'runlength',
  'imp-0-08-topological-sort-with-dfs': 'topo',
};

/** Full recipe phrases, for a problem routed here that the table above does not name. */
const DIALECT_BY_PHRASE: readonly [RegExp, VaultDialect][] = [
  [/dfs clone with hash map/, 'clone-graph'],
  [/clone next and random recursively/, 'clone-list'],
  [/cycle detection dfs/, 'cycle'],
  [/longest increasing path/, 'longest'],
  [/memoized string-and-pattern state search/, 'regex'],
  [/memoized dfs \(i, j, diff\)/, 'runlength'],
  [/topological sort dfs post-order/, 'topo'],
];

function vaultDialectFor(spec: ProblemArcadeSpec): VaultDialect {
  const pinned = DIALECT_BY_PROBLEM[spec.pluginId];
  if (pinned) return pinned;
  const haystack = `${spec.pattern} ${spec.nextMove} ${spec.title}`.toLowerCase();
  const hit = DIALECT_BY_PHRASE.find(([test]) => test.test(haystack));
  return hit ? hit[1] : 'topo';
}

/** What each rung stresses; MECHANICS is written against this, rung for rung. */
const LAWS = ['enter', 'reuse', 'return', 'stack', 'whole'] as const;

type VaultLaw = (typeof LAWS)[number];

/**
 * A dialect whose vault can only be read on a board too big for the early par
 * windows moves the read rung later, so the rung named for the vault is a rung
 * whose board actually holds a repeated state.
 */
const LAW_ORDER: Record<VaultDialect, readonly VaultLaw[]> = {
  topo: LAWS,
  longest: LAWS,
  'clone-graph': LAWS,
  'clone-list': LAWS,
  cycle: LAWS,
  regex: LAWS,
  runlength: ['enter', 'return', 'reuse', 'stack', 'whole'],
};

const MECHANICS: Record<VaultLaw, string> = {
  enter:
    'Descend only into a white node: it turns gray while its frame is on the stack and black when that frame returns.',
  reuse:
    'A stamped node is never entered twice — its answer is read from the vault with one key, and that read is the whole saving.',
  return:
    'A frame returns only when it has nothing left to ask, and the return is what paints its node black.',
  stack:
    'The call stack is the recursion made visible: only the top frame acts, and what a child returns folds into its parent.',
  whole:
    'Every node is entered once and every edge is consumed once — the O(V+E) over states that the memo buys.',
};

/**
 * The same law, worded for a board that does something else. Cycle mode stamps
 * nothing, match mode returns early on a yes, and only longest and match fold a
 * child's return into its parent — so a rung gets the sentence its own run can
 * be checked against, never the family's.
 */
const MECHANIC_VARIANTS = {
  /** cycle mode never writes a memo: the colour is the whole state. */
  cycleReuse:
    'A black node is never entered twice — every path out of it was already exhausted loop-free, so one key answers that edge and skips its whole subtree.',
  /** a board the recursion never revisits: honest about a vault that is only written. */
  coldReuse:
    'No state on this board is asked for twice, so the vault is only ever written — one stamp per state, and it pays the moment two branches land on the same state.',
  matchReturn:
    'A frame returns when it has nothing left to ask — or the moment one branch answers yes, because the OR is already settled — and the return is what paints its node black.',
  flatStack:
    'The call stack is the recursion made visible: only the top frame acts, and a child hands nothing back — what it left behind (its stamp, or just its colour) is everything the parent needs.',
  matchWhole:
    'Every state the search actually reaches costs one frame and every edge one key — and the OR stops the moment a branch says yes, so the rest is never searched at all.',
  cycleWholeEarly:
    'The hunt ends on the first edge into gray: everything black behind it was already proved loop-free, and no other edge cost more than one key.',
  cycleWhole:
    'Every node is entered once and every edge is consumed once — the O(V+E) the three colours buy, with nothing stamped but the colours themselves.',
} as const;

const TITLES: Record<VaultDialect, readonly string[]> = {
  topo: ['First frames', 'Finish list', 'Reverse at the end', 'Deep stack', 'The whole order'],
  longest: [
    'One cell up',
    'Read the vault',
    '1 + best child',
    'Every cell a root',
    'The whole grid',
  ],
  'clone-graph': [
    'Copy on entry',
    'Link back',
    'Copies in a loop',
    'Wider graph',
    'The whole clone',
  ],
  'clone-list': [
    'Next first',
    'Random from the vault',
    'Longer chain',
    'More pointers',
    'The whole list',
  ],
  cycle: [
    'Prove no loop',
    'Gray means loop',
    'No loop, more roots',
    'Loop down deep',
    'Whole verdict',
  ],
  regex: [
    'Star opens two',
    'Skip or consume',
    'Short circuit',
    'Longer pattern',
    'The whole lattice',
  ],
  runlength: [
    'Digit run',
    'Reconcile diff',
    'Letters against diff',
    'Longer encodings',
    'The whole check',
  ],
};

/**
 * A rising ladder, sized from the authored Three Colours levels (12, 15, 17,
 * 16 and 21 actions — the authored ladder is not itself monotone, so these are
 * the range those five sit in, not a window each). A generated rung has to land
 * inside its window or it is redrawn.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 8, max: 14 },
  { min: 12, max: 18 },
  { min: 15, max: 21 },
  { min: 17, max: 24 },
  { min: 20, max: 28 },
];

/** Whether each cycle rung hides a loop — the titles above promise exactly this. */
const CYCLIC_RUNG = [false, true, false, true, true] as const;

const LETTERS = ['a', 'b'] as const;

/** Draws per rung, and how many of them insist on the rung's own shape. */
const DRAW_ATTEMPTS = 48;
const STRICT_ATTEMPTS = 32;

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
  const parent = new Array<number>(count).fill(-1);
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

/** Everything about a candidate board that its rung's copy is allowed to claim. */
interface RunFacts {
  /** Edges the canonical run answered from the vault instead of by descending. */
  memoHits: number;
  /** Times the run returned on a yes with edges still unasked. */
  shortCircuits: number;
  /** Deepest the call stack ever got. */
  maxDepth: number;
  /** Descend keys the run pressed. */
  descends: number;
  /** Nodes whose out-list holds a real decision. */
  branchNodes: number;
  /** Every node entered and every edge decided — no branch left unsearched. */
  covered: boolean;
}

function runFacts(level: VaultLevel): RunFacts {
  let state = createState(level);
  let shortCircuits = 0;
  let maxDepth = 0;
  let descends = 0;
  while (!isComplete(state)) {
    if (mustReturn(level, state) && nextEdge(level, state) !== null) shortCircuits += 1;
    const move = canonicalMove(level, state);
    if (!move) break;
    const result = applyMove(level, state, move);
    if (!result.ok) break;
    if (result.kind === 'descend') descends += 1;
    state = result.state;
    maxDepth = Math.max(maxDepth, state.stack.length);
  }
  const edgeCount = level.edges.reduce((sum, list) => sum + list.length, 0);
  return {
    memoHits: Object.values(state.consumed).filter((how) => how === 'memo').length,
    shortCircuits,
    maxDepth,
    descends,
    branchNodes: level.edges.filter((list) => list.length > 1).length,
    covered:
      Object.keys(state.consumed).length === edgeCount &&
      state.colour.every((colour) => colour === 2),
  };
}

/**
 * The shape a rung has to have before its copy is true of it: a DFS rung whose
 * stack never holds two frames is not a DFS rung, and a rung named for the
 * vault has to be a board the recursion really revisits. Enforced on the first
 * two thirds of the draws; a sound board is still accepted after that, and the
 * lesson is then worded from what the board actually does.
 */
function meetsShape(dialect: VaultDialect, index: number, facts: RunFacts): boolean {
  switch (dialect) {
    case 'topo':
    case 'cycle':
      return index === 0 ? facts.descends >= 1 && facts.maxDepth >= 2 : facts.maxDepth >= 3;
    case 'regex':
      // Rung 3 is the short-circuit rung; the rest want the vault read.
      return index === 2 ? facts.shortCircuits >= 1 : index === 0 || facts.memoHits >= 1;
    case 'runlength':
      // Every board small enough for the first two windows is a chain the
      // recursion never revisits, so those rungs ask for a real decision
      // instead and the read rung is moved down the ladder (LAW_ORDER).
      return index >= 2 ? facts.memoHits >= 1 : facts.branchNodes >= 1;
    case 'longest':
    case 'clone-graph':
    case 'clone-list':
      // The same depth rule as topo and cycle — falling through to a bare
      // `true` here let a rung ship with a single descent, which is a lookup
      // table with extra steps, not a recursion. Rung 2 is the one titled for
      // the vault in both ladders, so it also has to be a board the recursion
      // really lands on twice.
      if (index === 0) return facts.descends >= 1 && facts.maxDepth >= 2;
      return facts.maxDepth >= 3 && (index !== 1 || facts.memoHits >= 1);
  }
}

/** The law, worded against the run this very board produces. */
function mechanicFor(law: VaultLaw, mode: VaultMode, facts: RunFacts): string {
  switch (law) {
    case 'reuse':
      if (mode === 'cycle') return MECHANIC_VARIANTS.cycleReuse;
      return facts.memoHits > 0 ? MECHANICS.reuse : MECHANIC_VARIANTS.coldReuse;
    case 'return':
      return mode === 'match' ? MECHANIC_VARIANTS.matchReturn : MECHANICS.return;
    case 'stack':
      // Only longest and match fold a child's return into the parent frame;
      // topo, clone and cycle copy the parent through untouched.
      return mode === 'longest' || mode === 'match' ? MECHANICS.stack : MECHANIC_VARIANTS.flatStack;
    case 'whole':
      if (mode === 'cycle') {
        return facts.covered ? MECHANIC_VARIANTS.cycleWhole : MECHANIC_VARIANTS.cycleWholeEarly;
      }
      if (mode === 'match' && (!facts.covered || facts.shortCircuits > 0)) {
        return MECHANIC_VARIANTS.matchWhole;
      }
      return MECHANICS.whole;
    default:
      return MECHANICS[law];
  }
}

/** The Recall examples use fixed nodes and strings; these lines fit every generated board. */
const DIALECT_LESSONS: Record<VaultDialect, readonly string[]> = {
  topo: [
    'In DFS topological sort, enter each unvisited neighbor before finishing its parent.',
    'A finished neighbor needs no second visit; its place in the finish list is already fixed.',
    'Append a node only after every edge out of it has been handled.',
    'The recursion stack keeps the unfinished ancestors separate from the finished list.',
    'Reverse the finish list to place every prerequisite before the nodes it leads to.',
  ],
  longest: [
    'From a matrix cell, descend only to strictly larger neighbors.',
    'The cached answer for a cell is reused whenever another path reaches it.',
    'Finish a cell with one plus the best length returned by its larger neighbors.',
    'Strictly increasing moves prevent a path from looping back to an earlier value.',
    'Try every cell as a start; the largest cached path length is the answer.',
  ],
  'clone-graph': [
    'Create and store each node copy before walking its neighbors.',
    'A later edge to a copied node reuses that copy instead of creating another.',
    'Connect each copied edge to the neighbor copy returned by the walk.',
    'Storing a copy before descent lets a cycle point back to that same copy.',
    'One copy per reachable node and one visit per edge complete the deep copy.',
  ],
  'clone-list': [
    'Store a list node copy before following its next or random pointer.',
    'A pointer to an already copied node reads that same copy from the cache.',
    'Connect both pointers to copies, never to nodes in the original list.',
    'A random pointer can revisit an earlier node; the cache closes that link safely.',
    'Each original node gets one copy even when several pointers target it.',
  ],
  cycle: [
    'A gray node is still on the DFS stack; an edge into gray proves a cycle.',
    'An edge into black leads to a node already checked without finding a loop.',
    'Paint a node black only after every outgoing edge has been checked.',
    'If one root finishes without a loop, continue from the next white root.',
    'The search stops on a gray back edge or after every reachable node finishes black.',
  ],
  regex: [
    'A state asks whether the remaining text matches the remaining pattern.',
    'Memoize each text-and-pattern position so two branches share settled work.',
    'At a star, skipping the pair and consuming a matching character are alternative branches.',
    'One true branch settles the state; no other branch needs to run afterward.',
    'The start state answers whether the whole text matches the whole pattern.',
  ],
  runlength: [
    'Track positions in both encodings plus the unmatched character-count difference.',
    'Memoize a position-and-difference state before exploring it again.',
    'A digit run changes the difference by the number of characters it represents.',
    'A literal can consume an unmatched position or match the opposing literal when the difference is zero.',
    'The two encodings agree only when both positions reach the end with zero difference.',
  ],
};

function vaultLesson(
  spec: ProblemArcadeSpec,
  index: number,
  mechanic: string,
  dialect: VaultDialect,
): string {
  return `${mechanic} ${spec.title}: ${DIALECT_LESSONS[dialect][index]!}`;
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

const DRAFTERS: Record<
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

/**
 * One memoized-DFS ladder — this problem's own state graph, in the dialect its
 * recipe names. Every rung is scored by the canonical recursion over it, and a
 * board that recursion cannot settle (or that lies about its answer) is thrown
 * away before it can become a level.
 */
export function buildMemoDfsArcadeLevels(spec: ProblemArcadeSpec): VaultLevel[] {
  const dialect = vaultDialectFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|vault`);
  const step = difficultyStep(spec.difficulty);
  const draft = DRAFTERS[dialect];
  const mode = MODE_OF[dialect];
  // Two rungs drawing the same board is a ladder with a rung missing, so a
  // repeat is redrawn while the stream still has draws to give.
  const seen = new Set<string>();
  const shapeOf = (level: VaultLevel): string =>
    JSON.stringify([level.edges, level.nodes.map((node) => node.label), level.roots]);
  const ladder = LAW_ORDER[dialect].map((law, index) => {
    const level = pickArcadeLevel<VaultLevel>(
      (attempt) => {
        const board = draft(rng, index, step, attempt);
        const reject = (level: VaultLevel): VaultLevel => ({
          ...level,
          par: Number.MAX_SAFE_INTEGER,
        });
        const base: VaultLevel = {
          ...board,
          id: arcadeLevelId(index),
          title: TITLES[dialect][index]!,
          lesson: vaultLesson(spec, index, MECHANICS[law], dialect),
          par: 3,
        };
        if (base.nodes.length > 14 || base.mode !== mode) return reject(base);
        try {
          const run = simulateCanonical(base);
          const scored = { ...base, par: run.actions };
          if (vaultAudit(scored) !== null) return reject(base);
          const facts = runFacts(scored);
          if (attempt < STRICT_ATTEMPTS) {
            if (!meetsShape(dialect, index, facts)) return reject(base);
            if (seen.has(shapeOf(scored))) return reject(base);
          }
          // The lesson is written last, from the run this board really produces,
          // so no rung can claim a vault read or a full sweep it does not have.
          return {
            ...scored,
            lesson: vaultLesson(spec, index, mechanicFor(law, mode, facts), dialect),
          };
        } catch {
          return reject(base);
        }
      },
      PAR_WINDOWS[index]!,
      DRAW_ATTEMPTS,
    );
    seen.add(shapeOf(level));
    return level;
  });
  return ladder;
}
