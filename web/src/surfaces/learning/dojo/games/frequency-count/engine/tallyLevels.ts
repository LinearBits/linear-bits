import type { TallyLevel } from './tally';

const chars = (text: string): string[] => [...text];

export const LEVELS: TallyLevel[] = [
  {
    id: 'ty-01',
    title: 'Spend the magazine',
    objective: 'Tally the magazine, then spend one counted letter per note letter.',
    lesson:
      'A ransom note is a spending problem: count what the magazine offers once, then let every note letter draw one from its cell. A cell that reads 0 when a letter asks for it is the whole verdict — the note cannot be built.',
    mode: 'spend',
    source: chars('abcab'),
    demands: [chars('cab')],
    k: 0,
    order: [],
    par: 9,
  },
  {
    id: 'ty-02',
    title: 'Cancel to zero',
    objective: 'Count s up, count t down, then read the rack: all zero means anagram.',
    lesson:
      'Two strings are anagrams when the same tally comes out of both. One rack does it: every s letter adds one, every t letter takes one, and a rack that reads all zero at the end proves the multisets match — no sorting needed.',
    mode: 'cancel',
    source: chars('listen'),
    demands: [chars('silent')],
    k: 0,
    order: [],
    par: 13,
  },
  {
    id: 'ty-03',
    title: 'Sweep the buckets',
    objective: 'Tally the numbers, then collect from the top count bucket down until k are out.',
    lesson:
      'Top-k by frequency does not sort the keys — it buckets them by count. A count can only run from 1 to n, so the buckets are an array, and sweeping it from the top hands over the k most frequent in linear time.',
    mode: 'buckets',
    source: ['4', '1', '4', '2', '1', '4', '7'],
    demands: [],
    k: 2,
    order: [],
    par: 10,
  },
  {
    id: 'ty-04',
    title: 'First of its kind',
    objective: 'Count the string, then walk the original until a letter whose cell reads 1.',
    lesson:
      'The first unique character needs two passes and no more: the count pass cannot know a letter is unique until the string ends, and the second pass walks the original order so "first" means first. The rack answers each step in O(1).',
    mode: 'unique',
    source: chars('abacabad'),
    demands: [],
    k: 0,
    order: [],
    par: 12,
  },
  {
    id: 'ty-05',
    title: 'Custom order',
    objective:
      'Count s, emit each order letter by its count, then everything the order never named.',
    lesson:
      'Custom sort string is counting sort with a hand-written key order: the rack holds how many of each letter s has, the order string says which cells to empty first, and whatever is left in the rack comes out after. No comparisons, just counts.',
    mode: 'custom',
    source: chars('abcdcba'),
    demands: [],
    k: 0,
    order: chars('cbx'),
    par: 12,
  },
];
