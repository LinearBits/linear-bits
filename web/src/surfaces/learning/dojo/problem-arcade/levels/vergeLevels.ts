import {
  LAW_INFO,
  boundaryIndex,
  faceText,
  lampsMonotone,
  simulateCanonical,
  type VergeLaw,
  type VergeLevel,
} from '@/surfaces/learning/dojo/games/boundary-search/engine/verge';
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
 * Which lamp rule IS this problem's algorithm. Keyed on the problem, with the
 * full pattern phrase as the fallback so a re-id'd problem still lands on its
 * own rule rather than on a guess.
 */
const LAW_BY_PLUGIN: Record<string, VergeLaw> = {
  'imp-48-find-smallest-letter-greater-than-target': 'greater',
  'imp-50-find-right-interval': 'atLeast',
  'imp-51-missing-number-in-arithmetic-progression': 'apGap',
  'prep-design-random-pick-with-weight': 'reach',
  'prep-design-snapshot-array': 'atMost',
};

/**
 * The same five authored patterns problemArcadeEngines routes to this game,
 * each on the rule of the problem that carries it. Find Right Interval's
 * pattern is still "binary search largest smaller" because its solution hunts
 * the last sorted start below an interval's end, but its answer is the NEXT
 * slot: the first start at or after the end, which is what `atLeast` files.
 */
const LAW_BY_PATTERN: Record<string, VergeLaw> = {
  'binary search first greater': 'greater',
  'binary search largest smaller': 'atLeast',
  'binary search missing ap term': 'apGap',
  'prefix sums plus binary search': 'reach',
  'per-index version history with binary search': 'atMost',
};

export function vergeLawFor(spec: ProblemArcadeSpec): VergeLaw {
  const byId = LAW_BY_PLUGIN[spec.pluginId];
  if (byId) return byId;
  const byPattern = LAW_BY_PATTERN[spec.pattern.trim().toLowerCase()];
  if (byPattern) return byPattern;
  throw new Error(`no verge law for ${spec.pluginId} (${spec.pattern})`);
}

/**
 * Where the boundary sits on each rung. MECHANICS below is written against
 * this, rung for rung.
 */
type Shape = 'absent' | 'edge' | 'present' | 'none' | 'big';
const SHAPES: readonly Shape[] = ['absent', 'edge', 'present', 'none', 'big'];

const MECHANICS_BASE = [
  'A flip never asks “is this it?” — it reads the lamp, so the boundary is found whether or not the key itself sits in the row.',
  'A boundary out at the far end costs at most one halving more than one in the middle — the range still shrinks to empty before the slot is trusted.',
  'The lamp is the whole test: the card is compared by the problem’s own rule, strict or inclusive, and the halving follows the lamp rather than a guess about the value.',
  'Halving never stops early: the range must run all the way down to empty before the slot — filled or bare — is the answer.',
  'Every flip frees half the row, and a lit card is filed into the slot before its half goes, so doubling the row costs one more flip, not twice the flips.',
];

/**
 * The base lines are written for the laws whose key is a value looked for in
 * the row, and for the rungs where a bare slot is itself the answer. A law
 * whose key is not a card (apGap: the key is the common difference), whose
 * slot can never be bare (apGap, reach, atMost — LAW_INFO.noneMeaning is null)
 * or whose bare slot still answers with a card (greater: the letters wrap
 * around) gets its own line for those rungs, so no rung ever describes a case
 * it cannot have. atLeast's present rung also ties the lit card it files to
 * the solution's loop, which reaches the same card from the dark side.
 */
const MECHANICS_OVERRIDES: Partial<Record<VergeLaw, Record<number, string>>> = {
  greater: {
    3: 'Halving never stops early: the range must run all the way down to empty before the slot is read — and a bare slot means nothing beats the target, so the letters wrap around and the answer is the first letter in the row.',
  },
  atLeast: {
    2: 'The lamp is the whole test: a start lights when it is at or after the end — inclusive, so a start sitting exactly on the end is already the right interval. A loop that records the last start below the end and then steps one slot right lands on this same first lit card.',
  },
  apGap: {
    0: 'A flip never asks whether a card is the missing term — it asks whether this card still sits where a[0] + i·d says it should, so the key is the step, not a card to find.',
    2: 'The lamp is the whole test: the card is compared with the term the progression demands at that index, and the halving follows the lamp rather than a guess about the value.',
    3: 'Halving never stops early: the gap is promised to sit inside the row, so the slot always ends up filled — but only an empty range proves the card in it is the FIRST that drifted.',
  },
  reach: {
    3: 'Halving never stops early: a ticket always lands in some bucket, so the slot always ends up filled — but only an empty range proves the card in it is the FIRST total that reaches.',
  },
  atMost: {
    3: 'Halving never stops early: every history opens with the snap-0 write, so the slot always ends up filled — but only an empty range proves the card in it is the LAST write at or before the query.',
  },
};

function mechanicFor(law: VergeLaw, index: number): string {
  return MECHANICS_OVERRIDES[law]?.[index] ?? MECHANICS_BASE[index]!;
}

const TITLES: Record<VergeLaw, string[]> = {
  greater: [
    'First past the target',
    'Out at the far end',
    'The target is in the row',
    'Nothing beats it',
    'The long alphabet',
  ],
  smaller: [
    'Largest below',
    'Out at the far end',
    'The key is in the row',
    'Nothing below it',
    'The long row',
  ],
  apGap: [
    'Gap in the ladder',
    'Gap at the far end',
    'Gap right after the start',
    'Gap near the end',
    'The long ladder',
  ],
  reach: [
    'Ticket to prefix',
    'Ticket in the last bucket',
    'Ticket on a total',
    'Ticket in the first bucket',
    'The long prefix row',
  ],
  atMost: [
    'Last snapshot',
    'Read after the last write',
    'Read at a write',
    'Read at the seeded write',
    'The long history',
  ],
  atLeast: [
    'The right interval',
    'Out at the far end',
    'A start right on the end',
    'No interval to the right',
    'The long schedule',
  ],
};

/**
 * Calibrated against the authored Verge Finder ladder (9, 8, 10, 11, 14
 * actions). Rung 1 pushes the boundary to the far end, and for an inclusive
 * last-TRUE law (atMost) that lights every lamp, so every flip is also a file:
 * its cheapest honest run is 3·flips + 1 = 13. The window has to hold that or
 * the rung silently falls back to a board it already rejected — which is also
 * why the climax window starts ABOVE every earlier window's ceiling: without
 * that the long-row rung could come out cheaper than rung 1 and the ladder
 * would peak in the middle.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 11 },
  { min: 7, max: 13 },
  { min: 8, max: 13 },
  { min: 8, max: 14 },
  { min: 14, max: 20 },
];

function sizeFor(index: number, step: number, cap: number): number {
  const base = [6, 9, 11, 13, 19][index]!;
  return Math.min(cap, base + step * 2 + (index === 4 ? step * 2 : 0));
}

/** n distinct sorted values with gaps of 1..gap between neighbours. */
function sortedRow(rng: ArcadeRng, n: number, start: number, gap: number): number[] {
  const out: number[] = [];
  let value = start;
  for (let i = 0; i < n; i += 1) {
    out.push(value);
    value += rng.int(1, gap);
  }
  return out;
}

/**
 * A key that is genuinely ABSENT from the row and lands strictly inside it, so
 * the `absent` rung really is the "the key is not here" rung and stays distinct
 * from the `present` rung. Only inner neighbour pairs with room between them
 * can hold one; a fully packed row has none, and then the draw falls back to a
 * card face (pickArcadeLevel simply keeps whichever attempt scores best).
 */
function absentKey(rng: ArcadeRng, cards: number[], firstTrue: boolean): number {
  // A first-TRUE law puts the boundary at `at + 1`, so a pair at the very end
  // of the row would hand back the SAME far-end board the `edge` rung is built
  // to show. Stop one pair earlier there: every rung of a ladder has to cover
  // its own shape. (A last-TRUE law's boundary is `at`, already inside.)
  const lastPair = cards.length - (firstTrue ? 3 : 2);
  const roomy: number[] = [];
  for (let i = 1; i <= lastPair; i += 1) {
    if (cards[i + 1]! - cards[i]! > 1) roomy.push(i);
  }
  if (roomy.length === 0) return cards[rng.int(1, Math.max(1, lastPair))]!;
  const at = rng.pick(roomy);
  return rng.int(cards[at]! + 1, cards[at + 1]! - 1);
}

/**
 * The index whose face becomes the `present` rung's key, kept away from both
 * ends: a `greater` key at n-2 lands the boundary on the last card and a
 * `smaller` key at 1 lands it on the first, which are exactly the boards the
 * `edge` rung already draws. An inclusive law's boundary is the matched card
 * itself, so any inner index keeps it off both ends. (apGap never draws a
 * present key: its key is the common difference.)
 */
function presentIndex(rng: ArcadeRng, law: VergeLaw, n: number): number {
  switch (law) {
    case 'greater':
      return rng.int(1, Math.max(1, n - 3));
    case 'smaller':
      return rng.int(Math.min(2, n - 2), n - 2);
    case 'reach':
    case 'atMost':
    case 'atLeast':
    case 'apGap':
      return rng.int(1, n - 2);
  }
}

function keyFor(rng: ArcadeRng, law: VergeLaw, cards: number[], shape: Shape): number {
  const n = cards.length;
  const first = cards[0]!;
  const last = cards[n - 1]!;
  switch (law) {
    case 'greater':
      // first card > target: the boundary is the first card above the target.
      if (shape === 'absent' || shape === 'big') return absentKey(rng, cards, true);
      // Strictly below the last card and at or above its neighbour, so the
      // boundary really is the final card — the rung's title says so.
      if (shape === 'edge') return rng.int(cards[n - 2]!, last - 1);
      if (shape === 'present') return cards[presentIndex(rng, law, n)]!;
      return last + rng.int(0, 2);
    case 'smaller':
      // last card < key: the boundary is the last card below the key.
      if (shape === 'absent' || shape === 'big') return absentKey(rng, cards, false);
      // Above the first card and at or below its neighbour: the boundary is
      // card 0, never an empty slot (which is the `none` rung's job).
      if (shape === 'edge') return rng.int(first + 1, cards[1]!);
      if (shape === 'present') return cards[presentIndex(rng, law, n)]!;
      return first - rng.int(0, 2);
    case 'reach':
      // first prefix >= ticket; tickets run 1..total, so one always lands.
      if (shape === 'absent' || shape === 'big') return absentKey(rng, cards, true);
      // Past the second-to-last total, so the ticket falls in the LAST bucket.
      // `≥` is inclusive, so the total itself still counts as that bucket.
      if (shape === 'edge') return rng.int(cards[n - 2]! + 1, last);
      if (shape === 'present') return cards[presentIndex(rng, law, n)]!;
      return rng.int(1, first);
    case 'atMost':
      // last snap <= query.
      if (shape === 'absent' || shape === 'big') return absentKey(rng, cards, false);
      // Strictly past the last write, so the read really is AFTER all of them
      // (`≤` is inclusive, so `last` itself would read AT the last write).
      if (shape === 'edge') return last + rng.int(1, 3);
      if (shape === 'present') return cards[presentIndex(rng, law, n)]!;
      // Below every real write: the read lands on the (0, 0) card the
      // constructor seeded, which is what the solution returns there.
      return first;
    case 'atLeast':
      // first start >= end: the boundary is the right interval's start.
      if (shape === 'absent' || shape === 'big') return absentKey(rng, cards, true);
      // Past the second-to-last start, so only the LAST start reaches the end.
      // `≥` is inclusive, so a last start equal to the end still counts.
      if (shape === 'edge') return rng.int(cards[n - 2]! + 1, last);
      if (shape === 'present') return cards[presentIndex(rng, law, n)]!;
      // Past every start: no interval begins at or after this end.
      return last + rng.int(1, 3);
    case 'apGap':
      throw new Error('apGap keys are the common difference');
  }
}

/**
 * What each rung asks for, in the problem's own words. Written as an
 * exhaustive switch rather than a ternary chain so a law added later cannot
 * silently inherit another law's sentence — a chain's final `else` (the
 * snapshot read) would hand itself to any unlisted law.
 */
function objectiveFor(law: VergeLaw, keyText: string, n: number): string {
  switch (law) {
    case 'greater':
      return `Find the first letter after ${keyText} among ${countLabel(n, 'face-down letter')}.`;
    case 'smaller':
      return `Find the last card below ${keyText} among ${countLabel(n, 'face-down card')}.`;
    case 'apGap':
      return `Find the first card that has drifted off a[0] + i·${keyText} among ${countLabel(n, 'card')}.`;
    case 'reach':
      return `Find the first prefix total that reaches ticket ${keyText} among ${countLabel(n, 'card')}.`;
    case 'atMost':
      return `Read one slot at snapshot ${keyText}: the last write with snap ≤ ${keyText} among ${countLabel(n, 'card')}.`;
    case 'atLeast':
      return `Find the right interval for end ${keyText}: the first start ≥ ${keyText} among ${countLabel(n, 'sorted start')}.`;
  }
}

/**
 * One boundary-bisect ladder — this problem's own rule on rows of its own.
 * Every rung runs the problem's lamp; the rungs differ in where the boundary
 * sits and how long the row is.
 */
export function buildBoundarySearchArcadeLevels(spec: ProblemArcadeSpec): VergeLevel[] {
  const law = vergeLawFor(spec);
  const info = LAW_INFO[law];
  const rng = arcadeRng(`${spec.pluginId}|verge`);
  const step = difficultyStep(spec.difficulty);
  return SHAPES.map((shape, index) => {
    return pickArcadeLevel<VergeLevel>((attempt) => {
      // A letter row holds at most 26 distinct ranks.
      const n = sizeFor(index, step, info.faces === 'letter' ? 24 : 31) + (attempt % 3);
      let cards: number[];
      let key: number;
      let values: number[] | undefined;
      let owners: number[] | undefined;

      switch (law) {
        case 'apGap': {
          const diff = rng.int(2, 4 + step);
          const start = rng.int(1, 9 + step * 4);
          // The gap sits strictly inside: the first and last terms are never the
          // missing one, exactly as the problem promises.
          const gap =
            shape === 'edge'
              ? n - 1
              : shape === 'present'
                ? 1
                : shape === 'none'
                  ? Math.max(1, n - 2 - (attempt % 2))
                  : rng.int(2, n - 2);
          cards = [];
          for (let i = 0, term = start; i < n; i += 1, term += diff) {
            if (i === gap) term += diff;
            cards.push(term);
          }
          key = diff;
          break;
        }
        case 'greater': {
          // Letter ranks 1..26, distinct and sorted.
          const ranks = rng.shuffle(Array.from({ length: 26 }, (_, i) => i + 1)).slice(0, n);
          cards = ranks.sort((a, b) => a - b);
          key = keyFor(rng, law, cards, shape);
          if (key < 1) key = 1;
          if (key > 26) key = 26;
          break;
        }
        case 'reach': {
          // Weights become running totals; the ticket is drawn from 1..total.
          const weights = Array.from({ length: n }, () => rng.int(1, 4 + step * 2));
          cards = [];
          let total = 0;
          for (const weight of weights) {
            total += weight;
            cards.push(total);
          }
          key = keyFor(rng, law, cards, shape);
          break;
        }
        case 'atMost':
          // One slot's write history. The constructor seeds every slot with the
          // (0, 0) write, so snap 0 is always the first card and the row can
          // never be read before any write at all — exactly as the solution's
          // Get, which has no empty-result branch, needs it to be.
          cards = [0, ...sortedRow(rng, n - 1, rng.int(1, 3), 3 + step)];
          values = [0, ...Array.from({ length: n - 1 }, () => rng.int(1, 9 + step * 10))];
          key = keyFor(rng, law, cards, shape);
          break;
        case 'atLeast':
          // The interval starts, sorted (the problem keeps them distinct), and
          // the input index each one came from: sorting scrambles those, and
          // the input index is the answer the problem hands back.
          cards = sortedRow(rng, n, rng.int(1, 6), 3 + step * 2);
          owners = rng.shuffle(Array.from({ length: n }, (_, i) => i));
          key = keyFor(rng, law, cards, shape);
          break;
        case 'smaller':
          cards = sortedRow(rng, n, rng.int(1, 6), 3 + step * 2);
          key = keyFor(rng, law, cards, shape);
          break;
      }

      const objective = objectiveFor(law, faceText(law, key), n);

      const draft: VergeLevel = {
        id: arcadeLevelId(index),
        title: TITLES[law][index]!,
        objective,
        lesson: arcadeLesson(spec, index, mechanicFor(law, index)),
        law,
        cards,
        key,
        ...(values ? { values } : {}),
        ...(owners ? { owners } : {}),
        par: 9,
      };
      // A rule that promises an answer must be handed a row that gives one,
      // and its lamps must be monotone or there is no boundary to bisect.
      if (!lampsMonotone(draft)) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      if (boundaryIndex(draft) === null && info.noneMeaning === null) {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
