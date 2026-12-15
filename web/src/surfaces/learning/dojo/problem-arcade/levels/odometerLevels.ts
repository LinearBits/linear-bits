import {
  applyMove,
  canonicalMove,
  createState,
  readingCount,
  simulateCanonical,
  untriedIndices,
  type OdometerLevel,
  type OdometerSlot,
} from '@/surfaces/learning/dojo/games/product-enum/engine/odometer';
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
 * Which row of wheels a problem runs. Every listed problem is a fixed-slot
 * product, but each fans a different menu out of each slot — that is what its
 * recipe says, so the mode is looked up by id and never guessed from a word.
 */
type OdometerMode = 'bits' | 'charset' | 'keypad' | 'lists';

const MODE_BY_PROBLEM: Record<string, OdometerMode> = {
  'imp-32-generate-binary-strings': 'bits',
  'imp-28-combination-of-subset-strings': 'charset',
  'imp-36-letter-combinations-of-a-phone-number': 'keypad',
  'imp-42-cartesian-product-of-multiple-arrays': 'lists',
};

/** A problem the table does not name plays the general row: one menu per slot. */
const FALLBACK_MODE: OdometerMode = 'charset';

const KEYPAD: Record<string, string[]> = {
  '2': ['a', 'b', 'c'],
  '3': ['d', 'e', 'f'],
  '4': ['g', 'h', 'i'],
  '5': ['j', 'k', 'l'],
  '6': ['m', 'n', 'o'],
  '7': ['p', 'q', 'r', 's'],
  '8': ['t', 'u', 'v'],
  '9': ['w', 'x', 'y', 'z'],
};

const ARRAYS: { label: string; items: string[] }[] = [
  { label: 'colour', items: ['red', 'blue', 'gold', 'teal'] },
  { label: 'size', items: ['S', 'M', 'L', 'XL'] },
  { label: 'wood', items: ['oak', 'ash', 'elm', 'fir'] },
  { label: 'pet', items: ['cat', 'dog', 'owl', 'fox'] },
  { label: 'drink', items: ['tea', 'ale', 'rum', 'gin'] },
  { label: 'shape', items: ['cube', 'cone', 'ring', 'disc'] },
];

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

/** Rung shapes: how many wheels, and how wide a menu each may be. */
interface Shape {
  wheels: number;
  minWidth: number;
  maxWidth: number;
  /** Join the roll part-way even when the fresh roll would fit the window. */
  midRoll?: boolean;
}

const SHAPES: Record<OdometerMode, readonly Shape[]> = {
  bits: [
    { wheels: 2, minWidth: 2, maxWidth: 2 },
    // A bit wheel is never wider than two, so this rung meets the third wheel
    // part-way through its roll and the next rung rolls it from the top.
    { wheels: 3, minWidth: 2, maxWidth: 2, midRoll: true },
    { wheels: 3, minWidth: 2, maxWidth: 2 },
    { wheels: 4, minWidth: 2, maxWidth: 2 },
    // bitSlots draws nothing from the stream, so two rungs of the same width
    // would be the same board twice: the last rung takes a fifth wheel.
    { wheels: 5, minWidth: 2, maxWidth: 2 },
  ],
  charset: [
    { wheels: 2, minWidth: 2, maxWidth: 2 },
    { wheels: 2, minWidth: 3, maxWidth: 3 },
    { wheels: 3, minWidth: 2, maxWidth: 2 },
    { wheels: 3, minWidth: 3, maxWidth: 3 },
    { wheels: 4, minWidth: 2, maxWidth: 2 },
  ],
  keypad: [
    { wheels: 2, minWidth: 3, maxWidth: 3 },
    { wheels: 2, minWidth: 3, maxWidth: 4 },
    { wheels: 3, minWidth: 3, maxWidth: 3 },
    { wheels: 3, minWidth: 3, maxWidth: 4 },
    // A three-wheel row can only ever roll two wheels at once, which is the very
    // chain rung 2 already showed, so the last rung takes a fourth digit. A
    // keypad tail of 3 x 3 x 3 is 27 readings, so a carry through three wheels
    // is still out of reach inside a 30-action par — hence titleFor reads the
    // deepest carry off the run rather than promising a long one.
    { wheels: 4, minWidth: 3, maxWidth: 3 },
  ],
  lists: [
    { wheels: 2, minWidth: 2, maxWidth: 2 },
    { wheels: 2, minWidth: 2, maxWidth: 3 },
    { wheels: 3, minWidth: 2, maxWidth: 2 },
    { wheels: 3, minWidth: 2, maxWidth: 3 },
    { wheels: 4, minWidth: 2, maxWidth: 2 },
  ],
};

/** Rungs where the cartesian row repeats an item, so the key set has a duplicate to drop. */
const DUPLICATE_RUNGS = new Set([1, 4]);

/** Written against the rungs above, index for index. */
const MECHANICS = [
  'A product is a fixed row of wheels: set one, the next opens fresh, and setting the last one emits a reading.',
  'The count is the menus multiplied out, and each menu entry runs exactly once under each prefix, which is why no reading is skipped and none comes round twice.',
  'A spent wheel returns, and one carry keeps returning through every spent wheel behind it, like 0199 rolling to 0200.',
  'The whole state is the row plus what each wheel has tried under its prefix: read it, and the next move is fixed.',
  'Emit at the end, carry when spent, stop when every product is visited — every product problem is this one loop.',
];

/**
 * Rung 1's mechanic on a row that really does list an item twice. Only the
 * cartesian-product rows repeat an entry, so only they may teach the key set:
 * on a bit, charset or keypad row no reading can ever come round twice, and a
 * lesson about folding duplicates would describe a beat that board cannot play.
 */
const DUPLICATE_MECHANIC =
  'The count is the menus multiplied out, and each menu entry runs exactly once under each prefix — two entries that spell the same thing run twice, and the key set folds those away.';

/** Calibrated against the authored Odometer Roll ladder (7, 14, 17, 23, 29 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  // 14 is the authored od-02's own par: the narrowest keypad row is 3 × 3, and
  // an opening rung has to be playable from reading 0 (see chooseStart).
  { min: 5, max: 14 },
  { min: 11, max: 17 },
  { min: 15, max: 21 },
  { min: 19, max: 26 },
  { min: 25, max: 30 },
];

function bitSlots(wheels: number): OdometerSlot[] {
  return Array.from({ length: wheels }, (_, index) => ({
    label: `bit ${index + 1}`,
    menu: ['0', '1'],
  }));
}

function charsetSlots(wheels: number, width: number, rng: ArcadeRng): OdometerSlot[] {
  const charset = rng.shuffle(LETTERS).slice(0, width).sort();
  return Array.from({ length: wheels }, (_, index) => ({
    label: `char ${index + 1}`,
    menu: [...charset],
  }));
}

function keypadSlots(wheels: number, shape: Shape, rng: ArcadeRng): OdometerSlot[] {
  const digits = Object.keys(KEYPAD).filter((digit) => {
    const width = KEYPAD[digit]!.length;
    return width >= shape.minWidth && width <= shape.maxWidth;
  });
  return rng
    .shuffle(digits)
    .slice(0, wheels)
    .map((digit) => ({ label: `digit ${digit}`, menu: [...KEYPAD[digit]!] }));
}

function listSlots(
  wheels: number,
  shape: Shape,
  rng: ArcadeRng,
  duplicate: boolean,
): OdometerSlot[] {
  const arrays = rng.shuffle(ARRAYS).slice(0, wheels);
  const slots = arrays.map((array) => ({
    label: array.label,
    menu: rng.shuffle(array.items).slice(0, rng.int(shape.minWidth, shape.maxWidth)),
  }));
  if (duplicate) {
    // One array lists an item twice: the walk visits its readings twice, and
    // the key set is what keeps the ledger distinct.
    const slot = slots[rng.int(0, slots.length - 1)]!;
    const keep = slot.menu[rng.int(0, slot.menu.length - 1)]!;
    if (slot.menu.length > 2) {
      const replace = slot.menu.findIndex((item) => item !== keep);
      if (replace >= 0) slot.menu[replace] = keep;
    } else {
      // Overwriting one of only two entries would leave [x, x] — an array of a
      // single item repeated, whose second half of the roll replays its first.
      // A two-item array gets the repeat as a third entry instead, so the array
      // still offers a real choice and the duplicate is still there to fold.
      slot.menu = [...slot.menu, keep];
    }
  }
  return slots;
}

function slotsFor(mode: OdometerMode, shape: Shape, rung: number, rng: ArcadeRng): OdometerSlot[] {
  if (mode === 'bits') return bitSlots(shape.wheels);
  if (mode === 'keypad') return keypadSlots(shape.wheels, shape, rng);
  if (mode === 'lists') return listSlots(shape.wheels, shape, rng, DUPLICATE_RUNGS.has(rung));
  return charsetSlots(shape.wheels, rng.int(shape.minWidth, shape.maxWidth), rng);
}

function parFrom(draft: OdometerLevel, start: number): number {
  try {
    return simulateCanonical({ ...draft, start }).actions;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

/** The most wheels any one carry rolls through on the run from this start. */
function deepestCarry(draft: OdometerLevel, start: number): number {
  try {
    let state = createState({ ...draft, start });
    let deepest = 0;
    while (!state.done) {
      const result = applyMove(draft, state, canonicalMove(draft, state));
      if (!result.ok) return deepest;
      if (result.kind === 'carry') deepest = Math.max(deepest, result.rolled ?? 0);
      state = result.state;
    }
    return deepest;
  } catch {
    return 0;
  }
}

/** True when the first legal key from this start sets a candidate rather than carries. */
function opensOnCommit(draft: OdometerLevel, start: number): boolean {
  try {
    return untriedIndices(draft, createState({ ...draft, start })).length > 0;
  } catch {
    return false;
  }
}

/** How many wheels the first carry from this start rolls through — 0 when the first move is not a carry. */
function firstCarryRolls(draft: OdometerLevel, start: number): number {
  try {
    const state = createState({ ...draft, start });
    const move = canonicalMove(draft, state);
    if (move.kind !== 'carry') return 0;
    const result = applyMove(draft, state, move);
    return result.ok ? (result.rolled ?? 0) : 0;
  } catch {
    return 0;
  }
}

/**
 * The start is the ladder's continuous knob: a row's full roll costs what its
 * menus multiply out to, so the rung joins the roll wherever the remaining walk
 * lands in its par window — at reading 0 when the whole roll fits, and on the
 * last rung, where one is reachable inside that window, at a reading whose next
 * move is a carry through more than one spent wheel.
 */
function chooseStart(
  draft: OdometerLevel,
  rung: number,
  window: ParWindow,
  step: number,
  midRoll: boolean,
): { start: number; par: number } {
  const fresh = parFrom(draft, 0);
  const fromTop = rung < 3 && !midRoll;
  // The opening rung introduces the row, so it always opens at reading 0: a
  // mid-roll rung 0 would make the carry the only legal first key, which is a
  // beat the ladder does not teach until rung 2.
  if (rung === 0 && !midRoll) return { start: 0, par: fresh };
  if (fromTop && fresh >= window.min && fresh <= window.max) return { start: 0, par: fresh };
  const target = window.min + Math.round(((window.max - window.min) * (step + 1)) / 3);
  const total = readingCount(draft);
  let best: { start: number; par: number; score: number } | null = null;
  const minStart = fromTop ? 0 : 1;
  for (let start = minStart; start < total; start += 1) {
    const par = parFrom(draft, start);
    if (par < window.min || par > window.max) continue;
    // The carry is not taught until rung 2, so an earlier rung may not open on
    // a spent wheel: its first press would be the one key the lesson has not
    // named yet, and a refused key costs the player a star.
    if (rung < 2 && !opensOnCommit(draft, start)) continue;
    // A preference, not a rule: the last rung opens on a chained carry where one
    // is reachable inside the window, and a row whose tail is too wide for that
    // (a keypad row) simply opens on an ordinary commit — the title then says
    // which of the two the player actually got.
    const chained = rung === 4 ? firstCarryRolls(draft, start) >= 2 : true;
    const score = Math.abs(par - target) + (chained ? 0 : 100);
    if (best === null || score < best.score) best = { start, par, score };
  }
  return best ?? { start: 0, par: fresh };
}

function objectiveFor(
  mode: OdometerMode,
  slots: readonly OdometerSlot[],
  start: number,
  total: number,
  distinct: number,
): string {
  const widths = slots.map((slot) => slot.menu.length).join(' × ');
  const what =
    mode === 'bits'
      ? 'binary string'
      : mode === 'keypad'
        ? 'keypad word'
        : mode === 'lists'
          ? 'combination'
          : 'string';
  const readings = countLabel(total, what);
  const dupNote =
    distinct < total
      ? ` One array repeats an item, so the key set keeps the ledger at ${distinct}.`
      : '';
  if (start > 0) {
    return `${widths} = ${readings}; ${start} already visited — read the wheels and roll the last ${total - start} home.${dupNote}`;
  }
  if (distinct < total) {
    return `${widths} = ${readings}, but one array repeats an item: visit all ${total}, and let the key set keep the ledger at ${distinct}.`;
  }
  return `${widths} = ${readings}: set each wheel, emit at the last, carry when a wheel is spent.`;
}

/**
 * arcadeLesson rotates board-safe training lines, and
 * the guardrail of the backtracking family tells the player to "prune as soon
 * as a rule breaks". A fixed-slot product has no rule that can break — this
 * engine refuses a key only for a candidate that already ran or a wheel that is
 * not spent — so rung 3 carries the problem's own pattern line instead.
 */
function lessonFor(spec: ProblemArcadeSpec, index: number, mode: OdometerMode): string {
  if (index === 3) {
    return `${MECHANICS[index]!} ${spec.title}: ${spec.pattern}, and this board is that whole product laid out as one row of wheels.`;
  }
  const mechanic =
    index === 1 && mode === 'lists' && DUPLICATE_RUNGS.has(index)
      ? DUPLICATE_MECHANIC
      : MECHANICS[index]!;
  return arcadeLesson(spec, index, mechanic);
}

/**
 * Name the rung after what is new on it. A ladder whose rung 2 has the same row
 * of wheels as rung 1 — every bit wheel is two wide, so a bits ladder repeats a
 * width — must not announce a wheel count the player already had: what is new
 * there is that the same row is rolled from the top.
 */
function titleFor(
  rung: number,
  slots: readonly OdometerSlot[],
  previousWheels: number,
  start: number,
  deepest: number,
): string {
  const widest = Math.max(...slots.map((slot) => slot.menu.length));
  if (rung === 0) return 'Two wheels';
  if (rung === 1) return widest > 2 ? 'Wider menus' : 'One more wheel';
  if (rung === 2) {
    if (slots.length > previousWheels) return 'Three wheels';
    return start === 0 ? 'Roll it from the top' : 'The same row, further in';
  }
  if (rung === 3) return 'Pick it up mid-roll';
  // Only a row whose remaining walk really rolls three wheels at once may call
  // itself a long carry; a wide-menu row rolls two, and says so.
  return deepest > 2 ? 'The long carry' : 'The carry chain';
}

/**
 * One product-enumeration ladder — this problem's own row of wheels.
 *
 * The menus come from what the problem actually fans out of each slot (bits,
 * a charset, a keypad digit's letters, one of the arrays); the par knob is the
 * reading the rung joins the roll at, since the full roll of a 3 × 3 × 3 row
 * already costs 47 keys.
 */
export function buildProductEnumArcadeLevels(spec: ProblemArcadeSpec): OdometerLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|odometer`);
  const step = difficultyStep(spec.difficulty);
  const mode = MODE_BY_PROBLEM[spec.pluginId] ?? FALLBACK_MODE;
  return SHAPES[mode].map((shape, index) => {
    const window = PAR_WINDOWS[index]!;
    return pickArcadeLevel<OdometerLevel>(() => {
      const slots = slotsFor(mode, shape, index, rng);
      const draft: OdometerLevel = {
        id: arcadeLevelId(index),
        title: '',
        objective: '',
        lesson: lessonFor(spec, index, mode),
        slots,
        start: 0,
        ...(mode === 'lists' ? { joiner: '·' } : {}),
        par: Number.MAX_SAFE_INTEGER,
      };
      const total = readingCount(draft);
      const distinct = new Set(
        (function readings(prefix: string[], depth: number): string[] {
          if (depth === slots.length) return [prefix.join(draft.joiner ?? '')];
          return slots[depth]!.menu.flatMap((item) => readings([...prefix, item], depth + 1));
        })([], 0),
      ).size;
      const { start, par } = chooseStart(draft, index, window, step, shape.midRoll === true);
      const previous = SHAPES[mode][index - 1]?.wheels ?? 0;
      return {
        ...draft,
        title: titleFor(index, slots, previous, start, deepestCarry(draft, start)),
        objective: objectiveFor(mode, slots, start, total, distinct),
        start,
        par,
      };
    }, window);
  });
}
