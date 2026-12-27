import type { MemoryAlphabetChoices } from '@/store/user-prefs/memoryAlphabetPrefs';
import { ALL_PEGS, type Peg, type PegOption, type PegSystem } from './pegs';

export type MemoryAlphabetTemplateId =
  'classic' | 'shape-first' | 'wordplay' | 'remix' | 'animals' | 'home' | 'trip' | 'treats';

export interface MemoryAlphabetTemplate {
  readonly id: MemoryAlphabetTemplateId;
  readonly title: string;
  readonly tagline: string;
  readonly previewPegId: string;
  readonly choices: MemoryAlphabetChoices;
}

type OptionPicker = (peg: Peg, index: number) => PegOption;

function buildChoices(pick: OptionPicker): MemoryAlphabetChoices {
  const choices: Record<string, string> = Object.create(null);
  ALL_PEGS.forEach((peg, index) => {
    choices[peg.id] = pick(peg, index).id;
  });
  return Object.freeze(choices);
}

function optionAt(peg: Peg, index: number): PegOption {
  return peg.options[index % peg.options.length]!;
}

function withChoices(
  base: MemoryAlphabetChoices,
  overrides: Readonly<Record<string, string>>,
): MemoryAlphabetChoices {
  return Object.freeze({ ...base, ...overrides });
}

function preferSystem(
  peg: Peg,
  index: number,
  systems: readonly PegSystem[],
  fallbackOffset: number,
): PegOption {
  for (const system of systems) {
    const matches = peg.options.filter((option) => option.system === system);
    if (matches.length) return matches[index % matches.length]!;
  }
  return optionAt(peg, index + fallbackOffset);
}

const STORY_READY_LETTERS = {
  c: 'c-cat',
  n: 'n-nut',
  o: 'o-octopus',
  u: 'u-ufo',
  x: 'x-xylophone',
  y: 'y-yoyo',
} as const;

const classicChoices = withChoices(
  buildChoices((peg) => optionAt(peg, 0)),
  {
    ...STORY_READY_LETTERS,
    n2: 'n2-tya-twins',
    n3: 'n3-heart',
    n6: 'n6-snail',
    n7: 'n7-axe',
  },
);
const shapeFirstChoices = withChoices(
  buildChoices((peg, index) => preferSystem(peg, index, ['shape', 'count', 'initial', 'rhyme'], 1)),
  { ...STORY_READY_LETTERS, n2: 'n2-tya-twins', n7: 'n7-axe' },
);
const wordplayChoices = withChoices(
  buildChoices((peg, index) =>
    preferSystem(
      peg,
      index + 1,
      peg.kind === 'number' ? ['rhyme', 'count', 'shape'] : ['initial', 'shape'],
      2,
    ),
  ),
  { ...STORY_READY_LETTERS, n2: 'n2-tya-twins' },
);
const remixChoices = withChoices(
  buildChoices((peg, index) => optionAt(peg, index * 5 + 3)),
  { ...STORY_READY_LETTERS, n2: 'n2-tya-twins' },
);

/** Glyphs by peg, for a set with one theme. A peg with no picture in the theme keeps its first one. */
function themedChoices(glyphs: Readonly<Record<string, string>>): MemoryAlphabetChoices {
  return withChoices(
    buildChoices((peg) => optionAt(peg, 0)),
    {
      ...Object.fromEntries(
        Object.entries(glyphs).map(([pegId, glyph]) => [pegId, `${pegId}-${glyph}`]),
      ),
      ...STORY_READY_LETTERS,
      n2: 'n2-tya-twins',
    },
  );
}

const animalChoices = themedChoices({
  n0: 'bubble',
  n1: 'sun',
  n3: 'clover',
  n4: 'sailboat',
  n5: 'starfish',
  n6: 'snail',
  n7: 'cloud',
  n8: 'spider',
  n9: 'porcupine',
  a: 'apple',
  b: 'banana',
  d: 'dog',
  e: 'elephant',
  f: 'fish',
  g: 'gorilla',
  h: 'hedgehog',
  i: 'iguana',
  j: 'jellyfish',
  k: 'kangaroo',
  l: 'lion',
  m: 'mushroom',
  p: 'penguin',
  q: 'quail',
  r: 'rabbit',
  s: 'shell',
  t: 'turtle',
  v: 'vulture',
  w: 'whale',
  z: 'zebra',
});

const homeChoices = themedChoices({
  n0: 'empty-plate',
  n1: 'pencil',
  n3: 'heart',
  n4: 'armchair',
  n5: 'toe-sock',
  n6: 'egg-carton',
  n7: 'calendar',
  n8: 'hourglass',
  n9: 'umbrella',
  a: 'alarm-clock',
  b: 'book',
  d: 'dumbbell',
  e: 'eraser',
  f: 'fan',
  g: 'globe',
  h: 'headphones',
  i: 'iron',
  j: 'jar',
  k: 'kettle',
  l: 'lamp',
  m: 'mailbox',
  p: 'puzzle',
  q: 'quilt',
  r: 'rocking-chair',
  s: 'sofa',
  t: 'telescope',
  v: 'violin',
  w: 'watch',
  z: 'zipper',
});

const tripChoices = themedChoices({
  n0: 'ferris-wheel',
  n1: 'lighthouse',
  n3: 'tricycle',
  n4: 'car',
  n5: 'hook',
  n6: 'bricks',
  n7: 'flag',
  n8: 'octagon',
  n9: 'balloon',
  a: 'anchor',
  b: 'bike',
  d: 'dinosaur',
  e: 'earth',
  f: 'flame',
  g: 'gem',
  h: 'hot-air-balloon',
  i: 'igloo',
  j: 'jet',
  k: 'kite',
  l: 'luggage',
  m: 'mountain',
  p: 'plane',
  q: 'qr-code',
  r: 'rocket',
  s: 'submarine',
  t: 'train',
  v: 'volcano',
  w: 'windmill',
  z: 'zeppelin',
});

const treatChoices = themedChoices({
  n0: 'bagel',
  n1: 'croissant',
  n3: 'dice-3',
  n4: 'table',
  n5: 'star',
  n6: 'flower',
  n7: 'rainbow',
  n8: 'cherry',
  n9: 'chocolate-box',
  a: 'avocado',
  b: 'banana',
  d: 'donut',
  e: 'egg',
  f: 'fireworks',
  g: 'gumball-machine',
  h: 'hat',
  i: 'ice-cream',
  j: 'joystick',
  k: 'kettle',
  l: 'lollipop',
  m: 'mic',
  p: 'popcorn',
  q: 'queen',
  r: 'robot',
  s: 'saxophone',
  t: 'taco',
  v: 'violin',
  w: 'watermelon',
  z: 'zombie',
});

export const MEMORY_ALPHABET_TEMPLATES: readonly MemoryAlphabetTemplate[] = Object.freeze([
  {
    id: 'classic',
    title: 'Classic',
    tagline: 'Familiar first-choice pegs for a quick start.',
    previewPegId: 'n9',
    choices: classicChoices,
  },
  {
    id: 'shape-first',
    title: 'Shape first',
    tagline: 'Pictures that resemble each symbol.',
    previewPegId: 'n2',
    choices: shapeFirstChoices,
  },
  {
    id: 'wordplay',
    title: 'Wordplay',
    tagline: 'Rhymes, counts, and starting sounds.',
    previewPegId: 'n3',
    choices: wordplayChoices,
  },
  {
    id: 'remix',
    title: 'Remix',
    tagline: 'A varied alternate from across the catalog.',
    previewPegId: 'z',
    choices: remixChoices,
  },
  {
    id: 'animals',
    title: 'Animals',
    tagline: 'Creatures and nature for most of the board.',
    previewPegId: 'l',
    choices: animalChoices,
  },
  {
    id: 'home',
    title: 'At home',
    tagline: 'Things you can point to in a house.',
    previewPegId: 's',
    choices: homeChoices,
  },
  {
    id: 'trip',
    title: 'On a trip',
    tagline: 'Sights and vehicles from a long journey.',
    previewPegId: 't',
    choices: tripChoices,
  },
  {
    id: 'treats',
    title: 'Food and fun',
    tagline: 'Snacks, games, and a party.',
    previewPegId: 'i',
    choices: treatChoices,
  },
]);
