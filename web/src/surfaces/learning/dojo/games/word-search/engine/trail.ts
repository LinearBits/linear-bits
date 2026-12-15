/**
 * Pure word-search engine for the Letter Trail dojo game.
 *
 * The board is a letter grid and the search is the textbook one: an outer scan
 * over start cells in row-major order, and from each viable start a
 * depth-first walk that marks the cell it stands on, tries its four
 * neighbours north, east, south, west, and restores the cell as soon as no
 * unspent direction still fits — which is usually long before all four have
 * been walked. A neighbour is worth stepping into only when it is on
 * the board, not already on the trail, and its letter is the next one the
 * word — or the trie — still needs; everything else is pruned on the spot.
 *
 * One word (Word Search) and a dictionary (Word Search II) run the same walk:
 * the dictionary is a trie, a single word is a trie of one branch, and the
 * only difference is what a claim does — a single-word search returns the
 * moment its word is traced, a dictionary search cuts the claimed word out of
 * the trie and keeps walking.
 */

export type TrailMode = 'single' | 'trie';

/** Directions in the order the walk tries them: north, east, south, west. */
export const DIRECTIONS = [
  { name: 'north', key: 'k', dr: -1, dc: 0 },
  { name: 'east', key: 'l', dr: 0, dc: 1 },
  { name: 'south', key: 'j', dr: 1, dc: 0 },
  { name: 'west', key: 'h', dr: 0, dc: -1 },
] as const;

export type TrailDirection = 0 | 1 | 2 | 3;

export interface TrailLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Rows of uppercase letters, all the same length. */
  rows: string[];
  /** The dictionary. `single` levels hold exactly one word. */
  words: string[];
  mode: TrailMode;
  par: number;
}

export interface TrieNode {
  letter: string;
  parent: number | null;
  children: Record<string, number>;
  /** The word this node ends, until it is claimed. */
  word: string | null;
}

export interface TrailState {
  /** Row-major index of the start cell the scan is on; -1 before the first start. */
  scanAt: number;
  /** Cells on the current walk, start first, as row-major indices. */
  trail: readonly number[];
  /** Per trail depth: how many of the four directions are already spent there. */
  tried: readonly number[];
  /** Per trail depth: the trie node the walk stands on. */
  nodes: readonly number[];
  trie: readonly TrieNode[];
  found: readonly string[];
  outcome: 'found' | 'exhausted' | null;
  done: boolean;
}

export type TrailMove =
  | { kind: 'step'; direction: TrailDirection }
  | { kind: 'restore' }
  | { kind: 'start' }
  | { kind: 'claim' };

type TrailMoveError =
  | 'done'
  | 'noTrail'
  | 'trailLive'
  | 'claimFirst'
  | 'offGrid'
  | 'onTrail'
  | 'wrongLetter'
  | 'alreadyTried'
  | 'notInOrder'
  | 'branchOpen'
  | 'nothingToClaim';

export type TrailMoveResult =
  | {
      ok: true;
      state: TrailState;
      kind: TrailMove['kind'];
      /** Claim: the word just recorded. */
      word?: string;
      /** Start: the scan found no further viable cell and the search is over. */
      exhausted?: boolean;
    }
  | {
      ok: false;
      reason: TrailMoveError;
      /** The direction the walk tries next, when the refusal is about order. */
      expected?: TrailDirection | undefined;
      /** The letter the neighbour holds, or the letters the trie would accept. */
      letter?: string | undefined;
      wanted?: string | undefined;
    };

export function colsOf(level: TrailLevel): number {
  return level.rows[0]?.length ?? 0;
}

function letterAt(level: TrailLevel, cell: number): string {
  const cols = colsOf(level);
  return level.rows[Math.floor(cell / cols)]![cell % cols]!;
}

export function buildTrie(words: readonly string[]): TrieNode[] {
  const nodes: TrieNode[] = [{ letter: '', parent: null, children: {}, word: null }];
  for (const word of words) {
    let at = 0;
    for (const letter of word) {
      const next = nodes[at]!.children[letter];
      if (next === undefined) {
        nodes.push({ letter, parent: at, children: {}, word: null });
        const index = nodes.length - 1;
        nodes[at] = { ...nodes[at]!, children: { ...nodes[at]!.children, [letter]: index } };
        at = index;
      } else {
        at = next;
      }
    }
    nodes[at] = { ...nodes[at]!, word };
  }
  return nodes;
}

export function createState(level: TrailLevel): TrailState {
  return {
    scanAt: -1,
    trail: [],
    tried: [],
    nodes: [],
    trie: buildTrie(level.words),
    found: [],
    outcome: null,
    done: false,
  };
}

export function isComplete(state: TrailState): boolean {
  return state.done;
}

/** The letters the walk spelled so far. */
export function trailWord(level: TrailLevel, state: TrailState): string {
  return state.trail.map((cell) => letterAt(level, cell)).join('');
}

/** The trie node the walk stands on, or the root between walks. */
export function currentNode(state: TrailState): TrieNode {
  const index = state.nodes[state.nodes.length - 1] ?? 0;
  return state.trie[index]!;
}

/** Whether a cell can begin a walk under the trie as it currently stands. */
function isViableStart(level: TrailLevel, state: TrailState, cell: number): boolean {
  return state.trie[0]!.children[letterAt(level, cell)] !== undefined;
}

/** The next start the scan would land on after `state.scanAt`, or -1. */
export function nextStart(level: TrailLevel, state: TrailState): number {
  const total = level.rows.length * colsOf(level);
  for (let cell = state.scanAt + 1; cell < total; cell += 1) {
    if (isViableStart(level, state, cell)) return cell;
  }
  return -1;
}

/** The cell `direction` away from the head of the trail, or -1 when off the board. */
export function neighbourOf(level: TrailLevel, cell: number, direction: TrailDirection): number {
  const cols = colsOf(level);
  const { dr, dc } = DIRECTIONS[direction];
  const r = Math.floor(cell / cols) + dr;
  const c = (cell % cols) + dc;
  if (r < 0 || r >= level.rows.length || c < 0 || c >= cols) return -1;
  return r * cols + c;
}

/** Why a neighbour is pruned, or null when the walk may step into it. */
export function pruneReason(
  level: TrailLevel,
  state: TrailState,
  direction: TrailDirection,
): 'offGrid' | 'onTrail' | 'wrongLetter' | null {
  const head = state.trail[state.trail.length - 1]!;
  const cell = neighbourOf(level, head, direction);
  if (cell < 0) return 'offGrid';
  if (state.trail.includes(cell)) return 'onTrail';
  const node = currentNode(state);
  return node.children[letterAt(level, cell)] === undefined ? 'wrongLetter' : null;
}

/** The letters the trie still accepts from the head of the trail, in order. */
export function acceptedLetters(state: TrailState): string {
  return Object.keys(currentNode(state).children).sort().join('');
}

/**
 * The direction the depth-first walk owes next from the head: the first
 * unspent one whose neighbour survives pruning, or null when the head is dry.
 */
export function nextDirection(level: TrailLevel, state: TrailState): TrailDirection | null {
  const spent = state.tried[state.tried.length - 1] ?? 0;
  for (let direction = spent; direction < 4; direction += 1) {
    if (pruneReason(level, state, direction as TrailDirection) === null) {
      return direction as TrailDirection;
    }
  }
  return null;
}

/**
 * Every unspent direction whose neighbour survives pruning — the ones a step
 * would actually be allowed into, as opposed to the ones merely untried.
 */
export function openDirections(level: TrailLevel, state: TrailState): TrailDirection[] {
  const spent = state.tried[state.tried.length - 1] ?? 0;
  const open: TrailDirection[] = [];
  for (let direction = spent; direction < 4; direction += 1) {
    if (pruneReason(level, state, direction as TrailDirection) === null) {
      open.push(direction as TrailDirection);
    }
  }
  return open;
}

function hasChildren(children: Record<string, number>): boolean {
  for (const _ in children) return true;
  return false;
}

/** Cut a claimed word out of the trie: the node, then every childless ancestor. */
function pruneClaimed(trie: readonly TrieNode[], at: number): TrieNode[] {
  const nodes = trie.map((node) => ({ ...node, children: { ...node.children } }));
  nodes[at]!.word = null;
  let index = at;
  while (index !== 0) {
    const node = nodes[index]!;
    if (node.word !== null || hasChildren(node.children)) break;
    const parent = nodes[node.parent!]!;
    delete parent.children[node.letter];
    index = node.parent!;
  }
  return nodes;
}

export function applyMove(level: TrailLevel, state: TrailState, move: TrailMove): TrailMoveResult {
  if (state.done) return { ok: false, reason: 'done' };

  if (move.kind === 'start') {
    if (state.trail.length > 0) return { ok: false, reason: 'trailLive' };
    const cell = nextStart(level, state);
    if (cell < 0) {
      return {
        ok: true,
        kind: 'start',
        exhausted: true,
        state: {
          ...state,
          scanAt: level.rows.length * colsOf(level),
          outcome: 'exhausted',
          done: true,
        },
      };
    }
    const node = state.trie[0]!.children[letterAt(level, cell)]!;
    return {
      ok: true,
      kind: 'start',
      state: { ...state, scanAt: cell, trail: [cell], tried: [0], nodes: [node] },
    };
  }

  if (state.trail.length === 0) return { ok: false, reason: 'noTrail' };
  const node = currentNode(state);

  if (move.kind === 'claim') {
    if (node.word === null) return { ok: false, reason: 'nothingToClaim' };
    const found = [...state.found, node.word];
    if (level.mode === 'single') {
      return {
        ok: true,
        kind: 'claim',
        word: node.word,
        state: { ...state, found, outcome: 'found', done: true },
      };
    }
    return {
      ok: true,
      kind: 'claim',
      word: node.word,
      state: {
        ...state,
        found,
        trie: pruneClaimed(state.trie, state.nodes[state.nodes.length - 1]!),
      },
    };
  }

  // A trail that spells a whole word is the base case: it is recorded before
  // the walk goes anywhere else, back included.
  if (node.word !== null) return { ok: false, reason: 'claimFirst', wanted: node.word };

  const depth = state.trail.length - 1;
  const spent = state.tried[depth]!;
  const owed = nextDirection(level, state);

  if (move.kind === 'restore') {
    if (owed !== null) return { ok: false, reason: 'branchOpen', expected: owed };
    return {
      ok: true,
      kind: 'restore',
      state: {
        ...state,
        trail: state.trail.slice(0, -1),
        tried: state.tried.slice(0, -1),
        nodes: state.nodes.slice(0, -1),
      },
    };
  }

  const direction = move.direction;
  // Pruning is decided first: a direction the walk never entered — off the
  // board, already marked, wrong letter — is refused for that reason even when
  // it sits below `spent`. Only a direction that really was walked and
  // restored (below `spent` and still fitting) is 'alreadyTried'.
  const pruned = pruneReason(level, state, direction);
  if (pruned === null && direction < spent) {
    return { ok: false, reason: 'alreadyTried', expected: owed ?? undefined };
  }
  if (pruned !== null) {
    const head = state.trail[state.trail.length - 1]!;
    const cell = neighbourOf(level, head, direction);
    return {
      ok: false,
      reason: pruned,
      expected: owed ?? undefined,
      letter: cell >= 0 ? letterAt(level, cell) : undefined,
      wanted: acceptedLetters(state),
    };
  }
  if (owed !== null && owed < direction) return { ok: false, reason: 'notInOrder', expected: owed };

  const head = state.trail[state.trail.length - 1]!;
  const cell = neighbourOf(level, head, direction);
  const tried = [...state.tried];
  tried[depth] = direction + 1;
  return {
    ok: true,
    kind: 'step',
    state: {
      ...state,
      trail: [...state.trail, cell],
      tried: [...tried, 0],
      nodes: [...state.nodes, node.children[letterAt(level, cell)]!],
    },
  };
}

export interface CanonicalRun {
  actions: number;
  state: TrailState;
}

/** The one move the textbook walk makes from this state. */
export function canonicalMove(level: TrailLevel, state: TrailState): TrailMove {
  if (state.trail.length === 0) return { kind: 'start' };
  if (currentNode(state).word !== null) return { kind: 'claim' };
  const owed = nextDirection(level, state);
  return owed === null ? { kind: 'restore' } : { kind: 'step', direction: owed };
}

/**
 * The textbook run: scan starts in row-major order, walk depth-first trying
 * north, east, south, west, restore when dry, claim whatever the trail spells.
 */
export function simulateCanonical(level: TrailLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const cells = level.rows.length * colsOf(level);
  const limit = cells * 2 * 4 ** Math.max(...level.words.map((word) => word.length), 1) + 64;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) throw new Error(`canonical trail run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical trail run did not finish ${level.id}`);
}

/** Whether a word can be traced on the board at all — the slow, exhaustive answer. */
export function isTraceable(level: TrailLevel, word: string): boolean {
  const cols = colsOf(level);
  const cells = level.rows.length * cols;
  const onTrail = new Set<number>();
  const walk = (cell: number, index: number): boolean => {
    if (letterAt(level, cell) !== word[index]) return false;
    if (index === word.length - 1) return true;
    onTrail.add(cell);
    for (let direction = 0; direction < 4; direction += 1) {
      const next = neighbourOf(level, cell, direction as TrailDirection);
      if (next >= 0 && !onTrail.has(next) && walk(next, index + 1)) {
        onTrail.delete(cell);
        return true;
      }
    }
    onTrail.delete(cell);
    return false;
  };
  for (let cell = 0; cell < cells; cell += 1) if (walk(cell, 0)) return true;
  return false;
}

/** Every dictionary word the board really holds, sorted. */
export function traceableWords(level: TrailLevel): string[] {
  return level.words.filter((word) => isTraceable(level, word)).sort();
}

export const LEVELS: TrailLevel[] = [
  {
    id: 'wt-01',
    title: 'Mark and step',
    objective:
      'Start on the first viable cell, then step letter by letter until the trail spells the word.',
    lesson:
      'The walk stands on one cell at a time. It marks that cell, looks at its four neighbours north, east, south, west, and steps into the first one that holds the next letter and is not already marked. A neighbour that fails either test is pruned without a step.',
    rows: ['CAT', 'BRO', 'XDU'],
    words: ['CARD'],
    mode: 'single',
    par: 5,
  },
  {
    id: 'wt-02',
    title: 'Dead end, restore',
    objective:
      'Follow the walk into a branch that runs dry, restore it, and take the next direction.',
    lesson:
      'The walk tries north before east, so a north neighbour with the right letter is entered first even when the word lies east. When a cell has no neighbour left to try, the walk unmarks it and steps back — that restore is what lets the cell be used by a later trail.',
    rows: ['XTBQ', 'OATH', 'ZYWK'],
    words: ['OATH'],
    mode: 'single',
    par: 7,
  },
  {
    id: 'wt-03',
    title: 'False starts',
    objective:
      'Exhaust two starts that begin the word but cannot finish it, then trace it from the third.',
    lesson:
      'The outer loop tries every cell in row-major order, and each viable start gets a full depth-first walk before the scan moves on. A start whose neighbours never continue the word costs a mark and a restore — nothing more, nothing less.',
    rows: ['SQSU', 'XZBA', 'WSEA'],
    words: ['SEA'],
    mode: 'single',
    par: 8,
  },
  {
    id: 'wt-04',
    title: 'Not on this board',
    objective: 'Prove the word is absent: walk every start dry and let the scan run off the board.',
    lesson:
      'A word that is not there costs the most. The only proof of absence is that every viable start has been walked to exhaustion, every branch restored, and the scan has stepped past the last cell. Restore, then s, then s again — until s finds nothing.',
    rows: ['PEAX', 'AEPY', 'ZPEQ'],
    words: ['PEAR'],
    mode: 'single',
    par: 23,
  },
  {
    id: 'wt-05',
    title: 'Trie-guided walk',
    objective:
      'Trace the whole dictionary: claim each word the trail spells, keep walking, and stop only when the scan runs dry.',
    lesson:
      'With a dictionary the next letter is not one letter but a trie node — a neighbour is worth stepping into when the node has that child. Claiming a word cuts it out of the trie, so a start that can no longer begin any word is skipped, and the search ends when the trie is empty and the scan finds nothing.',
    rows: ['OATH', 'QZEY', 'ZWAK'],
    words: ['OAT', 'OATH', 'TEA'],
    mode: 'trie',
    par: 18,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
