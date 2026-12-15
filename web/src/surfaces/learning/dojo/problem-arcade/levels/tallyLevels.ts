import {
  expectedOutcome,
  rackKeys,
  simulateCanonical,
  type TallyLevel,
  type TallyMode,
} from '@/surfaces/learning/dojo/games/frequency-count/engine/tally';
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
 * Which second pass a problem runs. Keyed on the problem itself: every id here
 * was read against its recipe, and the mode is that recipe's own second pass.
 */
const MODE_BY_PROBLEM: Record<string, TallyMode> = {
  'prep-strings-is-anagram': 'cancel',
  'prep-strings-ransom-note': 'spend',
  'prep-strings-find-all-subset-words': 'spend',
  'prep-hash-maps-find-top-k-frequent-elements': 'buckets',
  'prep-sorting-top-k-frequent-elements': 'buckets',
  'prep-hash-maps-find-most-popular-cost-books': 'mode',
  'prep-strings-find-first-unique-character': 'unique',
  'prep-strings-custom-sort-string': 'custom',
};

/**
 * Fallback for an id the table above does not name. Matched on the WHOLE
 * authored pattern, never on a substring: 'frequency count' as a substring also
 * sits inside patterns such as "Frequency Counting + greedy formula", which is
 * not an anagram cancel, and a fallback that guesses wrong is worse than the
 * plain count-then-scan ladder every frequency problem can play.
 */
const MODE_BY_PATTERN: Record<string, TallyMode> = {
  'frequency map + bucket sort': 'buckets',
  'bucket sort': 'buckets',
  'frequency counting in custom-order pass': 'custom',
  'two-pass frequency map': 'mode',
  'multiset match': 'spend',
  'char frequency': 'spend',
  'frequency count': 'cancel',
  'frequency map': 'unique',
};

export function tallyModeFor(spec: ProblemArcadeSpec): TallyMode {
  const known = MODE_BY_PROBLEM[spec.pluginId];
  if (known) return known;
  return MODE_BY_PATTERN[spec.pattern.trim().toLowerCase()] ?? 'unique';
}

/** Problems whose spend pass checks several demands against one tally. */
const MULTI_DEMAND = new Set(['prep-strings-find-all-subset-words']);

/**
 * The ladder's five rungs. Every mode climbs the same shape: two clean small
 * boards, a rung whose board carries the mode's twist (the case the rule is
 * there for), then two bigger boards. MECHANICS and the size tables below are
 * written against this array, rung for rung.
 */
const RUNGS = [
  { twist: false },
  { twist: false },
  { twist: true },
  { twist: false },
  { twist: false },
] as const;

const MECHANICS: Record<TallyMode, readonly string[]> = {
  cancel: [
    'One rack serves both strings: s adds one per letter, t takes one per letter.',
    'The order of the letters never matters — only how many of each land in the rack.',
    'A cell left off zero is the whole proof: the tallies do not cancel, so no anagram.',
    'Different lengths would settle it before any counting; these two match, so the rack decides: 2n touches, no sort.',
    'All-zero at the end is the same test as sorting both strings, at a fraction of the cost.',
  ],
  spend: [
    'Count the source once; from then on each demand letter is a single cell read.',
    'Spending is decrementing: every letter paid for leaves one fewer in its cell.',
    'A cell that reads 0 when a letter asks for it settles the answer — short, stop there.',
    'Each demand starts from the full tally again: the source is never used up across words.',
    'One count pass plus one touch per demand letter is O(n + m), with no rescans of the source.',
  ],
  buckets: [
    'A count can only run from 1 to n, so the counts index an array of buckets.',
    'Sweeping the buckets from the top hands over the most frequent first, without sorting keys.',
    'Two keys with equal counts share a bucket; the sweep reads them in the order the map met them.',
    'The sweep stops the moment k keys are out — the lower buckets are never opened.',
    'Count, bucket, sweep: three linear steps, and no heap or sort of the distinct keys.',
  ],
  unique: [
    'The count pass has to finish before any letter can be called unique.',
    'The second pass walks the original order, so the first cell reading 1 is the first unique.',
    'A walk that ends without a 1 is an honest answer too: -1, no unique letter.',
    'Every step of the second pass is one cell read — the rack makes each check O(1).',
    'Two passes over n letters, each touching a rack cell once: O(n) with a 26-cell rack.',
  ],
  mode: [
    'Count each cost once; the rack then holds how many books sit at every price.',
    'The mode is the cell with the biggest count — read it off the rack, never sort the shelf.',
    'When two costs run close, the count decides: one more book makes the mode.',
    'The books at the mode cost are gathered on a second walk of the shelf, in shelf order.',
    'Count, pick the max cell, collect — two passes over the shelf and one read of the rack.',
  ],
  custom: [
    'Count s once; the order string then says which cells to empty first.',
    'A cell pours out all its copies at once — that is counting sort with a custom key order.',
    'An order letter s never held reads 0: nothing comes out, the walk moves on.',
    'Whatever the order never named comes out after, straight from the rack, in rack order.',
    'No comparisons anywhere: one count pass, one walk of the order, one sweep of the leftovers.',
  ],
};

/**
 * The restock line only describes a board that checks several demands against
 * one tally; a single-demand ladder (a ransom note) never restocks, so it gets
 * the line its own board does show.
 */
const SINGLE_DEMAND_SPEND_3 =
  'Every note letter is one cell read and one decrement — the magazine is never rescanned.';

function mechanicFor(mode: TallyMode, index: number, multi: boolean): string {
  if (mode === 'spend' && index === 3 && !multi) return SINGLE_DEMAND_SPEND_3;
  return MECHANICS[mode][index]!;
}

/**
 * The rung's second sentence, in this problem's own words.
 *
 * Several seeds still carry invariant / guardrail / proof text authored for
 * the engine family they used to sit in — a
 * merge sort's "finished region is fully ordered", a two-pointer's "the indices
 * track exactly which characters were consumed" — and a frequency rack has
 * neither a sorted region nor indices. Recall's next move can also describe a
 * fixed example unrelated to this generated board. Each slot uses copy that
 * holds for this tally mode and board shape.
 */
function tallyLesson(
  spec: ProblemArcadeSpec,
  index: number,
  mechanic: string,
  mode: TallyMode,
  multi: boolean,
): string {
  // One more drifted slot: a single-demand spend problem states itself as a
  // search ("Find the ransom note.") when what the board does is DECIDE whether
  // the demand can be built out of the tally.
  const statement =
    mode === 'spend' && !multi
      ? `${spec.title}: the tally decides whether the demand can be built, one cell read at a time.`
      : spec.statement;
  const twistLine: Record<TallyMode, string> = {
    cancel: `${spec.title}: equal lengths are not enough; every rack cell must cancel to zero.`,
    spend: multi
      ? `${spec.title}: check each word against the original stock; one short cell rejects that word alone.`
      : `${spec.title}: one short cell rejects the note as soon as it asks for another copy.`,
    buckets: `${spec.title}: keys with equal counts share a bucket, and both count toward the top k.`,
    unique: `${spec.title}: if no count is 1, the second pass finishes with -1.`,
    mode: `${spec.title}: the largest cell count identifies the cost whose books to collect.`,
    custom: `${spec.title}: an order letter absent from the source contributes nothing; unlisted source letters still come after.`,
  };
  const lines = [
    statement,
    `${spec.title}: every rack cell holds the exact count of the input already read.`,
    twistLine[mode],
    `${spec.title}: the count pass finishes before any cell is read for the answer.`,
    `${spec.title}: one cell per distinct key and O(1) per read, so the rack settles it in linear time.`,
  ];
  return `${mechanic} ${lines[index % lines.length]!}`;
}

const TITLES: Record<TallyMode, readonly string[]> = {
  cancel: ['Add and take', 'Same letters', 'One cell off', 'Longer cancel', 'The full cancel'],
  spend: [
    'Pay for the note',
    'Spend the stock',
    'Short by one',
    'Bigger demand',
    'The whole spend',
  ],
  buckets: ['Top of the buckets', 'Sweep for two', 'Tied bucket', 'Wider rack', 'The full sweep'],
  unique: [
    'First that reads 1',
    'Past the repeats',
    'No unique letter',
    'Deeper walk',
    'The full walk',
  ],
  mode: ['Pick the mode', 'Busier shelf', 'Close counts', 'Wider shelf', 'The full shelf'],
  custom: ['Order first', 'Pour the cells', 'Letter not in s', 'Longer order', 'The full order'],
};

/**
 * A rising ladder from 5 to 26 actions. The authored Tally Rack levels are not
 * the basis: they run 9, 13, 10, 12, 12 — one mode each, in no rising order —
 * so they mark the range a tally board plays well in (roughly the two rails
 * plus the settle) rather than a window per rung. These windows keep that range
 * and make it climb, which is what a per-problem ladder needs.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 5, max: 9 },
  { min: 8, max: 12 },
  { min: 10, max: 15 },
  { min: 13, max: 19 },
  { min: 17, max: 26 },
];

/**
 * The spend ladder in the words-against-one-text language, rung for rung with
 * TITLES.spend: a subset-words board has no ransom note, so 'Pay for the note'
 * would name something the board never shows.
 */
const MULTI_SPEND_TITLES = [
  'Fit the first word',
  'Two words in',
  'Short by one',
  'More words',
  'The whole check',
] as const;

const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];

/** A random string over a small alphabet, every alphabet letter used at least once. */
function stringOver(rng: ArcadeRng, alphabet: readonly string[], length: number): string[] {
  const out = [...alphabet];
  while (out.length < length) out.push(rng.pick(alphabet));
  return rng.shuffle(out).slice(0, length);
}

function pickLetters(rng: ArcadeRng, count: number): string[] {
  return rng.shuffle(LETTERS).slice(0, count);
}

function pickNumbers(rng: ArcadeRng, count: number, lo: number, hi: number): string[] {
  const pool = Array.from({ length: hi - lo + 1 }, (_, index) => String(lo + index));
  return rng.shuffle(pool).slice(0, count);
}

interface Draft {
  source: string[];
  demands: string[][];
  k: number;
  order: string[];
  /** spend: the language the board and the cards name the two rails in. */
  framing?: 'note' | 'words';
  objective: string;
}

function draftCancel(rng: ArcadeRng, index: number, step: number, twist: boolean): Draft {
  const length = [3, 4, 6, 7, 9][index]! + step;
  const distinct = Math.min(Math.max(2, Math.ceil(length / 2)), 6);
  const source = stringOver(rng, pickLetters(rng, distinct), length);
  let t = rng.shuffle(source);
  if (twist) {
    // One letter swapped for one the rack has not met: the same length, a
    // different multiset, and one cell that will not come back to zero.
    const swapAt = rng.int(0, t.length - 1);
    const outsider = rng.pick(LETTERS.filter((letter) => !source.includes(letter)));
    t = t.map((letter, at) => (at === swapAt ? outsider : letter));
  }
  return {
    source,
    demands: [t],
    k: 0,
    order: [],
    objective: `Count ${source.join('')} up and ${t.join('')} down, then settle from the rack.`,
  };
}

function draftSpend(
  rng: ArcadeRng,
  index: number,
  step: number,
  twist: boolean,
  multi: boolean,
): Draft {
  const length = (multi ? [3, 4, 5, 6, 8] : [3, 5, 6, 8, 10])[index]! + step;
  const distinct = Math.min(Math.max(2, Math.ceil(length / 2)), 5);
  const alphabet = pickLetters(rng, distinct);
  const source = stringOver(rng, alphabet, length);
  const stock = new Map<string, number>();
  for (const letter of source) stock.set(letter, (stock.get(letter) ?? 0) + 1);
  const demandCount = multi ? [1, 2, 2, 3, 3][index]! : 1;
  const demandLength = multi ? 2 + (index >= 3 ? 1 : 0) : [2, 3, 4, 5, 6][index]!;

  // A demand that fits draws from the stock without exhausting any cell; the
  // twist demand asks one cell for one more than the source counted.
  const fitting = (): string[] => {
    const left = new Map(stock);
    const out: string[] = [];
    for (let count = 0; count < demandLength; count += 1) {
      const options = [...left].filter(([, held]) => held > 0).map(([letter]) => letter);
      if (options.length === 0) break;
      const letter = rng.pick(options);
      left.set(letter, left.get(letter)! - 1);
      out.push(letter);
    }
    return out;
  };
  // Short by construction: one letter is asked for one more time than the
  // source counted, and the rest of the demand is built to fit AROUND those
  // copies — never sliced afterwards, which is what would throw the extra copy
  // away and quietly hand back a demand that fits.
  const short = (): string[] => {
    const letter = rng.pick(alphabet);
    const held = stock.get(letter) ?? 0;
    const asked = Array.from({ length: held + 1 }, () => letter);
    const room = Math.max(0, demandLength - asked.length);
    const base = fitting()
      .filter((l) => l !== letter)
      .slice(0, room);
    return rng.shuffle([...base, ...asked]);
  };
  const demands = Array.from({ length: demandCount }, (_, at) =>
    twist && at === demandCount - 1 ? short() : fitting(),
  );
  return {
    source,
    demands,
    k: 0,
    order: [],
    framing: multi ? 'words' : 'note',
    objective: multi
      ? `Count the text, then check ${countLabel(demandCount, 'word')} against it, each from the full tally.`
      : `Count the magazine, then pay for ${demands[0]!.join('')} one letter at a time.`,
  };
}

function draftBuckets(rng: ArcadeRng, index: number, step: number, twist: boolean): Draft {
  const distinct = Math.min(6, [2, 3, 4, 4, 5][index]! + (step > 0 && index >= 3 ? 1 : 0));
  const k = [1, 2, 2, 3, 3][index]!;
  const keys = pickNumbers(rng, distinct, 10, 99);
  // Counts that fall away from the top so the sweep has a real order to read
  // (par is the rail length plus k plus the stop, so the top count is what
  // sizes the rung); the twist ties the two keys either side of k, so the
  // order the map met them in is what decides.
  const top = [3, 3, 4, 5, 6][index]!;
  const counts: number[] = [];
  let next = top;
  for (let at = 0; at < distinct; at += 1) {
    // Floored at the distance to the tail, so the ladder stays STRICTLY
    // decreasing. A flat floor of 1 collapses the tail into one shared bucket,
    // and a bucket straddling k gives the board several equally-correct top-k
    // sets while the level asserts exactly one of them.
    const count = Math.max(distinct - at, next);
    counts.push(count);
    next = Math.min(next, count) - rng.int(1, 2);
  }
  // The twist ties two keys INSIDE k, so a shared bucket is on the board and
  // the sweep's order rule decides how it is read — while the collected set is
  // still the one correct answer.
  if (twist && k >= 2) counts[k - 1] = counts[k - 2]!;
  const source = rng.shuffle(
    keys.flatMap((key, at) => Array.from({ length: counts[at]! }, () => key)),
  );
  return {
    source,
    demands: [],
    k,
    order: [],
    objective: `Count ${countLabel(source.length, 'number')}, then collect the top ${k} from the buckets.`,
  };
}

function draftUnique(rng: ArcadeRng, index: number, step: number, twist: boolean): Draft {
  const length = [4, 6, 8, 10, 12][index]! + step;
  const distinct = Math.min(Math.max(2, Math.ceil(length / 2)), 7);
  const alphabet = pickLetters(rng, distinct);
  if (twist) {
    // Every letter at least twice: the walk reaches the end and answers -1.
    // The pair the string can spare varies, so this rung has more than one
    // reachable par and the draw actually has something to choose between.
    const doubled = alphabet.flatMap((letter) => [letter, letter]);
    const even = length - (length % 2);
    const source = rng.shuffle(doubled.slice(0, Math.max(4, even - 2 * rng.int(0, 1))));
    return {
      source,
      demands: [],
      k: 0,
      order: [],
      objective: `Count ${source.join('')}, then walk it for a cell that reads 1.`,
    };
  }
  // One letter kept to a single copy, seated deeper in the string on later rungs.
  const solo = alphabet[0]!;
  const rest = alphabet.slice(1);
  const body = stringOver(rng, rest, length - 1).flatMap((letter) => [letter]);
  const filler = [...body];
  // Every rest letter needs a second copy, so none of them reads 1 ahead of solo.
  for (const letter of rest) {
    if (filler.filter((l) => l === letter).length < 2) filler.push(letter);
  }
  const depth = Math.min(filler.length, [1, 2, 3, 4, 6][index]! + rng.int(0, 1));
  const shuffled = rng.shuffle(filler);
  const source = [...shuffled.slice(0, depth), solo, ...shuffled.slice(depth)];
  return {
    source,
    demands: [],
    k: 0,
    order: [],
    objective: `Count ${source.join('')}, then walk it for the first cell that reads 1.`,
  };
}

function draftMode(rng: ArcadeRng, index: number, step: number, twist: boolean): Draft {
  const distinct = [2, 3, 3, 4, 5][index]!;
  const books = [3, 4, 6, 8, 10][index]! + step;
  // Two-digit costs only: a single-digit cost printed on a rack cell reads like
  // the keycap that addresses the cell next to it.
  const costs = pickNumbers(rng, distinct, 10, 99);
  // The shelf holds exactly `books` books, so the rungs grow: one book per cost
  // to start, the lead cost takes the surplus, and the rest spreads over the
  // tail without ever reaching the lead. That leaves ONE cell holding the top
  // count — the mode pick is never a coin toss, and the collected books are the
  // only answer the shelf allows.
  const counts = costs.map(() => 1);
  let left = Math.max(0, books - distinct);
  const lead = Math.min(left, Math.max(1, Math.ceil(left / 2)));
  counts[0]! += lead;
  left -= lead;
  // The twist keeps the runner-up exactly one book behind the lead.
  if (twist && distinct > 1) {
    const closer = Math.min(left, counts[0]! - 1 - counts[1]!);
    if (closer > 0) {
      counts[1]! += closer;
      left -= closer;
    }
  }
  while (left > 0) {
    const room = counts.map((_, at) => at).filter((at) => at > 0 && counts[at]! + 1 < counts[0]!);
    if (room.length === 0) counts[0]! += 1;
    else counts[rng.pick(room)]! += 1;
    left -= 1;
  }
  const source = rng.shuffle(
    costs.flatMap((cost, at) => Array.from({ length: counts[at]! }, () => cost)),
  );
  return {
    source,
    demands: [],
    k: 0,
    order: [],
    objective: `Count ${countLabel(source.length, 'book')} by cost, pick the mode cost, collect its books.`,
  };
}

function draftCustom(rng: ArcadeRng, index: number, step: number, twist: boolean): Draft {
  const length = [3, 5, 7, 9, 11][index]! + step;
  const distinct = Math.min(Math.max(2, Math.ceil(length / 2)), 5);
  const alphabet = pickLetters(rng, distinct);
  const source = stringOver(rng, alphabet, length);
  const named = Math.min(distinct, [1, 2, 2, 3, 3][index]!);
  const outsiders = twist ? 1 : index === 4 ? 1 : 0;
  const order = rng.shuffle([
    ...rng.shuffle(alphabet).slice(0, named),
    ...rng.shuffle(LETTERS.filter((letter) => !alphabet.includes(letter))).slice(0, outsiders),
  ]);
  return {
    source,
    demands: [],
    k: 0,
    order,
    objective: `Count ${source.join('')}, pour it out in the order ${order.join('')}, then the rest.`,
  };
}

/**
 * The twist rung has to actually be the case its title names, or the ladder
 * teaches the wrong half of the algorithm: a "Short by one" board every word
 * fits into never plays the x branch, and a "One cell off" board that cancels
 * to zero never plays the refusal. Read the brute-force answer back off the
 * draft and reject the ones that came out clean.
 */
function twistHolds(draft: TallyLevel): boolean {
  const want = expectedOutcome(draft);
  if (draft.mode === 'cancel' && 'verdicts' in want) return want.verdicts[0] === false;
  if (draft.mode === 'spend' && 'verdicts' in want) return want.verdicts.some((fits) => !fits);
  if (draft.mode === 'unique' && 'answer' in want) return want.answer === -1;
  // "Tied bucket": two keys inside k have to actually share a bucket.
  if (draft.mode === 'buckets') {
    const counts = sortedCounts(draft);
    return draft.k >= 2 && counts[draft.k - 1] === counts[draft.k - 2];
  }
  return true;
}

/** This draft's key counts, biggest first. */
function sortedCounts(draft: TallyLevel): number[] {
  const counts = new Map<string, number>();
  for (const item of draft.source) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts.values()].sort((a, b) => b - a);
}

/**
 * The board is graded against ONE answer, so a draft whose answer is a coin
 * toss is not a level — whichever set the player collects, the level would call
 * one of two equally-correct answers wrong.
 *
 * buckets: a bucket straddling k means several top-k sets are correct (the
 * twist rung ties two keys inside k instead, where the tie is visible and the
 * collected set is still unique). mode: two cells at the same top count are two
 * honest modes, and the engine has to break that tie by rack order to grade at
 * all.
 */
function answerIsUnique(draft: TallyLevel): boolean {
  if (draft.mode === 'buckets') {
    const counts = sortedCounts(draft);
    return draft.k >= counts.length || counts[draft.k - 1]! > counts[draft.k]!;
  }
  if (draft.mode === 'mode') {
    const counts = sortedCounts(draft);
    return counts.length > 0 && (counts.length === 1 || counts[0]! > counts[1]!);
  }
  return true;
}

/**
 * One frequency-tally ladder — this problem's own rack and rails.
 *
 * The mode is the problem's own second pass, and the sizes are what keeps the
 * drill playable: every item costs one touch in the count pass and most cost
 * one more in the second, so par is roughly the number of items on the two
 * rails, and the rungs grow the rails rather than the rack.
 */
export function buildFrequencyCountArcadeLevels(spec: ProblemArcadeSpec): TallyLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|tally`);
  const step = difficultyStep(spec.difficulty);
  const mode = tallyModeFor(spec);
  const multi = MULTI_DEMAND.has(spec.pluginId);
  return RUNGS.map((rung, index) => {
    const title = mode === 'spend' && multi ? MULTI_SPEND_TITLES[index]! : TITLES[mode][index]!;
    return pickArcadeLevel<TallyLevel>(() => {
      const twist = rung.twist;
      const drafted =
        mode === 'cancel'
          ? draftCancel(rng, index, step, twist)
          : mode === 'spend'
            ? draftSpend(rng, index, step, twist, multi)
            : mode === 'buckets'
              ? draftBuckets(rng, index, step, twist)
              : mode === 'unique'
                ? draftUnique(rng, index, step, twist)
                : mode === 'mode'
                  ? draftMode(rng, index, step, twist)
                  : draftCustom(rng, index, step, twist);
      const draft: TallyLevel = {
        id: arcadeLevelId(index),
        title,
        objective: drafted.objective,
        lesson: tallyLesson(spec, index, mechanicFor(mode, index, multi), mode, multi),
        mode,
        source: drafted.source,
        demands: drafted.demands,
        k: drafted.k,
        order: drafted.order,
        ...(drafted.framing ? { railFraming: drafted.framing } : {}),
        par: 12,
      };
      if (rackKeys(draft).length > 9) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      if (!answerIsUnique(draft)) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      if (twist && !twistHolds(draft)) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      try {
        const run = simulateCanonical(draft);
        return { ...draft, par: run.actions };
      } catch {
        // A draft the canonical run cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
