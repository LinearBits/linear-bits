import {
  DIRECTIONS,
  isTraceable,
  simulateCanonical,
  type TrailDirection,
  type TrailLevel,
  type TrailMode,
} from '@/surfaces/learning/dojo/games/word-search/engine/trail';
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

/**
 * Which walk a problem runs. Word Search returns the moment its one word is
 * traced; Word Search II walks a trie and keeps going after every claim. The
 * table names each served problem outright; anything else lands on the mode
 * its own recipe spells out, and a recipe that says neither is a single word.
 */
const MODE_BY_PLUGIN: Record<string, TrailMode> = {
  'imp-44-word-search': 'single',
  'prep-matrices-word-search-on-board': 'single',
  'imp-45-word-search-ii': 'trie',
};

const TRIE_PHRASES = ['trie-guided dfs from every cell', 'trie-guided grid backtracking'];

export function trailModeFor(spec: ProblemArcadeSpec): TrailMode {
  const tabled = MODE_BY_PLUGIN[spec.pluginId];
  if (tabled) return tabled;
  const haystack = `${spec.pattern} ${spec.nextMove}`.toLowerCase();
  return TRIE_PHRASES.some((phrase) => haystack.includes(phrase)) ? 'trie' : 'single';
}

/** What each rung drills, mode by mode. MECHANICS and TITLES are written against this, rung for rung. */
const LAWS: Record<TrailMode, readonly string[]> = {
  single: ['plain', 'branch', 'falseStart', 'absent', 'full'],
  trie: ['oneWord', 'sharedPrefix', 'twoWords', 'threeWords', 'full'],
};

const MECHANICS: Record<TrailMode, readonly string[]> = {
  single: [
    'From a viable start the walk marks its cell and steps into the first neighbour, north then east then south then west, that holds the next letter and is not already marked.',
    'A neighbour with the right letter is entered even when it leads nowhere; only when no direction is left that fits does the walk unmark the cell and step back.',
    'The outer loop hands every cell whose letter begins the word to the walk in row-major order, and a start that runs dry costs exactly a mark and a restore.',
    'Absence has one proof: every viable start walked to exhaustion, every mark restored, and the scan stepped past the last cell.',
    'Mark, try four directions in order, restore — repeated from every start until the word is traced or the scan runs off the board.',
  ],
  trie: [
    'A dictionary of one word is a trie of one branch: the walk steps into a neighbour when the node it stands on has that letter as a child, and a claim cuts the word out.',
    'A word that is a prefix of another is claimed on the way through — the node is a word end and still has a child, so one walk records the short word and keeps going for the long one.',
    'A claim does not end a dictionary search: the walk unwinds the trail it is on, and the scan carries the remaining trie to the next start that can still begin a word.',
    'Every claim prunes the trie, so the scan has less and less to begin from; the search ends when the scan finds no cell that starts a remaining word.',
    'Build the trie, walk from every cell guided by it, claim at every word end, prune, and stop only when the trie is empty or the board is scanned out.',
  ],
};

const TITLES: Record<TrailMode, readonly string[]> = {
  single: [
    'Mark and step',
    'Dead end, restore',
    'False starts',
    'Not on this board',
    'The whole search',
  ],
  trie: [
    'One-word trie',
    'Claim on the way through',
    'Two words, two walks',
    'Prune as you go',
    'The whole dictionary',
  ],
};

/**
 * The two modes have different floors, so they get different windows.
 *
 * A single-word level ENDS at the claim, so its cheapest rung is one start,
 * a few steps and the claim. A trie level cannot end at a claim: it has to
 * unwind the whole trail and then run one more start that exhausts the scan,
 * which costs a restore per marked cell plus that closing start on top of
 * every claim. Sharing one table between the modes made every trie rung miss
 * its window and fall back to the first draft. Single is calibrated against
 * the authored ladder (5, 7, 8, 23, 18 actions); trie against its own floors.
 */
export const TRAIL_PAR_WINDOWS: Record<TrailMode, readonly ParWindow[]> = {
  single: [
    { min: 4, max: 9 },
    { min: 6, max: 13 },
    { min: 7, max: 16 },
    { min: 12, max: 27 },
    { min: 14, max: 30 },
  ],
  trie: [
    { min: 8, max: 14 },
    { min: 11, max: 18 },
    { min: 14, max: 22 },
    { min: 18, max: 24 },
    { min: 24, max: 30 },
  ],
};

const THREE = [
  'SEA',
  'OAT',
  'PEA',
  'EAT',
  'TEA',
  'ARC',
  'ICE',
  'DEW',
  'FOG',
  'SKY',
  'SUN',
  'OAK',
  'MAP',
  'DIG',
  'RUN',
  'HOP',
];
const FOUR = [
  'OATH',
  'RAIN',
  'CODE',
  'TRIE',
  'PATH',
  'GRID',
  'MARK',
  'NODE',
  'WALK',
  'LOOP',
  'ROOT',
  'LEAF',
  'BACK',
  'STEP',
  'SAND',
  'DUNE',
  'TIDE',
  'WAVE',
  'ROCK',
  'PINE',
];
const FIVE = [
  'TRAIL',
  'GRAPH',
  'STACK',
  'QUEUE',
  'HEAPS',
  'LEVEL',
  'DEPTH',
  'MATCH',
  'CLAIM',
  'PRUNE',
];
/** Pairs where the short word is a prefix of the long one, for the shared-prefix rung. */
const PREFIXED: readonly [string, string][] = [
  ['OAT', 'OATH'],
  ['PEA', 'PEAR'],
  ['ARC', 'ARCH'],
  ['TEA', 'TEAM'],
  ['SEA', 'SEAL'],
  ['BAR', 'BARK'],
  ['PIN', 'PINE'],
  ['CAR', 'CARD'],
  ['SAN', 'SAND'],
  ['MAR', 'MARK'],
];

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

interface Board {
  rows: number;
  cols: number;
  cells: (string | null)[];
  /** The planted path of each word, as row-major cells. */
  paths: number[][];
}

function neighbour(board: Board, cell: number, direction: TrailDirection): number {
  const { dr, dc } = DIRECTIONS[direction];
  const r = Math.floor(cell / board.cols) + dr;
  const c = (cell % board.cols) + dc;
  if (r < 0 || r >= board.rows || c < 0 || c >= board.cols) return -1;
  return r * board.cols + c;
}

/** Plant a word along a random self-avoiding path through free cells; false when the board is too full. */
function plant(board: Board, word: string, rng: ArcadeRng): boolean {
  const total = board.rows * board.cols;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const path: number[] = [];
    let cell = rng.int(0, total - 1);
    if (board.cells[cell] !== null) continue;
    path.push(cell);
    while (path.length < word.length) {
      const options = rng
        .shuffle([0, 1, 2, 3] as const)
        .map((direction) => neighbour(board, cell, direction))
        .filter((next) => next >= 0 && board.cells[next] === null && !path.includes(next));
      if (options.length === 0) break;
      cell = options[0]!;
      path.push(cell);
    }
    if (path.length < word.length) continue;
    path.forEach((at, index) => {
      board.cells[at] = word[index]!;
    });
    board.paths.push(path);
    return true;
  }
  return false;
}

function directionBetween(board: Board, from: number, to: number): TrailDirection {
  for (let direction = 0; direction < 4; direction += 1) {
    if (neighbour(board, from, direction as TrailDirection) === to)
      return direction as TrailDirection;
  }
  throw new Error('cells are not adjacent');
}

/**
 * A near miss: a free neighbour of a trail cell, earlier in the walk's order
 * than the true next step, holding the very letter the walk wants next — so
 * the walk enters it, runs dry, and has to restore before it finds the word.
 *
 * A depth whose letter would COMPLETE a dictionary word is skipped: that cell
 * would be a second valid ending, claimed on the spot, not a dead end — and in
 * `single` mode it would end the level early, which is the opposite of a drill
 * in backtracking.
 */
function saltBranch(
  board: Board,
  path: readonly number[],
  word: string,
  rng: ArcadeRng,
  dictionary: readonly string[] = [word],
): boolean {
  const depths = rng
    .shuffle(Array.from({ length: path.length - 1 }, (_, depth) => depth))
    .filter((depth) => !dictionary.includes(word.slice(0, depth + 2)));
  for (const depth of depths) {
    const trueDirection = directionBetween(board, path[depth]!, path[depth + 1]!);
    for (let direction = 0; direction < trueDirection; direction += 1) {
      const cell = neighbour(board, path[depth]!, direction as TrailDirection);
      if (cell >= 0 && board.cells[cell] === null) {
        board.cells[cell] = word[depth + 1]!;
        return true;
      }
    }
  }
  return false;
}

/**
 * A false start: a cell before the real start in row-major order holding the
 * word's first letter, with no neighbour that could continue it, so the scan
 * hands it to the walk and the walk hands it straight back.
 */
function saltStart(board: Board, path: readonly number[], word: string, rng: ArcadeRng): boolean {
  const candidates = rng.shuffle(
    Array.from({ length: path[0]! }, (_, cell) => cell).filter(
      (cell) => board.cells[cell] === null,
    ),
  );
  for (const cell of candidates) {
    const continues = [0, 1, 2, 3].some((direction) => {
      const next = neighbour(board, cell, direction as TrailDirection);
      return next >= 0 && board.cells[next] === word[1];
    });
    if (continues) continue;
    board.cells[cell] = word[0]!;
    return true;
  }
  return false;
}

function fill(board: Board, words: readonly string[], rng: ArcadeRng): string[] {
  const used = new Set(words.join(''));
  const filler = [...ALPHABET].filter((letter) => !used.has(letter));
  const rows: string[] = [];
  for (let r = 0; r < board.rows; r += 1) {
    let row = '';
    for (let c = 0; c < board.cols; c += 1) {
      row += board.cells[r * board.cols + c] ?? rng.pick(filler);
    }
    rows.push(row);
  }
  return rows;
}

function wordOfLength(length: number, rng: ArcadeRng, avoid: readonly string[]): string {
  const pool = (length >= 5 ? FIVE : length === 4 ? FOUR : THREE).filter(
    (word) => !avoid.some((other) => other.includes(word) || word.includes(other)),
  );
  return rng.pick(pool);
}

interface Draft {
  rows: string[];
  words: string[];
  /** Whether the walk is expected to find anything at all. */
  planted: boolean;
}

function draftSingle(law: string, step: number, index: number, rng: ArcadeRng): Draft | null {
  const length = 3 + (index >= 1 ? 1 : 0) + (step >= 1 && index >= 4 ? 1 : 0);
  const word = wordOfLength(length, rng, []);
  const rows = 3 + (index >= 4 && step >= 1 ? 1 : 0);
  const cols = 3 + (index >= 1 ? 1 : 0) + (step >= 2 && index >= 3 ? 1 : 0);
  const board: Board = { rows, cols, cells: Array(rows * cols).fill(null), paths: [] };

  if (law === 'absent') {
    // Plant everything but the last letter so the walk goes deep before it
    // dies, and put that letter somewhere it cannot be reached from the end.
    const prefix = word.slice(0, -1);
    if (!plant(board, prefix, rng)) return null;
    const path = board.paths[0]!;
    saltBranch(board, path, prefix, rng);
    saltStart(board, path, prefix, rng);
    const end = path[path.length - 1]!;
    const free = rng.shuffle(
      board.cells
        .map((cell, at) => (cell === null ? at : -1))
        .filter(
          (at) =>
            at >= 0 && [0, 1, 2, 3].every((d) => neighbour(board, end, d as TrailDirection) !== at),
        ),
    );
    if (free[0] !== undefined) board.cells[free[0]] = word[word.length - 1]!;
    return { rows: fill(board, [word], rng), words: [word], planted: false };
  }

  if (!plant(board, word, rng)) return null;
  const path = board.paths[0]!;
  if (law === 'branch' || law === 'full') {
    if (!saltBranch(board, path, word, rng)) return null;
  }
  if (law === 'falseStart' || law === 'full') {
    if (!saltStart(board, path, word, rng)) return null;
  }
  if (law === 'full') {
    // The last rung is the whole search: a second dead end and a second false
    // start wherever the board still has room for them.
    saltBranch(board, path, word, rng);
    saltStart(board, path, word, rng);
  }
  return { rows: fill(board, [word], rng), words: [word], planted: true };
}

function draftTrie(law: string, step: number, index: number, rng: ArcadeRng): Draft | null {
  const rows = 3 + (index >= 3 ? 1 : 0);
  const cols = 3 + (index >= 1 ? 1 : 0) + (step >= 2 && index >= 4 ? 1 : 0);
  const board: Board = { rows, cols, cells: Array(rows * cols).fill(null), paths: [] };

  let words: string[];
  let toPlant: string[];
  if (law === 'oneWord') {
    words = [wordOfLength(3 + (step >= 1 ? 1 : 0), rng, [])];
    toPlant = words;
  } else if (law === 'sharedPrefix') {
    const pair = rng.pick(PREFIXED);
    words = [pair[0], pair[1]];
    toPlant = [pair[1]];
  } else {
    const count = law === 'twoWords' ? 2 : 3;
    words = [];
    for (let n = 0; n < count; n += 1) words.push(wordOfLength(3, rng, words));
    toPlant = words;
  }

  for (const word of toPlant) {
    if (!plant(board, word, rng)) return null;
  }
  // Every rung gets a near miss where the board has room for one: the recipe
  // these ladders drill is 'prune when no child, restore', and a rung with no
  // dead end never makes the learner live that half of it.
  const salted = toPlant.some((word, at) => saltBranch(board, board.paths[at]!, word, rng, words));
  if (law === 'full') {
    if (!salted) return null;
    saltStart(board, board.paths[0]!, toPlant[0]!, rng);
  }
  return { rows: fill(board, words, rng), words: [...words].sort(), planted: true };
}

function objectiveFor(mode: TrailMode, law: string, draft: Draft): string {
  const word = draft.words[0]!;
  if (mode === 'single') {
    if (law === 'absent')
      return `Prove ${word} is not on the board: walk every start dry and let the scan run off the grid.`;
    if (law === 'branch')
      return `Trace ${word} — the first matching neighbour leads nowhere, so restore it and try the next direction.`;
    if (law === 'falseStart')
      return `Trace ${word} — a cell before the real start begins it and cannot finish it.`;
    if (law === 'full') return `Trace ${word} past a false start and a dead-end branch.`;
    return `Trace ${word} from its first letter, one marked step at a time.`;
  }
  if (law === 'sharedPrefix')
    return `Claim ${draft.words.join(' and ')} on one walk — the short word ends mid-trail.`;
  return `Claim every word of ${draft.words.join(', ')} the board holds, then scan until nothing can start.`;
}

/**
 * One word-search ladder — this problem's own little letter grid.
 *
 * Filler letters are drawn from outside the dictionary, so every branch the
 * walk enters and every start the scan hands over is one the generator put
 * there on purpose: a near-miss letter earlier in the walk's order, or a
 * first letter with nothing to follow it. That is what keeps a rung a drill
 * with a few real dead ends rather than a random grid the walk crawls forever.
 */
export function buildTrailArcadeLevels(spec: ProblemArcadeSpec): TrailLevel[] {
  const mode = trailModeFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|trail`);
  const step = difficultyStep(spec.difficulty);
  const laws = LAWS[mode];
  return laws.map((law, index) =>
    pickArcadeLevel<TrailLevel>(() => {
      const draft =
        mode === 'single' ? draftSingle(law, step, index, rng) : draftTrie(law, step, index, rng);
      const unusable: TrailLevel = {
        id: arcadeLevelId(index),
        title: TITLES[mode][index]!,
        objective: 'unusable draft',
        lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
        rows: ['A'],
        words: ['B'],
        mode,
        par: Number.MAX_SAFE_INTEGER,
      };
      if (draft === null) return unusable;
      const level: TrailLevel = {
        ...unusable,
        objective: objectiveFor(mode, law, draft),
        rows: draft.rows,
        words: draft.words,
      };
      // An absent-word rung that can be traced after all, or a planted rung
      // whose word somehow cannot be, is not the rung its title names.
      const traceable = draft.words.some((word) => isTraceable(level, word));
      if (traceable !== draft.planted) return unusable;
      try {
        const run = simulateCanonical(level);
        return {
          ...level,
          par: run.actions,
          objective:
            mode === 'trie'
              ? `${level.objective} (${countLabel(draft.words.length, 'word')} in the trie.)`
              : level.objective,
        };
      } catch {
        return unusable;
      }
    }, TRAIL_PAR_WINDOWS[mode][index]!),
  );
}
