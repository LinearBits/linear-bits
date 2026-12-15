import type { MemoryAlphabetChoices } from '@/store/user-prefs/memoryAlphabetPrefs';
import { ALL_PEGS, type Peg, type PegOption, type PegSystem } from './pegs';

export type MemoryAlphabetTemplateId = 'classic' | 'shape-first' | 'wordplay' | 'remix';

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
]);
