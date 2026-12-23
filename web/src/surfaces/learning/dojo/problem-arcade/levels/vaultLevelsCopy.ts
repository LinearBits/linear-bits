import type { VaultMode } from '@/surfaces/learning/dojo/games/memo-dfs/engine/vault';
import type { ParWindow, ProblemArcadeSpec } from './arcadeSpec';

export type VaultDialect =
  'topo' | 'longest' | 'clone-graph' | 'clone-list' | 'cycle' | 'regex' | 'runlength';

export const MODE_OF: Record<VaultDialect, VaultMode> = {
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

export function vaultDialectFor(spec: ProblemArcadeSpec): VaultDialect {
  const pinned = DIALECT_BY_PROBLEM[spec.pluginId];
  if (pinned) return pinned;
  const haystack = `${spec.pattern} ${spec.nextMove} ${spec.title}`.toLowerCase();
  const hit = DIALECT_BY_PHRASE.find(([test]) => test.test(haystack));
  return hit ? hit[1] : 'topo';
}

/** What each rung stresses; MECHANICS is written against this, rung for rung. */
const LAWS = ['enter', 'reuse', 'return', 'stack', 'whole'] as const;

export type VaultLaw = (typeof LAWS)[number];

/**
 * A dialect whose vault can only be read on a board too big for the early par
 * windows moves the read rung later, so the rung named for the vault is a rung
 * whose board actually holds a repeated state.
 */
export const LAW_ORDER: Record<VaultDialect, readonly VaultLaw[]> = {
  topo: LAWS,
  longest: LAWS,
  'clone-graph': LAWS,
  'clone-list': LAWS,
  cycle: LAWS,
  regex: LAWS,
  runlength: ['enter', 'return', 'reuse', 'stack', 'whole'],
};

export const MECHANICS: Record<VaultLaw, string> = {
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
export const MECHANIC_VARIANTS = {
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

export const TITLES: Record<VaultDialect, readonly string[]> = {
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
export const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 8, max: 14 },
  { min: 12, max: 18 },
  { min: 15, max: 21 },
  { min: 17, max: 24 },
  { min: 20, max: 28 },
];

/** Whether each cycle rung hides a loop — the titles above promise exactly this. */
export const CYCLIC_RUNG = [false, true, false, true, true] as const;

export const LETTERS = ['a', 'b'] as const;

/** Draws per rung, and how many of them insist on the rung's own shape. */
export const DRAW_ATTEMPTS = 48;
export const STRICT_ATTEMPTS = 32;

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

export function vaultLesson(
  spec: ProblemArcadeSpec,
  index: number,
  mechanic: string,
  dialect: VaultDialect,
): string {
  return `${mechanic} ${spec.title}: ${DIALECT_LESSONS[dialect][index]!}`;
}
