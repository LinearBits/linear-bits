import { decodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import type { PegGlyphId } from './pegGlyphs';
import { STORY_PICTURE_SEEDS, STORY_WORLDS } from './storyWorlds';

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

type PegKind = 'number' | 'letter';
export type PegSystem = 'shape' | 'rhyme' | 'count' | 'initial' | 'personal';

export interface PegOption {
  /** Stable slug; this is the value written to storage when it is picked. */
  id: string;
  /** What the picture is, in one or two words. */
  name: string;
  system: PegSystem;
  /** One line: why this picture belongs to this peg. */
  why: string;
  glyph: PegGlyphId;
  tint: PegTint;
  emoji?: string;
}

export interface Peg {
  /** `n0`…`n9`, `a`…`z`. */
  id: string;
  kind: PegKind;
  /** What is printed big on the card: `0`…`9`, `A`…`Z`. */
  symbol: string;
  /** Spoken name, for screen readers and the inspector's sub-label. */
  label: string;
  options: readonly PegOption[];
}

/** Plate palettes. */
type PegTint = 'amber' | 'coral' | 'mint' | 'sky' | 'plum' | 'moss' | 'sand' | 'ice';

const TINTS: readonly PegTint[] = ['amber', 'sky', 'coral', 'moss', 'plum', 'sand', 'mint', 'ice'];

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

type OptionSeed = [name: string, system: PegSystem, glyph: PegGlyphId, why: string];

function storyOptions(pegId: string): PegOption[] {
  const tints: readonly PegTint[] = ['plum', 'ice', 'sky'];
  return STORY_WORLDS.flatMap((world, index) => {
    const seed = STORY_PICTURE_SEEDS[world.id][Number(pegId.slice(1))];
    const id = world.choices[pegId];
    return seed && id ? [{ ...seed, id, tint: tints[index]! }] : [];
  });
}

/**
 * Tints are assigned, not authored: eight options drawn from an eight-colour
 * wheel are distinct by construction, and the per-peg offset keeps neighbouring
 * cards from landing on the same colour run.
 */
function peg(
  id: string,
  kind: PegKind,
  symbol: string,
  label: string,
  offset: number,
  seeds: OptionSeed[],
): Peg {
  return {
    id,
    kind,
    symbol,
    label,
    options: [
      ...seeds.map(([name, system, glyph, why], index) => ({
        id: `${id}-${glyph}`,
        name,
        system,
        why,
        glyph,
        tint: TINTS[(index + offset) % TINTS.length]!,
      })),
      ...(kind === 'number' ? storyOptions(id) : []),
    ],
  };
}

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

export const LETTER_PEGS: readonly Peg[] = [
  peg('a', 'letter', 'A', 'Ay', 0, [
    ['Anchor', 'initial', 'anchor', 'Heavy, hooked, and unmistakably an A-word.'],
    ['Apple', 'initial', 'apple', 'The first word in every alphabet book ever printed.'],
    ['Anvil', 'initial', 'anvil', 'Loud, heavy, impossible to confuse with anything else.'],
    [
      'Atom model',
      'initial',
      'atom',
      'A for atom model: spin its wire rings on the science-room shelf.',
    ],
    [
      'Alarm clock',
      'initial',
      'alarm-clock',
      'It goes off, and an image with a noise in it stays.',
    ],
    ['Tent', 'shape', 'tent', 'Two poles and a crossbar — a tent is a capital A.'],
    [
      'Astronaut',
      'initial',
      'astronaut',
      'A for astronaut: bounce across the moon carrying a giant sandwich.',
    ],
    [
      'Avocado',
      'initial',
      'avocado',
      'A for avocado: its huge stone rolls away like a bowling ball.',
    ],
  ]),
  peg('b', 'letter', 'B', 'Bee', 1, [
    ['Bell', 'initial', 'bell', 'It rings, so it comes with a sound as well as a shape.'],
    ['Book', 'initial', 'book', 'Open it on the peg and read the next thing off it.'],
    ['Bomb', 'initial', 'bomb', 'A fuse gives the image motion, which makes it stick.'],
    ['Bicycle', 'initial', 'bike', 'Two wheels you can ride away from the peg.'],
    ['Backpack', 'initial', 'backpack', 'Something to put the rest of the list inside.'],
    ['Brain', 'initial', 'brain', 'On the nose for a memory system, which is why it sticks.'],
    ['Banana', 'initial', 'banana', 'B for banana: unzip its peel and find a tiny swimming pool.'],
    [
      'Boomerang',
      'initial',
      'boomerang',
      'B for boomerang: it brings your missing socks flying back.',
    ],
  ]),
  peg('c', 'letter', 'C', 'See', 2, [
    ['Crown', 'initial', 'crown', 'Put it on the head of whoever the C belongs to.'],
    ['Cat', 'initial', 'cat', 'Animals move on their own, which is why they hold well.'],
    ['Camera', 'initial', 'camera', 'It takes the picture — a peg about remembering.'],
    ['Cake', 'initial', 'cake', 'Sweet, candled, and easy to imagine on a table.'],
    ['Candy', 'initial', 'candy', 'Small and bright: easy to hand to somebody else.'],
    ['Castle', 'initial', 'castle', 'Big scenery — a whole list can live in its rooms.'],
    [
      'Cactus',
      'initial',
      'cactus',
      'C for cactus: hang tiny party balloons from its prickly arms.',
    ],
    [
      'Crocodile',
      'initial',
      'crocodile',
      'C for crocodile: it snaps up a sandwich and politely asks for more.',
    ],
  ]),
  peg('d', 'letter', 'D', 'Dee', 3, [
    ['Drum', 'initial', 'drum', 'A peg you can hear as well as see.'],
    ['Dog', 'initial', 'dog', 'It runs off with things, which is useful in a story.'],
    ['Diamond', 'initial', 'diamond', 'Small, bright, and easy to hide inside another image.'],
    [
      'DNA model',
      'initial',
      'dna',
      'D for DNA model: turn its colored ladder on a classroom stand.',
    ],
    ['Donut', 'initial', 'donut', 'A ring you can thread the next image through.'],
    ['Dumbbell', 'initial', 'dumbbell', 'Heavy at both ends: it makes the scene strain.'],
    [
      'Dragon puppet',
      'initial',
      'dragon',
      'D for dragon puppet: hang it on a bedpost and snap its wooden jaws.',
    ],
    [
      'Dinosaur toy',
      'initial',
      'dinosaur',
      'D for dinosaur toy: wind it up on your desk before breakfast.',
    ],
  ]),
  peg('e', 'letter', 'E', 'Ee', 4, [
    ['Egg', 'initial', 'egg', 'It cracks, so the image can change halfway through.'],
    ['Eye', 'initial', 'eye', 'It looks at things — hand it whatever you must recall.'],
    ['Ear', 'initial', 'ear', 'The peg to use when the thing you want back is a sound.'],
    [
      'Earth beach ball',
      'initial',
      'earth',
      'E for Earth beach ball: bounce its blue continents off the floor.',
    ],
    ['Eraser', 'initial', 'eraser', 'It takes things away — useful for anything cancelled.'],
    [
      'Eclipse viewer',
      'initial',
      'eclipse',
      'E for eclipse viewer: leave the dark cardboard glasses by the window.',
    ],
    [
      'Elephant',
      'initial',
      'elephant',
      'E for elephant: its trunk sprays a fountain of fizzy lemonade.',
    ],
    [
      'Envelope',
      'initial',
      'envelope',
      'E for envelope: open it and a flock of paper birds flies out.',
    ],
  ]),
  peg('f', 'letter', 'F', 'Ef', 5, [
    ['Feather', 'initial', 'feather', 'Light enough to land on anything without crushing it.'],
    ['Fish', 'initial', 'fish', 'Slippery — it escapes, and escapes are memorable.'],
    [
      'Fire pit',
      'initial',
      'flame',
      'F for fire pit: arrange its stones in the courtyard and light it at dusk.',
    ],
    [
      'Flashlight',
      'initial',
      'flashlight',
      'It lights one thing at a time, which is what a peg does.',
    ],
    [
      'Fingerprint stamp',
      'initial',
      'fingerprint',
      'F for fingerprint stamp: press its inked base onto a letter on your desk.',
    ],
    ['Fan', 'initial', 'fan', 'It spins and blows the rest of the scene about.'],
    ['Frog', 'initial', 'frog', 'F for frog: it leaps into your tea with a loud, soggy plop.'],
    [
      'Fireworks',
      'initial',
      'fireworks',
      'F for fireworks: bright sparks burst into giant smiling faces.',
    ],
  ]),
  peg('g', 'letter', 'G', 'Gee', 6, [
    ['Guitar', 'initial', 'guitar', 'Strings to pluck, so the peg makes a noise.'],
    [
      'Ghost costume',
      'initial',
      'ghost',
      'G for ghost costume: hang the white sheet inside your wardrobe.',
    ],
    ['Gift', 'initial', 'gift', 'A box you open, so it can hold the next thing.'],
    ['Globe', 'initial', 'globe', 'Spin it and stop it with a finger.'],
    ['Gem', 'initial', 'gem', 'Bright, small, and worth stealing — a plot in one object.'],
    ['Gamepad', 'initial', 'gamepad', 'Something your hands already know how to hold.'],
    [
      'Gorilla',
      'initial',
      'gorilla',
      'G for gorilla: it gently knits a scarf with enormous fingers.',
    ],
    [
      'Gumball machine',
      'initial',
      'gumball-machine',
      'G for gumball machine: turn the handle and catch a rainbow of gum.',
    ],
  ]),
  peg('h', 'letter', 'H', 'Aitch', 7, [
    ['Hammer', 'initial', 'hammer', 'It hits things, and impact is what recall is built on.'],
    ['House', 'initial', 'house', 'A whole memory palace can hang off this one peg.'],
    ['Headphones', 'initial', 'headphones', 'Put them on the person whose name starts with H.'],
    ['Hat', 'initial', 'hat', 'H for hat: hang this tall chef’s hat above the kitchen counter.'],
    ['Hard hat', 'initial', 'hard-hat', 'The same trick, but it says work rather than kitchen.'],
    [
      'Handshake trophy',
      'initial',
      'handshake',
      'H for handshake trophy: two bronze hands stand on your mantelpiece.',
    ],
    [
      'Hedgehog',
      'initial',
      'hedgehog',
      'H for hedgehog: it rolls past with fallen leaves stuck to its spikes.',
    ],
    [
      'Hot-air balloon',
      'initial',
      'hot-air-balloon',
      'H for hot-air balloon: its basket lifts your whole picnic into the sky.',
    ],
  ]),
  peg('i', 'letter', 'I', 'Eye', 0, [
    ['Ice cream', 'initial', 'ice-cream', 'It melts, so the image has a clock running on it.'],
    ['Igloo', 'initial', 'igloo', 'A room you can walk into and store things inside.'],
    [
      'Infinity scarf',
      'initial',
      'infinity',
      'I for infinity scarf: loop the knitted fabric around a coat hook.',
    ],
    ['Ink dropper', 'initial', 'pipette', 'One drop stains whatever you put it on.'],
    ['ID card', 'initial', 'id-card', 'It carries a name and a face, which is half the job.'],
    ['Iron', 'initial', 'iron', 'Heavy and hot: it flattens whatever you press it onto.'],
    [
      'Ice cube',
      'initial',
      'ice-cube',
      'I for ice cube: a giant cube skates across the kitchen floor.',
    ],
    [
      'Iguana',
      'initial',
      'iguana',
      'I for iguana: a bright green lizard sunbathes on your keyboard.',
    ],
  ]),
  peg('j', 'letter', 'J', 'Jay', 1, [
    ['Jar', 'initial', 'jar', 'A container: whatever you must recall goes inside it.'],
    ['Jellyfish', 'initial', 'jellyfish', 'It drifts and stings — motion plus consequence.'],
    ['Joystick', 'initial', 'joystick', 'Something you grab and push, so the peg has a verb.'],
    ['Judge’s gavel', 'initial', 'gavel', 'J for judge, and it bangs when the image lands.'],
    ['Jet', 'initial', 'jet', 'It leaves fast and loud, and takes the scene with it.'],
    ['Jack-o’-lantern', 'initial', 'pumpkin', 'A face carved into a fruit; nobody forgets one.'],
    [
      'Jester',
      'initial',
      'jester',
      'J for jester: bells jingle as it juggles three enormous jelly beans.',
    ],
    [
      'Jukebox',
      'initial',
      'jukebox',
      'J for jukebox: drop in a coin and the whole room starts dancing.',
    ],
  ]),
  peg('k', 'letter', 'K', 'Kay', 2, [
    ['Key', 'initial', 'key', 'It opens the next image; a natural link between two pegs.'],
    ['Kite', 'initial', 'kite', 'Held on a string, so it can drag something else along.'],
    ['Keyboard', 'initial', 'keyboard', 'Type the thing you need onto it and watch it appear.'],
    ['Knight’s shield', 'initial', 'shield', 'Spelled with a K, and big enough to paint on.'],
    ['Kettle', 'initial', 'kettle', 'It whistles, which gives the peg a sound of its own.'],
    ['Knot', 'initial', 'knot', 'Two things tied together — the peg for a pair.'],
    [
      'Kangaroo',
      'initial',
      'kangaroo',
      'K for kangaroo: it pulls an endless stream of presents from its pouch.',
    ],
    ['Koala', 'initial', 'koala', 'K for koala: it hugs your lamp and refuses to let go.'],
  ]),
  peg('l', 'letter', 'L', 'El', 3, [
    ['Leaf', 'initial', 'leaf', 'It falls and it turns colour — two changes to hang on.'],
    [
      'Lightbulb',
      'initial',
      'lightbulb',
      'It switches on, which is exactly what recall feels like.',
    ],
    ['Lock', 'initial', 'lock', 'Pairs with the K key if you like your pegs to interlock.'],
    ['Lollipop', 'initial', 'lollipop', 'Sweet and on a stick — easy to hand to somebody.'],
    ['Lamp', 'initial', 'lamp', 'It puts one pool of light on one part of the scene.'],
    ['Luggage', 'initial', 'luggage', 'A bag with wheels: it holds things AND it travels.'],
    ['Lion', 'initial', 'lion', 'L for lion: its enormous roar blows every hat off the coat rack.'],
    [
      'Lava lamp',
      'initial',
      'lava-lamp',
      'L for lava lamp: glowing blobs stretch into silly faces and melt away.',
    ],
  ]),
  peg('m', 'letter', 'M', 'Em', 4, [
    [
      'Moon lamp',
      'initial',
      'moon',
      'M for moon lamp: switch on the crescent beside your bed at midnight.',
    ],
    ['Mountain', 'initial', 'mountain', 'Big scenery — put a whole list up its side.'],
    ['Magnet', 'initial', 'magnet', 'It pulls the next image towards it.'],
    ['Mailbox', 'initial', 'mailbox', 'Post the thing you must remember and take it out later.'],
    ['Microphone', 'initial', 'mic', 'Hand it over and the image starts talking.'],
    ['Medal', 'initial', 'medal', 'Hang it on whoever the M belongs to.'],
    [
      'Mushroom',
      'initial',
      'mushroom',
      'M for mushroom: its spotted cap opens like a tiny umbrella.',
    ],
    [
      'Mermaid figurine',
      'initial',
      'mermaid',
      'M for mermaid figurine: place its carved tail on the bathroom shelf.',
    ],
  ]),
  peg('n', 'letter', 'N', 'En', 5, [
    ['Nut', 'initial', 'nut', 'It cracks open, and the good part is inside.'],
    [
      'Notebook',
      'initial',
      'notebook',
      'Write on it — a peg that stores words rather than things.',
    ],
    ['Needle', 'initial', 'syringe', 'Sharp, and sharp is memorable.'],
    ['Nest', 'initial', 'nest', 'Somewhere to put small things and come back for them.'],
    [
      'North signpost',
      'initial',
      'navigation',
      'N for north signpost: nail its arrow to a post beside the garden gate.',
    ],
    ['Newspaper', 'initial', 'newspaper', 'A page of headlines to write your own onto.'],
    [
      'Noodles',
      'initial',
      'noodles',
      'N for noodles: slippery strands tie themselves into a giant bow.',
    ],
    [
      'Narwhal',
      'initial',
      'narwhal',
      'N for narwhal: its long tusk lifts a tower of floating doughnuts.',
    ],
  ]),
  peg('o', 'letter', 'O', 'Oh', 6, [
    [
      'Orrery',
      'initial',
      'orbit',
      'O for orrery: turn the tabletop planet model’s arms on your desk.',
    ],
    ['Octopus', 'initial', 'octopus', 'Eight arms, so it can hold eight things at once.'],
    ['Orange', 'initial', 'citrus', 'Round like the letter, and it comes apart in segments.'],
    ['Origami bird', 'initial', 'origami', 'Folded from something flat — a shape that transforms.'],
    ['Owl', 'initial', 'owl', 'It stares, and staring is what fixes an image.'],
    ['Office block', 'initial', 'building', 'Floors and windows: a grid you can fill with images.'],
    [
      'Ostrich',
      'initial',
      'ostrich',
      'O for ostrich: it races past wearing an enormous pair of sunglasses.',
    ],
    [
      'Onion',
      'initial',
      'onion',
      'O for onion: peel one layer and find another tiny onion waving back.',
    ],
  ]),
  peg('p', 'letter', 'P', 'Pee', 7, [
    ['Piano', 'initial', 'piano', 'Eighty-eight keys to hang a very long list on.'],
    ['Pizza', 'initial', 'pizza', 'It comes in slices, so it divides naturally.'],
    ['Plane', 'initial', 'plane', 'It carries things a long way — good for sequences.'],
    ['Puzzle', 'initial', 'puzzle', 'A piece that only fits one place.'],
    ['Popcorn', 'initial', 'popcorn', 'It jumps about, which stops the scene sitting still.'],
    ['Palette', 'initial', 'palette', 'Every colour at once — use it to repaint another peg.'],
    [
      'Penguin',
      'initial',
      'penguin',
      'P for penguin: it belly-slides through the room on a silver tray.',
    ],
    [
      'Parachute',
      'initial',
      'parachute',
      'P for parachute: a striped canopy floats your breakfast down gently.',
    ],
  ]),
  peg('q', 'letter', 'Q', 'Cue', 0, [
    ['Quill', 'initial', 'quill', 'A feather that writes — Q’s own tail, drawn out.'],
    ['Queen', 'initial', 'queen', 'She moves anywhere on the board, so she reaches any image.'],
    [
      'Quotation bookends',
      'initial',
      'quote',
      'Q for quotation bookends: clamp your books between two heavy commas.',
    ],
    [
      'QR luggage tag',
      'initial',
      'qr-code',
      'Q for QR luggage tag: thread its strap through your suitcase handle.',
    ],
    [
      'Quiz buzzer',
      'initial',
      'question',
      'Q for quiz buzzer: slap its big button on the table when the bell rings.',
    ],
    ['Quiver', 'initial', 'quiver', 'A case of arrows: several things in one holder.'],
    ['Quilt', 'initial', 'quilt', 'Q for quilt: every patch turns into a tiny door you can open.'],
    [
      'Quail',
      'initial',
      'quail',
      'Q for quail: a little bird in a feather cap pecks at giant breadcrumbs.',
    ],
  ]),
  peg('r', 'letter', 'R', 'Ar', 1, [
    ['Rocket', 'initial', 'rocket', 'It leaves in a hurry, and takes your image with it.'],
    ['Rabbit', 'initial', 'rabbit', 'Fast, and it hides down holes.'],
    ['Radio', 'initial', 'radio', 'Another sound peg, for names you hear before you see.'],
    ['Ruler', 'initial', 'ruler', 'Straight and marked — good for anything ordered.'],
    ['Ribbon', 'initial', 'ribbon', 'Tie it round anything to mark it as yours.'],
    [
      'Rocking chair',
      'initial',
      'rocking-chair',
      'It moves without going anywhere — a peg that waits.',
    ],
    [
      'Robot',
      'initial',
      'robot',
      'R for robot: it serves tea, beeps, and accidentally pours confetti.',
    ],
    [
      'Raccoon',
      'initial',
      'raccoon',
      'R for raccoon: its masked face peeks out from a stolen lunchbox.',
    ],
  ]),
  peg('s', 'letter', 'S', 'Ess', 2, [
    ['Sword', 'initial', 'sword', 'It cuts an image in half, which makes two scenes.'],
    [
      'Snowflake ornament',
      'initial',
      'snowflake',
      'S for snowflake ornament: hang its silver branches in the window.',
    ],
    ['Skull', 'initial', 'skull', 'Uncomfortable images are the ones that stay.'],
    ['Seashell', 'initial', 'shell', 'Hold it to an ear and the peg starts making sound.'],
    ['Sofa', 'initial', 'sofa', 'Somewhere to sit the rest of your list down.'],
    ['Shovel', 'initial', 'shovel', 'It digs, so the peg can bury and uncover things.'],
    [
      'Submarine',
      'initial',
      'submarine',
      'S for submarine: a yellow submarine surfaces in your bathtub.',
    ],
    [
      'Saxophone',
      'initial',
      'saxophone',
      'S for saxophone: a golden horn blows bubbles instead of musical notes.',
    ],
  ]),
  peg('t', 'letter', 'T', 'Tee', 3, [
    ['Trophy', 'initial', 'trophy', 'Award it to whoever the T stands for.'],
    ['Train', 'initial', 'train', 'Carriages in a row — the peg for lists that stay in order.'],
    ['Telescope', 'initial', 'telescope', 'It brings a distant image close.'],
    [
      'Tornado bottle',
      'initial',
      'tornado',
      'T for tornado bottle: swirl the water on your desk to start a tiny vortex.',
    ],
    ['Turtle', 'initial', 'turtle', 'Slow, armoured, and carrying its house on its back.'],
    ['Ticket', 'initial', 'ticket', 'It gets you in — a peg for anything that unlocks a step.'],
    [
      'Taco',
      'initial',
      'taco',
      'T for taco: a crunchy shell snaps shut around a mountain of cheese.',
    ],
    [
      'Treasure chest',
      'initial',
      'treasure-chest',
      'T for treasure chest: lift the lid and gold coins hop out like popcorn.',
    ],
  ]),
  peg('u', 'letter', 'U', 'You', 4, [
    [
      'UFO toy',
      'initial',
      'ufo',
      'U for UFO toy: wobble the spring-mounted saucer on your toy shelf.',
    ],
    ['University', 'initial', 'university', 'A building with a lot of rooms to store things in.'],
    ['USB stick', 'initial', 'usb', 'Small, and it literally holds memory.'],
    [
      'Unlocked padlock',
      'initial',
      'unlock',
      'The open half of the L lock, if you like paired pegs.',
    ],
    ['Utensils', 'initial', 'utensils', 'A knife and fork: the peg for anything being consumed.'],
    ['Unplugged cable', 'initial', 'unplug', 'Something just stopped — good for an interruption.'],
    [
      'Unicorn rocker',
      'initial',
      'unicorn',
      'U for unicorn rocker: rock its curved wooden runners by the fireplace.',
    ],
    [
      'Ukulele',
      'initial',
      'ukulele',
      'U for ukulele: a tiny instrument strums itself while you dance.',
    ],
  ]),
  peg('v', 'letter', 'V', 'Vee', 5, [
    ['Volcano', 'initial', 'volcano', 'It erupts, and eruptions timestamp themselves.'],
    ['Volleyball', 'initial', 'volleyball', 'Something to throw at the next image in the chain.'],
    ['Vault', 'initial', 'vault', 'Lock the thing you must not lose inside it.'],
    ['Venetian mask', 'initial', 'venetian-mask', 'Put it on a face to disguise a name.'],
    ['VHS tape', 'initial', 'videotape', 'It rewinds, which is what you are asking memory to do.'],
    ['Violin', 'initial', 'violin', 'It is played, so the peg arrives with a sound attached.'],
    [
      'Vampire mask',
      'initial',
      'vampire',
      'V for vampire mask: hang its elastic strap on the dressing-room mirror.',
    ],
    [
      'Vulture',
      'initial',
      'vulture',
      'V for vulture: a big, bald bird perches on your hat and looks around.',
    ],
  ]),
  peg('w', 'letter', 'W', 'Double-you', 6, [
    ['Whale', 'initial', 'whale', 'Big enough to swallow whatever you need to store.'],
    ['Watch', 'initial', 'watch', 'It has hands, so the image can point at a number.'],
    [
      'Wand',
      'initial',
      'wand',
      'W for wand: leave the magician’s wooden wand across a velvet hat.',
    ],
    ['Wheat', 'initial', 'wheat', 'A field of it, if you need somewhere to hide something.'],
    ['Wallet', 'initial', 'wallet', 'It opens, and what is inside is worth remembering.'],
    ['Wrench', 'initial', 'wrench', 'It grips and turns — the peg for anything being adjusted.'],
    [
      'Watermelon',
      'initial',
      'watermelon',
      'W for watermelon: a huge juicy slice fires seeds like a sprinkler.',
    ],
    [
      'Windmill',
      'initial',
      'windmill',
      'W for windmill: spinning sails whisk the clouds into whipped cream.',
    ],
  ]),
  peg('x', 'letter', 'X', 'Ex', 7, [
    ['Crossed skis', 'shape', 'x', 'Two long skis cross into an X: hang them on the cabin wall.'],
    [
      'Xylophone',
      'initial',
      'xylophone',
      'Bars you strike in order — a peg that plays a sequence.',
    ],
    [
      'X-ray film',
      'initial',
      'scan',
      'X for X-ray film: clip the sheet of visible ribs to a lightbox.',
    ],
    [
      'X-braced crate',
      'shape',
      'box',
      'Crossed wooden braces make an X on a crate beside the door.',
    ],
    ['Xerox machine', 'initial', 'printer', 'It copies — the peg for anything that repeats.'],
    [
      'Xmas tree',
      'initial',
      'tree-deciduous',
      'X for Xmas tree: hang ornaments from its branches in the living room.',
    ],
    [
      'X-ray toy glasses',
      'initial',
      'xray-glasses',
      'X for X-ray toy glasses: fold the novelty frames beside your comic book.',
    ],
    [
      'X-wing glider',
      'initial',
      'xwing-glider',
      'X for X-wing glider: four wings make an X as it loops around your head.',
    ],
  ]),
  peg('y', 'letter', 'Y', 'Why', 0, [
    ['Yacht', 'initial', 'yacht', 'It sails away with the scene aboard.'],
    ['Yo-yo', 'initial', 'yoyo', 'It comes back, which is exactly what you want from a peg.'],
    ['Yarn', 'initial', 'yarn', 'A thread you can follow from one image to the next.'],
    [
      'Yolk',
      'initial',
      'egg-fried',
      'Y for yolk: slide the yellow center onto a plate at breakfast.',
    ],
    ['Yen coin', 'initial', 'yen', 'Money is easy to picture in a hand.'],
    ['Yield sign', 'initial', 'yield', 'It makes the scene stop, which marks the place.'],
    ['Yak', 'initial', 'yak', 'Y for yak: a shaggy animal shakes snowflakes out of its long coat.'],
    [
      'Yogurt',
      'initial',
      'yogurt',
      'Y for yogurt: a spoon dives into a pot and comes out wearing a pink hat.',
    ],
  ]),
  peg('z', 'letter', 'Z', 'Zed', 1, [
    [
      'Zigzag bridge',
      'shape',
      'zap',
      'Its wooden deck traces a Z: cross the pond and hang clues on its rails.',
    ],
    ['Zipper', 'initial', 'zipper', 'Pull it and the image opens down the middle.'],
    ['Zeppelin', 'initial', 'zeppelin', 'It floats overhead, holding the whole scene up.'],
    ['Zoom lens', 'initial', 'zoom', 'It pushes in until one detail fills everything.'],
    [
      'Zebra crossing',
      'initial',
      'zebra-crossing',
      'White stripes on black: the Z you walk across.',
    ],
    [
      'Zebra-print bed',
      'initial',
      'bed',
      'Z for zebra-print bed: tuck your memory under its striped blanket.',
    ],
    ['Zebra', 'initial', 'zebra', 'Z for zebra: its black stripes unzip and tumble into a pile.'],
    [
      'Zombie doll',
      'initial',
      'zombie',
      'Z for zombie doll: sit the stitched green toy on your bedside table.',
    ],
  ]),
];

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
