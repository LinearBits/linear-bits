import { decodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { LETTER_PEGS_A_TO_M } from './letterPegsAtoM';
import { LETTER_PEGS_N_TO_Z } from './letterPegsNtoZ';
import { peg, type Peg, type PegOption, type PegSystem } from './pegBuilder';

export type { Peg, PegOption, PegSystem };

/**
 * The peg board: ten digits and twenty-six letters, with eight everyday
 * pictures per symbol and three connected story casts for the digits.
 *
 * A peg system is only useful when the picture is the learner's OWN — the one
 * that already means something to them. So this file never picks; it offers.
 * Every option states which memory system suggested it and why it fits, so a
 * learner picking "9 → umbrella" knows they are picking a SHAPE peg and can
 * keep the rest of their nine-set consistent if they want to.
 *
 * Systems:
 * - `shape`   the picture looks like the character
 * - `rhyme`   the picture's name rhymes with the number
 * - `count`   the thing genuinely comes in that quantity
 * - `initial` the picture's name starts with the letter
 *
 * `count` and `rhyme` never appear on a letter, and `initial` never on a digit
 * — `pegs.test.ts` holds that line so a copy-paste cannot blur the systems.
 */

export const PEG_SYSTEM_LABEL: Readonly<Record<PegSystem, string>> = {
  shape: 'Looks like',
  rhyme: 'Rhymes with',
  count: 'Comes in',
  initial: 'Starts with',
  personal: 'Personal connection',
};

/** The longer line the inspector shows under each system chip. */
export const PEG_SYSTEM_BLURB: Readonly<Record<PegSystem, string>> = {
  shape: 'The outline of the picture traces the character itself.',
  rhyme: 'The picture’s name rhymes with the number’s name.',
  count: 'The thing really does come in that many — fingers, sides, wheels.',
  initial: 'The picture’s name begins with the letter.',
  personal: 'A familiar person, object, or image that means something to you.',
};

export const NUMBER_PEGS: readonly Peg[] = [
  peg('n0', 'number', '0', 'Zero', 2, [
    ['Ring', 'shape', 'ring', 'A single round loop traces the outline of zero.'],
    ['Life ring', 'shape', 'life-ring', 'The round float has a zero-shaped opening in the middle.'],
    ['Vinyl record', 'shape', 'record', 'A spinning circle: hear a song every time zero appears.'],
    ['Ferris wheel', 'shape', 'ferris-wheel', 'A giant zero turns slowly above the fairground.'],
    ['Empty plate', 'count', 'empty-plate', 'Zero food on the plate: imagine how hungry you feel.'],
    ['Bubble', 'shape', 'bubble', 'A round soap bubble floats up, then pops into nothing.'],
    [
      'Hula hoop',
      'shape',
      'hula-hoop',
      'A giant zero around your waist: spin it and scatter the scene.',
    ],
    [
      'Bagel',
      'shape',
      'bagel',
      'A chewy zero with a hole: roll it through a puddle of cream cheese.',
    ],
  ]),
  peg('n1', 'number', '1', 'One', 0, [
    ['Candle', 'shape', 'candle', 'One upright stem with one flame — the digit, standing.'],
    ['Pencil', 'shape', 'pencil', 'A single stroke with a point: the pencil is the 1.'],
    ['Tower', 'shape', 'tower', 'One tall thing on the skyline, going straight up.'],
    ['Sun clock', 'rhyme', 'sun', 'One–sun: hang a sun-shaped clock above the doorway.'],
    ['Bun', 'rhyme', 'croissant', 'One–bun, the oldest rhyme peg there is.'],
    ['One pip', 'count', 'dice-1', 'The die face showing a single pip.'],
    [
      'Lighthouse',
      'shape',
      'lighthouse',
      'A tall, straight 1 sweeps its beam across a sea of dancing fish.',
    ],
    ['Unicycle', 'count', 'unicycle', 'One wheel: balance a wobbling elephant on the seat.'],
  ]),
  peg('n2', 'number', '2', 'Two', 3, [
    [
      'Twin Tya sisters',
      'count',
      'tya-twins',
      'Two matching Tyas can split up, swap clues, and act twice in one story.',
    ],
    ['Swan', 'shape', 'swan', 'The neck curls and the body flattens — a swan is a 2.'],
    ['Shoe', 'rhyme', 'shoe', 'Two rhymes with shoe, and shoes only come in pairs.'],
    ['Scissors', 'count', 'scissors', 'Two blades on one hinge.'],
    ['Footprints', 'count', 'footprints', 'Two feet, a left and a right.'],
    ['Two pips', 'count', 'dice-2', 'The die face with one pip at each end.'],
    [
      'Chopsticks',
      'count',
      'chopsticks',
      'Two sticks pinch a slippery noodle that refuses to let go.',
    ],
    [
      'Chess rooks',
      'count',
      'chess-rooks',
      'Two rooks per side: imagine the little towers arguing over a move.',
    ],
  ]),
  peg('n3', 'number', '3', 'Three', 6, [
    ['Tree', 'rhyme', 'tree', 'Three rhymes with tree — the oldest peg in the book.'],
    ['Heart', 'shape', 'heart', 'Tip a 3 onto its back and it is the top of a heart.'],
    ['Clover', 'count', 'clover', 'Three leaves on one stem.'],
    [
      'Triangle instrument',
      'count',
      'triangle',
      'Three metal sides: hang it by the door and strike it at noon.',
    ],
    [
      'Pyramid model',
      'count',
      'pyramid',
      'Three sides on its triangular base: stand the model on your desk.',
    ],
    ['Three pips', 'count', 'dice-3', 'The die face with its diagonal of three.'],
    [
      'Tricycle',
      'count',
      'tricycle',
      'Three wheels: pedal a tiny tricycle through a giant bowl of jelly.',
    ],
    ['Trident', 'count', 'trident', 'Three prongs spear three marshmallows over a campfire.'],
  ]),
  peg('n4', 'number', '4', 'Four', 1, [
    ['Door', 'rhyme', 'door', 'Four rhymes with door — and a door has four corners.'],
    ['Sailboat', 'shape', 'sailboat', 'The 4’s triangle is the sail; the mast is its stroke.'],
    ['Car', 'count', 'car', 'Four wheels on the ground.'],
    ['Square tile', 'count', 'square', 'Four equal sides: set the tile beneath your chair.'],
    ['Armchair', 'count', 'armchair', 'Four legs holding one seat.'],
    ['Four pips', 'count', 'dice-4', 'The die face with a pip in each corner.'],
    ['Table', 'count', 'table', 'Four legs: make the table gallop away with your breakfast.'],
    [
      'Quadcopter',
      'count',
      'quadcopter',
      'Four spinning propellers lift a birthday cake into the sky.',
    ],
  ]),
  peg('n5', 'number', '5', 'Five', 4, [
    ['Hand', 'count', 'hand', 'Five fingers — the peg you were already carrying.'],
    ['Hive box', 'rhyme', 'hexagon', 'Five–hive: open a wooden hive box on the garden bench.'],
    ['Hook', 'shape', 'hook', 'The 5’s belly is exactly the bend of a hook.'],
    ['Star badge', 'count', 'star', 'Five metal points: pin the badge to a coat beside the door.'],
    [
      'Pentagon tile',
      'count',
      'pentagon',
      'Five sides: place this stone tile in the center of your floor.',
    ],
    ['Five pips', 'count', 'dice-5', 'The die face with four corners and a middle.'],
    ['Starfish', 'count', 'starfish', 'Five arms: a starfish high-fives five surprised swimmers.'],
    [
      'Toe sock',
      'count',
      'toe-sock',
      'Five little toe pockets wiggle like a row of hungry caterpillars.',
    ],
  ]),
  peg('n6', 'number', '6', 'Six', 7, [
    ['Sticks', 'rhyme', 'sticks', 'Six rhymes with sticks — pick up a pile of them.'],
    ['Bricks', 'rhyme', 'bricks', 'Six–bricks, if you would rather build than pick up.'],
    ['Snail', 'shape', 'snail', 'The shell coils the same way the 6 does.'],
    ['Beetle', 'count', 'bug', 'Every insect walks on six legs.'],
    ['Flower', 'count', 'flower', 'Six petals around one middle.'],
    ['Six pips', 'count', 'dice-6', 'The die face with two rows of three.'],
    [
      'Hex nut',
      'count',
      'hex-nut',
      'Six flat sides: a giant metal nut rolls downhill, clanking loudly.',
    ],
    [
      'Egg carton',
      'count',
      'egg-carton',
      'Six eggs in a half-dozen carton hatch into a tiny marching band.',
    ],
  ]),
  peg('n7', 'number', '7', 'Seven', 2, [
    [
      'Cloud cushion',
      'rhyme',
      'cloud',
      'Seven–heaven: squeeze a cloud-shaped cushion on your sofa.',
    ],
    ['Flag', 'shape', 'flag', 'A pole with one arm out: the flag is a 7.'],
    ['Axe', 'shape', 'axe', 'The head is the 7’s bar, the handle its long stroke.'],
    [
      'Rainbow stacker',
      'count',
      'rainbow',
      'Seven colored wooden arches: stack them on the nursery shelf.',
    ],
    [
      'Seven-seas globe',
      'count',
      'waves',
      'Seven waves inside a snow globe: shake it on your windowsill.',
    ],
    ['Calendar', 'count', 'calendar', 'Seven days to a week.'],
    [
      'Hockey stick',
      'shape',
      'hockey-stick',
      'Turn the bent blade to the top: a 7 whacks a frozen pancake.',
    ],
    [
      'Week pillbox',
      'count',
      'week-pillbox',
      'Seven day compartments spring open, one for each day of the week.',
    ],
  ]),
  peg('n8', 'number', '8', 'Eight', 5, [
    ['Hourglass', 'shape', 'hourglass', 'Two bowls pinched at the waist — an 8 that pours.'],
    ['Snowman', 'shape', 'snowman', 'Two stacked balls: the 8, built in the garden.'],
    ['Cherries', 'shape', 'cherry', 'Two round cherries hanging off one stem.'],
    ['Gate', 'rhyme', 'gate', 'Eight rhymes with gate — open it and walk through.'],
    ['Stop sign', 'count', 'octagon', 'Eight sides, and you already know its colour.'],
    [
      'Compass',
      'count',
      'compass',
      'Eight directions on a pocket compass: lay it beside your map.',
    ],
    ['Spider', 'count', 'spider', 'Eight legs tap-dance across your desk in eight tiny shoes.'],
    [
      'Roller skate',
      'rhyme',
      'roller-skate',
      'Eight–skate: a giant roller skate zooms past carrying your sofa.',
    ],
  ]),
  peg('n9', 'number', '9', 'Nine', 0, [
    ['Umbrella', 'shape', 'umbrella', 'The 9’s tail is the umbrella’s hooked handle.'],
    ['Balloon', 'shape', 'balloon', 'A round head on one long string.'],
    ['Magnifier', 'shape', 'search', 'A circle with a handle running down from it.'],
    ['Pin', 'shape', 'pin', 'A round head above one straight spike.'],
    ['Grapevine', 'rhyme', 'grape', 'Nine rhymes with vine — pick the bunch off it.'],
    ['Wine', 'rhyme', 'wine', 'Nine–wine, poured from the vine next door.'],
    [
      'Porcupine',
      'rhyme',
      'porcupine',
      'Nine rhymes with porcupine: its quills pop a shower of bubbles.',
    ],
    [
      'Chocolate box',
      'count',
      'chocolate-box',
      'Nine chocolates in a three-by-three box dance out of their wrappers.',
    ],
  ]),
];

export const LETTER_PEGS: readonly Peg[] = [...LETTER_PEGS_A_TO_M, ...LETTER_PEGS_N_TO_Z];

export const ALL_PEGS: readonly Peg[] = [...NUMBER_PEGS, ...LETTER_PEGS];

const PEG_BY_ID = new Map(ALL_PEGS.map((entry) => [entry.id, entry]));

export function pegById(id: string): Peg | undefined {
  return PEG_BY_ID.get(id);
}

export function pegOption(peg: Peg, optionId: string | undefined): PegOption | undefined {
  if (!optionId) return undefined;
  const builtIn = peg.options.find((option) => option.id === optionId);
  if (builtIn) return builtIn;
  const personal = decodeMemoryAlphabetPersonal(optionId);
  if (!personal || personal.pegId !== peg.id) return undefined;
  return {
    id: optionId,
    name: personal.name,
    system: 'personal',
    why: personal.why || 'Your own familiar image for this symbol.',
    emoji: personal.emoji,
    glyph: 'star',
    tint: 'plum',
  };
}

/**
 * How many pegs the learner has actually settled. Counts only choices that
 * still resolve to a real option, so a stored id from an older option list
 * reads as "unchosen" rather than inflating the progress line.
 */
export function countChosen(
  pegs: readonly Peg[],
  choices: Readonly<Record<string, string>>,
): number {
  return pegs.reduce(
    (total, entry) => (pegOption(entry, choices[entry.id]) ? total + 1 : total),
    0,
  );
}

/**
 * The first peg with nothing chosen — where the inspector opens, and where it
 * moves to after each pick.
 *
 * `skipId` exists because the store settles a beat behind the click: the peg
 * just answered still reads as unanswered here, and without skipping it the
 * inspector would hand the learner back the peg they just finished.
 */
export function firstUnchosenPeg(
  pegs: readonly Peg[],
  choices: Readonly<Record<string, string>>,
  skipId?: string,
): Peg | undefined {
  return pegs.find((entry) => entry.id !== skipId && !pegOption(entry, choices[entry.id]));
}

/** The most characters the speller will lay out; a paste must not flood it. */
export const SPELL_LIMIT = 24;

export interface SpelledPeg {
  /** Stable React key — the same character can appear many times. */
  key: string;
  char: string;
  /** Absent for anything with no peg: a space or punctuation. */
  peg?: Peg;
  /** Absent when the peg exists but the learner has not answered it yet. */
  option?: PegOption;
}

const PEG_BY_SYMBOL = new Map(ALL_PEGS.map((entry) => [entry.symbol, entry]));

/**
 * Lay a string out in the learner's own pictures.
 *
 * The point of the whole page, in one function: "ZAC" is only worth anything
 * once it reads as a zigzag, an anchor and a crown. Characters with no peg
 * (spaces and punctuation) come back bare, and a peg
 * the learner has not answered comes back with no option, so the strip can show
 * the gap instead of quietly dropping it.
 */
export function spellWithPegs(
  text: string,
  choices: Readonly<Record<string, string>>,
): SpelledPeg[] {
  return [...text.slice(0, SPELL_LIMIT)].map((raw, index) => {
    const char = raw.toUpperCase();
    const peg = PEG_BY_SYMBOL.get(char);
    if (!peg) return { key: `${index}-${char}`, char };
    const option = pegOption(peg, choices[peg.id]);
    return { key: `${index}-${char}`, char, peg, ...(option ? { option } : null) };
  });
}
