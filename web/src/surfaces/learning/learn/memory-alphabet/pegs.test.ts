import { describe, expect, it } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { PEG_GLYPHS } from './pegGlyphs';
import {
  ALL_PEGS,
  LETTER_PEGS,
  NUMBER_PEGS,
  PEG_SYSTEM_BLURB,
  PEG_SYSTEM_LABEL,
  countChosen,
  firstUnchosenPeg,
  pegById,
  pegOption,
  spellWithPegs,
} from './pegs';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const LEGACY_CHOICE_IDS: Readonly<Record<string, string>> = {
  n0: 'n0-ring n0-life-ring n0-record n0-ferris-wheel n0-empty-plate n0-bubble n0-hula-hoop n0-bagel',
  n1: 'n1-candle n1-pencil n1-tower n1-sun n1-croissant n1-dice-1 n1-lighthouse n1-unicycle',
  n2: 'n2-tya-twins n2-swan n2-shoe n2-scissors n2-footprints n2-dice-2 n2-chopsticks n2-chess-rooks',
  n3: 'n3-tree n3-heart n3-clover n3-triangle n3-pyramid n3-dice-3 n3-tricycle n3-trident',
  n4: 'n4-door n4-sailboat n4-car n4-square n4-armchair n4-dice-4 n4-table n4-quadcopter',
  n5: 'n5-hand n5-hexagon n5-hook n5-star n5-pentagon n5-dice-5 n5-starfish n5-toe-sock',
  n6: 'n6-sticks n6-bricks n6-snail n6-bug n6-flower n6-dice-6 n6-hex-nut n6-egg-carton',
  n7: 'n7-cloud n7-flag n7-axe n7-rainbow n7-waves n7-calendar n7-hockey-stick n7-week-pillbox',
  n8: 'n8-hourglass n8-snowman n8-cherry n8-gate n8-octagon n8-compass n8-spider n8-roller-skate',
  n9: 'n9-umbrella n9-balloon n9-search n9-pin n9-grape n9-wine n9-porcupine n9-chocolate-box',
  a: 'a-anchor a-apple a-anvil a-atom a-alarm-clock a-tent',
  b: 'b-bell b-book b-bomb b-bike b-backpack b-brain',
  c: 'c-crown c-cat c-camera c-cake c-candy c-castle',
  d: 'd-drum d-dog d-diamond d-dna d-donut d-dumbbell',
  e: 'e-egg e-eye e-ear e-earth e-eraser e-eclipse',
  f: 'f-feather f-fish f-flame f-flashlight f-fingerprint f-fan',
  g: 'g-guitar g-ghost g-gift g-globe g-gem g-gamepad',
  h: 'h-hammer h-house h-headphones h-hat h-hard-hat h-handshake',
  i: 'i-ice-cream i-igloo i-infinity i-pipette i-id-card i-iron',
  j: 'j-jar j-jellyfish j-joystick j-gavel j-jet j-pumpkin',
  k: 'k-key k-kite k-keyboard k-shield k-kettle k-knot',
  l: 'l-leaf l-lightbulb l-lock l-lollipop l-lamp l-luggage',
  m: 'm-moon m-mountain m-magnet m-mailbox m-mic m-medal',
  n: 'n-nut n-notebook n-syringe n-nest n-navigation n-newspaper',
  o: 'o-orbit o-octopus o-citrus o-origami o-owl o-building',
  p: 'p-piano p-pizza p-plane p-puzzle p-popcorn p-palette',
  q: 'q-quill q-queen q-quote q-qr-code q-question q-quiver',
  r: 'r-rocket r-rabbit r-radio r-ruler r-ribbon r-rocking-chair',
  s: 's-sword s-snowflake s-skull s-shell s-sofa s-shovel',
  t: 't-trophy t-train t-telescope t-tornado t-turtle t-ticket',
  u: 'u-ufo u-university u-usb u-unlock u-utensils u-unplug',
  v: 'v-volcano v-volleyball v-vault v-venetian-mask v-videotape v-violin',
  w: 'w-whale w-watch w-wand w-wheat w-wallet w-wrench',
  x: 'x-x x-xylophone x-scan x-box x-printer x-tree-deciduous',
  y: 'y-yacht y-yoyo y-yarn y-egg-fried y-yen y-yield',
  z: 'z-zap z-zipper z-zeppelin z-zoom z-zebra-crossing z-bed',
};

describe('peg board', () => {
  it('covers 0–9 and A–Z exactly once, in order', () => {
    expect(NUMBER_PEGS.map((peg) => peg.symbol)).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
    ]);
    expect(LETTER_PEGS.map((peg) => peg.symbol)).toEqual(LETTERS);
    expect(ALL_PEGS).toHaveLength(36);
  });

  it('offers eight everyday pictures and three additional number casts with unique ids', () => {
    for (const peg of ALL_PEGS) {
      expect(peg.options.length, peg.id).toBe(peg.kind === 'number' ? 11 : 8);
      const ids = peg.options.map((option) => option.id);
      expect(new Set(ids).size, peg.id).toBe(ids.length);
    }
  });

  it('preserves every previously saved built-in choice and its position', () => {
    for (const peg of ALL_PEGS) {
      const ids = LEGACY_CHOICE_IDS[peg.id]!.split(' ');
      expect(
        peg.options.slice(0, ids.length).map((option) => option.id),
        peg.id,
      ).toEqual(ids);
      for (const id of ids) expect(pegOption(peg, id), id).toBeTruthy();
    }
  });

  it('connects each new letter picture directly to its initial', () => {
    for (const peg of LETTER_PEGS) {
      for (const option of peg.options.slice(6)) {
        expect(option.system, option.id).toBe('initial');
        expect(option.name[0]?.toUpperCase(), option.id).toBe(peg.symbol);
        expect(option.why, option.id).toMatch(new RegExp(`^${peg.symbol} for `));
      }
    }
  });

  it('resolves the expanded catalog in spelling and completion', () => {
    const choices = Object.fromEntries(ALL_PEGS.map((peg) => [peg.id, peg.options[7]!.id]));
    expect(countChosen(ALL_PEGS, choices)).toBe(36);
    const spelled = ALL_PEGS.flatMap((peg) => spellWithPegs(peg.symbol, choices));
    expect(spelled.map((entry) => entry.option?.id)).toEqual(
      ALL_PEGS.map((peg) => choices[peg.id]),
    );
  });

  it('starts number two with the story-ready twin Tya subject', () => {
    const two = pegById('n2')!;
    expect(two.options[0]).toMatchObject({
      id: 'n2-tya-twins',
      name: 'Twin Tya sisters',
      system: 'count',
      glyph: 'tya-twins',
    });
  });

  it('keeps every option id unique and slug-safe across the whole board', () => {
    const slug = /^[a-z0-9][a-z0-9-]{0,63}$/;
    const ids = ALL_PEGS.flatMap((peg) => peg.options.map((option) => option.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(slug.test(id), id).toBe(true);
    for (const peg of ALL_PEGS) expect(slug.test(peg.id), peg.id).toBe(true);
  });

  it('points every option at a glyph the registry actually has', () => {
    for (const peg of ALL_PEGS) {
      for (const option of peg.options) {
        expect(PEG_GLYPHS[option.glyph], `${option.id} -> ${option.glyph}`).toBeTruthy();
      }
    }
  });

  it('never repeats one picture inside a peg, or across the two boards', () => {
    // Two pegs sharing a picture is a collision: recalling that image would not
    // tell the learner WHICH peg fired.
    const glyphs = ALL_PEGS.flatMap((peg) => peg.options.map((option) => option.glyph));
    expect(new Set(glyphs).size).toBe(glyphs.length);
  });

  it('spreads each everyday set over eight different tints so the strip reads apart', () => {
    for (const peg of ALL_PEGS) {
      const tints = peg.options.slice(0, 8).map((option) => option.tint);
      expect(new Set(tints).size, peg.id).toBe(tints.length);
    }
  });

  it('keeps the systems on the side of the board they belong to', () => {
    for (const peg of NUMBER_PEGS) {
      for (const option of peg.options) {
        expect(option.system, option.id).not.toBe('initial');
      }
    }
    for (const peg of LETTER_PEGS) {
      for (const option of peg.options) {
        expect(['initial', 'shape'], option.id).toContain(option.system);
      }
    }
  });

  it('gives every letter at least one picture that starts with it', () => {
    for (const peg of LETTER_PEGS) {
      const initials = peg.options.filter((option) => option.system === 'initial');
      expect(initials.length, peg.id).toBeGreaterThan(0);
    }
  });

  it('keeps each initial association faithful to the physical object name', () => {
    for (const peg of LETTER_PEGS) {
      for (const option of peg.options.filter((entry) => entry.system === 'initial')) {
        expect(option.name[0]?.toUpperCase(), option.id).toBe(peg.symbol);
      }
    }
  });

  it('resolves a saved Z choice to the bridge in word scenes', () => {
    const [entry] = spellWithPegs('Z', { z: 'z-zap' });
    expect(entry?.option).toMatchObject({
      id: 'z-zap',
      name: 'Zigzag bridge',
      system: 'shape',
    });
    expect(entry?.option?.why).toContain('rails');
  });

  it('writes a name and a reason on every option', () => {
    for (const peg of ALL_PEGS) {
      for (const option of peg.options) {
        expect(option.name.trim().length, option.id).toBeGreaterThan(1);
        expect(option.why.trim().length, option.id).toBeGreaterThan(12);
        // The reason sits in the inspector's fixed-height detail block.
        expect(option.why.length, option.id).toBeLessThanOrEqual(78);
      }
    }
  });

  it('labels and explains every system it uses', () => {
    const used = new Set(ALL_PEGS.flatMap((peg) => peg.options.map((option) => option.system)));
    for (const system of used) {
      expect(PEG_SYSTEM_LABEL[system]).toBeTruthy();
      expect(PEG_SYSTEM_BLURB[system]).toBeTruthy();
    }
  });
});

describe('peg lookups', () => {
  it('finds a peg by id and misses cleanly', () => {
    expect(pegById('n9')?.symbol).toBe('9');
    expect(pegById('z')?.symbol).toBe('Z');
    expect(pegById('nope')).toBeUndefined();
  });

  it('resolves a chosen option, and refuses one from another peg', () => {
    const nine = pegById('n9')!;
    const chosen = nine.options[0]!;
    expect(pegOption(nine, chosen.id)).toBe(chosen);
    expect(pegOption(nine, undefined)).toBeUndefined();
    expect(pegOption(nine, 'a-anchor')).toBeUndefined();
  });
});

describe('countChosen', () => {
  it('counts only choices that still resolve to a real option', () => {
    const nine = NUMBER_PEGS[8]!;
    const one = NUMBER_PEGS[0]!;
    const choices = {
      [nine.id]: nine.options[0]!.id,
      [one.id]: 'n1-a-picture-we-removed',
    };
    // A stored id from an older option list must read as "unchosen" rather than
    // inflating the progress line with a peg the learner cannot see.
    expect(countChosen(NUMBER_PEGS, choices)).toBe(1);
    expect(countChosen(NUMBER_PEGS, {})).toBe(0);
  });
});

describe('firstUnchosenPeg', () => {
  it('finds the first gap, and nothing when the set is full', () => {
    expect(firstUnchosenPeg(NUMBER_PEGS, {})?.id).toBe('n0');
    expect(firstUnchosenPeg(NUMBER_PEGS, { n0: 'n0-ring', n1: 'n1-candle' })?.id).toBe('n2');
    const full = Object.fromEntries(NUMBER_PEGS.map((peg) => [peg.id, peg.options[0]!.id]));
    expect(firstUnchosenPeg(NUMBER_PEGS, full)).toBeUndefined();
  });

  it('skips the peg just answered, whose choice has not settled yet', () => {
    // The store lands a beat after the click; without the skip the inspector
    // would hand the learner straight back the peg they just finished.
    expect(firstUnchosenPeg(NUMBER_PEGS, {}, 'n0')?.id).toBe('n1');
  });

  it('treats a stale choice as a gap, the way countChosen does', () => {
    expect(firstUnchosenPeg(NUMBER_PEGS, { n0: 'n0-a-picture-we-removed' })?.id).toBe('n0');
  });
});

describe('personal choice integration', () => {
  it('resolves personal pictures across counting and spelling, including zero', () => {
    const custom = encodeMemoryAlphabetPersonal('a', {
      name: 'Amal',
      emoji: '🦋',
      why: 'A friend',
    })!;
    const choices = { a: custom, n0: 'n0-ring' };
    expect(pegOption(pegById('a')!, custom)).toMatchObject({
      name: 'Amal',
      emoji: '🦋',
      system: 'personal',
    });
    expect(pegOption(pegById('b')!, custom)).toBeUndefined();
    expect(countChosen(ALL_PEGS, choices)).toBe(2);
    expect(spellWithPegs('A0', choices).map((entry) => entry.option?.name)).toEqual([
      'Amal',
      'Ring',
    ]);
  });
});
