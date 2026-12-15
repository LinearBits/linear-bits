import {
  segmentCost,
  segmentFits,
  simulateCanonical,
  solveFinal,
  type SeamItem,
  type SeamLevel,
  type SeamMode,
} from '@/surfaces/learning/dojo/games/cut-dp/engine/seam';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/**
 * Which recurrence a problem runs, by its id first and by a full phrase of its
 * pattern or recipe second. A bare word would catch strangers; these do not.
 */
const MODE_BY_PLUGIN: Record<string, SeamMode> = {
  'prep-strings-word-break': 'or',
  'prep-strings-word-wrap': 'min-slack',
  'imp-62-filling-bookcase-shelves': 'min-max',
};

const MODE_BY_PHRASE: readonly [string, SeamMode][] = [
  ['dp reachability', 'or'],
  ['dynamic programming over line breaks', 'min-slack'],
  ['try each shelf start', 'min-max'],
];

export function seamModeFor(spec: ProblemArcadeSpec): SeamMode {
  const byId = MODE_BY_PLUGIN[spec.pluginId];
  if (byId) return byId;
  const haystack = `${spec.pattern} ${spec.nextMove} ${spec.title}`.toLowerCase();
  for (const [phrase, mode] of MODE_BY_PHRASE) if (haystack.includes(phrase)) return mode;
  return 'min-max';
}

/** Word wrap's recipe is a suffix table (dp[i] over j > i, next[i] forward); the others fill from the left. */
const DIRECTION: Record<SeamMode, SeamLevel['direction']> = {
  or: 'prefix',
  'min-max': 'prefix',
  'min-slack': 'suffix',
};

const TITLES: Record<SeamMode, readonly string[]> = {
  or: ['Two words', 'Longer words', 'Three words', 'Dead end', 'Full sentence'],
  'min-max': ['First shelf', 'Second row', 'Tall neighbour', 'Wider shelf', 'The whole case'],
  'min-slack': ['First lines', 'Slack squared', 'Wider line', 'Longer paragraph', 'Full paragraph'],
};

/** Index-for-index with the rungs: each line is true of every board that rung builds in that mode. */
const MECHANICS: Record<SeamMode, readonly string[]> = {
  or: [
    'dp[i] is ✓ when some cut j has dp[j] ✓ and s[j:i] in the dictionary; the first witness you price settles the cell.',
    'The bracket never needs to reach past the longest dictionary word — a longer cut cannot be a word, so it is not a cut.',
    'A cut whose dp[j] is ✗ prices ✗ even when s[j:i] is a word: reachability composes, membership alone does not.',
    'Ruling a cell out means growing to the bound with no witness in sight — only then does x seal it ✗.',
    'Every cell reads at most L cuts for the longest word L, so the whole table costs O(n·L) lookups — O(n²) at worst.',
  ],
  'min-max': [
    'A shelf costs its tallest book; dp[i] keeps the cheapest dp[j] + tallest over every cut j whose books j..i fit the width.',
    'The bracket grows until the next book overflows the shelf — a cut that overflows is not a candidate at all.',
    'A shelf already paying for a tall book absorbs shorter neighbours for free, so a farther cut can beat the nearest one.',
    'Sealing before every fitting cut is priced is a guess: the minimum is only known once the bracket has stopped.',
    'Each cell prices at most as many cuts as books fit on one shelf, so the table costs O(n·W) reads — O(n²) at worst.',
  ],
  'min-slack': [
    'Every line but the last costs its slack squared, spaces included — the last line’s trailing space is free; dp[i] keeps the cheapest cost + dp[j] over every line that starts at word i.',
    'This table fills from the right: dp[n] is 0, and each cell prices the lines that run from its word toward the end.',
    'The bracket grows until the next word, with its space, overflows the width — that cut is not a candidate.',
    'next[i] records the cut that won, so the sealed table reads forward from dp[0] into lines.',
    'Squaring the slack punishes one ragged line more than two mild ones, so filling each line as full as it goes is not the same as paying the least — only pricing every legal line settles it.',
  ],
};

/** Calibrated against the authored Cut Table ladder (10, 13, 15, 16, 17 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 12 },
  { min: 9, max: 15 },
  { min: 11, max: 18 },
  { min: 13, max: 22 },
  { min: 15, max: 30 },
];

/** Short real words, none longer than four letters and none holding a z (the dead-end letter). */
const WORD_POOL = [
  'cat',
  'cats',
  'and',
  'sand',
  'dog',
  'dogs',
  'pen',
  'pens',
  'go',
  'good',
  'ice',
  'sun',
  'set',
  'rain',
  'bow',
  'row',
  'own',
  'now',
  'no',
  'on',
  'an',
  'in',
  'tin',
  'pin',
  'pine',
  'ape',
  'pea',
  'peas',
  'tea',
  'eat',
  'ate',
  'at',
  'ten',
  'net',
  'not',
  'one',
  'code',
  'cod',
  'ode',
  'leet',
];

/** Words by width, so a wrap board reads like text while its widths come from the stream. */
const WIDTH_POOL: Record<number, readonly string[]> = {
  1: ['a', 'I'],
  2: ['to', 'of', 'we', 'it', 'on', 'in', 'so', 'no', 'is', 'as'],
  3: ['the', 'cut', 'sun', 'ink', 'row', 'set', 'and', 'dog', 'pen', 'not'],
  4: ['wrap', 'line', 'word', 'text', 'edge', 'rags', 'pack', 'fold'],
  5: ['shelf', 'books', 'width', 'slack', 'break'],
};

const letters = (text: string): SeamItem[] =>
  [...text].map((label) => ({ label, width: 1, height: 0 }));

interface WordBreakBoard {
  items: SeamItem[];
  words: string[];
  limit: number;
}

/** Rung k of a word-break ladder: how many words the text hides and how long they may be. */
const OR_RUNGS: readonly { count: number; maxLen: number; deadEnd: boolean }[] = [
  { count: 2, maxLen: 3, deadEnd: false },
  { count: 2, maxLen: 4, deadEnd: false },
  { count: 3, maxLen: 3, deadEnd: false },
  { count: 2, maxLen: 3, deadEnd: true },
  { count: 3, maxLen: 4, deadEnd: false },
];

function wordBreakBoard(rng: ArcadeRng, index: number, step: number): WordBreakBoard {
  const rung = OR_RUNGS[index]!;
  const maxLen = Math.min(4, rung.maxLen + (step >= 2 && index >= 1 ? 1 : 0));
  const pool = WORD_POOL.filter((word) => word.length <= maxLen);
  let used: string[] = [];
  let text = '';
  for (let retry = 0; retry < 12; retry += 1) {
    used = Array.from({ length: rung.count }, () => rng.pick(pool));
    text = used.join('');
    if (text.length + (rung.deadEnd ? 1 : 0) <= 9) break;
  }
  if (text.length + (rung.deadEnd ? 1 : 0) > 9) {
    used = used.slice(0, 2);
    text = used.join('');
  }
  if (rung.deadEnd) text += 'z';
  // Decoys: pool words that occur inside the text but are not the ones it was
  // built from — false leads the dictionary offers and the table must refuse.
  const decoys = pool.filter((word) => !used.includes(word) && text.includes(word));
  const dictionary = [...new Set([...used, ...rng.shuffle(decoys).slice(0, 2)])];
  const words = rng.shuffle(dictionary);
  return {
    items: letters(text),
    words,
    limit: Math.max(...words.map((word) => word.length)),
  };
}

function bookcaseBoard(
  rng: ArcadeRng,
  index: number,
  step: number,
): { items: SeamItem[]; limit: number } {
  const count = Math.min(9, 4 + index + (step >= 2 && index >= 2 ? 1 : 0));
  const limit = Math.min(6, 4 + (index >= 2 ? 1 : 0) + (step >= 1 && index >= 3 ? 1 : 0));
  const items = Array.from({ length: count }, (_, at) => ({
    label: `book ${at + 1}`,
    width: rng.int(1, Math.min(3, limit - 1)),
    height: rng.int(1, 4),
  }));
  return { items, limit };
}

function wrapBoard(
  rng: ArcadeRng,
  index: number,
  step: number,
): { items: SeamItem[]; limit: number } {
  const count = Math.min(9, 4 + index + (step >= 1 && index >= 3 ? 1 : 0));
  const limit = Math.min(10, 6 + step + (index >= 2 ? 1 : 0));
  const items = Array.from({ length: count }, () => {
    const width = rng.int(1, Math.min(5, limit - 2));
    return { label: rng.pick(WIDTH_POOL[width]!), width, height: 0 };
  });
  return { items, limit };
}

function objectiveFor(level: Omit<SeamLevel, 'par' | 'lesson' | 'objective'>): string {
  const n = level.items.length;
  if (level.mode === 'or') {
    return `Seal dp[1]…dp[${n}] over “${level.items.map((item) => item.label).join('')}”: a cut is a witness when dp[j] is ✓ and s[j:i] is one of ${countLabel(level.words.length, 'dictionary word')}.`;
  }
  if (level.mode === 'min-max') {
    return `Shelve ${countLabel(n, 'book')} in order on shelves of width ${level.limit}: at each cell grow over every cut that fits, then seal the cheapest dp[j] + tallest.`;
  }
  return `Wrap ${countLabel(n, 'word')} within width ${level.limit}: seal dp[${n - 1}] down to dp[0], each cell pricing every line that starts at its word by slack squared — the line that ends the paragraph is free.`;
}

/**
 * One cut-table ladder — this problem's own strip, in the mode that IS its
 * recurrence: OR over dictionary cuts for word break, min over the tallest
 * book for the bookcase, min over squared slack (filled from the right) for
 * word wrap. Par is the canonical run's count of legal cuts: one grow per extra
 * fitting cut, one seal per cell — fewer in 'or' mode, where the first witness
 * short-circuits the OR and the bracket stops growing there.
 */
/** First-fit greedy over a wrap board, priced by the level's own rule. */
function greedyWrapCost(level: SeamLevel): number {
  const n = level.items.length;
  let total = 0;
  let lo = 0;
  while (lo < n) {
    let hi = lo + 1;
    while (hi < n && segmentFits(level, lo, hi + 1)) hi += 1;
    total += segmentCost(level, lo, hi);
    lo = hi;
  }
  return total;
}

/**
 * Whether a drawn board can actually show what its rung promises. A title or a
 * MECHANICS line that names a property of the board is only honest if every
 * board that rung builds has it, so a draw that has not is thrown back.
 */
function rungShows(level: SeamLevel, index: number): boolean {
  // 'Longer words': the raised length cap has to reach the dictionary, or the
  // rung's own "longest word" badge contradicts its title.
  if (level.mode === 'or' && index === 1) return level.limit >= 4;
  // 'Wider line' and 'Full paragraph' teach that packing each line as full as it
  // goes is not the cheapest wrap — the board has to be one where it is not.
  if (level.mode === 'min-slack' && (index === 2 || index === 4)) {
    return greedyWrapCost(level) > solveFinal(level);
  }
  return true;
}

/**
 * pickArcadeLevel's job with one extra demand: a board that cannot show what its
 * rung claims loses to one that can, whatever the two pars are. Every draw comes
 * from the problem's own stream, so the choice stays deterministic.
 */
function pickSeamLevel(build: () => SeamLevel, window: ParWindow, index: number): SeamLevel {
  let best: SeamLevel | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < 256; attempt += 1) {
    const level = build();
    const miss =
      level.par < window.min ? window.min - level.par : Math.max(0, level.par - window.max);
    const shows = rungShows(level, index);
    if (shows && miss === 0) return level;
    const score = (shows ? 0 : 1e9) + miss;
    if (score < bestScore) {
      best = level;
      bestScore = score;
    }
  }
  return best!;
}

export function buildCutDpArcadeLevels(spec: ProblemArcadeSpec): SeamLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|seam`);
  const step = difficultyStep(spec.difficulty);
  const mode = seamModeFor(spec);

  const draft = (title: string, index: number): SeamLevel => {
    const board =
      mode === 'or'
        ? wordBreakBoard(rng, index, step)
        : mode === 'min-max'
          ? { ...bookcaseBoard(rng, index, step), words: [] as string[] }
          : { ...wrapBoard(rng, index, step), words: [] as string[] };
    const base = {
      id: arcadeLevelId(index),
      title,
      mode,
      direction: DIRECTION[mode],
      limit: board.limit,
      items: board.items,
      words: board.words,
    };
    const level: SeamLevel = {
      ...base,
      objective: objectiveFor(base),
      lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
      par: 12,
    };
    try {
      return { ...level, par: simulateCanonical(level).actions };
    } catch {
      // A draft the canonical run cannot settle is not a level.
      return { ...level, par: Number.MAX_SAFE_INTEGER };
    }
  };

  const built: SeamLevel[] = [];
  for (const [index, title] of TITLES[mode].entries()) {
    const window = PAR_WINDOWS[index]!;
    // A rung the player has already out-worked is not a rung: hold each draw to
    // more actions than the rung below it, on top of the game's own par window.
    const floor = Math.max(window.min, (built[index - 1]?.par ?? 0) + 1);
    built.push(
      pickSeamLevel(
        () => draft(title, index),
        { min: floor, max: Math.max(window.max, floor) },
        index,
      ),
    );
  }
  return built;
}
