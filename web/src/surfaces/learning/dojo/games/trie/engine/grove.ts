/**
 * Pure trie engine for the Prefix Grove dojo game.
 * Every op is the same walk: one letter, one edge, one node. Inserting grows a
 * branch as it walks; searching fails the instant an edge is missing — which is
 * exactly why a trie answers prefix questions without scanning a dictionary.
 */

type GroveOpKind = 'insert' | 'search' | 'startsWith';

export interface GroveOp {
  kind: GroveOpKind;
  word: string;
}

export interface GroveLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Words already in the grove when the level starts. */
  seed: string[];
  ops: GroveOp[];
  par: number;
}

interface GroveNode {
  /** The letter on the edge into this node; '' for the root. */
  letter: string;
  parent: number | null;
  children: Readonly<Record<string, number>>;
  end: boolean;
}

export interface GroveState {
  nodes: readonly GroveNode[];
  /** Node the walk is standing on. */
  cursor: number;
  /** Letters of the current word already walked. */
  at: number;
  opAt: number;
  done: boolean;
}

export type GroveMove = { kind: 'letter'; letter: string } | { kind: 'claim' } | { kind: 'reject' };

type GroveMoveError =
  | 'done'
  | 'wrongLetter'
  | 'noEdge'
  | 'wordDone'
  | 'notAtEnd'
  | 'notWord'
  | 'stillWalking'
  | 'reallyThere';

export type GroveMoveResult =
  | { ok: true; state: GroveState; kind: GroveMove['kind']; grew: boolean }
  | { ok: false; reason: GroveMoveError; expected?: string };

function emptyRoot(): GroveNode {
  return { letter: '', parent: null, children: {}, end: false };
}

function insertWord(nodes: GroveNode[], word: string): void {
  let cursor = 0;
  for (const letter of word) {
    const child = nodes[cursor]!.children[letter];
    if (child === undefined) {
      nodes.push({ letter, parent: cursor, children: {}, end: false });
      const index = nodes.length - 1;
      nodes[cursor] = {
        ...nodes[cursor]!,
        children: { ...nodes[cursor]!.children, [letter]: index },
      };
      cursor = index;
    } else {
      cursor = child;
    }
  }
  nodes[cursor] = { ...nodes[cursor]!, end: true };
}

export function createState(level: GroveLevel): GroveState {
  const nodes: GroveNode[] = [emptyRoot()];
  for (const word of level.seed) insertWord(nodes, word);
  return { nodes, cursor: 0, at: 0, opAt: 0, done: level.ops.length === 0 };
}

export function currentOp(level: GroveLevel, state: GroveState): GroveOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: GroveState): boolean {
  return state.done;
}

/** The letter the current op still needs, or null once the word is walked. */
export function expectedLetter(level: GroveLevel, state: GroveState): string | null {
  const op = currentOp(level, state);
  if (!op) return null;
  return state.at < op.word.length ? op.word[state.at]! : null;
}

function advanceOp(level: GroveLevel, state: GroveState): GroveState {
  const opAt = state.opAt + 1;
  return { ...state, opAt, cursor: 0, at: 0, done: opAt >= level.ops.length };
}

export function applyMove(level: GroveLevel, state: GroveState, move: GroveMove): GroveMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const op = level.ops[state.opAt]!;
  const wanted = expectedLetter(level, state);

  if (move.kind === 'letter') {
    if (wanted === null) return { ok: false, reason: 'wordDone' };
    if (move.letter !== wanted) return { ok: false, reason: 'wrongLetter', expected: wanted };
    const child = state.nodes[state.cursor]!.children[wanted];
    if (child !== undefined) {
      return {
        ok: true,
        kind: move.kind,
        grew: false,
        state: { ...state, cursor: child, at: state.at + 1 },
      };
    }
    // A missing edge ends a search, but an insert simply grows the branch.
    if (op.kind !== 'insert') return { ok: false, reason: 'noEdge', expected: wanted };
    const nodes = [...state.nodes];
    nodes.push({ letter: wanted, parent: state.cursor, children: {}, end: false });
    const index = nodes.length - 1;
    nodes[state.cursor] = {
      ...nodes[state.cursor]!,
      children: { ...nodes[state.cursor]!.children, [wanted]: index },
    };
    return {
      ok: true,
      kind: move.kind,
      grew: true,
      state: { ...state, nodes, cursor: index, at: state.at + 1 },
    };
  }

  if (move.kind === 'claim') {
    if (wanted !== null) return { ok: false, reason: 'notAtEnd', expected: wanted };
    if (op.kind === 'insert') {
      const nodes = [...state.nodes];
      nodes[state.cursor] = { ...nodes[state.cursor]!, end: true };
      return {
        ok: true,
        kind: move.kind,
        grew: false,
        state: advanceOp(level, { ...state, nodes }),
      };
    }
    if (op.kind === 'search' && !state.nodes[state.cursor]!.end) {
      return { ok: false, reason: 'notWord' };
    }
    return { ok: true, kind: move.kind, grew: false, state: advanceOp(level, state) };
  }

  // reject: only legal when the walk cannot continue, or the node is not a word.
  if (op.kind === 'insert') return { ok: false, reason: 'reallyThere' };
  if (wanted !== null) {
    const child = state.nodes[state.cursor]!.children[wanted];
    if (child !== undefined) return { ok: false, reason: 'stillWalking', expected: wanted };
    return { ok: true, kind: move.kind, grew: false, state: advanceOp(level, state) };
  }
  if (op.kind === 'search' && !state.nodes[state.cursor]!.end) {
    return { ok: true, kind: move.kind, grew: false, state: advanceOp(level, state) };
  }
  return { ok: false, reason: 'reallyThere' };
}

export interface CanonicalRun {
  actions: number;
  state: GroveState;
}

/** The textbook run: walk the letters, then claim or reject what the walk proved. */
export function simulateCanonical(level: GroveLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.reduce((total, op) => total + op.word.length + 2, 8);
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const op = level.ops[state.opAt]!;
    const wanted = expectedLetter(level, state);
    let move: GroveMove;
    if (wanted === null) {
      move =
        op.kind === 'search' && !state.nodes[state.cursor]!.end
          ? { kind: 'reject' }
          : { kind: 'claim' };
    } else if (op.kind !== 'insert' && state.nodes[state.cursor]!.children[wanted] === undefined) {
      move = { kind: 'reject' };
    } else {
      move = { kind: 'letter', letter: wanted };
    }
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical grove walk blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical grove walk did not finish ${level.id}`);
}

/** Every word the grove currently holds, for the complete card and tests. */
export function wordsIn(state: GroveState): string[] {
  const out: string[] = [];
  const walk = (index: number, prefix: string): void => {
    const node = state.nodes[index]!;
    if (node.end) out.push(prefix);
    for (const [letter, child] of Object.entries(node.children)) walk(child, prefix + letter);
  };
  walk(0, '');
  return out.sort();
}

const insert = (word: string): GroveOp => ({ kind: 'insert', word });
const search = (word: string): GroveOp => ({ kind: 'search', word });
const prefix = (word: string): GroveOp => ({ kind: 'startsWith', word });

export const LEVELS: GroveLevel[] = [
  {
    id: 'tr-01',
    title: 'Plant a word',
    objective: 'Insert two words, letter by letter.',
    lesson:
      'A trie stores letters on edges, not words in cells. Inserting walks down from the root and grows a node only where the path does not exist yet — so shared beginnings are stored exactly once.',
    seed: [],
    ops: [insert('cat'), insert('car')],
    par: 8,
  },
  {
    id: 'tr-02',
    title: 'Shared beginnings',
    objective: 'Add a word that shares a prefix, then find one.',
    lesson:
      '“car” and “cart” share three edges: the second word costs one new node, not four. That sharing is the whole reason a trie beats a hash set for prefix questions.',
    seed: ['car', 'cat'],
    ops: [insert('cart'), search('cat')],
    par: 9,
  },
  {
    id: 'tr-03',
    title: 'A word that is only a prefix',
    objective: 'Search for a path that exists — but was never marked as a word.',
    lesson:
      'Reaching a node is not the same as finding a word. “ca” is a real path inside “car”, yet nothing ends there, so search must say no while startsWith says yes. That end-of-word flag is the difference.',
    seed: ['car', 'cart'],
    ops: [search('ca'), prefix('ca')],
    par: 6,
  },
  {
    id: 'tr-04',
    title: 'The missing edge',
    objective: 'Reject a word the moment the path runs out.',
    lesson:
      'A search fails at the first missing edge — no backtracking, no scanning the rest of the dictionary. That early exit is why autocomplete stays instant as the word list grows.',
    seed: ['dog', 'dot'],
    ops: [search('dorm'), search('dog')],
    par: 7,
  },
  {
    id: 'tr-05',
    title: 'The whole grove',
    objective: 'Run the full op log — insert, find, reject.',
    lesson:
      'Every op costs the length of its word, and nothing else: a trie makes prefix work independent of how many words it holds. That is the property every autocomplete and spell-check is built on.',
    seed: ['ape', 'apt'],
    ops: [insert('app'), search('apt'), search('ale'), prefix('ap')],
    par: 13,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
