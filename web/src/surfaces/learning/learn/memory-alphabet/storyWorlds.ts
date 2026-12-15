import type { STORY_PEG_GLYPHS } from './pegStoryGlyphs';

export type StoryWorldId = 'moon-diner' | 'undersea-heist' | 'cloud-circus';

export interface StoryWorld {
  readonly id: StoryWorldId;
  readonly name: string;
  readonly tagline: string;
  readonly setting: string;
  readonly choices: Readonly<Record<string, string>>;
  readonly actions: readonly string[];
  readonly ending: string;
}

interface StoryPictureSeed {
  readonly name: string;
  readonly system: 'shape' | 'rhyme' | 'count';
  readonly glyph: keyof typeof STORY_PEG_GLYPHS;
  readonly why: string;
}

function choicesFor(id: StoryWorldId): Readonly<Record<string, string>> {
  return Object.freeze(
    Object.fromEntries(Array.from({ length: 10 }, (_, digit) => [`n${digit}`, `n${digit}-${id}`])),
  );
}

export const STORY_WORLDS: readonly StoryWorld[] = [
  {
    id: 'moon-diner',
    name: 'Moon Diner',
    tagline: 'The breakfast shift has escaped gravity.',
    setting: 'At a tiny diner on the moon, breakfast floats and the customers refuse to.',
    choices: choicesFor('moon-diner'),
    actions: [
      'slides a sizzling moon pie straight into the lap of {next}',
      'pours a floating river of syrup over {next}',
      'blows a milkshake bubble that scoops up {next}',
      'drums on a frying pan until {next} bounces off the ceiling',
      'fires a perfectly buttered slice of toast toward {next}',
      'flips a pancake that lands like a hat on {next}',
      'delivers a pizza so slowly that {next} grows a cheese moustache',
      'scoops up {next} and serves them on a silver platter',
      'sneezes a blizzard of sprinkles all over {next}',
      'hands the enormous breakfast bill to {next}',
    ],
    ending: 'The diner spins once, the pancakes applaud, and everyone pays in moon cheese.',
  },
  {
    id: 'undersea-heist',
    name: 'The Undersea Heist',
    tagline: 'A pearl robbery with very slippery professionals.',
    setting:
      'Below the coral bank, a crew of hopeless thieves tries to steal one very noisy pearl.',
    choices: choicesFor('undersea-heist'),
    actions: [
      'squeaks through the vault door and bumps into {next}',
      'mistakes {next} for the security guard and salutes',
      'tiptoes over a seaweed alarm and trips into {next}',
      'pays {next} three coins to please stop singing',
      'slams all four locks and accidentally traps {next}',
      'whispers the secret plan into the wrong ear of {next}',
      'sets off a pearl alarm that tickles {next}',
      'pries open a sardine tin and finds {next} inside',
      'grabs the getaway rope and drags {next} through a bubble tunnel',
      'examines {next} through a magnifier and declares them suspiciously shiny',
    ],
    ending:
      'The pearl demands a share of the loot, so the crew returns it and steals lunch instead.',
  },
  {
    id: 'cloud-circus',
    name: 'Cloud Circus',
    tagline: 'One floating big top. Absolutely no sensible acts.',
    setting: 'In a circus balanced on a cloud, the ringmaster has misplaced the laws of physics.',
    choices: choicesFor('cloud-circus'),
    actions: [
      'rolls across the ring and announces {next} as the next impossible act',
      'wobbles on one stilt and lands in the arms of {next}',
      'bounces off a cloud trampoline and showers confetti over {next}',
      'juggles three thunderballs and accidentally adds {next}',
      'raises the tent so suddenly that {next} flies into the spotlight',
      'shoots out of a cannon and sticks a gold star on {next}',
      'balances six hoops and invites {next} to squeeze through the smallest',
      'waves so enthusiastically that a gust carries off {next}',
      'lifts an absurdly tiny feather and drops it on {next}',
      'trumpets a rainbow that scoops up {next}',
    ],
    ending: 'The cloud takes a bow, the audience floats home, and gravity asks for a refund.',
  },
];

export const STORY_PICTURE_SEEDS = {
  'moon-diner': [
    {
      name: 'Donut astronaut',
      system: 'shape',
      glyph: 'moon-diner-0',
      why: 'The donut’s round hole is a zero, even inside a space helmet.',
    },
    {
      name: 'Candle waiter',
      system: 'shape',
      glyph: 'moon-diner-1',
      why: 'One tall, straight candle stands like the digit 1.',
    },
    {
      name: 'Milkshake swan',
      system: 'shape',
      glyph: 'moon-diner-2',
      why: 'The swan’s curved neck and flat body trace a 2.',
    },
    {
      name: 'Three-pea drummer',
      system: 'count',
      glyph: 'moon-diner-3',
      why: 'Three peas play the drum: count the three grinning green faces.',
    },
    {
      name: 'Four-wheel toaster',
      system: 'count',
      glyph: 'moon-diner-4',
      why: 'Four wheels carry this runaway toaster across the counter.',
    },
    {
      name: 'Pancake star',
      system: 'count',
      glyph: 'moon-diner-5',
      why: 'Five pancake points wave hello beneath a puddle of syrup.',
    },
    {
      name: 'Snail delivery chef',
      system: 'shape',
      glyph: 'moon-diner-6',
      why: 'The shell curls inward like a 6; the pizza arrives very slowly.',
    },
    {
      name: 'Saluting spatula',
      system: 'shape',
      glyph: 'moon-diner-7',
      why: 'The spatula’s flat head and slanted handle draw a 7.',
    },
    {
      name: 'Sundae snowman',
      system: 'shape',
      glyph: 'moon-diner-8',
      why: 'Two round ice-cream scoops stack into the shape of 8.',
    },
    {
      name: 'Balloon cashier',
      system: 'shape',
      glyph: 'moon-diner-9',
      why: 'A round balloon and its dangling string trace the shape of 9.',
    },
  ],
  'undersea-heist': [
    {
      name: 'Bubble getaway pod',
      system: 'shape',
      glyph: 'undersea-heist-0',
      why: 'The round escape bubble makes a giant, slippery zero.',
    },
    {
      name: 'Swordfish lookout',
      system: 'shape',
      glyph: 'undersea-heist-1',
      why: 'The upright swordfish’s long pointed body stands like a 1.',
    },
    {
      name: 'Diving shoe',
      system: 'rhyme',
      glyph: 'undersea-heist-2',
      why: 'Two–shoe: this sneaky boot tiptoes through the coral bank.',
    },
    {
      name: 'Three-coin crab',
      system: 'count',
      glyph: 'undersea-heist-3',
      why: 'Three gold coins sit above the crab; count its tiny stolen fortune.',
    },
    {
      name: 'Four-lock treasure chest',
      system: 'count',
      glyph: 'undersea-heist-4',
      why: 'Four padlocks guard the chest, and every key has gone missing.',
    },
    {
      name: 'Starfish mastermind',
      system: 'count',
      glyph: 'undersea-heist-5',
      why: 'Five arms point in five directions; none agrees on the escape route.',
    },
    {
      name: 'Six-pearl alarm',
      system: 'count',
      glyph: 'undersea-heist-6',
      why: 'Six pearls ring the alarm; count the six glowing beads.',
    },
    {
      name: 'Hooked crowbar',
      system: 'shape',
      glyph: 'undersea-heist-7',
      why: 'A flat top and a long slanted shaft make the crowbar a 7.',
    },
    {
      name: 'Getaway octopus',
      system: 'count',
      glyph: 'undersea-heist-8',
      why: 'Eight arms grab the getaway rope; count four on each side.',
    },
    {
      name: 'Pearl detective',
      system: 'shape',
      glyph: 'undersea-heist-9',
      why: 'The round magnifier and its long handle make a suspicious 9.',
    },
  ],
  'cloud-circus': [
    {
      name: 'Hoop ringmaster',
      system: 'shape',
      glyph: 'cloud-circus-0',
      why: 'The ringmaster’s giant circular hoop draws a proud zero.',
    },
    {
      name: 'One-stilt clown',
      system: 'count',
      glyph: 'cloud-circus-1',
      why: 'One long stilt holds up the clown: there is no second one.',
    },
    {
      name: 'Twin cloud acrobats',
      system: 'count',
      glyph: 'cloud-circus-2',
      why: 'Two grinning cloud acrobats bounce together, one on each side.',
    },
    {
      name: 'Three-ball juggler',
      system: 'count',
      glyph: 'cloud-circus-3',
      why: 'Three bright balls fly over the juggler’s head.',
    },
    {
      name: 'Four-flag tent',
      system: 'count',
      glyph: 'cloud-circus-4',
      why: 'Four little flags fly above the big top; count the four poles.',
    },
    {
      name: 'Cannonball star',
      system: 'count',
      glyph: 'cloud-circus-5',
      why: 'Five points turn this flying star into a spectacular number 5.',
    },
    {
      name: 'Six-ring seal',
      system: 'count',
      glyph: 'cloud-circus-6',
      why: 'Six colorful hoops surround the seal, three on each side.',
    },
    {
      name: 'Saluting pennant',
      system: 'shape',
      glyph: 'cloud-circus-7',
      why: 'A straight top and slanted flagpole form a windblown 7.',
    },
    {
      name: 'Snowball strongman',
      system: 'shape',
      glyph: 'cloud-circus-8',
      why: 'Two round snowballs stack into an 8 with a very silly moustache.',
    },
    {
      name: 'Balloon elephant',
      system: 'shape',
      glyph: 'cloud-circus-9',
      why: 'A round head and a long hanging trunk trace a floating 9.',
    },
  ],
} as const satisfies Readonly<Record<StoryWorldId, readonly StoryPictureSeed[]>>;
